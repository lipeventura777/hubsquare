import { app, safeStorage } from 'electron'
import { mkdir, readdir, readFile, rm } from 'fs/promises'
import { join } from 'path'
import { corpoDiscord, linkDiscordValido, type EventoDiscord } from '../shared/discordRegras'
import type { EstadoDiscord, InfoServidor } from '../shared/tipos'
import { t } from '../shared/i18n'
import { gravarComSeguranca } from './config'
import { enderecosDeJogo } from './convites'
import { ErroApp } from './erros'
import { urlDeVerdade, userAgent } from './rede'
import { registrarErro } from './registroErros'
import { eventos, servidorAtual } from './servidor'

// Passo 67 (B4/B5): avisos no Discord. O link do webhook é um segredo, guardado como a conta:
// cifrado com o safeStorage, fora do hubsquare.json (então nunca vai no .hubserver) e nunca em
// log, relatório ou mensagem de erro. Sem safeStorage, vale só até fechar o app.
// Só sai do PC o que a pessoa ligou, uma mensagem por evento, sem nova tentativa.

interface Guardado {
  ligado: boolean
  link: string | null
  eventos: EstadoDiscord['eventos']
  incluirEndereco: boolean
}

const VAZIO: Guardado = {
  ligado: false,
  link: null,
  eventos: { ligou: true, desligou: true, caiu: true, religou: true },
  incluirEndereco: false
}

const TEMPO_LIMITE = 8_000
const memoria = new Map<string, Guardado>()
const falhas = new Map<string, string | null>()

const podeCifrar = (): boolean => safeStorage.isEncryptionAvailable()
// O id vira nome de arquivo: só letras, números e hífen.
const idSeguro = (id: string): boolean => /^[\w-]{1,80}$/.test(id)
const arquivo = (id: string): string => join(app.getPath('userData'), 'discord', `${id}.bin`)

function validar(v: unknown): Guardado {
  const g = (v ?? {}) as Partial<Guardado>
  const e = (g.eventos ?? {}) as Partial<Guardado['eventos']>
  return {
    ligado: g.ligado === true,
    link: linkDiscordValido(g.link) ? g.link.trim() : null,
    eventos: {
      ligou: e.ligou !== false,
      desligou: e.desligou !== false,
      caiu: e.caiu !== false,
      religou: e.religou !== false
    },
    incluirEndereco: g.incluirEndereco === true
  }
}

async function ler(id: string): Promise<Guardado> {
  const lido = memoria.get(id)
  if (lido) return lido
  let g = VAZIO
  if (podeCifrar() && idSeguro(id)) {
    try {
      const cifrado = Buffer.from(await readFile(arquivo(id), 'utf8'), 'base64')
      g = validar(JSON.parse(safeStorage.decryptString(cifrado)))
    } catch {
      // sem arquivo, ou de outro usuário do Windows: começa desligado
    }
  }
  memoria.set(id, g)
  return g
}

async function gravar(id: string, g: Guardado): Promise<void> {
  memoria.set(id, g)
  if (!podeCifrar() || !idSeguro(id)) return
  if (!g.link && !g.ligado) {
    await rm(arquivo(id), { force: true })
    return
  }
  await mkdir(join(app.getPath('userData'), 'discord'), { recursive: true })
  await gravarComSeguranca(
    arquivo(id),
    safeStorage.encryptString(JSON.stringify(g)).toString('base64')
  )
}

function estado(id: string, g: Guardado): EstadoDiscord {
  return {
    ligado: g.ligado,
    temLink: !!g.link,
    eventos: g.eventos,
    incluirEndereco: g.incluirEndereco,
    falha: falhas.get(id) ?? null,
    podeCifrar: podeCifrar()
  }
}

export async function lerDiscord(info: InfoServidor): Promise<EstadoDiscord> {
  return estado(info.id, await ler(info.id))
}

export async function salvarDiscord(info: InfoServidor, valor: unknown): Promise<EstadoDiscord> {
  const v = (valor ?? {}) as Record<string, unknown>
  const atual = await ler(info.id)
  let link = atual.link
  if (typeof v.link === 'string') {
    if (v.link.trim() === '') link = null
    else if (linkDiscordValido(v.link)) link = v.link.trim()
    else throw new ErroApp(t('discord.linkInvalido'))
  }
  const g = validar({ ...v, link })
  if (g.ligado && !g.link) throw new ErroApp(t('discord.semLink'))
  await gravar(info.id, g)
  if (link !== atual.link) falhas.delete(info.id)
  return estado(info.id, g)
}

