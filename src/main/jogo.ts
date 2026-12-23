import { execFile, type ChildProcess } from 'child_process'
import { connect } from 'net'
import { promisify } from 'util'
import type { EstadoJogo, InfoServidor } from '../shared/tipos'
import { lerRespostaDeStatus, pedidoDeStatus, separarEndereco, type StatusLido } from './jogoRegras'
import { falaDeVideo } from '../shared/pcFracoRegras'
import { lerTravamento, listarTravamentos } from './logs'

// Tela Jogar (Fase P4): o status de um servidor (o mesmo "ping" da lista de Multijogador) e a
// sessão do jogo. Aberto pelo launcher oficial, o app observa se o Java da pasta da instalação
// está rodando; aberto direto pelo HubSquare (passo 51), acompanha o próprio processo.

const rodar = promisify(execFile)

// ---------- Status do servidor ----------

export function pingar(endereco: string, ms = 4000): Promise<StatusLido | null> {
  const alvo = separarEndereco(endereco)
  if (!alvo) return Promise.resolve(null)
  // shortcut: sem registro SRV do DNS (endereços sem porta usam a 25565); resolver o SRV se
  // algum servidor de amigo precisar.
  return new Promise((resolver) => {
    let dados = Buffer.alloc(0)
    const s = connect(alvo.porta, alvo.host, () => s.write(pedidoDeStatus(alvo.host, alvo.porta)))
    const fim = (r: StatusLido | null): void => {
      s.destroy()
      resolver(r)
    }
    s.setTimeout(ms, () => fim(null))
    s.on('error', () => fim(null))
    s.on('data', (d: Buffer) => {
      dados = Buffer.concat([dados, d])
      if (dados.length > 1_000_000) return fim(null)
      try {
        const r = lerRespostaDeStatus(dados)
        if (r) fim(r)
      } catch {
        // resposta que não é de um servidor de Minecraft: conta como sem resposta
        fim(null)
      }
    })
  })
}

// ---------- Sessão do jogo ----------

const estados = new Map<string, EstadoJogo>()
let avisar: (id: string, estado: EstadoJogo | null) => void = () => {}

export function aoMudarJogo(f: (id: string, estado: EstadoJogo | null) => void): void {
  avisar = f
}

export function estadosDoJogo(): Record<string, EstadoJogo> {
  return Object.fromEntries(estados)
}

function mudar(id: string, e: EstadoJogo | null): void {
  if (e) estados.set(id, e)
  else estados.delete(id)
  avisar(id, e)
}

// Linhas de comando dos Java abertos (o jogo roda em javaw.exe, com --gameDir da instalação).
async function javasAbertos(): Promise<string[]> {
  try {
    const { stdout } = await rodar(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='javaw.exe' OR Name='java.exe'\" | ForEach-Object { $_.CommandLine }"
      ],
      { windowsHide: true, timeout: 15000, maxBuffer: 8 * 1024 * 1024 }
    )
    return stdout.split(/\r?\n/).filter(Boolean)
  } catch {
    // o PowerShell não respondeu: não dá para saber se o jogo está aberto, tenta no próximo passo
    return []
  }
}

// O jogo desta pasta está entre os Java abertos (o --gameDir da instalação na linha de comando).
const abertoNa = (pasta: string, linhas: string[]): boolean => {
  const marca = `--gamedir ${pasta}`.toLowerCase()
  return linhas.some((l) => {
    const x = l.toLowerCase().replace(/"/g, '')
    return x.includes(marca) || x.includes(marca.replace(/\\/g, '/'))
  })
}

// Passo 77: o jogo desta instalação está aberto agora? Pela sessão que o app acompanha ou pelos
// Java abertos (o jogo pode ter sido aberto pelo launcher oficial sem o app saber).
export async function jogoAbertoNa(id: string, pasta: string): Promise<boolean> {
  const fase = estados.get(id)?.fase
  if (fase === 'jogando' || fase === 'abrindo') return true
  return abertoNa(pasta, await javasAbertos())
}

const vigiando = new Set<string>()
const ESPERA_MAXIMA = 15 * 60_000 // o jogador tem 15 min para clicar em JOGAR no launcher

// Depois de abrir o launcher: espera o jogo desta instalação abrir e fechar.
export function vigiarJogo(id: string, pasta: string): void {
  if (vigiando.has(id)) return
  vigiando.add(id)
  const abriu = (linhas: string[]): boolean => abertoNa(pasta, linhas)
  const inicioEspera = Date.now()
  mudar(id, { fase: 'abrindo', desde: new Date().toISOString() })
  let jogandoDesde: number | null = null

  const passo = async (): Promise<void> => {
    const aberto = abriu(await javasAbertos())
    if (jogandoDesde === null) {
      if (aberto) {
        jogandoDesde = Date.now()
        mudar(id, { fase: 'jogando', desde: new Date(jogandoDesde).toISOString() })
      } else if (Date.now() - inicioEspera > ESPERA_MAXIMA) {
        vigiando.delete(id)
        return mudar(id, null) // não abriu: volta para "Jogar"
      }
    } else if (!aberto) {
      vigiando.delete(id)
      return fechou(id, pasta, jogandoDesde)
    }
    setTimeout(() => void passo(), 4000)
  }
  setTimeout(() => void passo(), 4000)
}

// Travou se apareceu um relatório de travamento depois que o jogo abriu.
async function fechou(id: string, pasta: string, desde: number): Promise<void> {
  const relatorios = await listarTravamentos({ pasta } as InfoServidor).catch(() => [])
  const novo = relatorios.find((r) => Date.parse(r.data) >= desde - 5000)
  const texto = novo
    ? await lerTravamento({ pasta } as InfoServidor, novo.nome).then(
        (r) => r.texto,
        () => ''
      )
    : ''
  mudar(id, {
    fase: 'fechou',
    duracaoMs: Date.now() - desde,
    travou: !!novo,
    quando: new Date().toISOString(),
    video: falaDeVideo(texto)
  })
}

// JOGAR direto: o jogo já abriu; "Jogando" até o processo fechar.
export function acompanharJogo(id: string, pasta: string, processo: ChildProcess): void {
  const desde = Date.now()
  vigiando.add(id)
  mudar(id, { fase: 'jogando', desde: new Date(desde).toISOString() })
  processo.once('exit', () => {
    vigiando.delete(id)
    void fechou(id, pasta, desde)
  })
}

// A tela fechou o card de "sessão encerrada".
export function dispensarSessao(id: unknown): void {
  if (typeof id === 'string' && estados.get(id)?.fase === 'fechou') mudar(id, null)
}
