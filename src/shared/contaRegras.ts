// Conta Microsoft. Login da Microsoft, token XSTS do Xbox, login_with_xbox da Mojang, posse do
// jogo e perfil (nome, UUID e skin). Mostra a conta e, com a posse conferida, deixa o JOGAR abrir
// o jogo direto (passo 51). Sem Electron e sem rede: quem chama passa a função que faz o pedido HTTP, e
// os testes passam uma simulada (tests/contaRegras.test.ts).
//
// Fontes (conferidas de novo em 02/12/2026): minecraft.wiki/w/Microsoft_authentication (não
// oficial) e o Prism Launcher (launcher/minecraft/auth/steps/*.cpp e Parsers.cpp).

// App registrado no Azure: contas pessoais, cliente público, sem segredo.
export const ID_APP_AZURE = 'c57469dc-65c8-49d2-97cd-a1a42b644a4d'
// O escopo do Xbox só funciona com o tenant consumers (wiki; o Prism também usa /consumers).
export const AUTORIDADE_MICROSOFT = 'https://login.microsoftonline.com/consumers'
export const ESCOPOS_XBOX = ['XboxLive.signin', 'offline_access']

export const URL_XBOX_USUARIO = 'https://user.auth.xboxlive.com/user/authenticate'
export const URL_XSTS = 'https://xsts.auth.xboxlive.com/xsts/authorize'
export const URL_LOGIN_MINECRAFT =
  'https://api.minecraftservices.com/authentication/login_with_xbox'
// O Prism usa esta rota (a wiki mostra a /entitlements/mcstore, com os mesmos itens).
export const URL_LICENCAS = 'https://api.minecraftservices.com/entitlements/license'
export const URL_PERFIL = 'https://api.minecraftservices.com/minecraft/profile'
export const URL_COMPRAR = 'https://www.minecraft.net/en-us/store/minecraft-java-edition'

export type EstadoConta = 'semConta' | 'conectado'

export type MotivoConta =
  | 'semXbox'
  | 'regiao'
  | 'idade'
  | 'menor'
  | 'pais'
  | 'banida'
  | 'xstsOutro'
  | 'respostaEstranha'
  | 'minecraftFalhou'
  | 'aguardando' // a Mojang respondeu 403 no login (app fora da lista de permitidos)
  | 'semJogo' // a conta não tem o Minecraft: Java Edition
  | 'semPerfil' // tem o jogo, mas ainda não escolheu o nome no Minecraft

export class ErroConta extends Error {
  readonly motivo: MotivoConta
  readonly link: string | null
  readonly detalhe: string
  constructor(motivo: MotivoConta, link: string | null, detalhe: string) {
    super(`${motivo}: ${detalhe}`)
    this.motivo = motivo
    this.link = link
    this.detalhe = detalhe
  }
}

// Erros do XSTS (campo XErr, com status 401). Códigos da wiki e do Prism; os links são os do
// Prism, menos o de região (o Prism não tem) e o da família.
const ERROS_XSTS: Record<string, { motivo: MotivoConta; link: string | null }> = {
  '2148916233': {
    motivo: 'semXbox',
    link: 'https://www.minecraft.net/en-us/store/minecraft-java-edition'
  },
  '2148916235': { motivo: 'regiao', link: 'https://www.xbox.com/regions' },
  // A wiki diz que os dois são a verificação de idade da Coreia do Sul; o Prism diz que o 237 é o
  // limite de tempo de jogo. Nos dois casos quem resolve é a própria conta Microsoft.
  '2148916236': { motivo: 'idade', link: 'https://login.live.com/login.srf' },
  '2148916237': { motivo: 'idade', link: 'https://login.live.com/login.srf' },
  '2148916238': {
    motivo: 'menor',
    link: 'https://help.minecraft.net/hc/en-us/articles/4408968616077'
  },
  '2148916229': { motivo: 'pais', link: 'https://account.microsoft.com/family/' },
  '2148916227': { motivo: 'banida', link: null }
}

export function erroDoXsts(xerr: unknown): { motivo: MotivoConta; link: string | null } {
  return ERROS_XSTS[String(xerr)] ?? { motivo: 'xstsOutro', link: null }
}

// O pedido HTTP que quem chama sabe fazer: POST com corpo JSON ou, com corpo undefined, GET com o
// token do Minecraft no Authorization.
export type Requisitar = (
  url: string,
  corpo: unknown,
  bearer?: string
) => Promise<{ status: number; corpo: unknown }>