// O servidor saiu do app: o link dele sai junto, do disco e da memória.
export async function esquecerDiscord(id: string): Promise<void> {
  memoria.delete(id)
  falhas.delete(id)
  if (idSeguro(id)) await rm(arquivo(id), { force: true })
}

// O relatório de erro troca estes textos onde aparecerem: o link e o token de cada webhook.
export async function segredosDoDiscord(): Promise<string[]> {
  const pasta = join(app.getPath('userData'), 'discord')
  const ids = (await readdir(pasta).catch(() => [] as string[]))
    .filter((n) => n.endsWith('.bin'))
    .map((n) => n.slice(0, -4))
  const links = new Set<string>()
  for (const id of new Set([...ids, ...memoria.keys()])) {
    const link = (await ler(id)).link
    if (link) links.add(link).add(link.replace(/\/+$/, '').split('/').pop() ?? '')
  }
  return [...links].filter((x) => x.length >= 6)
}

// Manda uma mensagem. Devolve null se deu certo, ou o motivo (sem o link) se falhou.
async function enviar(link: string, corpo: object): Promise<string | null> {
  try {
    const r = await fetch(urlDeVerdade(link), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': userAgent() },
      body: JSON.stringify(corpo),
      redirect: 'error',
      signal: AbortSignal.timeout(TEMPO_LIMITE)
    })
    if (r.ok) return null
    if (r.status === 401 || r.status === 404) return t('discord.falha.naoExiste')
    if (r.status === 429) return t('discord.falha.muitos')
    return t('discord.falha.status', { status: r.status })
  } catch (e) {
    return e instanceof Error && e.name === 'TimeoutError'
      ? t('discord.falha.tempo')
      : t('discord.falha.semConexao')
  }
}

// Botão Testar: o link digitado (ainda não salvo) ou o guardado.
export async function testarDiscord(info: InfoServidor, valor: unknown): Promise<EstadoDiscord> {
  const g = await ler(info.id)
  const link = typeof valor === 'string' && valor.trim() ? valor.trim() : g.link
  if (!link) throw new ErroApp(t('discord.semLink'))
  if (!linkDiscordValido(link)) throw new ErroApp(t('discord.linkInvalido'))
  const falha = await enviar(link, {
    content: t('discord.msg.teste', { nome: info.nome.replace(/[\r\n]+/g, ' ').slice(0, 100) }),
    allowed_mentions: { parse: [] }
  })
  if (falha) throw new ErroApp(falha)
  if (link === g.link) falhas.delete(info.id)
  return estado(info.id, g)
}

async function avisar(evento: EventoDiscord, info: InfoServidor | null): Promise<void> {
  if (!info) return
  const g = await ler(info.id)
  if (!g.ligado || !g.link || !g.eventos[evento]) return
  const endereco =
    g.incluirEndereco && (evento === 'ligou' || evento === 'religou')
      ? ((await enderecosDeJogo(info).catch(() => []))[0] ?? null)
      : null
  falhas.set(info.id, await enviar(g.link, corpoDiscord(evento, info.nome, endereco)))
}

// Em segundo plano: nada aqui segura o Ligar.
const erro = registrarErro('discord.ts', 'mandar o aviso no Discord')
let estavaLigado = false
let religouAgora = false
eventos.on('religou', () => (religouAgora = true))
eventos.on('estado', (novo) => {
  if (novo !== 'ligado') return
  estavaLigado = true
  // O religar avisa no mesmo instante: espera a volta terminar para saber qual dos dois foi.
  setTimeout(() => {
    const evento = religouAgora ? 'religou' : 'ligou'
    religouAgora = false
    servidorAtual()
      .then((info) => avisar(evento, info))
      .catch(erro)
  }, 0)
})
eventos.on('desligou', ({ info, queda }) => {
  // Fechou sem nunca ter ficado ligado (falha ao ligar): nada a avisar.
  if (!estavaLigado) return
  estavaLigado = false
  avisar(queda ? 'caiu' : 'desligou', info).catch(erro)
})
