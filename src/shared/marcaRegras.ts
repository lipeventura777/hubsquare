// Marca do HubSquare (DESIGN.md 1.1), sem DOM e sem import: testada em tests/marca.test.ts e usada
// também pelo scripts/gerar-icone.mjs. A logo são dois quadrados numa grade de 16: o verde-azulado
// em cima à esquerda, o âmbar por cima dele embaixo à direita e o miolo escuro onde os dois se
// cruzam. A versão CLARA (para fundo claro) tem um contorno escuro de 1 unidade no quadrado âmbar,
// porque o âmbar sozinho não chega a 3:1 sobre fundo claro.

export const CORES_DA_LOGO = {
  teal: '#1f8a94',
  ambar: '#e2a93b',
  miolo: '#0f3138',
  contorno: '#0f3138'
} as const

export type VersaoDaLogo = 'escura' | 'clara'
export type CorDaLogo = keyof typeof CORES_DA_LOGO

export interface Retangulo {
  x: number
  y: number
  largura: number
  altura: number
  cor: CorDaLogo
}

// Os retângulos na grade de 16, na ordem de desenho (o de baixo primeiro).
export function retangulosDaGrade(versao: VersaoDaLogo): Retangulo[] {
  const r = (x: number, y: number, l: number, a: number, cor: CorDaLogo): Retangulo => ({
    x,
    y,
    largura: l,
    altura: a,
    cor
  })
  return [
    r(0, 0, 11, 11, 'teal'),
    ...(versao === 'clara'
      ? [r(5, 5, 11, 11, 'contorno'), r(6, 6, 9, 9, 'ambar')]
      : [r(5, 5, 11, 11, 'ambar')]),
    r(5, 5, 6, 6, 'miolo')
  ]
}

// Regra de tamanho: cada borda da grade cai no pixel inteiro mais perto, para a logo ficar nítida
// em qualquer tamanho (16, 20, 24, 32, 40, 48...). O contorno da clara tem a mesma espessura nos
// quatro lados: meia unidade arredondada, nunca menos de 1 px (1 px até 40 px, 8 px em 256).
export function retangulosNoTamanho(versao: VersaoDaLogo, tamanho: number): Retangulo[] {
  const px = (u: number): number => Math.round((u * tamanho) / 16)
  const [teal, ambar, miolo] = retangulosDaGrade('escura').map((g) => {
    const x = px(g.x)
    const y = px(g.y)
    return { ...g, x, y, largura: px(g.x + g.largura) - x, altura: px(g.y + g.altura) - y }
  })
  if (versao === 'escura') return [teal, ambar, miolo]
  const e = Math.max(1, Math.round(tamanho / 32))
  const dentro = {
    x: ambar.x + e,
    y: ambar.y + e,
    largura: ambar.largura - 2 * e,
    altura: ambar.altura - 2 * e
  }
  return [teal, { ...ambar, cor: 'contorno' }, { ...dentro, cor: 'ambar' }, miolo]
}

// O SVG da logo no tamanho pedido. Com "cores", cada cor pode virar outra coisa (o app troca o
// contorno por uma variável do tema).
export function svgDaLogo(
  versao: VersaoDaLogo,
  tamanho: number,
  cores: Partial<Record<CorDaLogo, string>> = {}
): string {
  const rets = retangulosNoTamanho(versao, tamanho)
    .map(
      (r) =>
        `<rect x="${r.x}" y="${r.y}" width="${r.largura}" height="${r.altura}" fill="${cores[r.cor] ?? CORES_DA_LOGO[r.cor]}"/>`
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tamanho} ${tamanho}" width="${tamanho}" height="${tamanho}" shape-rendering="crispEdges">${rets}</svg>`
}

// Contraste WCAG entre duas cores #rrggbb (sem import, para o gerador de ícones usar também).
function luminancia(cor: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(cor.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrasteEntre(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

// Cada cor da borda de fora da logo precisa de 3:1 sobre o fundo (WCAG 1.4.11).
export const MIN_CONTRASTE_LOGO = 3

// A versão para um fundo: a escura enquanto o âmbar já tem 3:1 sobre ele; senão, a clara.
export const versaoDaLogo = (fundo: string): VersaoDaLogo =>
  contrasteEntre(CORES_DA_LOGO.ambar, fundo) >= MIN_CONTRASTE_LOGO ? 'escura' : 'clara'
