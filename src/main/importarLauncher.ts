import { app, dialog, type BrowserWindow } from 'electron'
import { createHash } from 'crypto'
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  statfs
} from 'fs/promises'
import { tmpdir } from 'os'
import { basename, dirname, extname, join, resolve } from 'path'
import { DatabaseSync } from 'node:sqlite'
import { ErroApp } from './erros'
import { Cancelado, limitarProgresso } from './filaDownloads'
import { marcasImportadas, pastaJogo, receberImportada, versaoConhecida } from './instalacoes'
import { jogoAbertoNa } from './jogo'
import { comCancelar } from './modpacks'
import { dentroDe } from './mundo'
import { registrarErro } from './registroErros'
import type { AoProgredir } from './rede'
import {
  ficaDeFora,
  lerIni,
  lerInstanciaCurseForge,
  lerInstanciaMmc,
  lerLinhaModrinth,
  textoDoMotivo,
  type InstanciaLida,
  type LauncherAchado,
  type LauncherDeFora,
  type LinhaModrinth,
  type ListaDeFora,
  type ResultadoDaImportacao
} from '../shared/importarLauncherRegras'
import { t } from '../shared/i18n'

// Passo 78: importar instalações do Prism, MultiMC, CurseForge App e Modrinth App. Sempre cópia: a
// pasta do outro launcher só é lida. Contas e tokens dos outros launchers nunca são lidos, e
// argumentos ou caminhos do Java não vêm. A tela recebe ids; os caminhos ficam aqui.

const MAXIMO_CONFIG = 32 * 1024 * 1024 // o minecraftinstance.json de um pack grande tem alguns MB
const MAXIMO_BANCO = 1024 * 1024 * 1024
const MAXIMO_CAPA = 5 * 1024 * 1024
const COPIAS_JUNTAS = 8

interface Achada extends InstanciaLida {
  id: string
  jogo: string // a pasta do jogo dentro da instância
  capa: string | null
}

let achadas = new Map<string, Achada>()

const idDe = (pasta: string): string =>
  createHash('sha256').update(resolve(pasta).toLowerCase()).digest('hex').slice(0, 32)

// Segue link: a pasta do launcher pode morar em outro disco. As das instâncias são conferidas depois.
const ehPasta = async (caminho: string): Promise<boolean> =>
  (await stat(caminho).catch(() => null))?.isDirectory() === true

async function lerConfig(arquivo: string): Promise<string | null> {
  const s = await lstat(arquivo).catch(() => null)
  if (!s?.isFile() || s.size > MAXIMO_CONFIG) return null
  return readFile(arquivo, 'utf8').catch(() => null)
}

// Com os links: uma instância que é um link aparece na lista, com o motivo.
async function subpastas(pasta: string): Promise<string[]> {
  const itens = await readdir(pasta, { withFileTypes: true }).catch(() => [])
  return itens.filter((i) => i.isDirectory() || i.isSymbolicLink()).map((i) => join(pasta, i.name))
}

// Só uma imagem comum, dentro da pasta do launcher.
async function capaSegura(raiz: string, caminho: string): Promise<string | null> {
  if (!dentroDe(raiz, caminho) || !/\.(png|jpe?g|webp)$/i.test(caminho)) return null
  const s = await lstat(caminho).catch(() => null)
  return s?.isFile() && s.size <= MAXIMO_CAPA ? caminho : null
}

async function achada(
  lida: InstanciaLida,
  instancia: string,
  jogo: string,
  capa: string | null
): Promise<Achada> {
  const s = await lstat(jogo).catch(() => null)
  const link = s?.isSymbolicLink() || (await lstat(instancia).catch(() => null))?.isSymbolicLink()
  const motivo = lida.motivo ?? (link ? 'link' : s?.isDirectory() ? null : 'semPasta')
  return { ...lida, motivo, id: idDe(instancia), jogo, capa }
}

// ---------- Prism e MultiMC ----------

async function instanciaMmc(pasta: string, icones: string | null): Promise<Achada | null> {
  if (!(await lstat(join(pasta, 'instance.cfg')).catch(() => null))) return null
  // Existe mas não abre (ou é grande demais): aparece na lista como estragada.
  const cfg = await lerConfig(join(pasta, 'instance.cfg'))
  const pack = (await lerConfig(join(pasta, 'mmc-pack.json'))) ?? ''
  // Se as duas existem, vale minecraft/ (a mesma regra do Prism).
  const novo = join(pasta, 'minecraft')
  const existe = await lstat(novo).catch(() => null)
  const chave = lerIni(cfg ?? '').iconKey
  let capa: string | null = null
  if (icones && chave) {
    const nomes = await readdir(icones).catch(() => [] as string[])
    for (const n of nomes.filter((n) => basename(n, extname(n)) === chave))
      capa ??= await capaSegura(icones, join(icones, n))
  }
  return achada(
    lerInstanciaMmc(cfg ?? '', cfg === null ? '' : pack, basename(pasta)),
    pasta,
    existe ? novo : join(pasta, '.minecraft'),
    capa
  )
}

