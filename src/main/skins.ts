import { createHash, randomUUID } from 'crypto'
import { BrowserWindow, app, dialog, nativeImage } from 'electron'
import { copyFile, mkdir, readFile, rm, stat } from 'fs/promises'
import { basename, extname, join } from 'path'
import { URL_PERFIL } from '../shared/contaRegras'
import { limparAutenticacao } from '../shared/jogoDiretoRegras'
import {
  LIMITE_SKIN,
  URL_CAPA_ATIVA,
  URL_SKINS,
  URL_SKIN_ATIVA,
  apagarDoIndice,
  skinDaBiblioteca,
  conferirImagem,
  idValido,
  lerIndiceSkins,
  lerPerfilVisual,
  lerTexturasDoJogador,
  nomeDaSkin,
  nomeDeJogadorValido,
  nomeLivre,
  pareceFino,
  segundosDoLimite,
  urlDaSessao,
  urlDoJogador,
  type IndiceSkins,
  type ModeloSkin,
  type OrigemSkin,
  type Skin
} from '../shared/skinsRegras'
import type { CapaTela, ResultadoMojang, VisualTela } from '../shared/tipos'
import { t } from '../shared/i18n'
import { gravarComSeguranca } from './config'
import { esquecerSkinDaConta, perfilDaConta, tokenDaConta, trocarCabecaDaConta } from './conta'
import { ErroApp, detalhar } from './erros'
import { buscarBytes, buscarJson, buscarJsonOpcional, urlDeVerdade, userAgent } from './rede'
import { registrarErro } from './registroErros'

// Passo 75: área Visual › Skins. A biblioteca fica em skins/ na pasta de dados, com o índice
// skins.json; cada conta lembra o id da skin que está usando. As chamadas à Mojang com o token
// da conta saem só daqui, para api.minecraftservices.com, e o token só vai no cabeçalho.

const pasta = (): string => join(app.getPath('userData'), 'skins')
const arquivoIndice = (): string => join(pasta(), 'skins.json')
const arquivoDa = (s: Skin): string => join(pasta(), `${s.id}.png`)

// ---------- Índice ----------

// Índice estragado: lê o que dá e, antes de gravar por cima, guarda uma cópia do arquivo como
// estava (o nome leva um resumo do conteúdo, então o mesmo arquivo não vira várias cópias).
// paraGravar: quem vai gravar por cima só segue se a cópia deu certo (disco cheio, por exemplo).
async function lerIndice(paraGravar = false): Promise<IndiceSkins> {
  const texto = await readFile(arquivoIndice(), 'utf8').catch(() => null)
  const { indice, estragado } = lerIndiceSkins(texto)
  if (estragado && texto !== null) {
    const resumo = createHash('sha1').update(texto).digest('hex').slice(0, 8)
    await copyFile(arquivoIndice(), join(pasta(), `skins.estragado-${resumo}.json`)).catch((e) => {
      if (paraGravar) throw new ErroApp(t('visual.indiceSemCopia'), detalhar(e))
    })
  }
  return indice
}

// Uma mudança por vez no índice (dois cliques rápidos não perdem nada).
let fila: Promise<unknown> = Promise.resolve()
function mudarIndice<T>(
  f: (i: IndiceSkins) => Promise<{ indice: IndiceSkins; valor: T }>
): Promise<T> {
  const vez = fila.then(async () => {
    const { indice, valor } = await f(await lerIndice(true))
    await mkdir(pasta(), { recursive: true })
    await gravarComSeguranca(arquivoIndice(), JSON.stringify(indice, null, 2))
    return valor
  })
  fila = vez.catch(() => {})
  return vez
}

const MOTIVO_IMAGEM = {
  naoPng: 'visual.imagemNaoPng',
  grande: 'visual.imagemGrande',
  medida: 'visual.imagemMedida'
} as const

function exigirImagem(png: Buffer): 64 | 32 {
  const r = conferirImagem(png)
  if (!r.ok) throw new ErroApp(t(MOTIVO_IMAGEM[r.motivo]))
  return r.altura
}

async function guardarSkin(
  png: Buffer,
  nome: string,
  modelo: ModeloSkin,
  origem: OrigemSkin
): Promise<string> {
  exigirImagem(png)
  return mudarIndice(async (indice) => {
    const s: Skin = {
      id: randomUUID(),
      nome: nomeLivre(nome.trim().slice(0, 32) || t('visual.semNome'), indice.skins),
      arquivo: '',
      modelo,
      origem,
      data: new Date().toISOString()
    }
    s.arquivo = `${s.id}.png`
    await mkdir(pasta(), { recursive: true })
    await gravarComSeguranca(arquivoDa(s), png.toString('base64'), 'base64')
    return { indice: { ...indice, skins: [...indice.skins, s] }, valor: s.id }
  })
}

