import { readFileSync } from 'node:fs'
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
  assert.equal(corDaJanela('claro'), '#e8e6e0')
  assert.equal(corDaJanela('escuro'), '#16181a')
})

// Passo 74: a cor da janela é o --fundo do tema; se o tokens.css mudar, a janela não pisca na antiga.
test('cor da janela igual ao --fundo do tokens.css no Escuro e no Claro', () => {
  const css = readFileSync('src/renderer/src/assets/tokens.css', 'utf8')
  for (const tema of ['escuro', 'claro'] as const) {
    const bloco = css.split(`[data-tema='${tema}']`)[1].split('}')[0]
    const fundo = /--fundo:\s*(#[0-9a-f]{6})/i.exec(bloco)?.[1]
    assert.equal(corDaJanela(tema), fundo, tema)
  }
})