export interface TokensXbox {
  uhs: string // user hash, o mesmo no token do Xbox e no XSTS
  xsts: string
  expira: string // NotAfter do XSTS (ISO)
}

interface RespostaXbox {
  Token?: unknown
  NotAfter?: unknown
  DisplayClaims?: { xui?: { uhs?: unknown }[] }
  XErr?: unknown
}

function lerToken(corpo: unknown, etapa: string): { token: string; uhs: string; expira: string } {
  const r = (corpo ?? {}) as RespostaXbox
  const uhs = r.DisplayClaims?.xui?.[0]?.uhs
  if (typeof r.Token !== 'string' || !r.Token || typeof uhs !== 'string' || !uhs)
    throw new ErroConta('respostaEstranha', null, `${etapa}: resposta sem Token ou uhs`)
  return { token: r.Token, uhs, expira: typeof r.NotAfter === 'string' ? r.NotAfter : '' }
}

// Microsoft → Xbox Live → XSTS (RelyingParty da Mojang).
export async function trocarPorXsts(
  tokenMicrosoft: string,
  requisitar: Requisitar
): Promise<TokensXbox> {
  const usuario = await requisitar(URL_XBOX_USUARIO, {
    Properties: {
      AuthMethod: 'RPS',
      SiteName: 'user.auth.xboxlive.com',
      RpsTicket: `d=${tokenMicrosoft}` // o "d=" é obrigatório com token do app próprio (wiki)
    },
    RelyingParty: 'http://auth.xboxlive.com',
    TokenType: 'JWT'
  })
  if (usuario.status !== 200)
    throw new ErroConta('respostaEstranha', null, `Xbox Live respondeu ${usuario.status}`)
  const xbl = lerToken(usuario.corpo, 'Xbox Live')

  const autorizacao = await requisitar(URL_XSTS, {
    Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.token] },
    RelyingParty: 'rp://api.minecraftservices.com/',
    TokenType: 'JWT'
  })
  if (autorizacao.status === 401) {
    const xerr = (autorizacao.corpo as RespostaXbox | null)?.XErr
    const { motivo, link } = erroDoXsts(xerr)
    throw new ErroConta(motivo, link, `XSTS XErr ${String(xerr)}`)
  }
  if (autorizacao.status !== 200)
    throw new ErroConta('respostaEstranha', null, `XSTS respondeu ${autorizacao.status}`)
  const xsts = lerToken(autorizacao.corpo, 'XSTS')
  // O Prism recusa quando o hash muda entre as duas etapas.
  if (xsts.uhs !== xbl.uhs)
    throw new ErroConta('respostaEstranha', null, 'o uhs do XSTS é diferente do Xbox Live')
  return { uhs: xsts.uhs, xsts: xsts.token, expira: xsts.expira }
}

export interface TokenMinecraft {
  token: string
  expira: string // ISO
}

export interface PerfilMinecraft {
  nome: string
  uuid: string // sem hífens, como a Mojang devolve
  skin: string | null // https://textures.minecraft.net/... da skin ativa
  modelo: 'normal' | 'fino' // SLIM da Mojang é o braço fino; o resto, normal
}

// login_with_xbox. 403 = o app saiu da lista de permitidos da Mojang (a mensagem de espera fica
// para esse caso).
export async function loginMinecraft(
  x: TokensXbox,
  requisitar: Requisitar,
  agora: number
): Promise<TokenMinecraft> {
  const r = await requisitar(URL_LOGIN_MINECRAFT, { identityToken: `XBL3.0 x=${x.uhs};${x.xsts}` })
  if (r.status === 403) throw new ErroConta('aguardando', null, 'login_with_xbox respondeu 403')
  const c = (r.corpo ?? {}) as { access_token?: unknown; expires_in?: unknown }
  if (r.status !== 200 || typeof c.access_token !== 'string' || !c.access_token)
    throw new ErroConta('minecraftFalhou', null, `login_with_xbox respondeu ${r.status}`)
  const segundos = typeof c.expires_in === 'number' && c.expires_in > 0 ? c.expires_in : 86_400
  return { token: c.access_token, expira: new Date(agora + segundos * 1000).toISOString() }
}

