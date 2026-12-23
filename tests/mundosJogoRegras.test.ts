import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ARQUIVOS_DA_SEMENTE,
  lerMundo,
  mundoNaoLido,
  nomeDeMundoValido,
  nomeDoBackup,
  nomeParaServidor,
  ordenarMundos,
  sementeDoMundo,
  tipoDaInstalacao,
  type MundoLido
} from '../src/shared/mundosJogoRegras.ts'

// Passo 77: os mundos do singleplayer de uma instalação (saves/<mundo>/level.dat), só leitura.
// O level.dat chega aqui já aberto (lerNbt): números longos vêm como bigint.

const level = (data: Record<string, unknown>): unknown => ({ Data: data })

test('mundo de 1.21: nome, versão, modo, último acesso e semente do WorldGenSettings', () => {
  const m = lerMundo(
    'Novo mundo',
    level({
      LevelName: 'Meu Mundo',
      Version: { Name: '1.21.1' },
      GameType: 1,
      hardcore: 0,
      LastPlayed: 1796670609813n,
      WorldGenSettings: { seed: -6174142842812112131n }
    }),
    []
  )
  assert.deepEqual(m, {
    pasta: 'Novo mundo',
    nome: 'Meu Mundo',
    lido: true,
    versao: '1.21.1',
    modo: 'criativo',
    ultimoAcesso: new Date(1796670609813).toISOString(),
    semente: '-6174142842812112131'
  })
})

test('semente: 64 bits inteiros, sem perder dígito (passa de 2^53)', () => {
  const s = sementeDoMundo(level({ WorldGenSettings: { seed: 2803611184728899815n } }), [])
  assert.equal(s, '2803611184728899815')
  assert.notEqual(s, String(Number(2803611184728899815n)))
})

test('semente: mundos até 1.15 guardam em RandomSeed', () => {
  assert.equal(sementeDoMundo(level({ RandomSeed: 42n }), []), '42')
})

test('semente: a partir da 26.x sai do level.dat e fica no world_gen_settings.dat', () => {
  // Visto num mundo 26.3: dimensions/minecraft/overworld/data/minecraft/world_gen_settings.dat,
  // raiz › data › seed. Os dois caminhos possíveis são lidos, nessa ordem.
  assert.deepEqual(ARQUIVOS_DA_SEMENTE, [
    'dimensions/minecraft/overworld/data/minecraft/world_gen_settings.dat',
    'data/minecraft/world_gen_settings.dat'
  ])
  assert.equal(
    sementeDoMundo(level({ Version: { Name: '26.3' } }), [
      null,
      { data: { seed: -5194442514555617053n } }
    ]),
    '-5194442514555617053'
  )
  assert.equal(sementeDoMundo(level({}), [{ data: { seed: 7n } }, { data: { seed: 8n } }]), '7')
})

test('semente que não está em lugar nenhum: null (a tela diz que não deu para saber)', () => {
  assert.equal(sementeDoMundo(level({}), []), null)
  assert.equal(sementeDoMundo(level({}), [null, { data: {} }]), null)
  // Número que não é long não vale como semente.
  assert.equal(sementeDoMundo(level({ RandomSeed: 'abc' }), []), null)
})

test('modos de jogo, hardcore por cima de todos', () => {
  const modo = (d: Record<string, unknown>): string | null => lerMundo('m', level(d), []).modo
  assert.equal(modo({ GameType: 0 }), 'sobrevivencia')
  assert.equal(modo({ GameType: 1 }), 'criativo')
  assert.equal(modo({ GameType: 2 }), 'aventura')
  assert.equal(modo({ GameType: 3 }), 'espectador')
  assert.equal(modo({ GameType: 0, hardcore: 1 }), 'hardcore')
  // 26.x: o hardcore mora em difficulty_settings.
  assert.equal(modo({ GameType: 0, difficulty_settings: { hardcore: 1 } }), 'hardcore')
  assert.equal(modo({}), null)
  assert.equal(modo({ GameType: 9 }), null)
})

