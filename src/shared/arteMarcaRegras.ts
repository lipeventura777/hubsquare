// O nome HubSquare em arte de texto: os dois quadrados da logo e as letras em blocos. Usado na página do
// navegador no fim do login e no topo dos consoles do app (console do servidor e Registro de
// eventos). Três linhas da mesma largura (estilo Compacto).

export type CorArte = 'teal' | 'ambar' | 'miolo' | 'hub' | 'square'
export interface TrechoArte {
  texto: string
  cor: CorArte
  fundo?: CorArte // célula com duas cores: a de cima no texto (▀) e a de baixo no fundo
}

// Passo 75 (estilo Compacto, escolha do Felipe): tudo em meio-bloco, 2 pixels por linha de texto.
// A logo dos dois quadrados na grade de 6 (T é o verde-azulado, A o âmbar e M o miolo): 3 linhas.
const LOGO = ['TTTT..', 'TTTT..', 'TTMMAA', 'TTMMAA', '..AAAA', '..AAAA']

// HUBSQUARE em letra de pixel 5x5: cada letra 5 colunas e 1 de espaço, mais 1 entre HUB e SQUARE.
// h é pixel de "Hub", s de "Square". 5 pixels de altura: a última meia linha fica vazia.
const LETRAS: Record<string, string[]> = {
  H: ['X...X', 'X...X', 'XXXXX', 'X...X', 'X...X'],
  U: ['X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
  B: ['XXXX.', 'X...X', 'XXXX.', 'X...X', 'XXXX.'],
  S: ['.XXXX', 'X....', '.XXX.', '....X', 'XXXX.'],
  Q: ['.XXX.', 'X...X', 'X...X', 'X..X.', '.XX.X'],
  A: ['.XXX.', 'X...X', 'XXXXX', 'X...X', 'X...X'],
  R: ['XXXX.', 'X...X', 'XXXX.', 'X..X.', 'X...X'],
  E: ['XXXXX', 'X....', 'XXXX.', 'X....', 'XXXXX']
}
const NOME = [0, 1, 2, 3, 4, 5].map((r) =>
  [...'HUBSQUARE']
    .map((l, i) => {
      const linha = (LETRAS[l][r] ?? '.....').replace(/X/g, i < 3 ? 'h' : 's')
      return linha + '.' + (i === 2 ? '.' : '')
    })
    .join('')
)
const COR_DO_PIXEL: Record<string, CorArte> = {
  T: 'teal',
  A: 'ambar',
  M: 'miolo',
  h: 'hub',
  s: 'square'
}

// Uma célula de texto a partir de dois pixels (o de cima e o de baixo).
function celula(cima: string, baixo: string): TrechoArte {
  const a = COR_DO_PIXEL[cima]
  const b = COR_DO_PIXEL[baixo]
  if (a && b) return a === b ? { texto: '█', cor: a } : { texto: '▀', cor: a, fundo: b }
  if (a) return { texto: '▀', cor: a }
  if (b) return { texto: '▄', cor: b }
  return { texto: ' ', cor: 'teal' }
}

// Junta células vizinhas iguais; espaço entra no trecho anterior quando ele não tem fundo.
function trechos(pixels: string[], linha: number): TrechoArte[] {
  const lista: TrechoArte[] = []
  const cima = [...pixels[linha * 2]]
  const baixo = [...pixels[linha * 2 + 1]]
  cima.forEach((c, i) => {
    const nova = celula(c, baixo[i])
    const ultimo = lista.at(-1)
    const vazio = nova.texto === ' '
    if (ultimo && !ultimo.fundo && !nova.fundo && (vazio || ultimo.cor === nova.cor))
      ultimo.texto += nova.texto
    else lista.push(nova)
  })
  return lista
}

export function linhasDaArte(): TrechoArte[][] {
  return [0, 1, 2].map((i) => [
    ...trechos(LOGO, i),
    { texto: '  ', cor: 'hub' },
    ...trechos(NOME, i)
  ])
}

// Largura de cada linha em caracteres (para a fonte caber na caixa).
export const LARGURA_DA_ARTE = LOGO[0].length + 2 + NOME[0].length
