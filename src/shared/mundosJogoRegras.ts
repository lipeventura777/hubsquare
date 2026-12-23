import type { LoaderCliente, TipoId } from './tipos'

// Passo 77: os mundos do singleplayer de uma instalação (<pasta>/saves/<mundo>/level.dat). Tudo aqui
// só lê. O level.dat (e o arquivo da semente nas versões novas) chega já aberto pelo lerNbt do
// processo principal: números longos vêm como bigint e viram texto, sem passar por Number.

export type ModoDeJogo = 'sobrevivencia' | 'criativo' | 'aventura' | 'espectador' | 'hardcore'

export interface MundoLido {
  pasta: string // nome da pasta em saves/
  nome: string // LevelName, ou o nome da pasta
  lido: boolean // false: o level.dat não abriu (a lista mostra "não deu para ler")
  versao: string | null
  modo: ModoDeJogo | null
  ultimoAcesso: string | null // ISO
  semente: string | null // inteiro de 64 bits em texto
}

export interface MundoJogo extends MundoLido {
  tamanho: number // bytes da pasta
}

// Onde a semente mora fora do level.dat (26.x em diante). Visto num mundo 26.3: o primeiro.
export const ARQUIVOS_DA_SEMENTE = [
  'dimensions/minecraft/overworld/data/minecraft/world_gen_settings.dat',
  'data/minecraft/world_gen_settings.dat'
] as const

const MODOS: Record<number, ModoDeJogo> = {
  0: 'sobrevivencia',
  1: 'criativo',
  2: 'aventura',
  3: 'espectador'
}

type Compound = Record<string, unknown>
const compound = (v: unknown): Compound | null =>
  v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v) ? (v as Compound) : null
const longEmTexto = (v: unknown): string | null => (typeof v === 'bigint' ? v.toString() : null)

// Ordem: 1.16 a 1.21 (WorldGenSettings.seed), até 1.15 (RandomSeed), 26.x (world_gen_settings.dat,
// raiz › data › seed, na ordem de ARQUIVOS_DA_SEMENTE). null: não deu para saber.
export function sementeDoMundo(levelDat: unknown, geracao: unknown[]): string | null {
  const data = compound(compound(levelDat)?.Data)
  const daLevel =
    longEmTexto(compound(data?.WorldGenSettings)?.seed) ?? longEmTexto(data?.RandomSeed)
  if (daLevel) return daLevel
  for (const g of geracao) {
    const s = longEmTexto(compound(compound(g)?.data)?.seed)
    if (s) return s
  }
  return null
}

export const mundoNaoLido = (pasta: string): MundoLido => ({
  pasta,
  nome: pasta,
  lido: false,
  versao: null,
  modo: null,
  ultimoAcesso: null,
  semente: null
})

export function lerMundo(pasta: string, levelDat: unknown, geracao: unknown[]): MundoLido {
  const data = compound(compound(levelDat)?.Data)
  if (!data) return mundoNaoLido(pasta)
  const hardcore = data.hardcore === 1 || compound(data.difficulty_settings)?.hardcore === 1
  const tipo = typeof data.GameType === 'number' ? MODOS[data.GameType] : undefined
  const versao = compound(data.Version)?.Name
  const acesso = data.LastPlayed
  const quando = typeof acesso === 'bigint' && acesso > 0n ? new Date(Number(acesso)) : null
  return {
    pasta,
    nome: typeof data.LevelName === 'string' && data.LevelName.trim() ? data.LevelName : pasta,
    lido: true,
    versao: typeof versao === 'string' ? versao : null,
    modo: hardcore ? 'hardcore' : (tipo ?? null),
    ultimoAcesso: quando && Number.isFinite(quando.getTime()) ? quando.toISOString() : null,
    semente: sementeDoMundo(levelDat, geracao)
  }
}

// O nome que a tela manda volta para o processo principal: só uma pasta dentro de saves/.
export const nomeDeMundoValido = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.trim() !== '' &&
  v !== '.' &&
  v !== '..' &&
  !/[\\/:\0]/.test(v) &&
  v.length <= 255

// Os jogados por último primeiro; os sem data (e os não lidos) no fim, pelo nome.
export function ordenarMundos<T extends MundoLido>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    if (a.ultimoAcesso && b.ultimoAcesso) return b.ultimoAcesso.localeCompare(a.ultimoAcesso)
    if (a.ultimoAcesso) return -1
    if (b.ultimoAcesso) return 1
    return a.pasta.localeCompare(b.pasta)
  })
}

const dois = (n: number): string => String(n).padStart(2, '0')

// "<mundo> AAAA-MM-DD HH-MM-SS.zip", na hora local.
export function nomeDoBackup(nome: string, quando: Date): string {
  const limpo = nome.replace(/[<>:"/\\|?*\0]/g, '_').trim() || 'mundo'
  const d = `${quando.getFullYear()}-${dois(quando.getMonth() + 1)}-${dois(quando.getDate())}`
  const h = `${dois(quando.getHours())}-${dois(quando.getMinutes())}-${dois(quando.getSeconds())}`
  return `${limpo} ${d} ${h}.zip`
}

// Nome inicial do servidor: as mesmas regras de validarNome (letras, números, espaço, . _ -, até
// 32, começa por letra ou número, não termina em ponto).
export function nomeParaServidor(nomeDoMundo: string): string {
  const limpo = nomeDoMundo
    .replace(/[^\p{L}\p{N} ._-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .slice(0, 32)
    .replace(/[. ]+$/, '')
  if (!limpo) return 'Mundo'
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(limpo) ? `Mundo ${limpo}` : limpo
}

// O servidor sai com o loader da instalação. Os quatro loaders do jogo têm servidor no app.
export const tipoDaInstalacao = (loader: LoaderCliente): TipoId => loader