async function acharSkin(id: unknown): Promise<Skin> {
  const s = idValido(id) ? (await lerIndice()).skins.find((x) => x.id === id) : undefined
  if (!s) throw new ErroApp(t('visual.skinSumiu'))
  return s
}

// ---------- O que a tela usa ----------

// Resumo dos pixels (e não dos bytes): a mesma skin recodificada pela Mojang continua igual.
// A última imagem da conta baixada, só na memória: a lista é refeita a cada mudança na biblioteca
// e não espera a rede de novo. Vem só de textures.minecraft.net e passa pela conferência de sempre.
let baixada: { url: string; png: Buffer } | null = null
async function imagemDaConta(url: string): Promise<Buffer | null> {
  if (baixada?.url === url) return baixada.png
  const png = await buscarBytes(url).catch(() => null)
  if (!png || !conferirImagem(png).ok) return null
  baixada = { url, png }
  return png
}

const sha = (png: Buffer): string =>
  createHash('sha256').update(nativeImage.createFromBuffer(png).toBitmap()).digest('hex')

// Trocas da skin da conta pelo app (Aplicar e Voltar para a padrão): quantas começaram ou
// terminaram, e quantas estão em curso. Uma releitura que cruza qualquer uma não grava nada.
let trocas = 0
let mudando = 0
async function trocando<T>(fazer: () => Promise<T>): Promise<T> {
  mudando++
  trocas++
  try {
    return await fazer()
  } finally {
    mudando--
    trocas++
  }
}

// Passo 75b: ao abrir o Visual (reler), o perfil é lido de novo uma vez, para pegar uma troca feita
// no launcher oficial. Limite, rede ou resposta estranha: fica o perfil guardado, sem tentar de novo.
async function perfilNovo(): Promise<{ skin: string | null; modelo: ModeloSkin } | null> {
  if (Date.now() < limiteAte || mudando > 0) return null
  const antes = trocas
  try {
    const c = await tokenDaConta()
    if (!c) return null
    const r = await pedirMojang(c.token, 'GET', URL_PERFIL)
    if (r.status === 429) {
      limiteAte = Date.now() + (segundosDoLimite(r.retryAfter) ?? 30) * 1000
      return null
    }
    // Resposta sem a lista de skins não é "conta sem skin": fica o perfil guardado.
    if (r.status !== 200 || !Array.isArray((r.corpo as { skins?: unknown } | null)?.skins))
      return null
    // Trocaram de conta enquanto a resposta vinha: ela não é desta.
    if ((await perfilDaConta())?.uuid !== c.uuid) return null
    // Aplicaram ou tiraram a skin enquanto ela vinha: é o perfil de antes, não grava por cima.
    if (trocas !== antes || mudando > 0) return null
    const { skin } = lerPerfilVisual(r.corpo)
    const novo = { skin: skin?.url ?? null, modelo: skin?.modelo ?? 'normal' }
    await trocarCabecaDaConta(c.uuid, novo.skin, novo.modelo)
    return novo
  } catch {
    return null // sem rede ou conta que venceu: vale o perfil guardado
  }
}

export async function listarVisual(reler = false): Promise<VisualTela> {
  const [indice, conta] = await Promise.all([lerIndice(), perfilDaConta()])
  const skins: VisualTela['skins'] = []
  const hashes = new Map<string, string>() // id na biblioteca -> resumo da imagem
  for (const s of indice.skins) {
    // Arquivo que sumiu da pasta: a entrada fica no índice, só não aparece.
    const png = await readFile(arquivoDa(s)).catch(() => null)
    if (!png) continue
    skins.push({ ...s, imagem: `data:image/png;base64,${png.toString('base64')}` })
    hashes.set(s.id, sha(png))
  }
  let emUso = (conta && indice.emUso[conta.uuid]) || null
  let daConta: VisualTela['daConta'] = null
  if (conta) {
    const atual = (reler ? await perfilNovo() : null) ?? conta
    if (atual.skin === null) {
      emUso = null
      daConta = { imagem: null, modelo: 'normal', padrao: true }
    } else if (atual.skin) {
      const sobre = { emUso, urlAplicada: indice.urls?.[conta.uuid], urlAtual: atual.skin }
      const aplicada = skinDaBiblioteca({ ...sobre, resumo: null, resumos: hashes })
      const png = aplicada ? null : await imagemDaConta(atual.skin)
      // Sem a imagem não dá para saber: fica a lembrança do índice e nenhum cartão.
      if (png) {
        emUso = skinDaBiblioteca({ ...sobre, resumo: sha(png), resumos: hashes })
        if (!emUso)
          daConta = {
            imagem: `data:image/png;base64,${png.toString('base64')}`,
            modelo: atual.modelo,
            padrao: false
          }
      }
    }
  }
  return { skins, emUso, conta: conta && { nome: conta.nome, uuid: conta.uuid }, daConta }
}

