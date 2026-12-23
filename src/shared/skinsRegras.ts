// Passo 75 (área Visual › Skins), sem DOM e sem Node: testado em tests/skinsRegras.test.ts.
// Uma biblioteca só no app (skins/ na pasta de dados, com o índice skins.json) e cada conta lembra
// o id da skin que está usando. Nada aqui fala com a rede: só confere o que chega e o que sai.

export type ModeloSkin = 'normal' | 'fino'
export type OrigemSkin = 'arquivo' | 'jogador'

export interface Skin {
  id: string
  nome: string
  arquivo: string // sempre "<id>.png", dentro da pasta skins/
  modelo: ModeloSkin
  origem: OrigemSkin
  data: string // ISO de quando entrou na biblioteca
}

export interface IndiceSkins {
  skins: Skin[]
  emUso: Record<string, string> // UUID da conta → id da skin que ela está usando
  // Passo 75b: o endereço que a Mojang deu à skin do emUso ao aplicar (só enquanto houver emUso).
  urls?: Record<string, string>
}

// Uma skin de verdade tem poucos KB. O limite segura arquivo estranho antes de ler ou enviar.
export const LIMITE_SKIN = 64 * 1024
export const NOME_MAXIMO = 32

// Endereços da Mojang que a área Visual usa (sempre https).
export const URL_SKINS = 'https://api.minecraftservices.com/minecraft/profile/skins'
export const URL_SKIN_ATIVA = 'https://api.minecraftservices.com/minecraft/profile/skins/active'
export const URL_CAPA_ATIVA = 'https://api.minecraftservices.com/minecraft/profile/capes/active'
export const urlDoJogador = (nome: string): string =>
  `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(nome)}`
export const urlDaSessao = (uuid: string): string =>
  `https://sessionserver.mojang.com/session/minecraft/profile/${encodeURIComponent(uuid)}`

const ID = /^[a-z0-9-]{1,64}$/i
export const idValido = (id: unknown): id is string => typeof id === 'string' && ID.test(id)

// ---------- Imagem ----------

const ASSINATURA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

// PNG de verdade (assinatura e o IHDR como primeiro bloco), até LIMITE_SKIN, 64×64 ou 64×32.
export function conferirImagem(
  b: Uint8Array
): { ok: true; altura: 64 | 32 } | { ok: false; motivo: 'naoPng' | 'grande' | 'medida' } {
  const ihdr = [0x49, 0x48, 0x44, 0x52]
  if (
    b.length < 24 ||
    ASSINATURA.some((x, i) => b[i] !== x) ||
    ihdr.some((x, i) => b[12 + i] !== x)
  )
    return { ok: false, motivo: 'naoPng' }
  if (b.length > LIMITE_SKIN) return { ok: false, motivo: 'grande' }
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const largura = v.getUint32(16)
  const altura = v.getUint32(20)
  if (largura !== 64 || (altura !== 64 && altura !== 32)) return { ok: false, motivo: 'medida' }
  return { ok: true, altura }
}

// ---------- Nome ----------

const igual = (a: string, b: string): boolean => a.toLocaleLowerCase() === b.toLocaleLowerCase()

export function nomeDaSkin(
  nome: string,
  lista: Skin[],
  exceto?: string // id da skin que está sendo renomeada
): { ok: true; nome: string } | { ok: false; motivo: 'vazio' | 'longo' | 'repetido' } {
  const limpo = nome.trim()
  if (!limpo) return { ok: false, motivo: 'vazio' }
  if (limpo.length > NOME_MAXIMO) return { ok: false, motivo: 'longo' }
  if (lista.some((s) => s.id !== exceto && igual(s.nome, limpo)))
    return { ok: false, motivo: 'repetido' }
  return { ok: true, nome: limpo }
}

// "Bia", e se já tem, "Bia (2)", "Bia (3)"... (a skin copiada de um jogador ganha o nome dele).
export function nomeLivre(base: string, lista: Skin[]): string {
  const livre = (n: string): boolean => !lista.some((s) => igual(s.nome, n))
  if (livre(base)) return base
  let i = 2
  while (!livre(`${base} (${i})`)) i++
  return `${base} (${i})`
}