async function launcherMmc(raiz: string, cfg: string): Promise<Achada[]> {
  const dir = lerIni((await lerConfig(join(raiz, cfg))) ?? '').InstanceDir || 'instances'
  const lista: Achada[] = []
  for (const p of await subpastas(resolve(raiz, dir))) {
    const i = await instanciaMmc(p, join(raiz, 'icons'))
    if (i) lista.push(i)
  }
  return lista
}

// ---------- CurseForge App ----------

async function instanciaCurseForge(pasta: string): Promise<Achada | null> {
  const s = await lstat(join(pasta, 'minecraftinstance.json')).catch(() => null)
  if (!s) return null
  const texto = (await lerConfig(join(pasta, 'minecraftinstance.json'))) ?? ''
  return achada(lerInstanciaCurseForge(texto, basename(pasta)), pasta, pasta, null)
}

async function launcherCurseForge(instancias: string): Promise<Achada[]> {
  const lista: Achada[] = []
  for (const p of await subpastas(instancias)) {
    const i = await instanciaCurseForge(p)
    if (i) lista.push(i)
  }
  return lista
}

// ---------- Modrinth App ----------

const NOVO = `SELECT i.path AS path, i.name AS name, i.icon_path AS icone, s.game_version AS versao,
  s.loader AS loader, s.loader_version AS versaoLoader, l.modrinth_project_id AS projeto,
  l.modrinth_version_id AS versaoPack
  FROM instances i LEFT JOIN instance_content_sets s ON s.id = i.applied_content_set_id
  LEFT JOIN instance_links l ON l.instance_id = i.id`
const ANTIGO = `SELECT path, name, icon_path AS icone, game_version AS versao, mod_loader AS loader,
  mod_loader_version AS versaoLoader, linked_project_id AS projeto, linked_version_id AS versaoPack
  FROM profiles`

// O SQLite cria arquivos ao lado do banco mesmo só lendo: abre uma cópia e apaga no fim. Só as
// colunas acima são consultadas (o banco também guarda a conta da pessoa).
async function launcherModrinth(
  raiz: string,
  soEsta?: string
): Promise<Achada[] | 'esquema' | 'banco'> {
  const copia = await mkdtemp(join(tmpdir(), 'hubsquare-importar-'))
  try {
    let linhas: (LinhaModrinth & { icone: unknown })[]
    let base = raiz
    let banco: DatabaseSync | null = null
    try {
      if ((await stat(join(raiz, 'app.db'))).size > MAXIMO_BANCO) return 'banco'
      await copyFile(join(raiz, 'app.db'), join(copia, 'app.db'))
      const wal = await lstat(join(raiz, 'app.db-wal')).catch(() => null)
      if (wal?.isFile() && wal.size > MAXIMO_BANCO) return 'banco'
      if (wal?.isFile()) await copyFile(join(raiz, 'app.db-wal'), join(copia, 'app.db-wal'))
      banco = new DatabaseSync(join(copia, 'app.db'))
      const tabelas = new Set(
        banco
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all()
          .map((x) => x.name)
      )
      const consulta = tabelas.has('instances') ? NOVO : tabelas.has('profiles') ? ANTIGO : null
      if (!consulta) return 'esquema'
      try {
        linhas = banco.prepare(consulta).all() as unknown as typeof linhas
        const custom = banco.prepare('SELECT custom_dir FROM settings').get()?.custom_dir
        if (typeof custom === 'string' && custom) base = resolve(custom)
      } catch {
        return 'esquema' // as tabelas existem, mas com outras colunas
      }
    } catch (e) {
      registrarErro('importarLauncher.ts', 'ler o banco do Modrinth App')(e)
      return 'banco'
    } finally {
      banco?.close()
    }
    const perfis = join(base, 'profiles')
    const lista: Achada[] = []
    for (const l of linhas) {
      if (typeof l.path !== 'string' || !l.path) continue
      const pasta = resolve(perfis, l.path)
      if (pasta === resolve(perfis) || !dentroDe(perfis, pasta)) continue
      if (soEsta && idDe(pasta) !== idDe(soEsta)) continue
      // Um link no meio do caminho também não pode levar para fora de profiles.
      const [real, dentro] = await Promise.all([
        realpath(pasta).catch(() => null),
        realpath(perfis).catch(() => perfis)
      ])
      const lida = lerLinhaModrinth(l)
      if (real && !dentroDe(dentro, real)) lida.motivo ??= 'link'
      const icone = typeof l.icone === 'string' && l.icone ? resolve(base, l.icone) : null
      lista.push(
        await achada(
          lida,
          pasta,
          pasta,
          icone && ((await capaSegura(base, icone)) ?? (await capaSegura(raiz, icone)))
        )
      )
    }
    return lista
  } finally {
    await rm(copia, { recursive: true, force: true }).catch(
      registrarErro('importarLauncher.ts', 'apagar a cópia do banco do Modrinth App')
    )
  }
}

