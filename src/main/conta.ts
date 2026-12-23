import { randomUUID } from 'crypto'
import { app, safeStorage, shell } from 'electron'
import { mkdir, readFile, rm } from 'fs/promises'
import { join } from 'path'
import {
  InteractionRequiredAuthError,
  PublicClientApplication,
  type ICachePlugin,
  type INetworkModule,
  type NetworkRequestOptions,
  type NetworkResponse
} from '@azure/msal-node'
import {
  AUTORIDADE_MICROSOFT,
  ESCOPOS_XBOX,
  ErroConta,
  ID_APP_AZURE,
  MARGEM_PARA_JOGAR,
  URL_LICENCAS,
  concluirMinecraft,
  nomesDosItens,
  temOJogo,
  precisaRenovar,
  trocarPorXsts,
  type EstadoConta,
  type MotivoConta,
  type Requisitar,
  type TokenMinecraft,
  type TokensXbox
} from '../shared/contaRegras'
import type { ContaTela } from '../shared/tipos'
import { idiomaAtual, t } from '../shared/i18n'
import { paginaDoLogin } from '../shared/paginaLoginRegras'
import { gravarComSeguranca } from './config'
import { ErroApp, detalhar } from './erros'
import { rostoDaSkin } from './jogadores'
import { urlDeVerdade, userAgent } from './rede'
import { registrarErro } from './registroErros'

// Conta Microsoft. Login pelo navegador do sistema (MSAL, redirecionamento para localhost com
// PKCE), troca pelo token do Xbox Live e pelo XSTS, login na Mojang, posse do jogo e perfil. Mostra
// a conta e, desde o passo 51, deixa o JOGAR abrir o jogo direto (contaParaJogar). Os segredos (cache do MSAL, tokens)
// e a cabeça da skin ficam só neste PC, cifrados com o safeStorage do Electron, e Sair apaga
// tudo. Sem safeStorage, nada vai para o disco. Nenhum token vai para log.

interface Guardado {
  estado: EstadoConta
  tokens: TokensXbox | null
  minecraft: TokenMinecraft | null
  // cabeca: data URL 8×8. skin e modelo (passo 75b): a skin ativa na última leitura do perfil
  // (undefined: guardado por uma versão antiga, ainda não se sabe).
  perfil: {
    nome: string
    uuid: string
    cabeca: string | null
    skin?: string | null
    modelo?: 'normal' | 'fino'
  } | null
  msal: string // cache do MSAL serializado (tem o refresh token)
}

const VAZIO: Guardado = {
  estado: 'semConta',
  tokens: null,
  minecraft: null,
  perfil: null,
  msal: ''
}
const pasta = (): string => join(app.getPath('userData'), 'conta')
const arquivo = (): string => join(pasta(), 'conta.bin')

let memoria: Guardado | null = null

const podeCifrar = (): boolean => safeStorage.isEncryptionAvailable()

async function ler(): Promise<Guardado> {
  if (memoria) return memoria
  memoria = { ...VAZIO }
  if (!podeCifrar()) return memoria
  try {
    const cifrado = Buffer.from(await readFile(arquivo(), 'utf8'), 'base64')
    const lido = { ...VAZIO, ...(JSON.parse(safeStorage.decryptString(cifrado)) as Guardado) }
    // Arquivo da prévia (estado "xbox" ou "aguardando", sem token do Minecraft) ou de um login que
    // não terminou: começa sem conta e apaga o arquivo, que ainda tem o refresh token.
    if (lido.estado === 'conectado' && lido.minecraft && lido.perfil) memoria = lido
    else await rm(pasta(), { recursive: true, force: true })
  } catch {
    // sem arquivo (ninguém entrou) ou ilegível (outro usuário do Windows): começa sem conta
  }
  return memoria
}

async function gravar(g: Guardado): Promise<void> {
  memoria = g
  // Sem safeStorage o login vale só até fechar o app.
  if (!podeCifrar()) return
  const cifrado = safeStorage.encryptString(JSON.stringify(g)).toString('base64')
  await mkdir(pasta(), { recursive: true })
  await gravarComSeguranca(arquivo(), cifrado)
}

// ---------- MSAL ----------

// O MSAL pede pela rede do app: o mesmo User-Agent e, nos testes, o servidor simulado.
const redeDoMsal: INetworkModule = {
  sendGetRequestAsync: <T>(url: string, o?: NetworkRequestOptions) => pedirMsal<T>('GET', url, o),
  sendPostRequestAsync: <T>(url: string, o?: NetworkRequestOptions) => pedirMsal<T>('POST', url, o)
}

