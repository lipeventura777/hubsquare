import { test } from 'node:test'
import assert from 'node:assert/strict'
import { temVersaoNova, versaoDoRelease, familiaDaVersao } from '../src/shared/javaRegras'

test('versão mais nova da mesma família avisa', () => {
  assert.equal(temVersaoNova('21.0.13', '21.0.13.1+2-LTS'), true)
  assert.equal(temVersaoNova('21.0.13', '21.0.14+7-LTS'), true)
  assert.equal(temVersaoNova('25.0.4', '25.0.5+8'), true)
})

test('versões iguais (com e sem +build) não avisam', () => {
  assert.equal(temVersaoNova('21.0.13', '21.0.13+9-LTS'), false)
  assert.equal(temVersaoNova('21.0.13.1', '21.0.13.1+2-LTS'), false)
  assert.equal(temVersaoNova('1.8.0_514', '1.8.0_514-b01'), false)
})

test('local mais nova que a da API não avisa', () => {
  assert.equal(temVersaoNova('21.0.14', '21.0.13.1+2'), false)
  assert.equal(temVersaoNova('1.8.0_522', '1.8.0_514-b01'), false)
})

test('Java 8 no formato 1.8.0_xxx', () => {
  assert.equal(temVersaoNova('1.8.0_432', '1.8.0_514-b01'), true)
  assert.equal(familiaDaVersao('1.8.0_432'), 8)
})

test('família diferente não avisa', () => {
  assert.equal(temVersaoNova('17.0.2', '21.0.1+1'), false)
})

test('texto estragado não avisa', () => {
  for (const ruim of ['', 'abc', '21.x', '21..1', '1.8.0_', '  ', '99999999999999999999']) {
    assert.equal(temVersaoNova(ruim, '21.0.14+7'), false, ruim)
    assert.equal(temVersaoNova('21.0.13', ruim), false, ruim)
  }
  assert.equal(temVersaoNova(null, '21.0.14'), false)
  assert.equal(temVersaoNova('21.0.13', undefined), false)
})

test('lê o JAVA_VERSION do arquivo release', () => {
  const release =
    'IMPLEMENTOR="Eclipse Adoptium"\r\nJAVA_RUNTIME_VERSION="21.0.13+9-LTS"\r\nJAVA_VERSION="21.0.13"\r\nJAVA_VERSION_DATE="2026-10-20"\r\n'
  assert.equal(versaoDoRelease(release), '21.0.13')
  assert.equal(versaoDoRelease('OS_NAME="Windows"'), null)
})
