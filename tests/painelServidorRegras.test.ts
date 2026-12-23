import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  contarSalvando,
  estadoDoPainel,
  luzesDoPainel,
  tempoNoAr,
  type EstadoPainel
} from '../src/shared/painelServidorRegras'

// Passo 74b: o servidor ligado fica "salvando" enquanto um backup ou um save-all roda. O tipo do
// estado do servidor não muda: quem lê o estado continua vendo "ligado".

test('ligado com alguma coisa salvando vira "salvando"; sem nada salvando, continua ligado', () => {
  assert.equal(estadoDoPainel('ligado', 1), 'salvando')
  assert.equal(estadoDoPainel('ligado', 2), 'salvando')
  assert.equal(estadoDoPainel('ligado', 0), 'ligado')
})

test('backup com o servidor fora do ar nunca mostra "salvando"', () => {
  for (const e of ['desligado', 'ligando', 'desligando'] as const)
    assert.equal(estadoDoPainel(e, 3), e)
})

test('backup e save-all ao mesmo tempo: o fim de um não apaga o outro', () => {
  let n = 0
  n = contarSalvando(n, 'comecou') // backup
  n = contarSalvando(n, 'comecou') // save-all
  n = contarSalvando(n, 'terminou') // o save-all acabou
  assert.equal(estadoDoPainel('ligado', n), 'salvando')
  n = contarSalvando(n, 'terminou') // o backup acabou (ou falhou)
  assert.equal(estadoDoPainel('ligado', n), 'ligado')
})

test('o contador nunca fica negativo, mesmo com um fim a mais', () => {
  assert.equal(contarSalvando(0, 'terminou'), 0)
  assert.equal(contarSalvando(contarSalvando(0, 'terminou'), 'comecou'), 1)
})

test('luzes: vermelha acesa = desligado, laranja piscando = abrindo ou fechando', () => {
  assert.deepEqual(luzesDoPainel('desligado'), {
    desligado: 'acesa',
    transicao: 'apagada',
    ligado: 'apagada'
  })
  for (const e of ['ligando', 'desligando'] as const)
    assert.deepEqual(luzesDoPainel(e), {
      desligado: 'apagada',
      transicao: 'piscando',
      ligado: 'apagada'
    })
})

test('luzes: verde fixa = ligado; azul-claro piscando enquanto salva', () => {
  assert.deepEqual(luzesDoPainel('ligado'), {
    desligado: 'apagada',
    transicao: 'apagada',
    ligado: 'acesa'
  })
  assert.deepEqual(luzesDoPainel('salvando'), {
    desligado: 'apagada',
    transicao: 'apagada',
    ligado: 'salvando'
  })
})

test('sempre exatamente uma luz acesa', () => {
  const estados: EstadoPainel[] = ['desligado', 'ligando', 'ligado', 'salvando', 'desligando']
  for (const e of estados) {
    const acesas = Object.values(luzesDoPainel(e)).filter((l) => l !== 'apagada')
    assert.equal(acesas.length, 1, e)
  }
})

test('tempo no ar no visor: hh:mm:ss, passando de 24 h sem virar o dia', () => {
  assert.equal(tempoNoAr(0), '00:00:00')
  assert.equal(tempoNoAr((2 * 3600 + 14 * 60 + 33) * 1000 + 999), '02:14:33')
  assert.equal(tempoNoAr(30 * 3600 * 1000), '30:00:00')
  assert.equal(tempoNoAr(-5000), '00:00:00') // relógio do PC voltou
})