async function pedirMsal<T>(
  metodo: string,
  url: string,
  o?: NetworkRequestOptions
): Promise<NetworkResponse<T>> {
  const r = await fetch(urlDeVerdade(url), {
    method: metodo,
    headers: { ...o?.headers, 'User-Agent': userAgent() },
    body: o?.body,
    signal: AbortSignal.timeout(30_000)
  })
  const texto = await r.text()
  const headers: Record<string, string> = {}
  r.headers.forEach((v, k) => (headers[k] = v))
  try {
    return { status: r.status, headers, body: (texto ? JSON.parse(texto) : {}) as T }
  } catch {
    // A mensagem do JSON.parse traz um trecho da resposta: o erro sai sem ele.
    throw new Error(`resposta que não é JSON de ${new URL(url).host} (${r.status})`)
  }
}

// Cada Entrar e cada Sair muda a geração. Um login abandonado ou uma renovação que termina depois
// do Sair não grava o cache (com o refresh token) de volta no disco.
let geracao = 0

const cacheNoDisco = (minha: number): ICachePlugin => ({
  beforeCacheAccess: async (c) => {
    const g = await ler()
    if (g.msal) c.tokenCache.deserialize(g.msal)
  },
  afterCacheAccess: async (c) => {
    if (c.cacheHasChanged && minha === geracao)
      await gravar({ ...(await ler()), msal: c.tokenCache.serialize() })
  }
})

const novoMsal = (minha = geracao): PublicClientApplication =>
  new PublicClientApplication({
    auth: { clientId: ID_APP_AZURE, authority: AUTORIDADE_MICROSOFT },
    cache: { cachePlugin: cacheNoDisco(minha) },
    // Sem log do MSAL: as mensagens dele podem trazer dados da conta.
    system: { networkClient: redeDoMsal, loggerOptions: { loggerCallback: () => {} } }
  })

// ---------- Xbox e Mojang ----------

// POST com JSON ou, sem corpo, GET com o token do Minecraft.
const requisitar: Requisitar = async (url, corpo, bearer) => {
  const xbox = new URL(url).host.endsWith('xboxlive.com')
  let r: Response
  try {
    r = await fetch(urlDeVerdade(url), {
      method: corpo === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': userAgent(),
        // O Prism manda este cabeçalho nas duas chamadas do Xbox.
        ...(xbox && { 'x-xbl-contract-version': '1' }),
        ...(bearer && { Authorization: `Bearer ${bearer}` })
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(30_000)
    })
  } catch (e) {
    throw new ErroApp(t('conta.semConexao', { host: new URL(url).host }), detalhar(e))
  }
  const texto = await r.text()
  let json: unknown = null
  try {
    json = texto ? JSON.parse(texto) : null
  } catch {
    // corpo que não é JSON (ex.: página de erro): só o status importa
  }
  return { status: r.status, corpo: json }
}

const TEXTO_DO_MOTIVO: Record<MotivoConta, Parameters<typeof t>[0]> = {
  semXbox: 'conta.erroSemXbox',
  regiao: 'conta.erroRegiao',
  idade: 'conta.erroIdade',
  menor: 'conta.erroMenor',
  pais: 'conta.erroPais',
  banida: 'conta.erroBanida',
  xstsOutro: 'conta.erroXstsOutro',
  respostaEstranha: 'conta.erroRespostaEstranha',
  minecraftFalhou: 'conta.erroMinecraft',
  aguardando: 'conta.aguardandoTexto',
  semJogo: 'conta.erroSemJogo',
  semPerfil: 'conta.erroSemPerfil'
}

function tela(g: Guardado, problema?: ErroConta): ContaTela {
  return {
    estado: g.estado,
    guardaNoDisco: podeCifrar(),
    ...(g.perfil && { perfil: { ...g.perfil } }),
    ...(problema && {
      problema: { texto: t(TEXTO_DO_MOTIVO[problema.motivo]), link: problema.link }
    })
  }
}

// Do token da Microsoft até o perfil, com a cabeça da skin. Sem a skin (sem internet, imagem
// estranha), a tela usa o desenho padrão.
async function conectar(tokenMicrosoft: string): Promise<Omit<Guardado, 'msal'>> {
  const tokens = await trocarPorXsts(tokenMicrosoft, requisitar)
  const { minecraft, perfil } = await concluirMinecraft(
    tokens,
    requisitar,
    Date.now(),
    randomUUID()
  )
  const cabeca = perfil.skin
    ? await rostoDaSkin(perfil.skin)
        .then((png) => `data:image/png;base64,${png.toString('base64')}`)
        .catch((e: unknown) => {
          registrarErro('conta.ts', 'baixar a skin da conta')(e)
          return null
        })
    : null
  return {
    estado: 'conectado',
    tokens,
    minecraft,
    perfil: {
      nome: perfil.nome,
      uuid: perfil.uuid,
      cabeca,
      skin: perfil.skin,
      modelo: perfil.modelo
    }
  }
}