// Guardar na biblioteca a skin que a conta usa: baixa de novo (nada ficou no disco) e guarda com o
// nome da conta (sem repetir nome).
export async function guardarDaConta(): Promise<string> {
  const conta = await perfilDaConta()
  const png = conta?.skin ? await imagemDaConta(conta.skin) : null
  if (!conta || !png) throw new ErroApp(t('visual.mojangRecusou'))
  return guardarSkin(png, conta.nome, conta.modelo, 'jogador')
}

// Adicionar de um arquivo PNG do PC. Cancelar a janela não muda nada (devolve null).
export async function adicionarDeArquivo(): Promise<string | null> {
  const janela = BrowserWindow.getFocusedWindow()
  const opcoes = {
    title: t('visual.escolherArquivo'),
    filters: [{ name: t('visual.imagemPng'), extensions: ['png'] }],
    properties: ['openFile' as const]
  }
  const r = janela
    ? await dialog.showOpenDialog(janela, opcoes)
    : await dialog.showOpenDialog(opcoes)
  const caminho = r.filePaths[0]
  if (r.canceled || !caminho) return null
  const tamanho = (await stat(caminho)).size
  if (tamanho > LIMITE_SKIN) throw new ErroApp(t('visual.imagemGrande'))
  const png = await readFile(caminho)
  const altura = exigirImagem(png)
  const imagem = nativeImage.createFromBuffer(png)
  const bitmap = imagem.toBitmap() // BGRA, 4 bytes por pixel
  const largura = imagem.getSize().width
  const modelo = pareceFino((x, y) => bitmap[(y * largura + x) * 4 + 3] ?? 255, altura)
    ? 'fino'
    : 'normal'
  return guardarSkin(png, basename(caminho, extname(caminho)), modelo, 'arquivo')
}

// Copiar a skin de um jogador pelo nome: api.mojang.com dá o UUID, o sessionserver dá a skin e
// textures.minecraft.net dá a imagem. Nenhum site de terceiros.
export async function copiarDeJogador(nome: unknown): Promise<string> {
  if (!nomeDeJogadorValido(nome)) throw new ErroApp(t('visual.nomeJogadorInvalido'))
  const perfil = await buscarJsonOpcional<{ id?: unknown; name?: unknown }>(urlDoJogador(nome))
  const uuid = typeof perfil?.id === 'string' ? perfil.id.toLowerCase() : ''
  if (!/^[0-9a-f]{32}$/.test(uuid)) throw new ErroApp(t('visual.jogadorNaoExiste', { nome }))
  const texturas = lerTexturasDoJogador(await buscarJson(urlDaSessao(uuid)))
  if (!texturas) throw new ErroApp(t('visual.jogadorSemSkin', { nome }))
  const png = await buscarBytes(texturas.url)
  const oficial =
    typeof perfil?.name === 'string' && nomeDeJogadorValido(perfil.name) ? perfil.name : nome
  return guardarSkin(png, oficial, texturas.modelo, 'jogador')
}

export async function renomearSkin(id: unknown, nome: unknown): Promise<void> {
  const s = await acharSkin(id)
  await mudarIndice(async (indice) => {
    const r = nomeDaSkin(String(nome ?? ''), indice.skins, s.id)
    if (!r.ok) throw new ErroApp(t(`visual.nome_${r.motivo}`))
    const skins = indice.skins.map((x) => (x.id === s.id ? { ...x, nome: r.nome } : x))
    return { indice: { ...indice, skins }, valor: undefined }
  })
}

export async function mudarModelo(id: unknown, modelo: unknown): Promise<void> {
  const s = await acharSkin(id)
  if (modelo !== 'normal' && modelo !== 'fino') throw new ErroApp(t('visual.skinSumiu'))
  await mudarIndice(async (indice) => ({
    indice: { ...indice, skins: indice.skins.map((x) => (x.id === s.id ? { ...x, modelo } : x)) },
    valor: undefined
  }))
}

