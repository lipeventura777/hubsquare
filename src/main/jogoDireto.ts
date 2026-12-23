import { app } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import { existsSync } from 'fs'
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'fs/promises'
import { dirname, join, sep } from 'path'
import { randomUUID } from 'crypto'
import { release } from 'os'
import {
  LIMITE_LINHA,
  bibliotecasDoJogo,
  caminhoSeguro,
  entradaNoServidor,
  herdar,
  javaDoJogo,
  limparAutenticacao,
  montarArgumentos,
  tamanhoDaLinha,
  type Contexto,
  type EnderecoJogo,
  type VersaoJson
} from '../shared/jogoDiretoRegras'
import { ErroApp } from './erros'
import { rodarFila, limitarProgresso } from './filaDownloads'
import { hashEmTrabalhador } from './hashTrabalhador'
import { tar } from './importarZip'
import { garantirJava, reservarJava } from './java'
import { argumentosJava } from './launcherRegras'
import { entradaDaVersao } from './mojang'
import { baixar, buscarBytes, type AoProgredir } from './rede'
import { t } from '../shared/i18n'

// JOGAR direto pelo HubSquare (passo 51), como os launchers de código aberto (Prism Launcher):
// monta a versão a partir do JSON (com a herança dos loaders), baixa o que falta só dos sites
// oficiais e com o hash conferido, extrai os natives, escolhe o Java e abre o jogo com a pasta da
// instalação como gameDir. Só com a conta conectada e a posse do jogo conferida (conta.ts); sem
// isso o JOGAR usa o launcher oficial. O token vai só nos argumentos do jogo: nunca para log, erro
// ou tela.

// Arquivos do jogo compartilhados entre as instalações, na pasta de dados (nunca no instalador).
export const RAIZ_JOGO = (): string => join(app.getPath('userData'), 'minecraft')

// Só daqui saem arquivos do jogo e dos loaders.
const SITES = new Set([
  'piston-meta.mojang.com',
  'piston-data.mojang.com',
  'launcher.mojang.com',
  'launchermeta.mojang.com',
  'libraries.minecraft.net',
  'resources.download.minecraft.net',
  'maven.fabricmc.net',
  'maven.minecraftforge.net',
  'maven.neoforged.net'
])

function exigirSite(url: string, item: string): void {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new ErroApp(t('p.jogoDireto.enderecoEstranho', { item }))
  }
  if (u.protocol !== 'https:' || !SITES.has(u.hostname))
    throw new ErroApp(t('p.jogoDireto.foraDosSitesOficiais', { item }), u.hostname)
}

// Junta um caminho que veio de um JSON da rede a uma pasta, sem sair dela.
function dentro(raiz: string, relativo: string): string {
  if (!caminhoSeguro(relativo)) throw new ErroApp(t('p.jogoDireto.caminhoEstranho'), relativo)
  const final = join(raiz, ...relativo.split(/[\\/]/))
  if (!final.startsWith(raiz + sep)) throw new ErroApp(t('p.jogoDireto.caminhoEstranho'), relativo)
  return final
}

const idSeguro = (id: string): boolean => /^[\w.+-]{1,80}$/.test(id) && !id.includes('..')

// ---------- Versão ----------

async function lerVersao(raiz: string, id: string): Promise<VersaoJson> {
  if (!idSeguro(id)) throw new ErroApp(t('p.jogoDireto.versaoEstranha'), id)
  const arquivo = join(raiz, 'versions', id, `${id}.json`)
  if (!existsSync(arquivo)) {
    // Sem o JSON (só o jogo puro chega aqui sem ele): vem do manifesto da Mojang.
    const { url, sha1 } = await entradaDaVersao(id)
    exigirSite(url, id)
    await mkdir(dirname(arquivo), { recursive: true })
    const item = t('p.jogoDireto.itemVersao', { id })
    await baixar(
      url,
      arquivo,
      sha1 ? { algoritmo: 'sha1', valor: sha1 } : undefined,
      item,
      () => {},
      undefined,
      { tipo: 'livre', texto: item }
    )
  }
  return JSON.parse(await readFile(arquivo, 'utf8')) as VersaoJson
}