test('sem LevelName, o nome é o da pasta; sem dados legíveis, os campos ficam vazios', () => {
  const m = lerMundo('Pasta do Mundo', level({}), [])
  assert.equal(m.nome, 'Pasta do Mundo')
  assert.equal(m.lido, true)
  assert.equal(m.versao, null)
  assert.equal(m.ultimoAcesso, null)
})

test('level.dat estragado vira item "não deu para ler", sem quebrar a lista', () => {
  assert.deepEqual(lerMundo('Quebrado', 'não é nbt', []), mundoNaoLido('Quebrado'))
  assert.deepEqual(lerMundo('Quebrado', null, []), mundoNaoLido('Quebrado'))
  assert.deepEqual(mundoNaoLido('Quebrado'), {
    pasta: 'Quebrado',
    nome: 'Quebrado',
    lido: false,
    versao: null,
    modo: null,
    ultimoAcesso: null,
    semente: null
  })
})

test('nome de pasta de mundo: nunca sobe nem entra em outra pasta', () => {
  for (const ok of ['Novo mundo', 'pokemon stadium 1_20_1', 'Mundo (2)', 'Ação'])
    assert.equal(nomeDeMundoValido(ok), true, ok)
  for (const ruim of ['', '.', '..', '../x', 'a/b', 'a\\b', 'C:', ' ', 'x\0', 42, null])
    assert.equal(nomeDeMundoValido(ruim), false, String(ruim))
})

test('lista: os jogados por último primeiro; os sem data e os não lidos no fim, por nome', () => {
  const m = (pasta: string, ultimoAcesso: string | null, lido = true): MundoLido => ({
    ...mundoNaoLido(pasta),
    lido,
    ultimoAcesso
  })
  const lista = ordenarMundos([
    m('b', null),
    m('velho', '2026-01-01T00:00:00.000Z'),
    m('a', null, false),
    m('novo', '2026-12-01T00:00:00.000Z')
  ])
  assert.deepEqual(
    lista.map((x) => x.pasta),
    ['novo', 'velho', 'a', 'b']
  )
})

test('backup: nome do mundo e a data, sem caractere que o Windows recusa', () => {
  const quando = new Date(2026, 11, 18, 9, 5, 7)
  assert.equal(nomeDoBackup('Novo mundo', quando), 'Novo mundo 2026-12-18 09-05-07.zip')
  assert.equal(nomeDoBackup('a:b*c?', quando), 'a_b_c_ 2026-12-18 09-05-07.zip')
  assert.equal(nomeDoBackup('', quando), 'mundo 2026-12-18 09-05-07.zip')
})

test('nome do servidor a partir do mundo: cabe nas regras do nome do servidor', () => {
  assert.equal(nomeParaServidor('Novo mundo'), 'Novo mundo')
  assert.equal(nomeParaServidor('pokemon stadium 1.20.1'), 'pokemon stadium 1.20.1')
  assert.equal(nomeParaServidor('a/b:c'), 'a b c')
  assert.equal(nomeParaServidor('fim com ponto.'), 'fim com ponto')
  assert.equal(nomeParaServidor('x'.repeat(80)).length, 32)
  assert.equal(nomeParaServidor('   '), 'Mundo')
})

test('tipo do servidor: o mesmo loader da instalação (vanilla nunca vira Paper)', () => {
  assert.equal(tipoDaInstalacao('vanilla'), 'vanilla')
  assert.equal(tipoDaInstalacao('fabric'), 'fabric')
  assert.equal(tipoDaInstalacao('forge'), 'forge')
  assert.equal(tipoDaInstalacao('neoforge'), 'neoforge')
})

test('último acesso fora do alcance de Date fica sem data, sem derrubar a leitura', () => {
  const m = lerMundo('x', { Data: { LevelName: 'X', LastPlayed: 9223372036854775807n } }, [])
  assert.equal(m.lido, true)
  assert.equal(m.ultimoAcesso, null)
})
