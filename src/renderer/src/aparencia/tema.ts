import { ALTURA, ARTE, LARGURA } from '../fundo/biomas'
import { BIOMAS, type Bioma } from '../../../shared/tipos'
import type { TemaApp, TemaEfetivo } from '../../../shared/temaRegras'

// Tema e bioma na página (Passo 53). O tokens.css tem as cores de cada tema em [data-tema]; aqui só
// trocamos os atributos do <html>. O bioma só vale no tema Minecraft (o céu atrás das telas).

const CHAVE_BIOMA = 'hubsquare-bioma'
const CHAVE_TEMA = 'hubsquare-tema'
const TEMAS: TemaEfetivo[] = ['minecraft', 'escuro', 'claro']

// Variáveis que versões antigas punham direto no <html> (style). Um style no <html> vence o
// [data-tema], então elas saem uma vez ao abrir.
const ANTIGAS = [
  '--accent',
  '--accent-hover',
  '--accent-shadow',
  '--accent-text',
  '--vidro-alfa',
  '--accent-legivel',
  '--perigo-legivel',
  '--atencao-legivel',
  '--online-legivel',
  '--logo-nome-hub',
  '--logo-nome-square'
]

// Antes de desenhar a tela: a última escolha de tema e o bioma, para não piscar outro até as
// preferências chegarem. Primeira abertura ou "Seguir o Windows": o Windows de agora.
export function aplicarTemaGuardado(): void {
  const raiz = document.documentElement
  for (const v of ANTIGAS) raiz.style.removeProperty(v)
  try {
    const tema = localStorage.getItem(CHAVE_TEMA) as TemaEfetivo | null
    raiz.dataset.tema = tema && TEMAS.includes(tema) ? tema : temaDoWindows()
    const b = localStorage.getItem(CHAVE_BIOMA)
    if (BIOMAS.includes(b as Bioma)) raiz.dataset.bioma = b!
  } catch {
    raiz.dataset.tema = temaDoWindows() // sem armazenamento: segue o Windows até as preferências chegarem
  }
}

export const temaDoWindows = (): TemaEfetivo =>
  matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'

// Troca o tema na hora. Com "suave", as cores passam em 180 ms (main.css › .trocando-tema).
// Guarda a escolha (pode ser "sistema"), não o tema resolvido: o Windows muda com o app fechado.
let fimDaTroca: ReturnType<typeof setTimeout> | undefined
export function aplicarTema(tema: TemaEfetivo, escolha: TemaApp, suave: boolean): void {
  const raiz = document.documentElement
  try {
    localStorage.setItem(CHAVE_TEMA, escolha)
  } catch {
    // sem armazenamento: só não lembra na próxima abertura
  }
  if (raiz.dataset.tema === tema) return
  if (suave) {
    raiz.classList.add('trocando-tema')
    clearTimeout(fimDaTroca)
    fimDaTroca = setTimeout(() => raiz.classList.remove('trocando-tema'), 220)
  }
  raiz.dataset.tema = tema
}

export function aplicarBioma(bioma: Bioma): void {
  const raiz = document.documentElement
  raiz.dataset.bioma = bioma
  // A arte do bioma como imagem, para os banners e miniaturas sem imagem própria (.banner-padrao).
  const tela = document.createElement('canvas')
  tela.width = LARGURA
  tela.height = ALTURA
  const c = tela.getContext('2d')
  if (c) {
    ARTE[bioma].desenhar(c)
    raiz.style.setProperty('--arte-bioma', `url(${tela.toDataURL()})`)
  }
  try {
    localStorage.setItem(CHAVE_BIOMA, bioma)
  } catch {
    // sem armazenamento: só não lembra na próxima abertura
  }
}