// ---------- Lista ----------

type Bruto = { launcher: LauncherDeFora; pasta: string; lido: Achada[] | 'esquema' | 'banco' }

// O que há numa pasta: a do launcher, a das instâncias ou a de uma instância só.
async function reconhecer(pasta: string): Promise<Bruto | null> {
  const tem = async (...partes: string[]): Promise<boolean> =>
    (await lstat(join(pasta, ...partes)).catch(() => null))?.isFile() === true
  const mmc = async (launcher: 'prism' | 'multimc', cfg: string, raiz = pasta): Promise<Bruto> => ({
    launcher,
    pasta,
    lido: await launcherMmc(raiz, cfg)
  })
  if (await tem('prismlauncher.cfg')) return mmc('prism', 'prismlauncher.cfg')
  if (await tem('UserData', 'prismlauncher.cfg'))
    return mmc('prism', 'prismlauncher.cfg', join(pasta, 'UserData'))
  if (await tem('multimc.cfg')) return mmc('multimc', 'multimc.cfg')
  if (await tem('app.db'))
    return { launcher: 'modrinth', pasta, lido: await launcherModrinth(pasta) }

  // Uma instância só. A pasta de cima do launcher diz qual é (e tem os ícones).
  const deCima = dirname(dirname(pasta))
  if (await tem('instance.cfg')) {
    const multimc = (await lstat(join(deCima, 'multimc.cfg')).catch(() => null))?.isFile()
    const i = await instanciaMmc(pasta, join(deCima, 'icons'))
    return { launcher: multimc ? 'multimc' : 'prism', pasta, lido: i ? [i] : [] }
  }
  if (await tem('minecraftinstance.json')) {
    const i = await instanciaCurseForge(pasta)
    return { launcher: 'curseforge', pasta, lido: i ? [i] : [] }
  }
  if (
    basename(dirname(pasta)).toLowerCase() === 'profiles' &&
    (await lstat(join(deCima, 'app.db')).catch(() => null))?.isFile()
  )
    return { launcher: 'modrinth', pasta, lido: await launcherModrinth(deCima, pasta) }

  // Uma pasta de instâncias.
  for (const p of [pasta, join(pasta, 'Instances'), join(pasta, 'minecraft', 'Instances')]) {
    const cf = await launcherCurseForge(p)
    if (cf.length) return { launcher: 'curseforge', pasta: p, lido: cf }
  }
  const soltas = await launcherMmcDaPasta(pasta)
  return soltas.length ? { launcher: 'prism', pasta, lido: soltas } : null
}

async function launcherMmcDaPasta(pasta: string): Promise<Achada[]> {
  const lista: Achada[] = []
  for (const p of await subpastas(pasta)) {
    const i = await instanciaMmc(p, join(dirname(pasta), 'icons'))
    if (i) lista.push(i)
  }
  return lista
}

const padroes = (): { launcher: LauncherDeFora; pasta: string }[] => [
  { launcher: 'prism', pasta: join(app.getPath('appData'), 'PrismLauncher') },
  { launcher: 'modrinth', pasta: join(app.getPath('appData'), 'ModrinthApp') },
  {
    launcher: 'curseforge',
    pasta: join(app.getPath('home'), 'curseforge', 'minecraft', 'Instances')
  },
  {
    launcher: 'curseforge',
    pasta: join(app.getPath('documents'), 'curseforge', 'minecraft', 'Instances')
  }
]

interface Item {
  relativo: string // com "/"
  tamanho: number
  pasta: boolean
}

