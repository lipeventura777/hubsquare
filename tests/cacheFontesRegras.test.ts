import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FONTES } from '../src/shared/fontes'
import { podeGuardar, podePreBuscar } from '../src/shared/cacheFontesRegras'

test('CurseForge: nada é guardado nem buscado adiantado', () => {
  assert.equal(podeGuardar('curseforge'), false)
  assert.equal(podePreBuscar('curseforge'), false)
})

test('Modrinth e Hangar continuam com o cache e a pré-busca', () => {
  for (const f of FONTES.filter((x) => x !== 'curseforge')) {
    assert.equal(podeGuardar(f), true, f)
    assert.equal(podePreBuscar(f), true, f)
  }
})
