import { spawn, type ChildProcess } from 'child_process'
import { existsSync } from 'fs'
import { mkdir, rm, writeFile } from 'fs/promises'
import { EventEmitter } from 'events'
import { createServer } from 'net'
import { join } from 'path'
import { createInterface } from 'readline'
import type {
  AvisoEstado,
  EstadoServidor,
  ErroTela,
  InfoServidor,
  LinhaConsole,
  MotivoTravou,
  MundoParaServidor,
  Progresso,
  TipoId,
  UsoServidor
} from '../shared/tipos'
import {
  gravarComSeguranca,
  gravarPropriedades,
  lerArquivoPropriedades,
  pvpEhRegraDoJogo,
  ramDoServidor
} from './config'
import { portaDe } from '../shared/redeRegras'
import { flagsOtimizadas } from './desempenhoRegras'
import { ErroApp } from './erros'
import { javaExigido } from './consertoRegras'
import { garantirJava, reservarJava } from './java'
import { textoEmprestado } from './passarRegras'
import { javaDaVersao } from './mojang'
import {
  ARQUIVO_INFO,
  atualizarItem,
  pastaServidores,
  registrar as registrarNoIndice,
  servidorAtual
} from './servidores'
import { ehTipo, tiposDeServidor } from './tipos'
import { exigirForgeSuportado } from './tipos/forge'
import { protegerOuvintes } from './eventosProtegidos'
import { ehQueda } from '../shared/religarRegras'
import { registrarErro } from './registroErros'
import { t } from '../shared/i18n'
// Carregados na hora: mundosJogo importa instalacoes, que importa servidor (import circular).
const mundosJogo = (): Promise<typeof import('./mundosJogo')> => import('./mundosJogo')

export { pastaServidores, servidorAtual } from './servidores'

const LIMITE_CONSOLE = 5000
// Fase E3: a porta é a do server.properties (server-port; sem ela, ou inválida, 25565). Tudo que
// depende da porta (ligar, playit, UPnP, diagnóstico, convites, celular) lê por aqui.
export async function portaDoServidor(info: InfoServidor): Promise<number> {
  return portaDe((await lerArquivoPropriedades(info.pasta)).get('server-port'))
}
// Passo 63: o app nunca mata o Java sozinho (perder mundo é pior que esperar). Passado este tempo
// depois do "stop", a tela oferece "Forçar desligamento" e a pessoa decide.
const TEMPO_PARA_OFERECER_FORCAR = 60_000

type Enviar = (canal: string, dado: unknown) => void
let enviar: Enviar = () => {}

// O index.ts diz como mandar avisos para a janela.
export function aoAvisar(funcao: Enviar): void {
  enviar = funcao
}

export function avisarTela(canal: string, dado: unknown): void {
  enviar(canal, dado)
}

// Outros módulos (jogadores, uso de CPU/RAM) escutam o servidor por aqui.
export const eventos = new EventEmitter<{
  linha: [texto: string]
  estado: [estado: EstadoServidor]
  processo: [dados: { pid: number; ramGb: number }]
  // queda (Passo 64): ninguém pediu e não foi falha ao ligar (src/shared/religarRegras.ts).
  desligou: [dados: { normal: boolean; info: InfoServidor; queda: boolean }]
  // Fechou enquanto ligava e o app não conseguiu consertar sozinho (console daquela tentativa).
  naoLigou: [dados: { info: InfoServidor; linhas: string[] }]
  uso: [uso: UsoServidor]
  // Passo 64: o Java não fechou 60 s depois do "stop" (é quando a tela oferece o Forçar).
  demorou: []
  // Passo 65: o conserto automático vai ligar de novo depois de uma falha ao ligar.
  consertando: []
  // Passo 67: o religar sozinho ligou de novo (os avisos no Discord usam).
  religou: []
}>()
protegerOuvintes(eventos, (evento, e) =>
  registrarErro('servidor.ts', `ouvinte do evento ${evento}`)(e)
)

export async function exigirServidor(): Promise<InfoServidor> {
  const info = await servidorAtual()
  if (!info) throw new ErroApp(t('p.servidor.nenhumServidorEncontradoCrieUm'))
  return info
}

