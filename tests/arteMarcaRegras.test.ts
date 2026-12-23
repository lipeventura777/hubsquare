import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LARGURA_DA_ARTE, linhasDaArte } from '../src/shared/arteMarcaRegras'

// Passo 75 (B1): a arte do topo no estilo Compacto. Logo dos dois quadrados em meio-bloco (6 pixels,
// 3 linhas), dois espaços e HUBSQUARE em letra de pixel 5x5 em meio-bloco.

const texto = (linha: { texto: string }[]): string => linha.map((p) => p.texto).join('')

test('Compacto: 3 linhas da mesma largura, 63 caracteres', () => {
  const linhas = linhasDaArte()
  assert.equal(linhas.length, 3)
  for (const l of linhas) assert.equal(texto(l).length, LARGURA_DA_ARTE)
  assert.equal(LARGURA_DA_ARTE, 63)
})

test('Compacto: só meio-bloco, nenhum caractere de contorno', () => {
  const tudo = linhasDaArte().map(texto).join('')
  assert.equal(/[╗╔═║╝╚]/.test(tudo), false)
  assert.equal(/^[ ▀▄█]+$/.test(tudo), true)
})

test('Compacto: os dois quadrados à esquerda, Hub no verde-azulado e Square no âmbar', () => {
  const [primeira] = linhasDaArte()
  // A logo: 6 colunas com as cores dos dois quadrados e do miolo.
  const cores = new Set(linhasDaArte().flatMap((l) => l.flatMap((p) => [p.cor, p.fundo])))
  for (const c of ['teal', 'ambar', 'miolo', 'hub', 'square']) assert.ok(cores.has(c as never), c)
  // Depois da logo e dos dois espaços, o H de Hub; o S de Square vem depois de HUB.
  let col = 0
  const corNa = (alvo: number): string | undefined => {
    col = 0
    for (const p of primeira) {
      if (alvo < col + p.texto.length) return p.texto[alvo - col] === ' ' ? 'vazio' : p.cor
      col += p.texto.length
    }
    return undefined
  }
  assert.equal(corNa(8), 'hub') // H começa na coluna 8 (6 da logo + 2 espaços)
  assert.equal(corNa(8 + 3 * 6 + 1 + 1), 'square') // S: 3 letras de 6 colunas + 1 a mais
})