async function resolverVersao(raiz: string, id: string, nivel = 0): Promise<VersaoJson> {
  if (nivel > 5) throw new ErroApp(t('p.jogoDireto.versaoEstranha'), id)
  const v = await lerVersao(raiz, id)
  return v.inheritsFrom ? herdar(v, await resolverVersao(raiz, v.inheritsFrom, nivel + 1)) : v
}

// ---------- Arquivos ----------

// Já existe e bate (pelo tamanho; sem tamanho, pelo SHA-1)? Senão baixa do site oficial, com o
// SHA-1 do JSON ou, sem ele, o .sha1 do próprio maven. Sem hash nenhum, não usa.
async function garantirArquivo(
  destino: string,
  a: { url: string | null; sha1: string | null; tamanho: number | null },
  item: string
): Promise<void> {
  if (existsSync(destino)) {
    if (a.tamanho !== null && (await stat(destino)).size === a.tamanho) return
    if (a.tamanho === null && a.sha1 && (await hashEmTrabalhador(destino)) === a.sha1) return
    if (a.tamanho === null && !a.sha1) return // gerado pelo instalador do loader
  }
  if (!a.url) throw new ErroApp(t('p.jogoDireto.faltaArquivoDoLoader', { item }))
  exigirSite(a.url, item)
  const sha1 =
    a.sha1 ??
    (await buscarBytes(`${a.url}.sha1`, { tipo: 'livre', texto: item }))
      .toString('utf8')
      .trim()
      .slice(0, 40)
      .toLowerCase()
  if (!/^[0-9a-f]{40}$/.test(sha1)) throw new ErroApp(t('p.jogoDireto.semComoConferir', { item }))
  await mkdir(dirname(destino), { recursive: true })
  await baixar(a.url, destino, { algoritmo: 'sha1', valor: sha1 }, item, () => {}, undefined, {
    tipo: 'livre',
    texto: item
  })
}

async function baixarTodos<T>(
  itens: T[],
  tarefa: (item: T) => Promise<void>,
  etapa: (feitos: number, total: number) => string,
  aoProgredir: AoProgredir
): Promise<void> {
  if (!itens.length) return
  const avisar = limitarProgresso(aoProgredir)
  avisar({ etapa: etapa(0, itens.length), recebido: 0, total: itens.length })
  const falhas = await rodarFila(itens, tarefa, {
    simultaneos: 8,
    aoTerminarUm: (feitos, total) =>
      avisar({ etapa: etapa(feitos, total), recebido: feitos, total })
  })
  if (falhas.length) {
    const primeira = falhas[0].erro
    throw new ErroApp(
      primeira instanceof ErroApp
        ? primeira.message
        : t('p.jogoDireto.naoBaixou', { count: falhas.length }),
      primeira instanceof ErroApp ? primeira.detalhes : String(primeira)
    )
  }
}

interface Indice {
  objects?: Record<string, { hash: string; size: number }>
  virtual?: boolean
  map_to_resources?: boolean
}