export async function atualizarInfo(
  info: InfoServidor,
  mudancas: Partial<Omit<InfoServidor, 'pasta' | 'id'>>
): Promise<void> {
  const { pasta, id, ...resto } = { ...info, ...mudancas }
  await gravarComSeguranca(join(pasta, ARQUIVO_INFO), JSON.stringify(resto, null, 2))
  // O índice guarda nome, tipo e versão para a lista de servidores.
  await atualizarItem(id, { nome: resto.nome, tipo: resto.tipo, versao: resto.versao, pasta })
}

// Garante o Java certo e instala o loader na pasta. Devolve a versão do Java e a do loader.
// Usado ao criar, ao importar de .zip, ao trocar de software e pelos modpacks.
export async function instalarJarEJava(
  pasta: string,
  tipo: TipoId,
  versao: string,
  aoProgredir: (p: Progresso) => void,
  versaoLoader?: string
): Promise<{ java: number; versaoLoader?: string }> {
  const java = await javaDaVersao(versao)
  const soltar = reservarJava(java)
  try {
    // O Java vem antes: os instaladores do Forge e do NeoForge rodam com ele.
    const exe = await garantirJava(java, aoProgredir)
    const loader = await tiposDeServidor[tipo].instalar(
      versao,
      pasta,
      exe,
      aoProgredir,
      versaoLoader
    )
    return { java, versaoLoader: loader ?? undefined }
  } finally {
    soltar()
  }
}

// Só pode ser chamado depois de o usuário marcar a caixa do EULA.
export async function aceitarEula(pasta: string): Promise<void> {
  await writeFile(
    join(pasta, 'eula.txt'),
    `# Aceito pelo usuário no ServSquare em ${new Date().toISOString()} (https://aka.ms/MinecraftEULA)\neula=true\n`
  )
}

// Confere a versão pedida contra a lista do tipo.
export async function validarVersao(tipo: TipoId, versao: unknown): Promise<string> {
  // Forge antes da 1.7.10 continua recusado (docs/forge-antigo.md). Assistente, Software, .zip e .hubserver.
  if (typeof versao === 'string') exigirForgeSuportado(tipo, versao)
  if (
    typeof versao !== 'string' ||
    !(await tiposDeServidor[tipo].listarVersoes()).includes(versao)
  ) {
    throw new ErroApp(t('p.servidor.essaVersaoNaoEstaNa'))
  }
  return versao
}

export async function listarVersoes(tipo: unknown): Promise<string[]> {
  if (!ehTipo(tipo)) throw new ErroApp(t('p.servidor.tipoDeServidorDesconhecidoEscolha'))
  return tiposDeServidor[tipo].listarVersoes()
}

export function validarNome(valor: unknown): string {
  const nome = typeof valor === 'string' ? valor.trim() : ''
  // Fase V3: pontos valem (ex.: "Cobbleverse 1.7.42"), só não no fim (o Windows não aceita).
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,31}$/u.test(nome) || nome.endsWith('.')) {
    throw new ErroApp(t('p.servidor.nomeInvalidoUseAte32'))
  }
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(nome)) {
    throw new ErroApp(t('p.servidor.esseNomeEReservadoPelo'))
  }
  return nome
}

let criando = false

