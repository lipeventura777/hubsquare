import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  alfaNecessario,
  hex,
  piorContraste,
  superficies,
  type Rgb
} from '../src/shared/contrasteRegras.ts'

// Regras puras de contraste (Fase V1). O contraste dos três temas está em contrasteTemas.test.ts.

test('regra: o vidro fica mais opaco até o texto ter 4,5:1', () => {
  const branco: Rgb = [255, 255, 255]
  const vidro = { cores: [[12, 20, 28] as Rgb], textos: [hex('#f8fafc')] }
  const a = alfaNecessario(vidro, [branco], 0.42)
  assert.ok(a > 0.42 && a < 1)
  assert.ok(piorContraste(vidro.textos, superficies(vidro, a, [branco])) >= 4.5)
  assert.ok(piorContraste(vidro.textos, superficies(vidro, a - 0.01, [branco])) < 4.5)
  // Fundo que já dá contraste: fica na opacidade do bioma.
  assert.equal(alfaNecessario(vidro, [[0, 0, 0]], 0.42), 0.42)
})
