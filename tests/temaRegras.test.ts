import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  corDaJanela,
  ehTemaApp,
  fonteDoTemaNativo,
  tamanhoValido,
  temaAoLer,
  temaEfetivo
} from '../src/shared/temaRegras.ts'

test('preferência salva vale sempre, para quem já usa e para instalação nova', () => {
  for (const tema of ['minecraft', 'escuro', 'claro', 'sistema'] as const) {
    assert.deepEqual(temaAoLer(tema, true), { tema, oferecerMinecraft: false })
    assert.deepEqual(temaAoLer(tema, false), { tema, oferecerMinecraft: false })
  }
})

test('quem já usa o app e nunca escolheu fica no Minecraft, sem oferta', () => {
  assert.deepEqual(temaAoLer(undefined, true), { tema: 'minecraft', oferecerMinecraft: false })
  assert.deepEqual(temaAoLer('roxo', true), { tema: 'minecraft', oferecerMinecraft: false })
})

test('instalação nova segue o Windows e oferece o Minecraft uma vez', () => {
  assert.deepEqual(temaAoLer(undefined, false), { tema: 'sistema', oferecerMinecraft: true })
  assert.deepEqual(temaAoLer(null, false), { tema: 'sistema', oferecerMinecraft: true })
})

test('seguir o Windows vira Escuro ou Claro; os outros temas não mudam', () => {
  assert.equal(temaEfetivo('sistema', true), 'escuro')
  assert.equal(temaEfetivo('sistema', false), 'claro')
  for (const tema of ['minecraft', 'escuro', 'claro'] as const) {
    assert.equal(temaEfetivo(tema, true), tema)
    assert.equal(temaEfetivo(tema, false), tema)
  }
})

test('ehTemaApp só aceita os quatro nomes', () => {
  assert.ok(ehTemaApp('claro'))
  assert.ok(!ehTemaApp('Claro'))
  assert.ok(!ehTemaApp(1))
})

test('tamanho da interface: 90, 100, 115 e 130%; o resto vira 100%', () => {
  for (const v of [0.9, 1, 1.15, 1.3]) assert.equal(tamanhoValido(v), v)
  for (const v of [0, 1.2, 2, '1', null, undefined]) assert.equal(tamanhoValido(v), 1)
})

test('tema nativo do Electron e cor da janela acompanham o tema', () => {
  assert.equal(fonteDoTemaNativo('sistema'), 'system')
  assert.equal(fonteDoTemaNativo('claro'), 'light')
  assert.equal(fonteDoTemaNativo('escuro'), 'dark')
  assert.equal(fonteDoTemaNativo('minecraft'), 'dark')
  assert.equal(corDaJanela('claro'), '#f3f4f6')
  assert.equal(corDaJanela('escuro'), '#0e1014')
})
