import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  combinacaoValida,
  combinacoesPublicadas,
  escolherParaCriar,
  loaderParaVersao,
  motivoDeNaoServir,
  versaoParaLoader,
  type VersaoPublicada
} from '../src/shared/criarDeModRegras'

const v = (tipo: string, data: string, jogos: string[], loaders: string[]): VersaoPublicada => ({
  tipo,
  data,
  jogos,
  loaders
})

test('escolherParaCriar: release antes de beta, mesmo que o beta seja mais novo', () => {
  const r = escolherParaCriar(
    [
      v('beta', '2026-06-01', ['1.21.4'], ['fabric']),
      v('release', '2026-01-01', ['1.20.1'], ['fabric'])
    ],
    'jogo'
  )
  assert.deepEqual(r, { ok: true, mc: '1.20.1', loader: 'fabric' })
})

test('escolherParaCriar: a versão mais nova do mod vem primeiro e o Minecraft mais novo dela', () => {
  const r = escolherParaCriar(
    [
      v('release', '2026-01-01', ['1.20.1'], ['fabric']),
      v('release', '2026-05-01', ['1.21', '1.21.1', '1.20.6'], ['fabric'])
    ],
    'jogo'
  )
  assert.deepEqual(r, { ok: true, mc: '1.21.1', loader: 'fabric' })
})

test('escolherParaCriar: nunca snapshot nem pre-release', () => {
  const r = escolherParaCriar(
    [v('release', '2026-05-01', ['24w14a', '1.21-pre1', '1.20.4'], ['forge'])],
    'jogo'
  )
  assert.deepEqual(r, { ok: true, mc: '1.20.4', loader: 'forge' })
  assert.deepEqual(
    escolherParaCriar([v('release', '2026-05-01', ['24w14a'], ['fabric'])], 'jogo'),
    {
      ok: false,
      motivo: 'semVersao'
    }
  )
})

test('escolherParaCriar: com vários loaders, Fabric, NeoForge e Forge, nessa ordem', () => {
  const todos = v('release', '2026-05-01', ['1.21.1'], ['forge', 'neoforge', 'fabric'])
  assert.deepEqual(escolherParaCriar([todos], 'jogo'), { ok: true, mc: '1.21.1', loader: 'fabric' })
})

test('escolherParaCriar: NeoForge vence o Forge; loaders que o app não tem são ignorados', () => {
  assert.deepEqual(
    escolherParaCriar(
      [v('release', '2026-05-01', ['1.21.1'], ['forge', 'neoforge', 'quilt'])],
      'jogo'
    ),
    { ok: true, mc: '1.21.1', loader: 'neoforge' }
  )
  assert.deepEqual(escolherParaCriar([v('release', '2026-05-01', ['1.21.1'], ['quilt'])], 'jogo'), {
    ok: false,
    motivo: 'semVersao'
  })
})

test('escolherParaCriar: plugin (paper, spigot, bukkit) vira Paper no servidor e só do servidor no jogo', () => {
  const plugin = [v('release', '2026-05-01', ['1.21.1'], ['spigot', 'bukkit'])]
  assert.deepEqual(escolherParaCriar(plugin, 'servidor'), {
    ok: true,
    mc: '1.21.1',
    loader: 'paper'
  })
  assert.deepEqual(escolherParaCriar(plugin, 'jogo'), { ok: false, motivo: 'soDoServidor' })
})

test('escolherParaCriar: mod só de cliente não cria servidor', () => {
  const r = escolherParaCriar([v('release', '2026-05-01', ['1.21.1'], ['fabric'])], 'servidor', {
    cliente: 'required',
    servidor: 'unsupported'
  })
  assert.deepEqual(r, { ok: false, motivo: 'soDoJogador' })
})

test('escolherParaCriar: Forge abaixo do 1.7.10 é recusado e cai para outra versão', () => {
  assert.deepEqual(escolherParaCriar([v('release', '2026-05-01', ['1.6.4'], ['forge'])], 'jogo'), {
    ok: false,
    motivo: 'semVersao'
  })
  assert.deepEqual(
    escolherParaCriar([v('release', '2026-05-01', ['1.6.4', '1.7.10'], ['forge'])], 'jogo'),
    { ok: true, mc: '1.7.10', loader: 'forge' }
  )
})

test('escolherParaCriar: sem versão nenhuma, diz o motivo', () => {
  assert.deepEqual(escolherParaCriar([], 'jogo'), { ok: false, motivo: 'semVersao' })
})

