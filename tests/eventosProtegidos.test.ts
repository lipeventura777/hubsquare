import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { protegerOuvintes } from '../src/main/eventosProtegidos.ts'

test('ouvinte que lança erro não impede os outros nem o desligou e o backup', () => {
  const eventos = new EventEmitter()
  const erros: string[] = []
  protegerOuvintes(eventos, (evento, e) => erros.push(`${evento}: ${(e as Error).message}`))
  const feito: string[] = []
  eventos.on('estado', () => {
    throw new Error('medidor quebrado')
  })
  eventos.on('estado', (e) => feito.push(`estado ${e}`))
  eventos.on('desligou', ({ normal }) => feito.push(`backup ${normal}`))
  eventos.once('desligou', () => feito.push('uma vez'))

  // O mesmo caminho do fim() do servidor: muda o estado e depois avisa que desligou.
  const fim = (): void => {
    eventos.emit('estado', 'desligado')
    eventos.emit('desligou', { normal: true })
    feito.push('fim terminou')
  }
  assert.doesNotThrow(fim)
  assert.deepEqual(feito, ['estado desligado', 'backup true', 'uma vez', 'fim terminou'])
  assert.deepEqual(erros, ['estado: medidor quebrado'])

  // O "once" já saiu; o resto continua.
  feito.length = 0
  eventos.emit('desligou', { normal: false })
  assert.deepEqual(feito, ['backup false'])
  assert.equal(eventos.emit('sem-ouvinte'), false)
})