// ---------- Índice ----------

export function apagarDoIndice(
  indice: IndiceSkins,
  id: string
): { indice: IndiceSkins; estavaEmUso: boolean } {
  const emUso = Object.fromEntries(Object.entries(indice.emUso).filter(([, s]) => s !== id))
  const urls = Object.entries(indice.urls ?? {}).filter(([conta]) => conta in emUso)
  return {
    indice: {
      skins: indice.skins.filter((s) => s.id !== id),
      emUso,
      ...(urls.length && { urls: Object.fromEntries(urls) })
    },
    estavaEmUso: Object.keys(emUso).length !== Object.keys(indice.emUso).length
  }
}

// Lê o índice do disco sem confiar nele: cada entrada estranha fica de fora e "estragado" avisa
// quem grava para guardar uma cópia do arquivo antes (nada é apagado). O arquivo de cada skin é
// sempre "<id>.png", nunca o caminho que veio no índice.
export function lerIndiceSkins(texto: string | null): { indice: IndiceSkins; estragado: boolean } {
  const vazio = (): IndiceSkins => ({ skins: [], emUso: {} })
  if (texto === null) return { indice: vazio(), estragado: false }
  let dado: unknown
  try {
    dado = JSON.parse(texto)
  } catch {
    return { indice: vazio(), estragado: true }
  }
  const d = dado as { skins?: unknown; emUso?: unknown } | null
  if (!d || typeof d !== 'object' || Array.isArray(d) || !Array.isArray(d.skins))
    return { indice: vazio(), estragado: true }
  let estragado = false
  const skins: Skin[] = []
  for (const item of d.skins) {
    const s = (item ?? {}) as Partial<Record<keyof Skin, unknown>>
    if (
      typeof item !== 'object' ||
      !idValido(s.id) ||
      typeof s.nome !== 'string' ||
      !s.nome.trim() ||
      skins.some((x) => x.id === s.id)
    ) {
      estragado = true
      continue
    }
    const modelo = s.modelo === 'fino' ? 'fino' : 'normal'
    const origem = s.origem === 'jogador' ? 'jogador' : 'arquivo'
    const data = typeof s.data === 'string' ? s.data : ''
    if (
      modelo !== s.modelo ||
      origem !== s.origem ||
      data !== s.data ||
      s.arquivo !== `${s.id}.png`
    )
      estragado = true
    skins.push({ id: s.id, nome: s.nome, arquivo: `${s.id}.png`, modelo, origem, data })
  }
  const emUso: Record<string, string> = {}
  const objeto = !!d.emUso && typeof d.emUso === 'object' && !Array.isArray(d.emUso)
  // Presente mas não é um objeto (texto, número, lista): conta como estragado.
  if (d.emUso !== undefined && !objeto) estragado = true
  const usos = objeto ? Object.entries(d.emUso as object) : []
  for (const [conta, id] of usos) {
    if (typeof id === 'string' && skins.some((s) => s.id === id)) emUso[conta] = id
    else estragado = true
  }
  const dados = (d as { urls?: unknown }).urls
  const urls = Object.entries(dados && typeof dados === 'object' ? dados : {}).filter(
    (u): u is [string, string] => u[0] in emUso && typeof u[1] === 'string'
  )
  return {
    indice: { skins, emUso, ...(urls.length && { urls: Object.fromEntries(urls) }) },
    estragado
  }
}

// ---------- Mojang ----------

// Nome de jogador do Minecraft: 3 a 16 letras, números ou _. Só assim ele entra numa URL.
export const nomeDeJogadorValido = (nome: unknown): nome is string =>
  typeof nome === 'string' && /^[A-Za-z0-9_]{3,16}$/.test(nome)

