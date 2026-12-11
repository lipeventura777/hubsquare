import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ESPERAS_RELIGAR,
  ehQueda,
  passoReligar,
  proximaTentativa,
  quedaGuardada,
  type FatoReligar
} from '../src/shared/religarRegras.ts'
import { ptBR } from '../src/shared/i18n/pt-BR'
import { enUS } from '../src/shared/i18n/en-US'

const queda = {
  normal: false,
  pedido: false,
  forcado: false,
  saindo: false,
  aoLigar: false
}

test('só conta como queda o que ninguém pediu e não foi falha ao ligar', () => {
  assert.equal(ehQueda(queda), true)
  assert.equal(ehQueda({ ...queda, normal: true }), false)
  assert.equal(ehQueda({ ...queda, pedido: true }), false) // Desligar da pessoa ou automação
  assert.equal(ehQueda({ ...queda, forcado: true }), false) // Forçar desligamento
  assert.equal(ehQueda({ ...queda, saindo: true }), false) // app fechando
  assert.equal(ehQueda({ ...queda, aoLigar: true }), false) // naoLigou
})

test('espera 10 s, 30 s e 60 s; na quarta queda em 10 minutos, para', () => {
  const m = 60_000
  let r = proximaTentativa([], 0)
  assert.deepEqual(r, { quedas: [0], esperaMs: 10_000 })
  r = proximaTentativa(r.quedas, 2 * m)
  assert.equal(r.esperaMs, 30_000)
  r = proximaTentativa(r.quedas, 4 * m)
  assert.equal(r.esperaMs, 60_000)
  r = proximaTentativa(r.quedas, 6 * m)
  assert.equal(r.esperaMs, null)
  assert.equal(r.quedas.length, 4)
})

test('quedas com mais de 10 minutos não contam', () => {
  const m = 60_000
  const r = proximaTentativa([0, 1 * m, 2 * m], 11 * m)
  assert.deepEqual(r.quedas, [2 * m, 11 * m])
  assert.equal(r.esperaMs, 30_000)
  // Exatamente 10 minutos depois já saiu da janela.
  assert.deepEqual(proximaTentativa([0], 10 * m).quedas, [10 * m])
})

test('a explicação da opção cita todas as esperas, nas duas línguas', () => {
  for (const texto of [ptBR['telaAutomacao.religarDica'], enUS['telaAutomacao.religarDica']]) {
    for (const ms of ESPERAS_RELIGAR) assert.match(String(texto), new RegExp(`\\b${ms / 1000}\\b`))
  }
})

// Passa os fatos em ordem e devolve os efeitos que não são nulos.
function efeitos(fatos: FatoReligar[], religando = true): string[] {
  let m = { religando, falhou: false }
  const r: string[] = []
  for (const f of fatos) {
    const p = passoReligar(m, f)
    m = p.marca
    if (p.efeito) r.push(p.efeito)
  }
  return r
}

test('religar que falha e o conserto liga: continua sendo o app e a contagem não zera', () => {
  assert.deepEqual(efeitos(['ligando', 'desligado', 'consertando', 'ligando', 'ligado']), [
    'naoReligou',
    'religou'
  ])
})

test('a pessoa liga: zera a contagem, mesmo depois de um religar que falhou', () => {
  assert.deepEqual(efeitos(['ligando', 'desligado', 'ligando']), ['naoReligou', 'pessoaLigou'])
  // Desligar pelo botão enquanto religava e ligar depois: é a pessoa.
  assert.deepEqual(efeitos(['ligando', 'desligando', 'desligado', 'ligando']), [
    'naoReligou',
    'pessoaLigou'
  ])
})

test('o conserto depois de uma falha da pessoa é da pessoa', () => {
  assert.deepEqual(efeitos(['ligando', 'desligado', 'consertando', 'ligando'], false), [
    'pessoaLigou',
    'pessoaLigou'
  ])
})

test('aviso de queda guardado: só com a forma certa; esperando vira não religou', () => {
  assert.deepEqual(quedaGuardada({ quando: 5, resultado: 'esperando', relatorio: true }), {
    quando: 5,
    resultado: 'naoReligou',
    relatorio: true
  })
  assert.deepEqual(
    quedaGuardada({ quando: 5, resultado: 'parou', relatorio: false, motivo: 'x' }),
    {
      quando: 5,
      resultado: 'parou',
      relatorio: false,
      motivo: 'x'
    }
  )
  for (const ruim of [
    null,
    'texto',
    { quando: '5', resultado: 'parou', relatorio: false },
    { quando: 5, resultado: 'sumiu', relatorio: false },
    { quando: 5, resultado: 'parou' },
    { quando: 5, resultado: 'parou', relatorio: false, motivo: 3 },
    { quando: Infinity, resultado: 'parou', relatorio: false }
  ])
    assert.equal(quedaGuardada(ruim), null)
})
