import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAXIMO_GUARDADOS,
  guardadoServe,
  lerGuardados,
  paraGravar,
  type GuardadoJar
} from '../src/shared/cacheJarRegras.ts'

const SHA = 'a'.repeat(40)

test('cache dos .jar: arquivo igual usa o guardado; tamanho ou data diferente lê de novo', () => {
  const g: GuardadoJar = { tamanho: 100, mtimeMs: 5, sha1: SHA, meta: null }
  assert.equal(guardadoServe(g, { tamanho: 100, mtimeMs: 5 }), true)
  assert.equal(guardadoServe(g, { tamanho: 101, mtimeMs: 5 }), false)
  assert.equal(guardadoServe(g, { tamanho: 100, mtimeMs: 6 }), false)
  assert.equal(guardadoServe(undefined, { tamanho: 100, mtimeMs: 5 }), false)
})

test('cache dos .jar: lê só entradas no formato certo e guarda "sem metadados" (null)', () => {
  const texto = JSON.stringify({
    'C:/a.jar': { tamanho: 1, mtimeMs: 2, sha1: SHA, meta: null },
    'C:/b.jar': { tamanho: 1, mtimeMs: 2, meta: { ids: ['b'] } },
    'C:/ruim.jar': { tamanho: '1', mtimeMs: 2 },
    'C:/hash.jar': { tamanho: 1, mtimeMs: 2, sha1: 'nao-e-hash' }
  })
  const lidos = lerGuardados(texto)
  assert.deepEqual([...lidos.keys()], ['C:/a.jar', 'C:/b.jar'])
  assert.equal('meta' in lidos.get('C:/a.jar')!, true)
  assert.equal(lidos.get('C:/a.jar')!.meta, null)
  assert.deepEqual(lidos.get('C:/b.jar')!.meta, { ids: ['b'] })
  assert.equal(lerGuardados('{estragado').size, 0)
  assert.equal(lerGuardados('[1,2]').size, 0)
})

test('cache dos .jar: grava no máximo os usados por último', () => {
  const m = new Map<string, GuardadoJar>()
  for (let i = 0; i < MAXIMO_GUARDADOS + 10; i++) m.set(`j${i}`, { tamanho: i, mtimeMs: i })
  const g = paraGravar(m)
  assert.equal(Object.keys(g).length, MAXIMO_GUARDADOS)
  assert.equal(Object.keys(g)[0], 'j10')
})
