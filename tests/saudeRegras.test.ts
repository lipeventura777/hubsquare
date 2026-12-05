import { test } from 'node:test'
import assert from 'node:assert/strict'
import { velocidadeDoServidor } from '../src/shared/saudeRegras'

test('velocidade: 20 e 18 TPS são normais, 17,9 já é lento, abaixo de 12 é muito lento', () => {
  assert.equal(velocidadeDoServidor(20), 'normal')
  assert.equal(velocidadeDoServidor(18), 'normal')
  assert.equal(velocidadeDoServidor(17.9), 'lento')
  assert.equal(velocidadeDoServidor(12), 'lento')
  assert.equal(velocidadeDoServidor(11.9), 'muitoLento')
  assert.equal(velocidadeDoServidor(0), 'muitoLento')
})

test('velocidade: sem TPS (software não informa) ou valor inválido fica sem dado', () => {
  assert.equal(velocidadeDoServidor(null), 'semDado')
  assert.equal(velocidadeDoServidor(Number.NaN), 'semDado')
})
