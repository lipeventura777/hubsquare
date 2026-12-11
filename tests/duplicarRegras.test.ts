import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nomeDaCopia, proximaPorta, vaiNaCopia } from '../src/shared/duplicarRegras'

test('nome da cópia: "(teste)" e, se já existe, numera', () => {
  assert.equal(nomeDaCopia('Mundo Bia', 'teste', []), 'Mundo Bia (teste)')
  assert.equal(
    nomeDaCopia('Mundo Bia', 'teste', ['Mundo Bia', 'mundo bia (TESTE)']),
    'Mundo Bia (teste 2)'
  )
  assert.equal(
    nomeDaCopia('Mundo Bia', 'teste', ['Mundo Bia (teste)', 'Mundo Bia (teste 2)']),
    'Mundo Bia (teste 3)'
  )
  assert.equal(nomeDaCopia('Bia', 'test', ['Bia (test)']), 'Bia (test 2)')
})

test('porta da cópia: a próxima livre depois da do original', () => {
  assert.equal(proximaPorta(25565, [25565]), 25566)
  assert.equal(proximaPorta(25565, [25565, 25566, 25567, 25569]), 25568)
  // Porta baixa: começa depois de 1024.
  assert.equal(proximaPorta(80, [80]), 1025)
  assert.equal(proximaPorta(65535, [65535]), null)
  assert.equal(proximaPorta(65534, [65534, 65535]), null)
})

test('o que vai para a cópia: sem logs, travamentos, caches, mundos guardados e session.lock', () => {
  for (const fora of [
    'logs',
    'logs/latest.log',
    'crash-reports\\x.txt',
    'cache/mojang_1.21.1.jar',
    'debug',
    'mundos-antigos/world-2026',
    'world/session.lock',
    'Logs/latest.log',
    // O convite e os pedidos ficam com o original.
    'hubsquare-convite.json',
    'hubsquare-pedidos.json',
    'Hubsquare-Convite.json'
  ]) {
    assert.equal(vaiNaCopia(fora), false, fora)
  }
  for (const vai of [
    'world/level.dat',
    'server.properties',
    'hubsquare.json',
    'mods/a.jar',
    'config/logs.toml',
    'world/data/logs',
    // Só vale na raiz da pasta do servidor.
    'config/hubsquare-convite.json'
  ]) {
    assert.equal(vaiNaCopia(vai), true, vai)
  }
})