// Apagar tira da biblioteca e do disco. A skin que está na conta continua lá na Mojang: só a
// lembrança de "em uso" some.
export async function apagarSkin(id: unknown): Promise<void> {
  const s = await acharSkin(id)
  await mudarIndice(async (indice) => {
    await rm(arquivoDa(s), { force: true })
    return { indice: apagarDoIndice(indice, s.id).indice, valor: undefined }
  })
}

// ---------- Mojang com a conta ----------

interface RespostaMojang {
  status: number
  corpo: unknown
  retryAfter: string | null
}

// Chamada com o token da conta. Nada daqui vai para a tela com o token: a mensagem é só o site e
// o detalhe passa pelo limparAutenticacao.
async function pedirMojang(
  token: string,
  metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  corpo?: FormData | object
): Promise<RespostaMojang> {
  let r: Response
  try {
    r = await fetch(urlDeVerdade(url), {
      method: metodo,
      headers: {
        Accept: 'application/json',
        'User-Agent': userAgent(),
        Authorization: `Bearer ${token}`,
        ...(corpo && !(corpo instanceof FormData) && { 'Content-Type': 'application/json' })
      },
      body: corpo instanceof FormData ? corpo : corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(30_000)
    })
  } catch (e) {
    throw new ErroApp(
      t('conta.semConexao', { host: new URL(url).host }),
      limparAutenticacao(detalhar(e), [token])
    )
  }
  const texto = await r.text().catch(() => '')
  let json: unknown = null
  try {
    json = texto ? JSON.parse(texto) : null
  } catch {
    // corpo que não é JSON: só o status importa
  }
  return { status: r.status, corpo: json, retryAfter: r.headers.get('retry-after') }
}

// Até quando a Mojang pediu para esperar (429): nem a releitura do perfil nem a lista de capas
// pedem de novo antes disso.
let limiteAte = 0

// 429: a Mojang pediu para esperar. A tela avisa (com o tempo, quando vem) e nunca tenta sozinha.
class Limite extends Error {
  constructor(readonly segundos: number | null) {
    super('limite')
  }
}

function conferir(r: RespostaMojang, acao: string): void {
  if (r.status === 429) {
    limiteAte = Date.now() + (segundosDoLimite(r.retryAfter) ?? 30) * 1000
    throw new Limite(segundosDoLimite(r.retryAfter))
  }
  if (r.status === 401) throw new ErroApp(t('visual.contaVenceu'))
  if (r.status < 200 || r.status >= 300)
    throw new ErroApp(t('visual.mojangRecusou'), `${acao}: ${r.status}`)
}

async function comConta<T>(
  f: (token: string, uuid: string) => Promise<T>
): Promise<ResultadoMojang<T>> {
  const conta = await tokenDaConta()
  if (!conta) throw new ErroApp(t('visual.precisaConta'))
  try {
    return { ok: true, valor: await f(conta.token, conta.uuid) }
  } catch (e) {
    if (e instanceof Limite) return { ok: false, limite: e.segundos }
    if (e instanceof ErroApp)
      throw new ErroApp(
        limparAutenticacao(e.message, [conta.token]),
        limparAutenticacao(e.detalhes, [conta.token])
      )
    throw new ErroApp(t('visual.mojangRecusou'), limparAutenticacao(detalhar(e), [conta.token]))
  }
}

// Lê o perfil de novo para confirmar o que a Mojang guardou e troca a cabeça da barra lateral.
async function confirmarPerfil(
  token: string,
  uuid: string
): Promise<ReturnType<typeof lerPerfilVisual>> {
  const r = await pedirMojang(token, 'GET', URL_PERFIL)
  conferir(r, 'perfil')
  const perfil = lerPerfilVisual(r.corpo)
  await trocarCabecaDaConta(uuid, perfil.skin?.url ?? null, perfil.skin?.modelo ?? 'normal')
  return perfil
}

// Depois de uma mudança que a Mojang aceitou, a releitura do perfil é só conferência: se ela
// falha (limite, rede), a mudança vale e quem chamou recebe null no lugar do perfil.
async function talvezConfirmar(
  token: string,
  uuid: string
): Promise<ReturnType<typeof lerPerfilVisual> | null> {
  return confirmarPerfil(token, uuid).catch(async (e: unknown) => {
    await esquecerSkinDaConta(uuid).catch(
      registrarErro('skins.ts', 'esquecer a skin antiga da conta')
    )
    if (e instanceof Limite) return null
    registrarErro('skins.ts', 'conferir o perfil depois da mudança')(e)
    return null
  })
}