// ---------- O que a tela usa ----------

export async function estadoDaConta(): Promise<ContaTela> {
  const { g, problema } = await renovarSeVenceu()
  return tela(g, problema)
}

// Cada "Entrar" começa de novo: se a pessoa fechou o navegador, o pedido anterior fica para trás.
export async function entrar(): Promise<ContaTela> {
  const minha = ++geracao
  const msal = novoMsal(minha)
  const login = await msal
    .acquireTokenInteractive({
      scopes: ESCOPOS_XBOX,
      prompt: 'select_account',
      openBrowser: async (url) => void (await shell.openExternal(url)),
      successTemplate: paginaDoLogin({
        idioma: idiomaAtual(),
        titulo: t('conta.paginaProntoTitulo'),
        texto: t('conta.paginaPronto'),
        certo: true
      }),
      errorTemplate: paginaDoLogin({
        idioma: idiomaAtual(),
        titulo: t('conta.paginaErroTitulo'),
        texto: t('conta.paginaErro'),
        certo: false
      })
    })
    .catch((e: unknown) => {
      // Cancelou, recusou a permissão ou a Microsoft recusou o app: a mensagem do MSAL vai só
      // para "Ver detalhes" (ela não tem token).
      throw new ErroApp(t('conta.loginNaoTerminou'), detalhar(e))
    })
  if (minha !== geracao) return tela(await ler())
  try {
    const conta = await conectar(login.accessToken)
    if (minha !== geracao) return tela(await ler()) // saiu ou entrou de novo no meio
    const g = { ...(await ler()), ...conta }
    await gravar(g)
    return tela(g)
  } catch (e) {
    if (!(e instanceof ErroConta)) throw e
    // Sem jogo, sem perfil, 403 da Mojang ou erro do Xbox: nada fica guardado.
    await sair()
    registrarErro('conta.ts', 'entrar com a conta Microsoft')(e.detalhe)
    return tela(await ler(), e)
  }
}

// Token do Minecraft vencido (dura 24 h): renova sem abrir o navegador (refresh token do MSAL) e
// passa de novo pelo Xbox e pela Mojang, o que também atualiza o nome e a skin.
async function renovarSeVenceu(margem?: number): Promise<{ g: Guardado; problema?: ErroConta }> {
  const g = await ler()
  if (!g.minecraft || !precisaRenovar(g.minecraft.expira, Date.now(), margem)) return { g }
  const minha = geracao
  try {
    const msal = novoMsal(minha)
    const [conta] = await msal.getTokenCache().getAllAccounts()
    if (!conta) throw new InteractionRequiredAuthError('no_account', '')
    const r = await msal.acquireTokenSilent({ account: conta, scopes: ESCOPOS_XBOX })
    const novo = await conectar(r.accessToken)
    if (minha !== geracao) return { g: await ler() } // saiu enquanto renovava
    const tudo = { ...(await ler()), ...novo }
    await gravar(tudo)
    return { g: tudo }
  } catch (e) {
    // O refresh token não vale mais, ou a conta perdeu o jogo ou o Xbox: pede login de novo.
    if (e instanceof InteractionRequiredAuthError || e instanceof ErroConta) {
      await sair()
      if (!(e instanceof ErroConta)) return { g: await ler() }
      registrarErro('conta.ts', 'renovar a conta')(e.detalhe)
      return { g: await ler(), problema: e }
    }
    // Sem internet agora: fica como estava e tenta na próxima vez.
    registrarErro('conta.ts', 'renovar a conta')(e)
    return { g }
  }
}

// JOGAR direto (passo 51): a conta só serve se estiver conectada, com o token renovado e com a
// posse do jogo conferida de novo agora. Qualquer falha devolve o motivo, e o JOGAR usa o
// launcher oficial. O token sai daqui só para os argumentos do jogo.
export type ContaParaJogar =
  { nome: string; uuid: string; token: string } | { motivo: 'semConta' | 'semJogo' | 'semResposta' }