// Só o servidor de texturas da Mojang, sempre em https.
function daMojang(url: unknown): string | null {
  if (typeof url !== 'string') return null
  try {
    const u = new URL(url)
    if (u.hostname !== 'textures.minecraft.net') return null
    u.protocol = 'https:'
    return u.href
  } catch {
    return null
  }
}

// O perfil público (sessionserver): a propriedade "textures" vem em base64.
export function lerTexturasDoJogador(corpo: unknown): { url: string; modelo: ModeloSkin } | null {
  const props = (corpo as { properties?: unknown } | null)?.properties
  const valor = Array.isArray(props)
    ? (props as { name?: unknown; value?: unknown }[]).find((p) => p?.name === 'textures')?.value
    : undefined
  if (typeof valor !== 'string') return null
  try {
    const t = JSON.parse(atob(valor)) as {
      textures?: { SKIN?: { url?: unknown; metadata?: { model?: unknown } } }
    }
    const url = daMojang(t.textures?.SKIN?.url)
    if (!url) return null
    return { url, modelo: t.textures?.SKIN?.metadata?.model === 'slim' ? 'fino' : 'normal' }
  } catch {
    return null
  }
}

export interface CapaDaConta {
  id: string
  nome: string
  url: string
  ativa: boolean
}

// O perfil da conta (api.minecraftservices.com): a skin ativa com o modelo e as capas.
export function lerPerfilVisual(corpo: unknown): {
  skin: { url: string; modelo: ModeloSkin } | null
  capas: CapaDaConta[]
} {
  const p = (corpo ?? {}) as { skins?: unknown; capes?: unknown }
  const lista = (x: unknown): Record<string, unknown>[] =>
    Array.isArray(x) ? x.filter((i) => i && typeof i === 'object') : []
  const ativa = lista(p.skins).find((s) => s.state === 'ACTIVE')
  const urlDaSkin = daMojang(ativa?.url)
  const capas: CapaDaConta[] = []
  for (const c of lista(p.capes)) {
    const url = daMojang(c.url)
    if (!url || typeof c.id !== 'string') continue
    capas.push({
      id: c.id,
      nome: typeof c.alias === 'string' ? c.alias : c.id,
      url,
      ativa: c.state === 'ACTIVE'
    })
  }
  return {
    skin: urlDaSkin
      ? { url: urlDaSkin, modelo: ativa?.variant === 'SLIM' ? 'fino' : 'normal' }
      : null,
    capas
  }
}

// 429 da Mojang: o Retry-After em segundos, quando vem. Data ou texto estranho: sem tempo.
export function segundosDoLimite(retryAfter: string | null): number | null {
  if (retryAfter === null || !/^\s*\d+\s*$/.test(retryAfter)) return null
  return Number(retryAfter)
}

// ---------- Frente em 2D (sem WebGL) ----------

export interface ParteDaFrente {
  parte: 'cabeca' | 'corpo' | 'bracoDireito' | 'bracoEsquerdo' | 'pernaDireita' | 'pernaEsquerda'
  camada: 1 | 2
  de: [number, number, number, number] // x, y, largura, altura na skin
  para: [number, number] // x, y no desenho de 16 × 32
  espelhar: boolean // 64×32: o lado esquerdo é o direito virado
}