// Aplicar: envia o arquivo com o modelo (multipart, campos "variant" e "file") e confere no perfil.
// A marca "na conta" entra assim que a Mojang aceita; a conferência só a tira se o perfil disser
// que a skin não está lá.
export async function aplicarSkin(id: unknown): Promise<ResultadoMojang<{ conferida: boolean }>> {
  const s = await acharSkin(id)
  const png = await readFile(arquivoDa(s)).catch(() => {
    throw new ErroApp(t('visual.skinSumiu'))
  })
  exigirImagem(png)
  return comConta((token, uuid) =>
    trocando(async () => {
      const envio = new FormData()
      envio.append('variant', s.modelo === 'fino' ? 'slim' : 'classic')
      envio.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'skin.png')
      conferir(await pedirMojang(token, 'POST', URL_SKINS, envio), 'enviar a skin')
      await mudarIndice(async (indice) => ({
        // O endereço antigo não vale para a skin nova; o novo entra depois da conferência.
        indice: {
          ...indice,
          emUso: { ...indice.emUso, [uuid]: s.id },
          urls: { ...indice.urls, [uuid]: '' }
        },
        valor: undefined
      }))
      const perfil = await talvezConfirmar(token, uuid)
      if (perfil && !perfil.skin) {
        await mudarIndice(async (indice) => {
          const emUso = { ...indice.emUso }
          delete emUso[uuid]
          return { indice: { ...indice, emUso }, valor: undefined }
        })
        throw new ErroApp(t('visual.naoConfirmou'))
      }
      const url = perfil?.skin?.url
      if (url)
        await mudarIndice(async (indice) => ({
          indice: { ...indice, urls: { ...indice.urls, [uuid]: url } },
          valor: undefined
        }))
      return { conferida: !!perfil }
    })
  )
}

// Voltar para a skin padrão: a Mojang tira a skin da conta (o app não guarda Steve nem Alex).
export async function voltarParaPadrao(): Promise<ResultadoMojang<{ conferida: boolean }>> {
  return comConta((token, uuid) =>
    trocando(async () => {
      conferir(await pedirMojang(token, 'DELETE', URL_SKIN_ATIVA), 'tirar a skin')
      await mudarIndice(async (indice) => {
        const emUso = { ...indice.emUso }
        delete emUso[uuid]
        return { indice: { ...indice, emUso }, valor: undefined }
      })
      return { conferida: !!(await talvezConfirmar(token, uuid)) }
    })
  )
}

// Capas da conta. A imagem vem na hora de textures.minecraft.net e fica só na memória.
async function capasDoPerfil(token: string): Promise<CapaTela[]> {
  if (Date.now() < limiteAte) throw new Limite(Math.ceil((limiteAte - Date.now()) / 1000))
  const r = await pedirMojang(token, 'GET', URL_PERFIL)
  conferir(r, 'perfil')
  return Promise.all(
    lerPerfilVisual(r.corpo).capas.map(async (c) => ({
      id: c.id,
      nome: c.nome,
      ativa: c.ativa,
      imagem: await buscarBytes(c.url)
        .then((b) => `data:image/png;base64,${b.toString('base64')}`)
        .catch(() => null)
    }))
  )
}

export function capasDaConta(): Promise<ResultadoMojang<CapaTela[]>> {
  return comConta((token) => capasDoPerfil(token))
}

// Escolher uma capa (id) ou esconder (null). Aceita e sem conseguir reler: null (a tela marca a
// escolhida sem pedir de novo).
export async function escolherCapa(id: unknown): Promise<ResultadoMojang<CapaTela[] | null>> {
  if (id !== null && (typeof id !== 'string' || !/^[0-9a-f-]{1,64}$/i.test(id)))
    throw new ErroApp(t('visual.capaSumiu'))
  return comConta(async (token) => {
    conferir(
      id === null
        ? await pedirMojang(token, 'DELETE', URL_CAPA_ATIVA)
        : await pedirMojang(token, 'PUT', URL_CAPA_ATIVA, { capeId: id }),
      'trocar a capa'
    )
    return capasDoPerfil(token).catch((e: unknown) => {
      if (e instanceof Limite) return null
      throw e
    })
  })
}