export async function criarServidor(
  pedido: unknown,
  aoProgredir: (p: Progresso) => void
): Promise<InfoServidor> {
  if (criando) throw new ErroApp(t('p.servidor.oServidorJaEstaSendo'))
  criando = true
  let mundoCopiado: string | null = null
  try {
    const {
      tipo,
      versao,
      nome: nomeBruto,
      aceitouEula,
      mundo,
      mods
    } = (pedido ?? {}) as Record<string, unknown>
    if (aceitouEula !== true) {
      throw new ErroApp(t('p.servidor.vocePrecisaMarcarQueAceita'))
    }
    if (!ehTipo(tipo)) throw new ErroApp(t('p.servidor.tipoDeServidorDesconhecidoEscolha'))
    const nome = validarNome(nomeBruto)
    const pasta = join(pastaServidores(), nome)
    if (existsSync(join(pasta, ARQUIVO_INFO))) {
      throw new ErroApp(t('p.servidor.jaExisteUmServidorChamado', { nome }))
    }
    const versaoOk = await validarVersao(tipo, versao)
    // Passo 77: o mundo do singleplayer é copiado antes de tudo (com o jogo fechado). Daqui em
    // diante o original não é lido de novo.
    if (mundo) {
      mundoCopiado = await (
        await mundosJogo()
      ).copiarMundoParaPreparo(mundo as MundoParaServidor, pastaServidores())
    }

    await mkdir(pasta, { recursive: true })
    const { java, versaoLoader } = await instalarJarEJava(pasta, tipo, versaoOk, aoProgredir)
    // Só chega aqui se o usuário marcou a caixa do EULA.
    await aceitarEula(pasta)
    // Whitelist ligada por padrão: só entra quem o usuário adicionar.
    await gravarPropriedades(pasta, { 'white-list': 'true', 'enforce-whitelist': 'true' })
    if (mundo) {
      await (
        await mundosJogo()
      ).copiarModsDaInstalacao((mundo as MundoParaServidor).instalacaoId, mods, pasta)
      await (await mundosJogo()).colocarMundoNoServidor(mundoCopiado!, pasta)
      mundoCopiado = null
    }
    // Servidores novos já usam a configuração otimizada do Java (tela Desempenho).
    const info = { nome, tipo, versao: versaoOk, java, versaoLoader, javaOtimizado: true }
    // Gravado por último: a pasta só conta como servidor quando tudo acima deu certo.
    await writeFile(join(pasta, ARQUIVO_INFO), JSON.stringify(info, null, 2))
    // Vira o ativo, a não ser que outro servidor esteja ligado (só o ativo pode estar ligado).
    const id = await registrarNoIndice(
      { nome, pasta, tipo, versao: versaoOk },
      estado === 'desligado'
    )
    return { ...info, id, pasta }
  } finally {
    criando = false
    // Falhou no meio: a cópia provisória do mundo sai (o original nunca mudou).
    if (mundoCopiado) await rm(mundoCopiado, { recursive: true, force: true }).catch(() => {})
  }
}

// ---------- Ligar, desligar, console ----------

let processo: ChildProcess | null = null
let terminou: Promise<void> = Promise.resolve()
let estado: EstadoServidor = 'desligado'
let demorou = false // desligando há mais de TEMPO_PARA_OFERECER_FORCAR
let relogioDesligar: NodeJS.Timeout | undefined
let forcado = false // a pessoa pediu "Forçar desligamento"
// Passo 64: quem está esperando o Java travado (sair do app ou a automação). A tela mostra o Forçar.
let travou: MotivoTravou | undefined
const historico: LinhaConsole[] = []
let proximaLinha = 0
let lote: LinhaConsole[] = []
let envioAgendado: NodeJS.Timeout | undefined

// Passo 74b: quando o servidor ficou ligado (o visor do console mostra o tempo no ar).
let ligadoDesde: number | null = null

function mudarEstado(novo: EstadoServidor, erro?: ErroTela): void {
  if (novo === 'ligado' && estado !== 'ligado') ligadoDesde = Date.now()
  if (novo !== 'ligado') ligadoDesde = null
  estado = novo
  if (novo === 'desligando') {
    // Conta do "stop" (botão, bandeja, celular ou digitado no console).
    relogioDesligar ??= setTimeout(() => {
      demorou = true
      enviar('servidor:estado', { estado, demorou, travou } satisfies AvisoEstado)
      eventos.emit('demorou')
    }, TEMPO_PARA_OFERECER_FORCAR)
  } else {
    clearTimeout(relogioDesligar)
    relogioDesligar = undefined
    demorou = false
    travou = undefined
  }
  enviar('servidor:estado', { estado, erro, demorou, travou } satisfies AvisoEstado)
  eventos.emit('estado', novo)
}

function registrar(texto: string): void {
  const linha = { n: proximaLinha++, texto }
  historico.push(linha)
  while (historico.length > LIMITE_CONSOLE) historico.shift()
  lote.push(linha)
  // Junta as linhas em pacotes de 50 ms para não travar a tela quando o servidor escreve muito.
  envioAgendado ??= setTimeout(() => {
    enviar('servidor:console', lote)
    lote = []
    envioAgendado = undefined
  }, 50)
}

