import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ehEnderecoDoApp, type PaginaDoApp } from '../src/shared/enderecoAppRegras'
import { DOMINIOS_CONHECIDOS, decidirLink } from '../src/shared/linksExternosRegras'

const producao: PaginaDoApp = {
  dev: null,
  producao: 'file:///E:/Meu%20App/out/renderer/index.html'
}
const dev: PaginaDoApp = { dev: 'http://localhost:5173', producao: producao.producao }

test('produção: só o index.html do app (com ou sem busca e #)', () => {
  assert.equal(ehEnderecoDoApp('file:///E:/Meu%20App/out/renderer/index.html', producao), true)
  assert.equal(ehEnderecoDoApp('file:///e:/meu app/out/renderer/index.html#/jogar', producao), true)
  assert.equal(ehEnderecoDoApp('file:///E:/Meu%20App/out/renderer/index.html?a=1', producao), true)
})

test('produção: file:// de fora, de rede e outras páginas não são o app', () => {
  assert.equal(ehEnderecoDoApp('file:///C:/Windows/win.ini', producao), false)
  assert.equal(ehEnderecoDoApp('file:///E:/Meu%20App/out/renderer/outro.html', producao), false)
  assert.equal(
    ehEnderecoDoApp('file://servidor/E:/Meu%20App/out/renderer/index.html', producao),
    false
  )
  assert.equal(ehEnderecoDoApp('http://localhost:5173/', producao), false)
})

test('desenvolvimento: só a origem do Vite', () => {
  assert.equal(ehEnderecoDoApp('http://localhost:5173/', dev), true)
  assert.equal(ehEnderecoDoApp('http://localhost:5173/index.html#/x', dev), true)
  assert.equal(ehEnderecoDoApp('http://localhost:5174/', dev), false)
  assert.equal(ehEnderecoDoApp('https://localhost:5173/', dev), false)
  assert.equal(ehEnderecoDoApp('http://127.0.0.1:5173/', dev), false)
  assert.equal(ehEnderecoDoApp('file:///E:/Meu%20App/out/renderer/index.html', dev), false)
})

test('data:, javascript:, vazio e lixo nunca são o app', () => {
  for (const pagina of [producao, dev]) {
    assert.equal(ehEnderecoDoApp('data:text/html,<h1>oi</h1>', pagina), false)
    assert.equal(ehEnderecoDoApp('javascript:alert(1)', pagina), false)
    assert.equal(ehEnderecoDoApp('about:blank', pagina), false)
    assert.equal(ehEnderecoDoApp('', pagina), false)
    assert.equal(ehEnderecoDoApp('não é endereço', pagina), false)
  }
})

test('links: domínio conhecido abre, subdomínio também, outro pede confirmação', () => {
  assert.deepEqual(decidirLink('https://modrinth.com/mod/sodium'), {
    acao: 'abrir',
    dominio: 'modrinth.com'
  })
  assert.equal(decidirLink('https://www.curseforge.com/x').acao, 'abrir')
  assert.equal(decidirLink('https://help.minecraft.net/').acao, 'abrir')
  assert.equal(decidirLink('https://HANGAR.papermc.io/a').acao, 'abrir')
  assert.deepEqual(decidirLink('https://exemplo.test/x'), {
    acao: 'confirmar',
    dominio: 'exemplo.test'
  })
})

test('links: domínio parecido ou enganoso não passa como conhecido', () => {
  assert.equal(decidirLink('https://evilmodrinth.com/').acao, 'confirmar')
  assert.equal(decidirLink('https://modrinth.com.evil.test/').acao, 'confirmar')
  assert.equal(decidirLink('https://modrinth.com@evil.test/').acao, 'bloquear')
  assert.equal(decidirLink('https://user:senha@modrinth.com/').acao, 'bloquear')
})

test('links: só https; o resto é bloqueado', () => {
  for (const u of [
    'http://modrinth.com/',
    'file:///C:/Windows/win.ini',
    'javascript:alert(1)',
    'data:text/html,oi',
    'ms-windows-store://pdp',
    'mailto:a@b.c',
    '',
    'sem endereço'
  ]) {
    assert.equal(decidirLink(u).acao, 'bloquear', u)
  }
})

test('a lista de domínios tem tudo o que o passo pediu', () => {
  for (const d of [
    'modrinth.com',
    'curseforge.com',
    'hangar.papermc.io',
    'github.com',
    'minecraft.net',
    'help.minecraft.net',
    'playit.gg',
    'radmin-vpn.com',
    'tailscale.com'
  ]) {
    assert.ok(DOMINIOS_CONHECIDOS.includes(d), d)
  }
})