// Como o Prism (Parsers.cpp): product_minecraft = comprou; game_minecraft = pode jogar (o Game
// Pass também dá este). Qualquer um basta. A assinatura dos itens não é conferida: o resultado
// só decide o que a tela mostra, e o jogo abre pelo launcher oficial, que confere de verdade.
export function temOJogo(corpo: unknown): boolean {
  const itens = (corpo as { items?: unknown } | null)?.items
  return (
    Array.isArray(itens) &&
    itens.some((i) => {
      const nome = (i as { name?: unknown } | null)?.name
      return nome === 'product_minecraft' || nome === 'game_minecraft'
    })
  )
}

// Para o erros.log quando a posse não aparece: só os nomes dos itens (nunca a assinatura de cada
// um), validados e no máximo 20, e as chaves de cima da resposta.
export function nomesDosItens(corpo: unknown): string {
  const c = (corpo ?? {}) as { items?: unknown }
  const chaves = Object.keys(c)
    .filter((k) => /^\w{1,40}$/.test(k))
    .slice(0, 10)
  if (!Array.isArray(c.items))
    return `sem lista de itens; chaves: ${chaves.join(', ') || 'nenhuma'}`
  const nomes = c.items
    .map((i) => (i as { name?: unknown } | null)?.name)
    .filter((n): n is string => typeof n === 'string' && /^[\w.-]{1,60}$/.test(n))
    .slice(0, 20)
  return nomes.length ? `itens: ${nomes.join(', ')}` : 'lista de itens vazia'
}

// Só a skin ativa e só do servidor de texturas da Mojang (sempre em https).
export function lerPerfil(corpo: unknown): PerfilMinecraft {
  const p = (corpo ?? {}) as { id?: unknown; name?: unknown; skins?: unknown }
  if (typeof p.id !== 'string' || !/^[0-9a-f]{32}$/i.test(p.id))
    throw new ErroConta('minecraftFalhou', null, 'perfil sem id')
  if (typeof p.name !== 'string' || !/^\w{1,16}$/.test(p.name))
    throw new ErroConta('minecraftFalhou', null, 'perfil sem nome')
  const ativa = (Array.isArray(p.skins) ? p.skins : []).find(
    (s) => (s as { state?: unknown } | null)?.state === 'ACTIVE'
  ) as { url?: unknown; variant?: unknown } | undefined
  let skin: string | null = null
  if (typeof ativa?.url === 'string' && URL.canParse(ativa.url)) {
    const u = new URL(ativa.url)
    if (u.hostname === 'textures.minecraft.net') {
      u.protocol = 'https:'
      skin = u.href
    }
  }
  return {
    nome: p.name,
    uuid: p.id.toLowerCase(),
    skin,
    modelo: ativa?.variant === 'SLIM' ? 'fino' : 'normal'
  }
}

// Depois do XSTS: token do Minecraft, posse do jogo e perfil. idPedido: um UUID novo por pedido
// (o requestId que o Prism manda).
export async function concluirMinecraft(
  x: TokensXbox,
  requisitar: Requisitar,
  agora: number,
  idPedido: string
): Promise<{ minecraft: TokenMinecraft; perfil: PerfilMinecraft }> {
  const minecraft = await loginMinecraft(x, requisitar, agora)
  const licencas = await requisitar(
    `${URL_LICENCAS}?requestId=${encodeURIComponent(idPedido)}`,
    undefined,
    minecraft.token
  )
  if (licencas.status !== 200)
    throw new ErroConta('minecraftFalhou', null, `entitlements respondeu ${licencas.status}`)
  if (!temOJogo(licencas.corpo))
    throw new ErroConta(
      'semJogo',
      URL_COMPRAR,
      `sem product_minecraft nem game_minecraft (${nomesDosItens(licencas.corpo)})`
    )
  const perfil = await requisitar(URL_PERFIL, undefined, minecraft.token)
  // 404 com o jogo: a conta ainda não escolheu o nome (Game Pass que nunca abriu o launcher).
  if (perfil.status === 404) throw new ErroConta('semPerfil', null, 'perfil respondeu 404')
  if (perfil.status !== 200)
    throw new ErroConta('minecraftFalhou', null, `perfil respondeu ${perfil.status}`)
  return { minecraft, perfil: lerPerfil(perfil.corpo) }
}

// Renova um minuto antes de vencer (ou quando não se sabe quando vence). Para abrir o jogo a folga
// é maior: o servidor confere o token quando o jogador entra, no meio da sessão.
export const MARGEM_PARA_JOGAR = 4 * 60 * 60 * 1000
export const precisaRenovar = (expira: string, agora: number, margem = 60_000): boolean =>
  !(Date.parse(expira) > agora + margem)