// Sons, músicas e traduções. Os já baixados só têm o tamanho conferido (são milhares).
async function garantirAssets(
  raiz: string,
  v: VersaoJson,
  pastaJogo: string,
  aoProgredir: AoProgredir
): Promise<{ indice: string; jogoAssets: string }> {
  const idx = v.assetIndex
  if (!idx || !idSeguro(idx.id)) throw new ErroApp(t('p.jogoDireto.versaoEstranha'), 'assetIndex')
  const arquivo = join(raiz, 'assets', 'indexes', `${idx.id}.json`)
  await garantirArquivo(
    arquivo,
    { url: idx.url, sha1: idx.sha1, tamanho: idx.size ?? null },
    t('p.jogoDireto.itemIndice')
  )
  const indice = JSON.parse(await readFile(arquivo, 'utf8')) as Indice
  const objetos = Object.entries(indice.objects ?? {}).filter(
    ([nome, o]) => caminhoSeguro(nome) && /^[0-9a-f]{40}$/.test(o.hash) && Number.isInteger(o.size)
  )
  const objeto = (hash: string): string => join(raiz, 'assets', 'objects', hash.slice(0, 2), hash)
  const faltam: [string, { hash: string; size: number }][] = []
  for (const par of objetos) {
    const s = await stat(objeto(par[1].hash)).catch(() => null)
    if (!s || s.size !== par[1].size) faltam.push(par)
  }
  const item = t('p.jogoDireto.itemAssets')
  await baixarTodos(
    faltam,
    async ([, o]) => {
      const url = `https://resources.download.minecraft.net/${o.hash.slice(0, 2)}/${o.hash}`
      await mkdir(dirname(objeto(o.hash)), { recursive: true })
      await baixar(
        url,
        objeto(o.hash),
        { algoritmo: 'sha1', valor: o.hash },
        item,
        () => {},
        undefined,
        { tipo: 'livre', texto: item }
      )
    },
    (feitos, total) => t('p.jogoDireto.baixandoAssets', { feitos, total }),
    aoProgredir
  )
  // Versões antigas leem os arquivos com o nome de verdade (pasta virtual ou "resources" do jogo).
  let jogoAssets = join(raiz, 'assets')
  if (indice.virtual || indice.map_to_resources) {
    jogoAssets = indice.map_to_resources
      ? join(pastaJogo, 'resources')
      : join(raiz, 'assets', 'virtual', idx.id)
    for (const [nome, o] of objetos) {
      const destino = dentro(jogoAssets, nome)
      if (existsSync(destino)) continue
      await mkdir(dirname(destino), { recursive: true })
      await copyFile(objeto(o.hash), destino)
    }
  }
  return { indice: idx.id, jogoAssets }
}

// Natives antigos (.dll dentro de jars): extraídos numa pasta por versão, uma vez.
async function extrairNatives(
  raiz: string,
  versaoId: string,
  jars: { caminho: string; excluir: string[] }[]
): Promise<string> {
  const pasta = join(raiz, 'natives', versaoId)
  const marca = join(pasta, '.hubsquare-extraidos')
  const lista = jars.map((j) => j.caminho).join('\n')
  if ((await readFile(marca, 'utf8').catch(() => null)) === lista) return pasta
  await rm(pasta, { recursive: true, force: true })
  await mkdir(pasta, { recursive: true })
  for (const j of jars) {
    const excluir = j.excluir.flatMap((e) => ['--exclude', e.replace(/\/$/, '')])
    await tar(['-xf', dentro(join(raiz, 'libraries'), j.caminho), '-C', pasta, ...excluir])
  }
  await writeFile(marca, lista)
  return pasta
}

// ---------- Abrir o jogo ----------

export interface JogoParaAbrir {
  versaoId: string // a versão no versions da raiz (Vanilla, Fabric, Forge ou NeoForge)
  pasta: string // gameDir: a pasta da instalação
  ram: number
  resolucao: { largura: number; altura: number } | null
  // Passo 65: abrir já conectado neste servidor (endereço já validado por validarEnderecoJogo).
  entrar?: EnderecoJogo | null
}

export interface Conta {
  nome: string
  uuid: string
  token: string
}

// Prepara tudo e abre o jogo. Devolve o processo quando o jogo deu sinal de vida (ou passou 20 s
// aberto). Se fechar antes disso, o erro traz as últimas linhas da saída, já sem o token.
export async function abrirJogoDireto(
  j: JogoParaAbrir,
  conta: Conta,
  aoProgredir: AoProgredir
): Promise<{ processo: ChildProcess; saida: () => string[]; entrou: boolean }> {
  const segredos = [conta.token]
  // Passo 73: o Java fica reservado até o jogo abrir. Aberto, quem segura a troca é o processo.
  let soltarJava = (): void => {}
  try {
    const p = await prepararJogoDireto(j, conta, aoProgredir, (v) => (soltarJava = reservarJava(v)))
    aoProgredir({ etapa: t('p.jogoDireto.abrindoOJogo'), recebido: 0, total: 0 })
    await mkdir(j.pasta, { recursive: true })
    const aberto = await iniciar(p.executavel, p.argumentos, j.pasta, segredos, p.arquivoArgs)
    return { ...aberto, entrou: p.entrou }
  } catch (e) {
    throw semSegredos(e, segredos)
  } finally {
    soltarJava()
  }
}

