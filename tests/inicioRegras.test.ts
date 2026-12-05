import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAXIMO_DE_ATENCAO,
  estadoNoCartao,
  itensDeAtencao,
  passosDoComeco,
  ultimaInstalacao
} from '../src/shared/inicioRegras.ts'

const AGORA = Date.parse('2026-12-05T12:00:00Z')
const ha = (dias: number): string => new Date(AGORA - dias * 86_400_000).toISOString()
const servidor = (
  id: string,
  ultimoBackup: string | null,
  ativo = false
): Parameters<typeof itensDeAtencao>[0]['servidores'][number] => ({
  id,
  nome: id,
  ativo,
  ultimoBackup,
  emprestado: undefined
})

test('o título do cartão do servidor diz o mesmo estado do chip', () => {
  for (const e of ['desligado', 'ligando', 'ligado', 'desligando'] as const) {
    const { titulo, chip } = estadoNoCartao(e)
    assert.ok(titulo.toLowerCase().includes(chip.toLowerCase()), `${titulo} / ${chip}`)
  }
})

test('última instalação: a jogada por último; sem jogada, a mais nova', () => {
  const a = { id: 'a', ultimoUso: ha(3), criada: ha(30) }
  const b = { id: 'b', ultimoUso: ha(1), criada: ha(40) }
  const c = { id: 'c', ultimoUso: null, criada: ha(0) }
  assert.equal(ultimaInstalacao([a, b, c])?.id, 'b')
  assert.equal(ultimaInstalacao([c, { ...c, id: 'd', criada: ha(9) }])?.id, 'c')
  assert.equal(ultimaInstalacao([]), null)
})

test('atenção: backup só com mais de 7 dias ou nenhum, ativo primeiro, no máximo 5', () => {
  const nada = { versaoDoApp: null, modsDoServidor: null, instalacoes: [], agora: AGORA }
  assert.deepEqual(itensDeAtencao({ ...nada, servidores: [servidor('novo', ha(6))] }), [])
  const r = itensDeAtencao({
    versaoDoApp: '9.9.9',
    servidores: [
      servidor('velho', ha(8)),
      servidor('ativo', null, true),
      { ...servidor('emprestado', null), emprestado: 'Com Bia' }
    ],
    modsDoServidor: { servidorId: 'ativo', mods: 2 },
    instalacoes: [
      { id: '1', nome: 'um', mods: 0 },
      { id: '2', nome: 'dois', mods: 3 },
      { id: '3', nome: 'três', mods: 1 }
    ],
    agora: AGORA
  })
  assert.equal(r.length, MAXIMO_DE_ATENCAO)
  assert.deepEqual(
    r.map((i) => i.tipo),
    ['app', 'backup', 'backup', 'modsServidor', 'modsInstalacao']
  )
  assert.equal(r[1].tipo === 'backup' && r[1].servidorId, 'ativo')
})

test('comece aqui: cada item some quando feito, e o modo amigo não pede servidor', () => {
  const nada = { temServidor: false, temInstalacao: false, conectado: false }
  assert.deepEqual(passosDoComeco({ ...nada, amigo: false }), ['servidor', 'instalacao', 'conta'])
  assert.deepEqual(passosDoComeco({ ...nada, amigo: true }), ['instalacao', 'conta'])
  assert.deepEqual(
    passosDoComeco({ amigo: false, temServidor: true, temInstalacao: null, conectado: true }),
    []
  )
})