// Tudo que vai na cópia. Links e junções não são seguidos nem copiados: a cópia nunca aponta para o
// original.
async function varrer(raiz: string): Promise<{ itens: Item[]; links: string[]; tamanho: number }> {
  const itens: Item[] = []
  const links: string[] = []
  let tamanho = 0
  const entrar = async (dentro: string): Promise<void> => {
    for (const e of await readdir(join(raiz, dentro), { withFileTypes: true })) {
      const relativo = dentro ? `${dentro}/${e.name}` : e.name
      if (ficaDeFora(relativo)) continue
      // O readdir pode chamar de link uma pasta do OneDrive; o lstat só chama os links de verdade.
      const tipo = e.isSymbolicLink() ? await lstat(join(raiz, relativo)) : e
      if (tipo.isSymbolicLink()) links.push(relativo)
      else if (tipo.isDirectory()) {
        itens.push({ relativo, tamanho: 0, pasta: true })
        await entrar(relativo)
      } else if (tipo.isFile()) {
        const s = await lstat(join(raiz, relativo))
        itens.push({ relativo, tamanho: s.size, pasta: false })
        tamanho += s.size
      }
    }
  }
  await entrar('')
  return { itens, links, tamanho }
}

const contarMods = (itens: Item[]): number =>
  itens.filter((i) => !i.pasta && /^mods\/[^/]+\.jar$/i.test(i.relativo)).length

async function espacoLivre(): Promise<number> {
  const pasta = await pastaJogo()
  await mkdir(pasta, { recursive: true })
  const d = await statfs(pasta)
  return d.bavail * d.bsize
}

export async function listarDeFora(
  escolher: boolean,
  janela: BrowserWindow | null
): Promise<ListaDeFora | null> {
  const procuradas = padroes()
  const brutos: Bruto[] = []
  if (escolher) {
    const opcoes = {
      title: t('importarDeFora.escolhaAPasta'),
      properties: ['openDirectory' as const]
    }
    const r = janela
      ? await dialog.showOpenDialog(janela, opcoes)
      : await dialog.showOpenDialog(opcoes)
    if (r.canceled || !r.filePaths[0]) return null
    const b = await reconhecer(resolve(r.filePaths[0]))
    if (!b?.lido.length) throw new ErroApp(t('importarDeFora.pastaSemInstancias'))
    brutos.push(b)
  } else {
    for (const { launcher, pasta } of procuradas) {
      if (!(await ehPasta(pasta))) continue
      if (launcher === 'curseforge') {
        brutos.push({ launcher, pasta, lido: await launcherCurseForge(pasta) })
      } else {
        const b = await reconhecer(pasta)
        if (b) brutos.push(b)
      }
    }
  }

  const marcas = await marcasImportadas()
  // Uma consulta por loader e versão, não uma por instância.
  const consultas = new Map<string, Promise<boolean>>()
  const conhecida = (i: Achada): Promise<boolean> => {
    const chave = `${i.loader} ${i.versao}`
    const r = consultas.get(chave) ?? versaoConhecida(i.versao, i.loader)
    consultas.set(chave, r)
    return r
  }
  const novas = new Map<string, Achada>()
  const achados: LauncherAchado[] = []
  for (const { launcher, pasta, lido } of brutos) {
    const erro = typeof lido === 'string' ? lido : null
    const instancias = await Promise.all(
      (typeof lido === 'string' ? [] : lido).map(async (i) => {
        if (!i.motivo && !(await conhecida(i))) i.motivo = 'versaoDesconhecida'
        const v = i.motivo ? null : await varrer(i.jogo).catch(() => null)
        if (!i.motivo && !v) i.motivo = 'semPasta'
        novas.set(i.id, i)
        return {
          id: i.id,
          nome: i.nome,
          versao: i.versao,
          loader: i.loader,
          mods: v ? contarMods(v.itens) : 0,
          tamanho: v?.tamanho ?? 0,
          jaImportada: marcas.has(i.id),
          motivo: i.motivo
        }
      })
    )
    // As que dão para importar primeiro.
    instancias.sort((a, b) => +!!a.motivo - +!!b.motivo || a.nome.localeCompare(b.nome))
    if (erro || instancias.length) achados.push({ launcher, pasta, erro, instancias })
  }
  achadas = escolher ? new Map([...achadas, ...novas]) : novas // a pasta escolhida soma à lista
  return { achados, procuradas, livre: await espacoLivre() }
}

// ---------- Cópia ----------

