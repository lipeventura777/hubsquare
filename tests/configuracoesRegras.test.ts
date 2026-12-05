import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  OPCOES_CONFIG,
  precisaConfirmarSaida,
  rascunhoMudou
} from '../src/shared/configuracoesRegras.ts'
import {
  ABAS_INSTALACAO,
  ABAS_SERVIDOR,
  SECOES_CONFIGURACOES,
  completarRota
} from '../src/shared/navegacaoRegras.ts'

test('cada opção da tabela tem id único e um lugar novo que existe no mapa', () => {
  const ids = OPCOES_CONFIG.map((o) => o.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const o of OPCOES_CONFIG) {
    assert.deepEqual(completarRota(o.depois), o.depois, o.id)
    const secoes =
      o.depois.pagina === 'Configurações'
        ? Object.keys(SECOES_CONFIGURACOES)
        : o.depois.pagina === 'Servidor'
          ? Object.keys(ABAS_SERVIDOR.Configurações)
          : Object.keys(ABAS_INSTALACAO.Configurações)
    assert.ok(secoes.includes(o.depois.secao!), o.id)
    assert.ok(o.grava.length > 0 && o.antes.length > 0, o.id)
  }
})

test('as opções que salvam na hora e as de Salvar seguem a ESPEC', () => {
  const como = (id: string): string => OPCOES_CONFIG.find((o) => o.id === id)!.salva
  for (const id of ['tema', 'tamanho', 'reduzir-animacoes', 'idioma', 'launcher-oficial'])
    assert.equal(como(id), 'na hora', id)
  for (const id of ['porta', 'motd', 'janela-do-jogo', 'nome-instalacao'])
    assert.equal(como(id), 'Salvar', id)
  assert.equal(como('apagar-imagem'), 'confirma')
})

test('rascunhoMudou compara pelo valor', () => {
  assert.equal(rascunhoMudou({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] }), false)
  assert.equal(rascunhoMudou({ a: 1 }, { a: 2 }), true)
  assert.equal(rascunhoMudou(null, null), false)
})

test('sair com mudanças pergunta; trocar só o grupo da mesma seção não', () => {
  const geral = { pagina: 'Servidor' as const, aba: 'Configurações', secao: 'Geral' }
  assert.equal(precisaConfirmarSaida(false, geral, { pagina: 'Início' }), false)
  assert.equal(precisaConfirmarSaida(true, geral, { pagina: 'Início' }), true)
  assert.equal(precisaConfirmarSaida(true, geral, { ...geral, secao: 'Automação' }), true)
  assert.equal(precisaConfirmarSaida(true, geral, { ...geral, sub: 'x' }), false)
})
