import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  backupAtrasado,
  comoOJogoAbre,
  fraseDaInstalacao,
  instalacoesRecentes,
  filtrosDoConteudo,
  noFiltro,
  oQueEInstalacao,
  oQueEServidor,
  quandoFoi,
  quandoJogou,
  situacaoDoItem
} from '../src/shared/instanciasRegras.ts'
import type { CategoriaInstalado } from '../src/shared/tipos.ts'

const DIA = 86_400_000

test('o que o servidor é, em palavras de jogador', () => {
  assert.equal(
    oQueEServidor({ modpack: 'Aventura', extras: 'mods', quantos: 120 }),
    'Modpack · 120 mods'
  )
  assert.equal(oQueEServidor({ modpack: null, extras: 'plugins', quantos: 8 }), 'Plugins · 8')
  assert.equal(oQueEServidor({ modpack: null, extras: 'mods', quantos: 3 }), 'Mods · 3')
  // Sem mods na pasta, ou um tipo que não aceita: Minecraft puro.
  assert.equal(oQueEServidor({ modpack: null, extras: 'mods', quantos: 0 }), 'Minecraft puro')
  assert.equal(oQueEServidor({ modpack: null, extras: null, quantos: 0 }), 'Minecraft puro')
})

test('o que a instalação é, pela origem e pelos mods', () => {
  const pack = { tipo: 'modpack', projetoId: 'p', versaoId: 'v', nomePack: 'X' } as const
  assert.equal(oQueEInstalacao(pack, 1), 'Modpack · 1 mod')
  assert.equal(
    oQueEInstalacao({ tipo: 'servidor', servidorId: 's' }, 12),
    '12 mods · do seu servidor'
  )
  assert.equal(
    oQueEInstalacao({ tipo: 'servidor', servidorId: 's' }, 0),
    'Do seu servidor, sem mods no jogo'
  )
  const convite = {
    tipo: 'convite',
    conviteId: 'c',
    enderecos: [],
    token: 't',
    servidor: 'Lucas'
  } as const
  assert.equal(oQueEInstalacao(convite, 0), 'Convite de Lucas')
  assert.equal(oQueEInstalacao(convite, 2), '2 mods · convite de Lucas')
  assert.equal(oQueEInstalacao({ tipo: 'zero' }, 0), 'Minecraft puro, sem mods')
  assert.equal(oQueEInstalacao({ tipo: 'zero' }, 5), '5 mods')
})

test('backup atrasado: nenhum ou mais de 7 dias', () => {
  const agora = Date.parse('2026-12-04T12:00:00Z')
  assert.equal(backupAtrasado(null, agora), true)
  assert.equal(backupAtrasado(new Date(agora - 7 * DIA).toISOString(), agora), false)
  assert.equal(backupAtrasado(new Date(agora - 7 * DIA - 1).toISOString(), agora), true)
})

test('quando foi: hoje, ontem e há N dias pelo calendário', () => {
  const agora = new Date(2026, 11, 4, 9, 0).getTime()
  assert.equal(quandoFoi(new Date(2026, 11, 4, 8, 5).toISOString(), agora), 'Hoje, 08:05')
  // 23:59 de ontem é ontem, mesmo a menos de 24 horas.
  assert.equal(quandoFoi(new Date(2026, 11, 3, 23, 59).toISOString(), agora), 'Ontem, 23:59')
  assert.equal(quandoFoi(new Date(2026, 10, 22, 10, 0).toISOString(), agora), 'Há 12 dias')
  assert.equal(quandoFoi(null, agora), 'Nenhum')
})

test('quando a instalação foi jogada: nunca, hoje, ontem e há N dias (dias inteiros)', () => {
  const agora = new Date(2026, 11, 4, 9, 0).getTime()
  assert.equal(quandoJogou(null, agora), 'Nunca jogada')
  assert.equal(quandoJogou(new Date(agora - 2 * 60 * 60_000).toISOString(), agora), 'Jogada hoje')
  assert.equal(quandoJogou(new Date(agora - 30 * 60 * 60_000).toISOString(), agora), 'Jogada ontem')
  assert.equal(quandoJogou(new Date(agora - 3 * DIA).toISOString(), agora), 'Jogada há 3 dias')
  // Pelo calendário: 23h55 de ontem, visto às 0h05, é ontem.
  const meiaNoite = new Date(2026, 11, 4, 0, 5).getTime()
  assert.equal(quandoJogou(new Date(2026, 11, 3, 23, 55).toISOString(), meiaNoite), 'Jogada ontem')
  assert.equal(quandoJogou(new Date(2026, 11, 2, 23, 55).toISOString(), meiaNoite), 'Jogada há 2 dias')
  // Data no futuro (relógio do PC mudou): conta como hoje.
  assert.equal(quandoJogou(new Date(agora + DIA).toISOString(), agora), 'Jogada hoje')
})

