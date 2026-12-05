import assert from 'node:assert/strict'
import { test } from 'node:test'
import { outraParada, paradasDoTour } from '../src/shared/tourRegras'

test('tour completo: as 6 paradas na ordem da barra lateral', () => {
  assert.deepEqual(
    paradasDoTour(false).map((p) => p.pagina),
    ['Início', 'Servidores', 'Jogar', 'Instalações', 'Explorar', 'Configurações']
  )
})

test('modo só de jogo: sem Servidores, 5 paradas', () => {
  const p = paradasDoTour(true)
  assert.equal(p.length, 5)
  assert.ok(!p.some((x) => x.pagina === 'Servidores'))
})

test('setas e botões não passam do começo nem do fim', () => {
  assert.equal(outraParada(0, -1, 6), 0)
  assert.equal(outraParada(0, 1, 6), 1)
  assert.equal(outraParada(5, 1, 6), 5)
  assert.equal(outraParada(3, -1, 5), 2)
})