export async function contaParaJogar(): Promise<ContaParaJogar> {
  const { g } = await renovarSeVenceu(MARGEM_PARA_JOGAR)
  if (g.estado !== 'conectado' || !g.minecraft || !g.perfil) return { motivo: 'semConta' }
  if (precisaRenovar(g.minecraft.expira, Date.now())) return { motivo: 'semResposta' }
  try {
    const r = await requisitar(
      `${URL_LICENCAS}?requestId=${randomUUID()}`,
      undefined,
      g.minecraft.token
    )
    if (r.status !== 200) return { motivo: 'semResposta' }
    if (!temOJogo(r.corpo)) {
      registrarErro('conta.ts', 'conferir a posse para jogar')(nomesDosItens(r.corpo))
      return { motivo: 'semJogo' }
    }
  } catch {
    return { motivo: 'semResposta' } // sem internet: o launcher oficial resolve
  }
  return { nome: g.perfil.nome, uuid: g.perfil.uuid, token: g.minecraft.token }
}

// Passo 75 (área Visual): o nome e o UUID da conta conectada, sem renovar nada (para a lista).
export async function perfilDaConta(): Promise<{
  nome: string
  uuid: string
  skin: string | null | undefined // undefined: perfil guardado antes do passo 75b
  modelo: 'normal' | 'fino'
} | null> {
  const g = await ler()
  return g.estado === 'conectado' && g.perfil
    ? {
        nome: g.perfil.nome,
        uuid: g.perfil.uuid,
        skin: g.perfil.skin,
        modelo: g.perfil.modelo ?? 'normal'
      }
    : null
}

// Passo 75: o token para as chamadas da área Visual em api.minecraftservices.com. Ele fica neste
// processo: quem chama (skins.ts) só o põe no cabeçalho e nunca em erro, log ou IPC.
export async function tokenDaConta(): Promise<{ token: string; uuid: string } | null> {
  const { g } = await renovarSeVenceu()
  if (g.estado !== 'conectado' || !g.minecraft || !g.perfil) return null
  return { token: g.minecraft.token, uuid: g.perfil.uuid }
}

// Passo 75: a skin da conta mudou (aplicada ou de volta à padrão): a cabeça da barra lateral
// acompanha. Sem conseguir baixar a skin nova, fica a cabeça de antes.
export async function trocarCabecaDaConta(
  uuid: string, // de quem é a resposta: se trocaram de conta no meio, nada muda
  skin: string | null,
  modelo: 'normal' | 'fino'
): Promise<void> {
  const minha = geracao
  const cabeca = skin
    ? await rostoDaSkin(skin)
        .then((png) => `data:image/png;base64,${png.toString('base64')}`)
        .catch((e: unknown) => {
          registrarErro('conta.ts', 'baixar a skin nova da conta')(e)
          return undefined
        })
    : null
  const g = await ler()
  if (minha !== geracao || g.perfil?.uuid !== uuid) return // saiu ou trocou no meio
  // Sem conseguir baixar a skin nova, fica a cabeça de antes (a skin e o modelo guardam igual).
  await gravar({
    ...g,
    perfil: { ...g.perfil, skin, modelo, ...(cabeca !== undefined && { cabeca }) }
  })
}

// Passo 75b: a Mojang aceitou uma mudança mas a releitura não veio: a skin guardada ficou velha.
export async function esquecerSkinDaConta(uuid: string): Promise<void> {
  const g = await ler()
  if (g.perfil?.uuid === uuid) await gravar({ ...g, perfil: { ...g.perfil, skin: undefined } })
}

// Sair apaga tudo: a conta no cache do MSAL, os tokens, o perfil com a cabeça da skin e a pasta.
export async function sair(): Promise<ContaTela> {
  geracao++
  memoria = { ...VAZIO }
  await rm(pasta(), { recursive: true, force: true })
  return tela(memoria)
}

// Para o relatório de erro: os valores que nunca podem aparecer nele (tokens e o nome da conta).
export async function segredosDaConta(): Promise<string[]> {
  const g = await ler()
  const lista: string[] = []
  if (g.tokens) lista.push(g.tokens.xsts, g.tokens.uhs)
  if (g.minecraft) lista.push(g.minecraft.token)
  try {
    const cache = JSON.parse(g.msal || '{}') as Record<
      string,
      Record<string, Record<string, unknown>>
    >
    for (const secao of Object.values(cache))
      for (const item of Object.values(secao ?? {}))
        for (const campo of ['secret', 'username', 'name', 'home_account_id', 'local_account_id'])
          if (typeof item?.[campo] === 'string') lista.push(item[campo] as string)
  } catch {
    // cache ilegível: os tokens soltos acima continuam na lista
  }
  return lista
}
