import assert from 'node:assert/strict'
import { test } from 'node:test'
import { progressoDoMundo, resumoDoServidor } from '../src/shared/linhaServidorRegras'

// Passo 75 (B3): a linha embaixo do nome em Servidores diz o estado e o tempo, como a referência.
const HORA = 60 * 60 * 1000
const agora = new Date(2026, 11, 17, 15, 0).getTime()
const base = { usadoEm: null, ligadoDesde: null, progresso: null, endereco: null, agora }

test('o progresso do mundo vem da linha "Preparing spawn area" do servidor', () => {
  assert.equal(progressoDoMundo('[12:00:01 INFO]: Preparing spawn area: 64%'), 64)
  assert.equal(progressoDoMundo('[12:00:01] [Worker-Main-3/INFO]: Preparing spawn area: 0%'), 0)
  assert.equal(progressoDoMundo('[12:00:01 INFO]: Done (3.2s)!'), null)
  assert.equal(progressoDoMundo('<Bia> Preparing spawn area: 99%'), null) // chat de jogador não conta
})

test('desligado diz quando foi usado, em dias de calendário', () => {
  const hoje = new Date(2026, 11, 17, 9, 0).toISOString()
  const ontem = new Date(2026, 11, 16, 23, 50).toISOString()
  const cinco = new Date(2026, 11, 12, 10, 0).toISOString()
  const tres = new Date(2026, 10, 26, 10, 0).toISOString()
  const r = (usadoEm: string | null): string =>
    resumoDoServidor({ ...base, estado: 'desligado', usadoEm })
  assert.equal(r(hoje), 'Desligado. Usado hoje')
  assert.equal(r(ontem), 'Desligado. Usado ontem')
  assert.equal(r(cinco), 'Desligado. Usado há 5 dias')
  assert.equal(r(tres), 'Desligado. Usado há 3 semanas')
  assert.equal(r(null), 'Desligado. Ainda não foi ligado')
})

test('ligado diz há quanto tempo e o endereço, quando tem', () => {
  const ligado = { ...base, estado: 'ligado' as const }
  assert.equal(
    resumoDoServidor({ ...ligado, ligadoDesde: agora - 2 * HORA, endereco: '189.40.12.7:25565' }),
    'Ligado há 2 h. Endereço 189.40.12.7:25565'
  )
  assert.equal(resumoDoServidor({ ...ligado, ligadoDesde: agora - 5 * 60_000 }), 'Ligado há 5 min')
  assert.equal(resumoDoServidor({ ...ligado, ligadoDesde: agora - 20_000 }), 'Ligado há 1 min')
  assert.equal(resumoDoServidor({ ...ligado, ligadoDesde: agora - 50 * HORA }), 'Ligado há 2 dias')
  assert.equal(resumoDoServidor(ligado), 'Ligado')
})

test('ligando mostra o mundo sendo gerado; desligando, só o estado', () => {
  assert.equal(
    resumoDoServidor({ ...base, estado: 'ligando', progresso: 64 }),
    'Ligando, gerando o mundo: 64%'
  )
  assert.equal(resumoDoServidor({ ...base, estado: 'ligando' }), 'Ligando…')
  assert.equal(resumoDoServidor({ ...base, estado: 'desligando' }), 'Desligando…')
})
