import { test } from 'node:test'
import assert from 'node:assert/strict'
import { precisaLigarOnlineMode } from '../src/shared/onlineModeRegras'

test('online-mode: só "true" (sem diferenciar maiúsculas) conta como ligado; sem a linha vale o padrão', () => {
  assert.equal(precisaLigarOnlineMode(undefined), false)
  assert.equal(precisaLigarOnlineMode('true'), false)
  assert.equal(precisaLigarOnlineMode(' TRUE '), false)
  assert.equal(precisaLigarOnlineMode('false'), true)
  assert.equal(precisaLigarOnlineMode('False'), true)
  assert.equal(precisaLigarOnlineMode(''), true)
  assert.equal(precisaLigarOnlineMode('0'), true)
})
