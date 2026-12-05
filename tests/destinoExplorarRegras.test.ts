import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  aceita,
  destinoInicial,
  fontesDe,
  lerDestino,
  textoDoDestino,
  tiposAceitos
} from '../src/shared/destinoExplorarRegras'
import { destinoDe } from '../src/main/explorarRegras'
import { TIPOS_CONTEUDO, type TipoId } from '../src/shared/tipos'

const TIPOS: TipoId[] = ['paper', 'vanilla', 'fabric', 'forge', 'neoforge']

test('aceita concorda com a regra de instalação (menos modpack, que cria outro destino)', () => {
  for (const tipo of TIPOS) {
    for (const jogador of [false, true]) {
      for (const conteudo of TIPOS_CONTEUDO) {
        const regra = destinoDe(conteudo, null, tipo, jogador).destino
        const esperado = regra !== 'incompativel' && regra !== 'modpack'
        assert.equal(
          aceita(conteudo, { tipo, jogador }),
          esperado,
          `${tipo} ${jogador} ${conteudo}`
        )
      }
    }
  }
})

test('tipos aceitos: Paper, servidor Fabric, instalação Fabric e Vanilla', () => {
  assert.deepEqual(tiposAceitos({ tipo: 'paper', jogador: false }, TIPOS_CONTEUDO), [
    ...TIPOS_CONTEUDO.filter((t) => ['plugin', 'resourcepack', 'shader', 'datapack'].includes(t))
  ])
  assert.ok(!tiposAceitos({ tipo: 'fabric', jogador: false }, TIPOS_CONTEUDO).includes('plugin'))
  assert.deepEqual(tiposAceitos({ tipo: 'fabric', jogador: true }, TIPOS_CONTEUDO).sort(), [
    'mod',
    'resourcepack',
    'shader'
  ])
  assert.deepEqual(tiposAceitos({ tipo: 'vanilla', jogador: true }, TIPOS_CONTEUDO), [
    'resourcepack'
  ])
})

test('fontes: Hangar só para plugins de Paper; instalação só Modrinth; sem destino sem Hangar', () => {
  assert.deepEqual(fontesDe('plugin', { tipo: 'paper', jogador: false }), [
    'modrinth',
    'curseforge',
    'hangar'
  ])
  assert.deepEqual(fontesDe('plugin', { tipo: 'fabric', jogador: false }), [
    'modrinth',
    'curseforge'
  ])
  assert.deepEqual(fontesDe('shader', { tipo: 'paper', jogador: false }), ['modrinth'])
  assert.deepEqual(fontesDe('mod', { tipo: 'fabric', jogador: true }), ['modrinth'])
  assert.deepEqual(fontesDe('plugin', null), ['modrinth', 'curseforge'])
})

test('destino lembrado: lê, escreve e cai fora quando a instância sumiu', () => {
  assert.deepEqual(lerDestino('servidor'), { tipo: 'servidor' })
  assert.deepEqual(lerDestino('jogo:abc'), { tipo: 'jogo', id: 'abc' })
  assert.equal(lerDestino('jogo:'), null)
  assert.equal(lerDestino(null), null)
  assert.equal(textoDoDestino({ tipo: 'jogo', id: 'x' }), 'jogo:x')
  assert.equal(textoDoDestino({ tipo: 'servidor' }), 'servidor')

  assert.deepEqual(destinoInicial(lerDestino('jogo:b'), 1, ['a', 'b']), { tipo: 'jogo', id: 'b' })
  assert.equal(destinoInicial(lerDestino('jogo:z'), 1, ['a']), null)
  assert.equal(destinoInicial(lerDestino('servidor'), 0, ['a', 'b']), null)
  // Uma instância só: já vem escolhida.
  assert.deepEqual(destinoInicial(null, 0, ['a']), { tipo: 'jogo', id: 'a' })
  assert.deepEqual(destinoInicial(null, 1, []), { tipo: 'servidor' })
  assert.equal(destinoInicial(null, 2, []), null)
})