// Outros módulos (ex.: backup) escrevem avisos no console do app por aqui.
export function registrarNoConsole(texto: string): void {
  registrar(texto)
}

export function servidorLigado(): boolean {
  return processo !== null
}

// Espera uma linha do console que combine com `ok` (ou falha com `erro`), até `ms`.
export function esperarLinha(ok: RegExp, erro: RegExp | null, ms: number): Promise<void> {
  return new Promise((resolver, falhar) => {
    const ouvir = (texto: string): void => {
      if (ok.test(texto)) fim(() => resolver())
      else if (erro?.test(texto)) fim(() => falhar(new Error(texto)))
    }
    const limite = setTimeout(
      () => fim(() => falhar(new Error(t('p.automacao.oServidorNaoRespondeuATempo')))),
      ms
    )
    const parou = (estado: string): void => {
      if (estado !== 'ligado')
        fim(() => falhar(new Error(t('p.automacao.oServidorDesligouNoMeio'))))
    }
    const fim = (acao: () => void): void => {
      clearTimeout(limite)
      eventos.off('linha', ouvir)
      eventos.off('estado', parou)
      acao()
    }
    eventos.on('linha', ouvir)
    eventos.on('estado', parou)
  })
}

export function lerEstado(): EstadoServidor {
  return estado
}

// Trava para tarefas que mexem nos arquivos do servidor (importar mundo, editar whitelist.json):
// enquanto rodam, o servidor não liga.
let ocupado = false
let tarefaAtual: Promise<unknown> = Promise.resolve()

export function comServidorDesligado<T>(tarefa: () => Promise<T>): Promise<T> {
  if (estado !== 'desligado') {
    return Promise.reject(new ErroApp(t('p.servidor.desligueOServidorETente')))
  }
  if (ocupado) {
    return Promise.reject(new ErroApp(t('p.servidor.espereATarefaAtualTerminar')))
  }
  // Trava na hora (sem esperar nada antes), para o backup que começa ao desligar
  // já segurar o servidor antes de alguém clicar em Ligar.
  ocupado = true
  const execucao = tarefa().finally(() => (ocupado = false))
  tarefaAtual = execucao.catch(() => {}) // a fila só não pode parar; quem esperou a tarefa recebe o erro
  return execucao
}

// Espera a tarefa em andamento (ex.: backup) terminar. Usado ao reiniciar e ao sair do app.
export function esperarTarefas(): Promise<unknown> {
  return tarefaAtual
}

// Ao sair do app, nada pode ligar o servidor de novo.
let encerrando = false

export function impedirLigar(): void {
  encerrando = true
}

function escrever(comando: string): void {
  registrar(`> ${comando}`)
  processo?.stdin?.write(`${comando}\n`)
}

// Linhas que o app pediu sozinho e não devem aparecer no console (a linha ainda é lida pelo app).
let ocultarDoConsole: (texto: string) => boolean = () => false

export function aoOcultarDoConsole(filtro: (texto: string) => boolean): void {
  ocultarDoConsole = filtro
}

// Comando que o app manda sozinho (ex.: medir o TPS): não aparece como "> comando" no console.
export function enviarSilencioso(comando: string): boolean {
  if (!processo || estado !== 'ligado') return false
  processo.stdin?.write(`${comando}\n`)
  return true
}

// Comando que o usuário pediu por um botão (ex.: "chunky start"): aparece no console.
export function enviarDoApp(comando: string): void {
  if (!processo || estado !== 'ligado') {
    throw new ErroApp(t('p.servidor.ligueOServidorEEspere'))
  }
  escrever(comando)
}

// No Paper cada mundo tem suas regras; no Vanilla a regra vale para o servidor todo.
function aplicarPvp(info: InfoServidor): void {
  if (info.pvp === undefined || !pvpEhRegraDoJogo(info.versao)) return
  escrever(`gamerule pvp ${info.pvp}`)
  if (info.tipo === 'paper') {
    for (const mundo of ['the_nether', 'the_end']) {
      escrever(`execute in minecraft:${mundo} run gamerule pvp ${info.pvp}`)
    }
  }
}

export function lerConsole(): {
  estado: EstadoServidor
  historico: LinhaConsole[]
  demorou: boolean
  travou?: MotivoTravou
  ligadoDesde: number | null
} {
  return { estado, historico, demorou, travou, ligadoDesde }
}