test('etiquetas do Conteúdo: o modpack fica fora, tipos vazios somem', () => {
  const item = (
    categoria: CategoriaInstalado,
    atualizacao = false
  ): { categoria: CategoriaInstalado; atualizacao: boolean } => ({ categoria, atualizacao })
  const itens = [
    item('modpack'),
    item('extras'),
    item('extras', true),
    item('datapack'),
    item('outros')
  ]
  assert.deepEqual(filtrosDoConteudo(itens), [
    { id: 'tudo', n: 4 },
    { id: 'extras', n: 2 },
    { id: 'datapack', n: 1 },
    { id: 'outros', n: 1 },
    { id: 'atualizacoes', n: 1 }
  ])
  // Sem nada para atualizar, a etiqueta Atualizações some; Tudo fica mesmo com zero.
  assert.deepEqual(filtrosDoConteudo([item('modpack')]), [{ id: 'tudo', n: 0 }])
  assert.equal(noFiltro(item('modpack', true), 'atualizacoes'), false)
  assert.equal(noFiltro(item('datapack', true), 'atualizacoes'), true)
  assert.equal(noFiltro(item('datapack'), 'extras'), false)
})

test('situação da linha: problema, nova versão ou em dia', () => {
  assert.equal(situacaoDoItem({ problemas: [], atualizacao: false }), 'emDia')
  assert.equal(situacaoDoItem({ problemas: [], atualizacao: true }), 'nova')
  const problema = [{ tipo: 'x' }] as unknown as Parameters<typeof situacaoDoItem>[0]['problemas']
  assert.equal(situacaoDoItem({ problemas: problema, atualizacao: true }), 'problema')
})

// ---------- Tela Jogar (Passo 56) ----------

test('como o JOGAR abre: direto só com a conta e sem a opção do launcher oficial', () => {
  assert.equal(comoOJogoAbre('conectado', false), 'direto')
  assert.equal(comoOJogoAbre('conectado', true), 'launcher')
  assert.equal(comoOJogoAbre('semConta', false), 'launcher')
  assert.equal(comoOJogoAbre(null, false), 'launcher') // conta ainda carregando
})

test('instalações recentes: últimas jogadas primeiro e a escolhida sempre na fileira', () => {
  const i = (id: string, ultimoUso: string | null): { id: string; ultimoUso: string | null } => ({
    id,
    ultimoUso
  })
  const lista = [
    i('a', null),
    i('b', '2026-12-01T10:00:00Z'),
    i('c', '2026-12-03T10:00:00Z'),
    i('d', null),
    i('e', '2026-11-01T10:00:00Z')
  ]
  const ids = (x: { id: string }[]): string[] => x.map((y) => y.id)
  assert.deepEqual(ids(instalacoesRecentes(lista, 'c', 3)), ['c', 'b', 'e'])
  // A escolhida fora das recentes entra no lugar da última.
  assert.deepEqual(ids(instalacoesRecentes(lista, 'd', 3)), ['c', 'b', 'd'])
  // Nunca jogadas ficam na ordem da lista.
  assert.deepEqual(ids(instalacoesRecentes([i('x', null), i('y', null)], 'y', 3)), ['x', 'y'])
  assert.deepEqual(ids(instalacoesRecentes(lista, 'sumiu', 2)), ['c', 'b'])
})

test('frase do destaque: a origem e a última vez jogada', () => {
  const agora = new Date(2026, 11, 4, 15).getTime()
  const servidor = { tipo: 'servidor', servidorId: 's' } as const
  const ontem = new Date(2026, 11, 3, 22).toISOString()
  assert.equal(
    fraseDaInstalacao({ origem: servidor, ultimoUso: ontem }, 'Aventura', agora),
    'Mesmos mods do seu servidor Aventura. Jogada ontem.'
  )
  assert.equal(
    fraseDaInstalacao({ origem: servidor, ultimoUso: null }, null, agora),
    'Mesmos mods do seu servidor. Nunca jogada.'
  )
  const pack = { tipo: 'modpack', projetoId: 'p', versaoId: 'v', nomePack: 'Magia' } as const
  const ha2 = new Date(2026, 11, 2, 9).toISOString()
  assert.equal(
    fraseDaInstalacao({ origem: pack, ultimoUso: ha2 }, null, agora),
    'Modpack Magia. Jogada há 2 dias.'
  )
  assert.equal(
    fraseDaInstalacao(
      { origem: { tipo: 'zero' }, ultimoUso: new Date(agora).toISOString() },
      null,
      agora
    ),
    'Criada neste PC. Jogada hoje.'
  )
})