// Nenhum erro sai daqui com o token dentro (os do Node levam a linha de comando inteira).
function semSegredos(e: unknown, segredos: string[]): ErroApp {
  if (e instanceof ErroApp)
    return new ErroApp(
      limparAutenticacao(e.message, segredos),
      limparAutenticacao(e.detalhes, segredos)
    )
  const codigo = (e as NodeJS.ErrnoException)?.code
  return new ErroApp(
    t('p.jogoDireto.naoAbriu'),
    codigo ?? limparAutenticacao(String((e as Error)?.message ?? e), segredos)
  )
}

// Baixa e confere tudo e monta a linha de comando, sem abrir nada.
export async function prepararJogoDireto(
  j: JogoParaAbrir,
  conta: Conta,
  aoProgredir: AoProgredir,
  aoEscolherJava: (versao: number) => void = () => {}
): Promise<{
  executavel: string
  argumentos: string[]
  arquivoArgs: string | null
  classpath: string[]
  principal: string
  entrou: boolean // a linha leva o servidor (false: a versão não aceita, o app copia o endereço)
}> {
  const raiz = RAIZ_JOGO()
  {
    aoProgredir({ etapa: t('p.jogoDireto.preparandoVersao'), recebido: 0, total: 0 })
    const v = await resolverVersao(raiz, j.versaoId)
    const ctx: Contexto = {
      os: 'windows',
      arch: process.arch === 'ia32' ? 'x86' : process.arch === 'arm64' ? 'arm64' : 'x86_64',
      versaoOs: release(),
      recursos: { has_custom_resolution: !!j.resolucao }
    }
    // Passo 65: só o jeito que esta versão aceita (regras do próprio JSON).
    const entrada = j.entrar ? entradaNoServidor(v, j.entrar) : null
    if (entrada) Object.assign(ctx.recursos, entrada.recursos)

    // O jar do jogo (o do pai, nos loaders) e as bibliotecas.
    const jar = v.jar ?? v.id
    if (!idSeguro(jar)) throw new ErroApp(t('p.jogoDireto.versaoEstranha'), jar)
    const jarDoJogo = join(raiz, 'versions', jar, `${jar}.jar`)
    const cliente = v.downloads?.client
    await garantirArquivo(
      jarDoJogo,
      { url: cliente?.url ?? null, sha1: cliente?.sha1 ?? null, tamanho: cliente?.size ?? null },
      t('p.jogoDireto.itemJogo', { id: jar })
    )
    const libs = bibliotecasDoJogo(v, ctx)
    const pastaLibs = join(raiz, 'libraries')
    await baixarTodos(
      libs,
      (l) => garantirArquivo(dentro(pastaLibs, l.caminho), l, l.caminho.split('/').pop()!),
      (feitos, total) => t('p.jogoDireto.baixandoBibliotecas', { feitos, total }),
      aoProgredir
    )
    const natives = await extrairNatives(
      raiz,
      j.versaoId,
      libs.filter((l) => l.nativo)
    )
    const { indice, jogoAssets } = await garantirAssets(raiz, v, j.pasta, aoProgredir)

    // Configuração de log da Mojang (nas versões 1.12 a 1.18 é a correção do Log4Shell).
    const extrasJvm = argumentosJava(j.ram).split(' ')
    const log = v.logging?.client
    if (log && idSeguro(log.file.id) && log.argument.includes('${path}')) {
      const arquivo = join(raiz, 'assets', 'log_configs', log.file.id)
      await garantirArquivo(
        arquivo,
        { url: log.file.url, sha1: log.file.sha1, tamanho: null },
        log.file.id
      )
      extrasJvm.push(log.argument.replace('${path}', arquivo))
    }

    aoProgredir({ etapa: t('p.jogoDireto.preparandoJava'), recebido: 0, total: 0 })
    const versaoJava = javaDoJogo(v)
    aoEscolherJava(versaoJava)
    const java = await garantirJava(versaoJava, aoProgredir)
    const javaw = join(dirname(java), 'javaw.exe')
    const executavel = existsSync(javaw) ? javaw : java

    const classpath = [
      ...libs.filter((l) => !l.nativo).map((l) => dentro(pastaLibs, l.caminho)),
      jarDoJogo
    ]
    const vars: Record<string, string> = {
      auth_player_name: conta.nome,
      auth_uuid: conta.uuid,
      auth_access_token: conta.token,
      auth_session: `token:${conta.token}:${conta.uuid}`,
      user_type: 'msa',
      user_properties: '{}',
      version_name: j.versaoId,
      version_type: v.type ?? 'release',
      game_directory: j.pasta,
      assets_root: join(raiz, 'assets'),
      assets_index_name: indice,
      game_assets: jogoAssets,
      natives_directory: natives,
      library_directory: pastaLibs,
      classpath_separator: ';',
      classpath: classpath.join(';'),
      launcher_name: 'HubSquare',
      launcher_version: app.getVersion(),
      ...(j.resolucao && {
        resolution_width: String(j.resolucao.largura),
        resolution_height: String(j.resolucao.altura)
      }),
      ...entrada?.vars
    }
    const montada = montarArgumentos(v, vars, ctx)
    // Nada de variável sem valor indo para o jogo (ex.: uma regra de quickPlay que não era esta).
    if (montada.jogo.some((a) => a.includes('${quickPlay')))
      throw new ErroApp(t('p.jogoDireto.versaoEstranha'), v.id)
    const linha = { ...montada, jogo: [...montada.jogo, ...(entrada?.extras ?? [])] }
    let jvm = linha.jvm
    let arquivoArgs: string | null = null
    if (
      tamanhoDaLinha([executavel, ...extrasJvm, ...jvm, linha.principal, ...linha.jogo]) >
      LIMITE_LINHA
    ) {
      // Classpath grande demais para o Windows: com Java 9+, ele vai num arquivo @ (só ele).
      const i = jvm.indexOf('-cp')
      if (versaoJava < 9 || i < 0) throw new ErroApp(t('p.jogoDireto.linhaGrande'))
      arquivoArgs = join(raiz, 'natives', `classpath-${randomUUID()}.txt`)
      await writeFile(arquivoArgs, `-cp "${jvm[i + 1].replace(/\\/g, '/')}"`)
      jvm = [...jvm.slice(0, i), `@${arquivoArgs}`, ...jvm.slice(i + 2)]
    }

    return {
      executavel,
      argumentos: [...extrasJvm, ...jvm, linha.principal, ...linha.jogo],
      arquivoArgs,
      classpath,
      principal: linha.principal,
      entrou: !!entrada
    }
  }
}

