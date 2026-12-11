import assert from 'node:assert/strict'
import { test } from 'node:test'
import { escolhidosDoLote, montarLote, type CandidatoLote } from '../src/shared/atualizarTudoRegras'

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
