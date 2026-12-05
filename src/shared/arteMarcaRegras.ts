// O nome HubSquare em arte de texto: o cubo da logo e as letras em blocos. Usado na página do
// navegador no fim do login e no topo dos consoles do app (console do servidor e Registro de
// eventos). Seis linhas da mesma largura.

export type CorArte = 'topo' | 'hub' | 'square'
export interface TrechoArte {
  texto: string
  cor: CorArte
  fundo?: CorArte // célula com duas cores: a de cima no texto (▀) e a de baixo no fundo
}

// Cubo em pixel art, só com as arestas: o topo é um paralelogramo que segue as arestas do
// quadrado, a face da frente é a do H (H, verde), o lado é a do S (S, azul) e T é o topo.
// Faces vazias. 12 linhas de pixel viram 6 linhas de texto com meios-blocos.
const PIXELS = [
  '....TTTTTTTTTTSS',
  '..TT........TTSS',
  '.TT........TT.SS',
  'HHHHHHHHHHH...SS',
  'HH.......HH...SS',
  'HH.......HH...SS',
  'HH.......HH...SS',
  'HH.......HH...SS',
  'HH.......HH...SS',
  'HH.......HH.SS..',
  'HH.......HHSS...',
  'HHHHHHHHHHH.....'
]
const COR_DO_PIXEL: Record<string, CorArte> = { T: 'topo', H: 'hub', S: 'square' }

// Uma célula de texto a partir de dois pixels (o de cima e o de baixo).
function celula(cima: string, baixo: string): TrechoArte {
  const a = COR_DO_PIXEL[cima]
  const b = COR_DO_PIXEL[baixo]
  if (a && b) return a === b ? { texto: '█', cor: a } : { texto: '▀', cor: a, fundo: b }
  if (a) return { texto: '▀', cor: a }
  if (b) return { texto: '▄', cor: b }
  return { texto: ' ', cor: 'topo' }
}

// Junta células vizinhas iguais; espaço entra no trecho anterior quando ele não tem fundo.
function trechosDoCubo(linha: number): TrechoArte[] {
  const trechos: TrechoArte[] = []
  const cima = [...PIXELS[linha * 2]]
  const baixo = [...PIXELS[linha * 2 + 1]]
  cima.forEach((c, i) => {
    const nova = celula(c, baixo[i])
    const ultimo = trechos.at(-1)
    const vazio = nova.texto === ' '
    if (ultimo && !ultimo.fundo && !nova.fundo && (vazio || ultimo.cor === nova.cor))
      ultimo.texto += nova.texto
    else trechos.push(nova)
  })
  return trechos
}

// "Hub" e "Square" em blocos (fonte ANSI Shadow, letra a letra).
const HUB = [
  '██╗  ██╗██╗   ██╗██████╗ ',
  '██║  ██║██║   ██║██╔══██╗',
  '███████║██║   ██║██████╔╝',
  '██╔══██║██║   ██║██╔══██╗',
  '██║  ██║╚██████╔╝██████╔╝',
  '╚═╝  ╚═╝ ╚═════╝ ╚═════╝ '
]
const SQUARE = [
  '███████╗ ██████╗ ██╗   ██╗ █████╗ ██████╗ ███████╗',
  '██╔════╝██╔═══██╗██║   ██║██╔══██╗██╔══██╗██╔════╝',
  '███████╗██║   ██║██║   ██║███████║██████╔╝█████╗  ',
  '╚════██║██║▄▄ ██║██║   ██║██╔══██║██╔══██╗██╔══╝  ',
  '███████║╚██████╔╝╚██████╔╝██║  ██║██║  ██║███████╗',
  '╚══════╝ ╚══▀▀═╝  ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝'
]

export function linhasDaArte(): TrechoArte[][] {
  return HUB.map((_, i) => [
    ...trechosDoCubo(i),
    { texto: '  ', cor: 'hub' },
    { texto: HUB[i], cor: 'hub' },
    { texto: SQUARE[i], cor: 'square' }
  ])
}

// Largura de cada linha em caracteres (para a fonte caber na caixa).
export const LARGURA_DA_ARTE = PIXELS[0].length + 2 + HUB[0].length + SQUARE[0].length