// A frente do boneco, parte por parte. O braço do modelo fino tem 3 px de largura.
export function partesDaFrente(modelo: ModeloSkin, altura: 64 | 32): ParteDaFrente[] {
  const b = modelo === 'fino' ? 3 : 4
  const nova = altura === 64
  const p = (
    parte: ParteDaFrente['parte'],
    camada: 1 | 2,
    de: ParteDaFrente['de'],
    para: ParteDaFrente['para'],
    espelhar = false
  ): ParteDaFrente => ({ parte, camada, de, para, espelhar })
  const partes: ParteDaFrente[] = [
    p('cabeca', 1, [8, 8, 8, 8], [4, 0]),
    p('corpo', 1, [20, 20, 8, 12], [4, 8]),
    p('bracoDireito', 1, [44, 20, b, 12], [4 - b, 8]),
    nova
      ? p('bracoEsquerdo', 1, [36, 52, b, 12], [12, 8])
      : p('bracoEsquerdo', 1, [44, 20, b, 12], [12, 8], true),
    p('pernaDireita', 1, [4, 20, 4, 12], [4, 20]),
    nova
      ? p('pernaEsquerda', 1, [20, 52, 4, 12], [8, 20])
      : p('pernaEsquerda', 1, [4, 20, 4, 12], [8, 20], true),
    p('cabeca', 2, [40, 8, 8, 8], [4, 0])
  ]
  if (nova)
    partes.push(
      p('corpo', 2, [20, 36, 8, 12], [4, 8]),
      p('bracoDireito', 2, [44, 36, b, 12], [4 - b, 8]),
      p('bracoEsquerdo', 2, [52, 52, b, 12], [12, 8]),
      p('pernaDireita', 2, [4, 36, 4, 12], [4, 20]),
      p('pernaEsquerda', 2, [4, 52, 4, 12], [8, 20])
    )
  return partes
}

// Skin de arquivo: o braço fino tem 3 px, então a quarta coluna da frente do braço direito
// (x = 55, linhas 20 a 31) fica toda transparente. 64×32 é sempre do modelo normal.
export function pareceFino(alfa: (x: number, y: number) => number, altura: 64 | 32): boolean {
  if (altura !== 64) return false
  for (let y = 20; y < 32; y++) if (alfa(55, y) !== 0) return false
  return true
}

// Prévia 3D: a respiração curta só roda sem "Reduzir animações" e com a animação do fundo
// completa (o "leve" e o "desligada" fazem as vezes do PC fraco). Fora disso, nada anda sozinho.
export function animarPrevia(o: { reduzir: boolean; animacao: string }): boolean {
  return !o.reduzir && o.animacao === 'completa'
}

// Setas giram a prévia de 15 em 15 graus; Home volta de frente. Outra tecla: null.
export function giroDaTecla(angulo: number, tecla: string): number | null {
  if (tecla === 'Home') return 0
  const passo = tecla === 'ArrowRight' ? 15 : tecla === 'ArrowLeft' ? -15 : 0
  return passo ? (((angulo + passo) % 360) + 360) % 360 : null
}

// ---------- A skin da conta (passo 75b) ----------

// O cartão "Skin da conta" na grade. Não bate com nenhum id da biblioteca (são UUIDs).
export const CARTAO_DA_CONTA = 'conta'

// Fica a escolha da pessoa enquanto o cartão existir. Senão: o da conta (quando a skin dela não é
// da biblioteca), a que está em uso ou a primeira.
export function cartaoEscolhido(o: {
  preferido: string | null
  ids: string[]
  temDaConta: boolean
  emUso: string | null
}): string | null {
  const existe = (id: string | null): id is string =>
    id !== null && (id === CARTAO_DA_CONTA ? o.temDaConta : o.ids.includes(id))
  if (existe(o.preferido)) return o.preferido
  if (o.temDaConta) return CARTAO_DA_CONTA
  return existe(o.emUso) ? o.emUso : (o.ids[0] ?? null)
}

// Qual skin da biblioteca é a da conta. A aplicada por aqui é reconhecida pelo endereço que a
// Mojang deu; a trocada por fora, pelos pixels (resumo). Entre iguais, vence a que estava em uso.
export function skinDaBiblioteca(o: {
  emUso: string | null
  urlAplicada: string | undefined
  urlAtual: string
  resumo: string | null // null: a imagem não foi lida
  resumos: Map<string, string> // id na biblioteca → resumo dos pixels
}): string | null {
  if (o.emUso && o.urlAplicada === o.urlAtual && o.resumos.has(o.emUso)) return o.emUso
  if (o.resumo === null) return null
  if (o.emUso && o.resumos.get(o.emUso) === o.resumo) return o.emUso
  return [...o.resumos].find(([, h]) => h === o.resumo)?.[0] ?? null
}