// O jogo aberto: pelos Java abertos ou por um mundo travado (o Minecraft tranca o session.lock e a
// leitura falha). Só lê.
async function emUso(i: Achada): Promise<boolean> {
  if (await jogoAbertoNa('', i.jogo)) return true
  for (const mundo of await subpastas(join(i.jogo, 'saves'))) {
    const preso = await readFile(join(mundo, 'session.lock')).then(
      () => false,
      (e: NodeJS.ErrnoException) => e.code === 'EBUSY' || e.code === 'EPERM'
    )
    if (preso) return true
  }
  return false
}

async function copiarItens(
  origem: string,
  destino: string,
  itens: Item[],
  sinal: AbortSignal,
  aoCopiar: (bytes: number) => void
): Promise<void> {
  // As pastas vêm antes do que têm dentro.
  for (const i of itens) if (i.pasta) await mkdir(join(destino, i.relativo))
  const fila = itens.filter((i) => !i.pasta)
  let proximo = 0
  let falhou = false
  const trabalhar = async (): Promise<void> => {
    while (proximo < fila.length && !falhou) {
      if (sinal.aborted) throw new Cancelado()
      const { relativo, tamanho } = fila[proximo++]
      const alvo = join(destino, relativo)
      try {
        await copyFile(join(origem, relativo), alvo)
        // O Windows copia também o "somente leitura" (o Modrinth App marca os arquivos assim).
        if (!((await lstat(alvo)).mode & 0o200)) await chmod(alvo, 0o666)
      } catch (e) {
        falhou = true
        throw e
      }
      aoCopiar(tamanho)
    }
  }
  // Espera todas pararem: quem chama apaga a pasta quando uma falha.
  const fins = await Promise.allSettled(Array.from({ length: COPIAS_JUNTAS }, trabalhar))
  const erro = fins.find((f) => f.status === 'rejected')
  if (erro) throw erro.reason
}

let importando = false

export async function importarDeFora(
  ids: unknown,
  aoProgredir: AoProgredir
): Promise<ResultadoDaImportacao> {
  if (!Array.isArray(ids) || !ids.length || ids.length > 500)
    throw new ErroApp(t('importarDeFora.listaMudou'))
  const escolhidas = [...new Set(ids)].map((id) => achadas.get(id as string))
  if (escolhidas.some((i) => !i || i.motivo)) throw new ErroApp(t('importarDeFora.listaMudou'))
  if (importando) throw new ErroApp(t('importarDeFora.jaImportando'))
  importando = true
  const r: ResultadoDaImportacao = { importadas: [], falhas: [], cancelada: false }
  const avisar = limitarProgresso(aoProgredir)
  try {
    await comCancelar(async (sinal) => {
      try {
        const planos: { i: Achada; v: Awaited<ReturnType<typeof varrer>> }[] = []
        for (const i of escolhidas as Achada[]) {
          if (sinal.aborted) throw new Cancelado()
          const v = await varrer(i.jogo).catch(() => null)
          if (v) planos.push({ i, v })
          else r.falhas.push({ nome: i.nome, motivo: textoDoMotivo('semPasta') })
        }
        const total = planos.reduce((s, p) => s + p.v.tamanho, 0)
        if (total > (await espacoLivre())) throw new ErroApp(t('importarDeFora.semEspaco'))
        let recebido = 0
        for (const { i, v } of planos) {
          if (sinal.aborted) throw new Cancelado()
          const inicio = recebido
          try {
            if (await emUso(i)) throw new ErroApp(t('importarDeFora.jogoAberto'))
            const etapa = t('importarDeFora.copiando', { nome: i.nome })
            avisar({ etapa, recebido, total })
            const nova = await receberImportada(
              {
                nome: i.nome,
                versao: i.versao,
                loader: i.loader,
                versaoLoader: i.versaoLoader,
                origem: i.origem,
                marca: i.id
              },
              contarMods(v.itens),
              (destino) =>
                copiarItens(i.jogo, destino, v.itens, sinal, (bytes) => {
                  recebido += bytes
                  avisar({ etapa, recebido, total })
                }),
              i.capa,
              sinal
            )
            r.importadas.push({ ...nova, links: v.links })
          } catch (e) {
            if (e instanceof Cancelado) throw e
            if (!(e instanceof ErroApp))
              registrarErro('importarLauncher.ts', 'copiar uma instância de outro launcher')(e)
            r.falhas.push({
              nome: i.nome,
              motivo: e instanceof ErroApp ? e.message : t('importarDeFora.naoCopiou')
            })
          }
          recebido = inicio + v.tamanho
        }
      } catch (e) {
        if (!(e instanceof Cancelado)) throw e
        r.cancelada = true // as que já terminaram ficam
      }
    })
    return r
  } finally {
    importando = false
  }
}