function portaLivre(porta: number): Promise<boolean> {
  return new Promise((resolver) => {
    const teste = createServer()
    teste.once('error', () => resolver(false))
    teste.listen(porta, () => teste.close(() => resolver(true)))
  })
}

// Rodam logo antes de abrir o Java (ex.: a tela Mods aplica as mudanças pendentes).
const antesDeLigar: ((info: InfoServidor) => Promise<void>)[] = []

export function aoLigar(tarefa: (info: InfoServidor) => Promise<void>): void {
  antesDeLigar.push(tarefa)
}

// Java que o servidor usa: o que os mods pedem (o loader calculou) ou o da versão do Minecraft.
export function javaDoServidor(info: InfoServidor): number {
  return info.javaDosMods ?? info.java
}

// Consertos quando o servidor fecha enquanto liga: recebem o console daquela tentativa e
// devolvem o que consertaram (vazio = nada). Com algo consertado, o app liga de novo uma vez.
type Conserto = (info: InfoServidor, linhas: string[]) => Promise<string[]>
const consertos: Conserto[] = []
// Quantas vezes o app já consertou e religou nesta sequência (volta a zero num ligar normal).
const MAX_RODADAS_DE_CONSERTO = 5
let rodadasDeConserto = 0

export function aoFalharAoLigar(conserto: Conserto): void {
  consertos.push(conserto)
}

async function consertarELigar(info: InfoServidor, linhas: string[]): Promise<void> {
  const feitos: string[] = []
  for (const c of consertos) {
    feitos.push(
      ...(await c(info, linhas).catch((e) => {
        registrar(
          t('p.servidor.servsquareNaoDeuParaConsertar', { v: e instanceof Error ? e.message : e })
        )
        return []
      }))
    )
  }
  if (!feitos.length) return void eventos.emit('naoLigou', { info, linhas })
  for (const f of feitos) registrar(`[ServSquare] ${f}`)
  registrar(t('p.servidor.servsquareLigandoDeNovo'))
  await esperarTarefas()
  eventos.emit('consertando')
  await ligar(true).catch((e) =>
    registrar(t('p.servidor.servsquareNaoLigouDeNovo', { v: e instanceof Error ? e.message : e }))
  )
}

// Lê a info de novo do disco (não a de quando ligou) para não desfazer o que mudou nesse meio tempo.
async function marcarQueJaLigou(): Promise<void> {
  const atual = await servidorAtual()
  if (atual && atual.ligouUmaVez === false) await atualizarInfo(atual, { ligouUmaVez: true })
}

aoFalharAoLigar(async (info, linhas) => {
  const n = javaExigido(linhas)
  if (!n || n === javaDoServidor(info)) return []
  await atualizarInfo(info, { javaDosMods: n === info.java ? undefined : n })
  return [t('p.servidor.osModsDesteServidorPrecisam', { n, n2: n })]
})

// Fase M7: o "Ligar mesmo assim" de um servidor passado a um amigo libera só o próximo ligar.
let liberadoEmprestado = false
export async function ligarMesmoEmprestado(): Promise<void> {
  liberadoEmprestado = true
  try {
    await ligar()
  } finally {
    liberadoEmprestado = false
  }
}