test('escolherParaCriar: aceita a numeração 26.x e continua recusando snapshot', () => {
  assert.deepEqual(escolherParaCriar([v('release', '2026-05-01', ['26.1'], ['fabric'])], 'jogo'), {
    ok: true,
    mc: '26.1',
    loader: 'fabric'
  })
  assert.deepEqual(
    escolherParaCriar([v('release', '2026-05-01', ['26w14a', '1.21.1-pre1'], ['fabric'])], 'jogo'),
    { ok: false, motivo: 'semVersao' }
  )
})

test('escolherParaCriar: mod que o autor marca como só de servidor não cria instalação', () => {
  const r = escolherParaCriar([v('release', '2026-05-01', ['1.21.1'], ['fabric'])], 'jogo', {
    cliente: 'unsupported',
    servidor: 'required'
  })
  assert.deepEqual(r, { ok: false, motivo: 'soDoServidor' })
  // ambiente desconhecido não bloqueia
  assert.equal(
    escolherParaCriar([v('release', '2026-05-01', ['1.21.1'], ['fabric'])], 'jogo').ok,
    true
  )
})

test('escolherParaCriar: plugin só de Purpur ou Folia não vira servidor Paper', () => {
  assert.deepEqual(
    escolherParaCriar([v('release', '2026-05-01', ['1.21.1'], ['purpur'])], 'servidor'),
    { ok: false, motivo: 'semVersao' }
  )
  assert.deepEqual(
    escolherParaCriar([v('release', '2026-05-01', ['1.21.1'], ['purpur', 'paper'])], 'servidor'),
    { ok: true, mc: '1.21.1', loader: 'paper' }
  )
})

test('combinacoesPublicadas: lista cada par Minecraft e loader publicado, do mais novo ao mais antigo', () => {
  const lista = combinacoesPublicadas(
    [
      v('release', '2026-05-01', ['1.21.1', '1.21', '24w14a'], ['fabric', 'neoforge']),
      v('release', '2026-01-01', ['1.20.1', '1.21'], ['fabric', 'forge'])
    ],
    'jogo'
  )
  assert.deepEqual(lista, [
    { mc: '1.21.1', loader: 'fabric' },
    { mc: '1.21.1', loader: 'neoforge' },
    { mc: '1.21', loader: 'fabric' },
    { mc: '1.21', loader: 'neoforge' },
    { mc: '1.21', loader: 'forge' },
    { mc: '1.20.1', loader: 'fabric' },
    { mc: '1.20.1', loader: 'forge' }
  ])
})

test('combinacoesPublicadas: plugin só entra para servidor, como Paper; Forge sem suporte fica de fora', () => {
  const versoes = [
    v('release', '2026-05-01', ['1.21'], ['paper', 'purpur']),
    v('release', '2026-01-01', ['1.5.2'], ['forge'])
  ]
  assert.deepEqual(combinacoesPublicadas(versoes, 'servidor'), [{ mc: '1.21', loader: 'paper' }])
  assert.deepEqual(combinacoesPublicadas(versoes, 'jogo'), [])
})

test('trocar a versão ou o loader recalcula o outro', () => {
  const lista = combinacoesPublicadas(
    [
      v('release', '2026-05-01', ['1.21'], ['fabric', 'neoforge']),
      v('release', '2026-01-01', ['1.20.1'], ['fabric'])
    ],
    'jogo'
  )
  assert.equal(loaderParaVersao(lista, '1.20.1', 'neoforge'), 'fabric')
  assert.equal(loaderParaVersao(lista, '1.21', 'neoforge'), 'neoforge')
  assert.equal(versaoParaLoader(lista, 'neoforge', '1.20.1'), '1.21')
  assert.equal(versaoParaLoader(lista, 'fabric', '1.20.1'), '1.20.1')
  assert.equal(combinacaoValida(lista, '1.20.1', 'neoforge'), false)
  assert.equal(combinacaoValida(lista, '1.21', 'neoforge'), true)
})

test('motivoDeNaoServir: só do jogador não vai para servidor e só de servidor não vira instalação', () => {
  assert.equal(motivoDeNaoServir('jogador', 'servidor'), 'soDoJogador')
  assert.equal(motivoDeNaoServir('servidor', 'jogo'), 'soDoServidor')
  assert.equal(motivoDeNaoServir('ambos', 'jogo'), null)
  assert.equal(motivoDeNaoServir(null, 'servidor'), null)
})