function iniciar(
  executavel: string,
  argumentos: string[],
  pasta: string,
  segredos: string[],
  arquivoArgs: string | null
): Promise<{ processo: ChildProcess; saida: () => string[] }> {
  return new Promise((resolver, falhar) => {
    const filho = spawn(executavel, argumentos, {
      cwd: pasta,
      detached: true, // o jogo continua aberto se o HubSquare fechar
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: false
    })
    const ultimas: string[] = []
    let pronto = false
    const concluir = (): void => {
      if (pronto) return
      pronto = true
      clearTimeout(espera)
      resolver({ processo: filho, saida: () => [...ultimas] })
    }
    // A saída é lida até o jogo fechar (senão o jogo trava com o buffer cheio) e só as últimas
    // linhas ficam, na memória e sem o token.
    const ler = (d: Buffer): void => {
      for (const l of d.toString('utf8').split(/\r?\n/).filter(Boolean)) {
        ultimas.push(limparAutenticacao(l, segredos).slice(0, 400))
        if (ultimas.length > 60) ultimas.shift()
        if (/Setting user|Backend library|LWJGL Version/i.test(l)) concluir()
      }
    }
    filho.stdout?.on('data', ler)
    filho.stderr?.on('data', ler)
    const espera = setTimeout(concluir, 20_000)
    filho.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(espera)
      if (!pronto) falhar(new ErroApp(t('p.jogoDireto.javaNaoAbriu'), e.code ?? ''))
    })
    filho.on('exit', (codigo) => {
      clearTimeout(espera)
      if (arquivoArgs) void rm(arquivoArgs, { force: true }).catch(() => {}) // só o classpath; sem segredo
      if (!pronto)
        falhar(
          new ErroApp(
            t('p.jogoDireto.fechouAoAbrir'),
            t('p.jogoDireto.saidaDoJogo', {
              codigo: String(codigo),
              linhas: ultimas.slice(-25).join('\n')
            })
          )
        )
    })
  })
}
