import assert from 'node:assert/strict'
import { test } from 'node:test'
import { binsSemServidor } from '../src/shared/sobrasRegras'

test('binsSemServidor: só apaga o .bin de um id que não existe mais', () => {
  const nomes = ['vivo.bin', 'apagado.bin', 'outro-vivo.bin', 'nota.txt', 'x.bin.tmp']
  assert.deepEqual(binsSemServidor(nomes, ['vivo', 'outro-vivo']), ['apagado.bin'])
})

test('binsSemServidor: com todos os servidores vivos, nada sai', () => {
  assert.deepEqual(binsSemServidor(['a.bin', 'b.bin'], ['a', 'b']), [])
})

test('binsSemServidor: sem nenhum servidor, saem todos os .bin', () => {
  assert.deepEqual(binsSemServidor(['a.bin', 'b.txt'], []), ['a.bin'])
})
