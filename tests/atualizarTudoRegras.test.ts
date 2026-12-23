import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  dependenciaQueFicouFora,
  escolhidosDoLote,
  ficamSemDependencia,
  montarLote,
  type CandidatoLote
} from '../src/shared/atualizarTudoRegras'

const c = (projetoId: string, extra: Partial<CandidatoLote> = {}): CandidatoLote => ({
  arquivo: `${projetoId}.jar`,
  projetoId,
  travado: false,
  doModpack: false,
  soPeloSite: false,
  precisa: [],
  ...extra
})

test('lote: travados, do modpack e manuais ficam de fora com o motivo', () => {
  const { entram, fora } = montarLote([
    c('sodium'),
    c('lithium', { travado: true }),
    c('create', { doModpack: true }),
    c('jei', { soPeloSite: true }),
    c('iris')
  ])
  assert.deepEqual(
    entram.map((i) => i.projetoId),
    ['sodium', 'iris']
  )
  assert.deepEqual(
    fora.map((i) => [i.projetoId, i.motivo]),
    [
      ['lithium', 'travado'],
      ['create', 'modpack'],
      ['jei', 'manual']
    ]
  )
  // Travado e do modpack ao mesmo tempo: o motivo é a trava, que a pessoa escolheu.
  assert.equal(montarLote([c('x', { travado: true, doModpack: true })]).fora[0].motivo, 'travado')
})

test('lote: dependência que também atualiza vai antes de quem precisa dela', () => {
  const { entram } = montarLote([
    c('iris', { precisa: ['sodium'] }),
    c('addon', { precisa: ['iris', 'fabric-api'] }),
    c('sodium'),
    c('fabric-api')
  ])
  const ordem = entram.map((i) => i.projetoId)
  assert.ok(ordem.indexOf('sodium') < ordem.indexOf('iris'))
  assert.ok(ordem.indexOf('iris') < ordem.indexOf('addon'))
  assert.ok(ordem.indexOf('fabric-api') < ordem.indexOf('addon'))
  assert.equal(ordem.length, 4)
})

test('lote: dependência fora do lote não trava ninguém, e ciclo não some com itens', () => {
  const travada = montarLote([c('iris', { precisa: ['sodium'] }), c('sodium', { travado: true })])
  assert.deepEqual(
    travada.entram.map((i) => i.projetoId),
    ['iris']
  )
  const ciclo = montarLote([c('a', { precisa: ['b'] }), c('b', { precisa: ['a'] })])
  assert.deepEqual(ciclo.entram.map((i) => i.projetoId).sort(), ['a', 'b'])
})

test('lote: só entram os marcados, na ordem do lote, e lixo é ignorado', () => {
  const { entram } = montarLote([c('a'), c('b'), c('c')])
  assert.deepEqual(
    escolhidosDoLote(entram, ['c.jar', 'a.jar', 'z.jar', 3]).map((i) => i.arquivo),
    ['a.jar', 'c.jar']
  )
  assert.deepEqual(escolhidosDoLote(entram, 'a.jar'), [])
})

test('dependência: item que exige outro que não entrou fica de fora, com o nome da dependência', () => {
  const { entram } = montarLote([c('iris', { precisa: ['sodium'] }), c('sodium'), c('lithium')])
  // Sodium falhou (ou ficou pendente): Iris não atualiza; Lithium não depende de ninguém.
  const fora = new Set(['sodium'])
  assert.equal(dependenciaQueFicouFora(entram[1], entram, fora)?.projetoId, 'sodium')
  assert.equal(dependenciaQueFicouFora(entram[2], entram, fora), undefined)
  // Dependência que não está no lote (travada ou sem atualização) não trava ninguém.
  assert.equal(
    dependenciaQueFicouFora(
      c('iris', { precisa: ['fabric-api'] }),
      entram,
      new Set(['fabric-api'])
    ),
    undefined
  )
})

test('dependência: desmarcar vale em cadeia (A exige B, que exige C)', () => {
  const { entram } = montarLote([
    c('a', { precisa: ['b'] }),
    c('b', { precisa: ['c'] }),
    c('c'),
    c('d')
  ])
  const semC = ficamSemDependencia(entram, new Set(['a.jar', 'b.jar', 'd.jar']))
  assert.deepEqual(
    semC.map((f) => [f.item.projetoId, f.dependencia.projetoId]),
    [
      ['b', 'c'],
      ['a', 'b']
    ]
  )
  // Tudo marcado: ninguém fica de fora.
  assert.deepEqual(ficamSemDependencia(entram, new Set(entram.map((i) => i.arquivo))), [])
  // Item desmarcado não aparece como "fica de fora": a pessoa já tirou.
  assert.deepEqual(ficamSemDependencia(entram, new Set(['d.jar'])), [])
})

// Passo 73 (C3): a exige b e c, b exige a. Sem o c, o par sai inteiro, na ordem que for.
test('dependência em ciclo: os dois do par ficam de fora, cada um com o motivo', () => {
  const { entram } = montarLote([
    c('a', { precisa: ['b', 'c'] }),
    c('b', { precisa: ['a'] }),
    c('c')
  ])
  const fora = ficamSemDependencia(entram, new Set(['a.jar', 'b.jar']))
  assert.deepEqual(fora.map((f) => `${f.item.projetoId}:${f.dependencia.projetoId}`).sort(), [
    'a:c',
    'b:a'
  ])
})