export async function ligar(depoisDeConsertar = false): Promise<void> {
  if (estado !== 'desligado') throw new ErroApp(t('p.servidor.oServidorJaEstaLigado'))
  if (encerrando) throw new ErroApp(t('p.servidor.oHubsquareEstaFechando'))
  // Muda o estado antes de qualquer espera, para dois cliques não abrirem dois servidores.
  mudarEstado('ligando')
  let info: InfoServidor | null
  let java: string
  let argumentosDoLoader: string[]
  // Passo 73: o Java fica reservado do preparo até o servidor fechar.
  let soltarJava = (): void => {}
  try {
    // Passo 63: a tarefa que segura o servidor (ex.: o backup de quando ele desligou) termina
    // antes de o Java abrir. O Ligar espera por ela em vez de pedir para tentar de novo. Com o
    // estado em "ligando", nenhuma tarefa nova começa nesse meio tempo.
    if (ocupado) registrar(t('p.servidor.esperandoTarefaParaLigar'))
    while (ocupado) await tarefaAtual
    if (encerrando) throw new ErroApp(t('p.servidor.oHubsquareEstaFechando'))
    info = await servidorAtual()
    if (!info) throw new ErroApp(t('p.servidor.nenhumServidorEncontradoCrieUm2'))
    // Fase M7: passado a um amigo. Só liga depois do "Ligar mesmo assim" (vale uma vez).
    if (info.emprestado && !liberadoEmprestado) {
      throw new ErroApp(
        t('p.servidor.esteServidorEstaEnquantoSeu', {
          replace: textoEmprestado(info.emprestado).replace(/^./, (c) => c.toLowerCase())
        }),
        '',
        { emprestado: true }
      )
    }
    liberadoEmprestado = false
    const porta = await portaDoServidor(info)
    if (!(await portaLivre(porta))) {
      throw new ErroApp(t('p.servidor.aPortaJaEstaEm', { porta }), '', { porta: true })
    }
    soltarJava = reservarJava(javaDoServidor(info))
    java = await garantirJava(javaDoServidor(info), (p) => enviar('download:progresso', p))
    for (const tarefa of antesDeLigar) await tarefa(info)
    argumentosDoLoader = await tiposDeServidor[info.tipo].argumentos(info.pasta)
  } catch (e) {
    soltarJava()
    mudarEstado('desligado')
    throw e
  }
  // O app começou a fechar enquanto esperava: não abre um Java que ficaria sozinho.
  if (encerrando) {
    soltarJava()
    return mudarEstado('desligado')
  }
  if (!depoisDeConsertar) rodadasDeConserto = 0
  const linhasAoLigar: string[] = [] // console desta tentativa, para os consertos

  const ram = ramDoServidor(info)
  const otimizado = info.javaOtimizado === true
  registrar(
    t('p.servidor.servsquareLigandoComGbDe', {
      nome: info.nome,
      ram,
      v: otimizado ? t('p.servidor.eAConfiguracaoOtimizadaDo') : ''
    })
  )
  const filho = spawn(
    java,
    [
      `-Xmx${ram}G`,
      ...(otimizado ? flagsOtimizadas(ram) : []),
      '-Dstdout.encoding=UTF-8',
      '-Dstderr.encoding=UTF-8',
      ...argumentosDoLoader
    ],
    { cwd: info.pasta, windowsHide: true }
  )
  processo = filho
  if (filho.pid) eventos.emit('processo', { pid: filho.pid, ramGb: ram })
  let avisarFim = (): void => {}
  terminou = new Promise((r) => (avisarFim = r))
  // Escrever no stdin de um processo que já fechou gera erro; ignorar é seguro.
  filho.stdin?.on('error', () => {})

  for (const fluxo of [filho.stdout, filho.stderr]) {
    if (!fluxo) continue
    createInterface({ input: fluxo }).on('line', (bruta) => {
      // Tira os códigos de cor do terminal (começam com o caractere ESC).
      // eslint-disable-next-line no-control-regex
      const texto = bruta.replace(/\x1b\[[0-9;]*m/g, '')
      if (!ocultarDoConsole(texto)) registrar(texto)
      eventos.emit('linha', texto)
      if (estado === 'ligando' && linhasAoLigar.length < 5000) linhasAoLigar.push(texto)
      if (estado === 'ligando' && /\bDone \(/.test(texto)) {
        mudarEstado('ligado')
        aplicarPvp(info)
        // Passo 41: depois do primeiro "Done", o app não põe mais nenhum mod de overrides de lado.
        if (info.ligouUmaVez === false) void marcarQueJaLigou()
      }
    })
  }

  const fim = (codigo: number | null, falha?: Error): void => {
    soltarJava()
    if (processo !== filho) return
    processo = null
    let erro: ErroTela | undefined
    if (forcado) {
      erro = { mensagem: t('p.servidor.desligamentoForcado'), detalhes: '' }
    } else if (falha) {
      erro = {
        mensagem: t('p.servidor.oJavaNaoIniciouTente'),
        detalhes: String(falha)
      }
    } else if (codigo !== 0 && estado !== 'desligando') {
      erro = {
        mensagem:
          estado === 'ligando'
            ? t('p.servidor.oServidorFechouSozinhoEnquanto')
            : t('p.servidor.oServidorDesligouSozinhoVeja'),
        detalhes:
          t('p.servidor.codigoDeSaida', { codigo }) +
          historico
            .slice(-30)
            .map((l) => l.texto)
            .join('\n')
      }
    }
    const falhouAoLigar = !falha && codigo !== 0 && estado === 'ligando'
    const queda = ehQueda({
      normal: !erro,
      pedido: estado === 'desligando',
      forcado,
      saindo: encerrando,
      aoLigar: !!falha || estado === 'ligando'
    })
    registrar(
      t('p.servidor.servsquareServidorDesligadoCodigo', {
        v: codigo ?? t('p.servidor.encerradoAForca')
      })
    )
    forcado = false
    mudarEstado('desligado', erro)
    eventos.emit('desligou', { normal: !erro, info, queda })
    avisarFim()
    // Cada conserto só vale se mudou algo de verdade; no máximo 5 rodadas (o erro fica na tela depois).
    if (falhouAoLigar && rodadasDeConserto < MAX_RODADAS_DE_CONSERTO && !encerrando) {
      rodadasDeConserto++
      void consertarELigar(info, linhasAoLigar)
    } else if (falhouAoLigar) eventos.emit('naoLigou', { info, linhas: linhasAoLigar })
  }
  filho.on('error', (e) => fim(null, e))
  filho.on('close', (codigo) => fim(codigo))
}

export async function desligar(): Promise<void> {
  const filho = processo
  if (!filho) return
  if (estado !== 'desligando') {
    mudarEstado('desligando')
    filho.stdin?.write('stop\n')
  }
  // Sem limite de tempo: o Java termina de salvar o mundo. Só a pessoa força (forcarDesligamento).
  await terminou
}

// "Forçar desligamento": só depois de 60 s desligando e só com a confirmação da pessoa na tela.
// Mata só o Java que o app abriu. O desligar com forçado não conta como normal: sem o backup
// automático de um mundo que pode estar pela metade.
export function forcarDesligamento(): void {
  if (!processo || estado !== 'desligando' || !demorou) {
    throw new ErroApp(t('p.servidor.naoDaParaForcarAgora'))
  }
  forcado = true
  registrar(t('p.servidor.servsquareForcandoDesligamento'))
  processo.kill()
}

// Passo 64: espera o Java fechar, mas só até o Forçar aparecer (60 s depois do "stop"). Devolve
// false se ele ainda não fechou: o Java continua salvando e a pessoa decide na tela.
export async function desligarAteDemorar(): Promise<boolean> {
  if (!processo) return true
  let soltar = (): void => {}
  const demorouAntes = new Promise<boolean>((r) => {
    const ouvir = (): void => r(false)
    soltar = () => eventos.off('demorou', ouvir)
    eventos.on('demorou', ouvir)
  })
  const fechou = desligar().then(() => true)
  // Já estava desligando há mais de 60 s (ex.: "stop" digitado no console): não espera de novo.
  if (demorou) {
    soltar()
    return false
  }
  return Promise.race([fechou, demorouAntes]).finally(soltar)
}

// Passo 64: alguém parou de esperar o Java (sair do app ou a automação). A tela mostra o Forçar
// com o motivo; o aviso some sozinho quando o servidor sai de "desligando".
export function avisarTravado(motivo: MotivoTravou): void {
  if (estado !== 'desligando' || !demorou) return
  travou = motivo
  enviar('servidor:estado', { estado, demorou, travou } satisfies AvisoEstado)
}

export async function reiniciar(): Promise<void> {
  await desligar()
  await esperarTarefas() // o backup feito ao desligar precisa terminar antes de ligar
  await ligar()
}

export function enviarComando(valor: unknown): void {
  if (!processo || estado === 'desligando') {
    throw new ErroApp(t('p.servidor.oServidorEstaDesligadoLigue'))
  }
  const comando =
    typeof valor === 'string'
      ? valor
          .replace(/[\r\n]/g, ' ')
          .trim()
          .slice(0, 1000)
      : ''
  if (!comando) return
  if (/^\/?stop$/i.test(comando)) mudarEstado('desligando')
  escrever(comando)
}
