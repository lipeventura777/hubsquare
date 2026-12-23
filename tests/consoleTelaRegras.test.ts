import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  FONTE_PADRAO,
  TAMANHOS_FONTE,
  ehAviso,
  fonteGuardada,
  linhasDaTela,
  mudarFonte,
  porQueVazia,
  textoParaCopiar
} from '../src/shared/consoleTelaRegras'

// Passo 74b: os botões do console de TV. Fonte - e Fonte + (lembrado), Só avisos, Copiar e
// Limpar a tela (só a tela; o log em disco não muda).

const L = (n: number, texto: string): { n: number; texto: string } => ({ n, texto })

test('Fonte + e Fonte - andam na escala e param nas pontas', () => {
  assert.equal(
    mudarFonte(FONTE_PADRAO, 1),
    TAMANHOS_FONTE[TAMANHOS_FONTE.indexOf(FONTE_PADRAO) + 1]
  )
  assert.equal(
    mudarFonte(FONTE_PADRAO, -1),
    TAMANHOS_FONTE[TAMANHOS_FONTE.indexOf(FONTE_PADRAO) - 1]
  )
  const maior = TAMANHOS_FONTE.at(-1)!
  const menor = TAMANHOS_FONTE[0]
  assert.equal(mudarFonte(maior, 1), maior)
  assert.equal(mudarFonte(menor, -1), menor)
})

test('o tamanho lembrado só vale se estiver na escala; senão, o padrão', () => {
  assert.equal(fonteGuardada(String(TAMANHOS_FONTE[0])), TAMANHOS_FONTE[0])
  for (const ruim of [null, '', 'abc', '7', '99', '13.5'])
    assert.equal(fonteGuardada(ruim), FONTE_PADRAO)
})

test('Só avisos: WARN, ERROR, exceções e o "Can\'t keep up" contam como aviso', () => {
  for (const s of [
    "[21:12:09 WARN]: Can't keep up! Is the server overloaded?",
    '[Server thread/ERROR]: Encountered an unexpected exception',
    'java.lang.NullPointerException: x',
    'java.lang.NullPointerException',
    '[21:00:00] [Server thread/WARN]: Ambiguity between arguments',
    "Can't keep up! Is the server overloaded? Running 2104ms behind",
    '[SEVERE] Falhou'
  ])
    assert.ok(ehAviso(s), s)
  for (const s of [
    '[21:02:09 INFO]: Preparing level "world"',
    'Ana joined the game',
    '<Ana> warning: alguém viu meu ferro?',
    '[21:11:27 INFO]: <Ana> deu ERROR no meu mod'
  ])
    assert.ok(!ehAviso(s), s)
})

test('Limpar a tela esconde só o que já estava; linhas novas continuam aparecendo', () => {
  const linhas = [L(1, 'a'), L(2, 'b'), L(3, 'c')]
  assert.deepEqual(linhasDaTela(linhas, { limpaAte: 2, soAvisos: false }), [L(3, 'c')])
  assert.deepEqual(linhasDaTela(linhas, { limpaAte: -1, soAvisos: false }), linhas)
})

test('Só avisos filtra a tela, junto com o Limpar', () => {
  const linhas = [L(1, '[WARN] velho'), L(2, 'normal'), L(3, '[ERROR] novo'), L(4, 'outra')]
  assert.deepEqual(linhasDaTela(linhas, { limpaAte: -1, soAvisos: true }), [
    L(1, '[WARN] velho'),
    L(3, '[ERROR] novo')
  ])
  assert.deepEqual(linhasDaTela(linhas, { limpaAte: 1, soAvisos: true }), [L(3, '[ERROR] novo')])
})

test('Copiar leva exatamente as linhas da tela, uma por linha', () => {
  assert.equal(textoParaCopiar([L(3, 'c'), L(4, 'd')]), 'c\nd')
  assert.equal(textoParaCopiar([]), '')
})

// Passo 75 (B4): a tela vazia diz o motivo certo. Depois de limpar, se chegou linha nova e Só avisos
// esconde todas, falta aviso (e não é a tela limpa).
test('tela vazia: limpa quando nada chegou depois de limpar; sem avisos quando o filtro esconde', () => {
  const linhas = [
    { n: 0, texto: '[INFO]: Starting' },
    { n: 1, texto: '[WARN]: Algo' },
    { n: 2, texto: '[INFO]: Done' }
  ]
  assert.equal(porQueVazia([], { limpaAte: -1, soAvisos: true }), null)
  assert.equal(porQueVazia(linhas, { limpaAte: -1, soAvisos: true }), null) // tem o WARN
  assert.equal(porQueVazia(linhas, { limpaAte: 2, soAvisos: false }), 'limpa')
  assert.equal(porQueVazia(linhas, { limpaAte: 2, soAvisos: true }), 'limpa')
  assert.equal(porQueVazia(linhas, { limpaAte: 1, soAvisos: true }), 'semAvisos')
  assert.equal(porQueVazia(linhas.slice(2), { limpaAte: -1, soAvisos: true }), 'semAvisos')
})
