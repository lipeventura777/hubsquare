import { app, BrowserWindow, nativeImage, nativeTheme, type WebContents } from 'electron'
import { existsSync } from 'fs'
import { readdir, readFile, stat } from 'fs/promises'
import { basename, extname, join } from 'path'
import { BIOMAS, type Aparencia, type Bioma, type Screenshot } from '../shared/tipos'
import { migrarAparencia } from './aparenciaRegras'
import { MODOS_ANIMACAO, type ModoAnimacao } from '../shared/animacaoRegras'
import { gravarComSeguranca, lerTexto } from './config'
import { ErroApp } from './erros'
import { ARQUIVOS_DE_USO } from '../shared/idiomaRegras'
import {
  corDaJanela,
  ehTemaApp,
  fonteDoTemaNativo,
  TAMANHOS_INTERFACE,
  temaEfetivo,
  type TamanhoInterface,
  type TemaApp
} from '../shared/temaRegras'
import { variavelDeTeste } from './ambienteDeTeste'
import {
  BIOMAS_DE_VIDRO_CLARO,
  fundoAppAntigo,
  validarEscolha,
  type EscolhaFundo
} from '../shared/fundoRegras'
import { avisarFundo, guardarImagem, pastaFundos } from './fundos'
import { registrarErro } from './registroErros'
import { t } from '../shared/i18n'

// Preferências de aparência do app (bioma, cores, vidro, imagem de fundo), na pasta de dados.
const TIPOS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}
const MAX_SCREENSHOTS = 24

const arquivo = (): string => join(app.getPath('userData'), 'aparencia.json')
// Onde o Minecraft guarda os prints (F2). Ele não separa por mundo.
const pastaScreenshots = (): string => join(app.getPath('appData'), '.minecraft', 'screenshots')

// Passo 53: quem já usa o app tem algum arquivo de dados (o mesmo sinal do idioma). Os e2e abrem
// sempre numa pasta nova; HUBSQUARE_TEMA_INICIAL faz eles abrirem no tema de antes.
// Conferido uma vez na abertura, antes de qualquer outra parte do app gravar os arquivos dela.
let usavaAntes: boolean | null = null
export function lembrarUsoAnterior(): void {
  usavaAntes = ARQUIVOS_DE_USO.some((n) => existsSync(join(app.getPath('userData'), n)))
}
function jaUsaOApp(): boolean {
  if (usavaAntes === null) lembrarUsoAnterior()
  return usavaAntes!
}

export async function lerAparencia(): Promise<Aparencia> {
  const texto = await lerTexto(arquivo())
  const salvo = texto ? (JSON.parse(texto) as Record<string, unknown>) : {}
  const inicial = variavelDeTeste('HUBSQUARE_TEMA_INICIAL')
  if (!ehTemaApp(salvo.temaApp) && ehTemaApp(inicial)) salvo.temaApp = inicial
  const { aparencia, migrou, temaNovo } = migrarAparencia(
    salvo,
    nativeTheme.shouldUseDarkColors,
    jaUsaOApp()
  )
  // Arquivo de antes da Fase V4: o fundo do app passa para o fundoApp (uma vez).
  if (!aparencia.fundoApp) {
    const nova = await migrarFundoApp(aparencia)
    if (texto || temaNovo) await gravar(nova)
    return nova
  }
  // Arquivo de antes da Fase V1 ou do Passo 53: grava a migração uma vez.
  if ((texto && migrou) || temaNovo) await gravar(aparencia)
  return aparencia
}

async function gravar(aparencia: Aparencia): Promise<void> {
  await gravarComSeguranca(arquivo(), JSON.stringify(aparencia, null, 2))
}

// Menus, barras de rolagem e campos nativos seguem o tema. Seguir o Windows deixa o Windows
// decidir (a tela lê pelo prefers-color-scheme).
let temaEscolhido: TemaApp = 'sistema'
export function aplicarTema(tema: TemaApp): void {
  temaEscolhido = tema
  nativeTheme.themeSource = fonteDoTemaNativo(tema)
  pintarJanelas()
}

