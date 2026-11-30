import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dicaDaBandeja, modeloDaBandeja } from '../src/shared/bandejaRegras.ts'
import type { EstadoServidor } from '../src/shared/tipos.ts'

// Menu da bandeja: os cinco itens, e o do servidor muda com o estado.

const acoes = (estado: EstadoServidor): (string | null)[] =>
  modeloDaBandeja(estado).map((i) => (i.tipo === 'separador' ? '-' : i.acao))

test('servidor desligado: abrir, ligar, separador, relatar e sair', () => {
  assert.deepEqual(acoes('desligado'), ['abrir', 'ligarServidor', '-', 'relatar', 'sair'])
})

test('servidor ligado: o item do servidor desliga', () => {
  assert.deepEqual(acoes('ligado'), ['abrir', 'desligarServidor', '-', 'relatar', 'sair'])
})

test('ligando e desligando: o item do servidor só avisa, desabilitado e sem ação', () => {
  for (const estado of ['ligando', 'desligando'] as const) {
    const item = modeloDaBandeja(estado)[1]
    assert.equal(item.tipo, 'item')
    if (item.tipo === 'item') {
      assert.equal(item.acao, null)
      assert.equal(item.habilitado, false)
    }
  }
})

test('os itens de ação ficam habilitados em todos os estados', () => {
  for (const estado of ['desligado', 'ligando', 'ligado', 'desligando'] as const) {
    for (const item of modeloDaBandeja(estado)) {
      if (item.tipo === 'item' && item.acao !== null && item.acao !== 'ligarServidor') {
        assert.equal(item.habilitado, true, `${estado}: ${item.acao}`)
      }
    }
  }
})

test('a dica diz o estado do servidor', () => {
  assert.match(dicaDaBandeja('ligado'), /ligado/)
  assert.match(dicaDaBandeja('desligado'), /desligado/)
  assert.match(dicaDaBandeja('ligando'), /ligando/)
})
