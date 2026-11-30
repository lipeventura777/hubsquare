import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { basename, join } from 'node:path'
import {
  criarPeloAssistente,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test
} from './apoio'
import { MC } from './simulado'

// Passo 39: Cópias de segurança. Protege a mais antiga, apaga uma do meio e deixa o servidor
// (falso) desligar para fazer um backup de verdade: a rotação dos 10 apaga a mais velha sem
// proteção e nunca a protegida.

const nome = (n: number): string => `2026-01-${String(n).padStart(2, '0')}_00-00-00.zip`

test('cópias de segurança: protege, apaga e a rotação dos 10 não mexe na protegida', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarPeloAssistente(j, 'Servidor Copias', MC)
  const servidor = await ligarServidorFalso(a)
  const pasta = join(
    a.pasta,
    'documents',
    'HubSquare',
    'backups',
    basename(pastaServidor(a.pasta, 'Servidor Copias'))
  )
  // 12 cópias antigas (01 a 12 de janeiro), a mais nova com a data mais nova.
  mkdirSync(pasta, { recursive: true })
  for (let n = 1; n <= 12; n++) {
    writeFileSync(join(pasta, nome(n)), `zip de exemplo ${n}`)
    const data = new Date(2026, 0, n)
    utimesSync(join(pasta, nome(n)), data, data)
  }

  await pagina(j, 'Cópias de segurança')
  const proteger = j.getByRole('button', { name: 'Proteger', exact: true })
  await expect(proteger).toHaveCount(12)

  // Proteger a mais velha (a última da lista): fica anotado e o cadeado marca.
  await proteger.last().click()
  await expect(j.getByRole('button', { name: 'Desproteger' })).toHaveCount(1)
  const meta = join(pasta, 'hubsquare-backups.json')
  await expect.poll(() => JSON.parse(readFileSync(meta, 'utf8'))[nome(1)]?.protegido).toBe(true)
  // A protegida não pode ser apagada.
  await expect(j.getByRole('button', { name: 'Apagar', exact: true }).last()).toBeDisabled()

  // Apagar a do meio (06): confirma e o arquivo some.
  await j.getByRole('button', { name: 'Apagar', exact: true }).nth(6).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Apagar', exact: true }).click()
  await expect.poll(() => existsSync(join(pasta, nome(6)))).toBe(false)

  // Backup de verdade: liga e desliga o servidor falso. Agora são 12 cópias; a rotação (manter 10)
  // apaga a 02 (a mais velha sem proteção) e a 01, protegida, fica.
  await pagina(j, 'Painel')
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  await j.getByRole('button', { name: 'Desligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  expect(await servidor.comandos()).toContain('stop')
  await expect.poll(() => existsSync(join(pasta, nome(2))), { timeout: 30_000 }).toBe(false)

  const restantes = readdirSync(pasta).filter((n) => n.endsWith('.zip'))
  expect(restantes).toContain(nome(1)) // a protegida
  expect(restantes).toContain(nome(3))
  expect(restantes).not.toContain(nome(6))
  expect(restantes.some((n) => n.startsWith('2026-11-') || n > nome(12))).toBe(true) // o novo
  expect(restantes).toHaveLength(11)
  expect(JSON.parse(readFileSync(meta, 'utf8'))[nome(1)]?.protegido).toBe(true)
})