// A cor por trás da tela aparece ao redimensionar: acompanha o tema, inclusive quando o Windows
// troca o dele (a tela em si segue pelo prefers-color-scheme).
function pintarJanelas(): void {
  for (const j of BrowserWindow.getAllWindows())
    j.setBackgroundColor(corDaJanelaAtual(temaEscolhido))
}
nativeTheme.on('updated', pintarJanelas)

// Cor da janela antes de a tela desenhar, no tema de agora.
export const corDaJanelaAtual = (tema: TemaApp): string =>
  corDaJanela(temaEfetivo(tema, nativeTheme.shouldUseDarkColors))

// Tamanho da interface: o zoom da janela.
export function aplicarZoom(conteudo: WebContents, tamanho: TamanhoInterface): void {
  if (!conteudo.isDestroyed()) conteudo.setZoomFactor(tamanho)
}

export async function salvarAparencia(valor: unknown): Promise<Aparencia> {
  const v = (valor ?? {}) as Record<string, unknown>
  if (!BIOMAS.includes(v.bioma as Bioma)) throw new ErroApp(t('p.aparencia.escolhaUmBiomaDaLista'))
  for (const cor of [v.destaque, v.destaquePlay]) {
    if (cor !== null && (typeof cor !== 'string' || !/^#[0-9a-f]{6}$/i.test(cor))) {
      throw new ErroApp(t('p.aparencia.corDeDestaqueInvalida'))
    }
  }
  if (typeof v.vidroLeve !== 'boolean') throw new ErroApp(t('p.aparencia.escolhaSeOVidroFica'))
  if (v.animacaoFundo !== undefined && !MODOS_ANIMACAO.includes(v.animacaoFundo as ModoAnimacao)) {
    throw new ErroApp(t('p.aparencia.escolhaUmaOpcaoDeAnimacao'))
  }
  if (typeof v.particulasSobreImagem !== 'boolean') {
    throw new ErroApp(t('p.aparencia.escolhaSeAsParticulasAparecem'))
  }
  if (typeof v.escurecimento !== 'number' || !(v.escurecimento >= 0 && v.escurecimento <= 0.9)) {
    throw new ErroApp(t('p.aparencia.oEscurecimentoPrecisaFicarEntre'))
  }
  if (typeof v.reduzirAnimacoes !== 'boolean') {
    throw new ErroApp(t('p.aparencia.escolhaSeAsAnimacoesFicam'))
  }
  if (!ehTemaApp(v.temaApp)) throw new ErroApp(t('p.aparencia.escolhaUmTemaDaLista'))
  if (!TAMANHOS_INTERFACE.includes(v.tamanhoInterface as TamanhoInterface)) {
    throw new ErroApp(t('p.aparencia.escolhaUmTamanhoDaLista'))
  }
  if (typeof v.fundoEmTodoApp !== 'boolean') {
    throw new ErroApp(t('p.aparencia.escolhaSeAImagemFica'))
  }
  const bioma = v.bioma as Bioma
  let fundoApp: EscolhaFundo
  try {
    fundoApp = validarEscolha(v.fundoApp ?? null) ?? { tipo: 'bioma', bioma }
  } catch (e) {
    throw new ErroApp((e as Error).message)
  }
  const nova: Aparencia = {
    ...(await lerAparencia()),
    // O tema antigo acompanha o bioma, para uma versão antiga do app abrir parecida.
    tema: BIOMAS_DE_VIDRO_CLARO.includes(bioma) ? 'claro' : 'escuro',
    bioma,
    vidroLeve: v.vidroLeve,
    animacaoFundo: v.animacaoFundo as ModoAnimacao | undefined,
    particulasSobreImagem: v.particulasSobreImagem,
    destaque: v.destaque as string | null,
    destaquePlay: v.destaquePlay as string | null,
    escurecimento: v.escurecimento,
    fundoEmTodoApp: v.fundoEmTodoApp,
    reduzirAnimacoes: v.reduzirAnimacoes,
    logoNaBarra: v.logoNaBarra !== false,
    coresLogo: v.coresLogo === 'oficiais' ? 'oficiais' : 'fundo',
    temaApp: v.temaApp,
    tamanhoInterface: v.tamanhoInterface as TamanhoInterface,
    oferecerMinecraft: v.oferecerMinecraft === true,
    fundoApp
  }
  await gravar(nova)
  aplicarTema(nova.temaApp)
  for (const j of BrowserWindow.getAllWindows()) aplicarZoom(j.webContents, nova.tamanhoInterface)
  return nova
}

// Imagem antiga só do banner do Painel (antes da Fase V4, com "em todo o app" desligado): a tela
// ainda mostra ela lá, como data URL. O fundo do app inteiro agora é o fundoApp.
export async function lerFundo(): Promise<string | null> {
  const { fundo } = await lerAparencia()
  if (!fundo) return null
  try {
    const dados = await readFile(join(pastaFundos(), fundo))
    return `data:${TIPOS[extname(fundo).toLowerCase()]};base64,${dados.toString('base64')}`
  } catch {
    return null // a cópia sumiu; o app segue sem imagem
  }
}

// Fase V4: o fundo do app vem do fundoApp. Arquivo de antes: a imagem que valia no app inteiro
// vira uma imagem guardada; se ela sumiu, fica o bioma e o app avisa uma vez.
async function migrarFundoApp(a: Aparencia): Promise<Aparencia> {
  const { usarImagemAntiga, ajuste } = fundoAppAntigo(a)
  let fundoApp: EscolhaFundo = { tipo: 'bioma', bioma: a.bioma }
  if (usarImagemAntiga && a.fundo) {
    try {
      fundoApp = {
        tipo: 'imagem',
        imagem: await guardarImagem(join(pastaFundos(), a.fundo)),
        ajuste
      }
    } catch (e) {
      // a imagem de fundo sumiu ou está estragada: avisa e o fundo volta ao padrão
      registrarErro('aparencia.ts', 'guardar a imagem do fundo antigo do app')(e)
      avisarFundo(t('p.aparencia.aImagemDeFundoDo'))
    }
  }
  return { ...a, fundoApp }
}

// ---------- Screenshots do Minecraft ----------

async function nomesDosScreenshots(): Promise<string[]> {
  let nomes: string[]
  try {
    nomes = (await readdir(pastaScreenshots())).filter((n) => /\.(png|jpe?g)$/i.test(n))
  } catch {
    return [] // o jogo nunca tirou print neste PC
  }
  const comData = await Promise.all(
    nomes.map(async (nome) => ({
      nome,
      quando: (await stat(join(pastaScreenshots(), nome))).mtimeMs
    }))
  )
  return comData.sort((a, b) => b.quando - a.quando).map((s) => s.nome)
}

// Os prints mais recentes, como miniaturas pequenas (JPEG de 400px) para a tela não pesar.
export async function listarScreenshots(): Promise<Screenshot[]> {
  const nomes = (await nomesDosScreenshots()).slice(0, MAX_SCREENSHOTS)
  const lista: Screenshot[] = []
  for (const nome of nomes) {
    const imagem = nativeImage.createFromPath(join(pastaScreenshots(), nome))
    if (imagem.isEmpty()) continue
    const pequena = imagem.resize({ width: 400, quality: 'good' })
    lista.push({
      nome,
      miniatura: `data:image/jpeg;base64,${pequena.toJPEG(75).toString('base64')}`
    })
  }
  return lista
}

export async function usarScreenshotComoFundo(valor: unknown): Promise<string> {
  const nome = typeof valor === 'string' ? basename(valor) : ''
  if (!nome || !(await nomesDosScreenshots()).includes(nome)) {
    throw new ErroApp(t('p.aparencia.essePrintNaoExisteMais'))
  }
  return guardarImagem(join(pastaScreenshots(), nome))
}
