// Posição da camada flutuante (Flutuante.tsx), sem tela: testada em tests/posicaoFlutuante.test.ts.

const MARGEM = 8 // distância mínima das bordas da janela
const VAO = 4 // distância do elemento que abriu

// direita (Passo 62): ao lado do elemento, como o balão do tour ao lado da barra lateral.
export type LadoFlutuante = 'baixo' | 'cima' | 'direita'

export interface Posicao {
  top: number
  left: number
  maxHeight: number
  minWidth?: number
  cima: boolean
  direita?: boolean
}

// Onde a camada cabe: embaixo (ou em cima, se preferir), virando quando o outro lado tem mais espaço.
export function calcularPosicao(
  r: { top: number; bottom: number; left: number; right: number; width: number },
  conteudo: { altura: number; largura: number },
  janela: { largura: number; altura: number },
  lado: LadoFlutuante,
  alinhar: 'inicio' | 'fim' | 'centro',
  // Passo 53: a área que rola em volta (o espaço vai até a borda dela, não da janela).
  area: { top: number; bottom: number } = { top: 0, bottom: janela.altura }
): Omit<Posicao, 'minWidth'> {
  if (lado === 'direita') return aoLado(r, conteudo, janela)
  const baixo = Math.min(janela.altura, area.bottom) - r.bottom - VAO - MARGEM
  const cima = r.top - Math.max(0, area.top) - VAO - MARGEM
  const paraCima =
    lado === 'cima'
      ? !(cima < conteudo.altura && baixo > cima)
      : baixo < conteudo.altura && cima > baixo
  const maxHeight = Math.max(48, paraCima ? cima : baixo)
  const altura = Math.min(conteudo.altura, maxHeight)
  const left = Math.min(
    Math.max(
      MARGEM,
      alinhar === 'fim'
        ? r.right - conteudo.largura
        : alinhar === 'centro'
          ? r.left + r.width / 2 - conteudo.largura / 2
          : r.left
    ),
    Math.max(MARGEM, janela.largura - conteudo.largura - MARGEM)
  )
  return { top: paraCima ? r.top - VAO - altura : r.bottom + VAO, left, maxHeight, cima: paraCima }
}

// Ao lado direito, a VAO_LADO do elemento (o anel de destaque em volta dele fica livre). A altura
// começa na do elemento e sobe o que for preciso para caber na janela. Nunca cobre o elemento.
const VAO_LADO = 12
function aoLado(
  r: { top: number; right: number },
  conteudo: { altura: number },
  janela: { altura: number }
): Omit<Posicao, 'minWidth'> {
  const maxHeight = Math.max(48, janela.altura - 2 * MARGEM)
  const altura = Math.min(conteudo.altura, maxHeight)
  const top = Math.min(Math.max(MARGEM, r.top), janela.altura - MARGEM - altura)
  return { top, left: r.right + VAO_LADO, maxHeight, cima: false, direita: true }
}
