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
// (falso) desligar para fazer um backup de verdade.
// Passo 65 (C2): a rotação nova (3 mais novos + o último de cada um dos últimos 7 dias) só mexe
// nos backups marcados com a regra; os de antes ficam todos, e o protegido também.

const nome = (n: number): string => `2026-01-${String(n).padStart(2, '0')}_00-00-00.zip`
// Feitos com a regra nova (anotados com regra: 2), em fevereiro: fora dos últimos 7 dias.
const daRegra = (n: number): string => `2026-02-0${n}_00-00-00.zip`

test('cópias de segurança: protege, apaga e a rotação nova só tira backups da regra sem proteção', async ({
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
  for (let n = 1; n <= 4; n++) writeFileSync(join(pasta, daRegra(n)), `zip da regra ${n}`)
  const meta = join(pasta, 'hubsquare-backups.json')
  writeFileSync(
    meta,
    JSON.stringify({
      [daRegra(1)]: { regra: 2, protegido: true },
      [daRegra(2)]: { regra: 2 },
      [daRegra(3)]: { regra: 2 },
      [daRegra(4)]: { regra: 2 }
    })
  )

  await pagina(j, 'Cópias de segurança')
  const proteger = j.getByRole('button', { name: 'Proteger', exact: true })
  await expect(proteger).toHaveCount(15)

  // Proteger a mais velha (a última da lista): fica anotado e o cadeado marca.
  await proteger.last().click()
  await expect(j.getByRole('button', { name: 'Desproteger' })).toHaveCount(2)
  await expect.poll(() => JSON.parse(readFileSync(meta, 'utf8'))[nome(1)]?.protegido).toBe(true)
  // A protegida não pode ser apagada.
  await expect(j.getByRole('button', { name: 'Apagar', exact: true }).last()).toBeDisabled()

  // Apagar a do meio (06; antes dela vêm as 4 da regra e as de 12 a 07): confirma e o arquivo some.
  await j.getByRole('button', { name: 'Apagar', exact: true }).nth(10).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Apagar', exact: true }).click()
  await expect.poll(() => existsSync(join(pasta, nome(6)))).toBe(false)

  // Backup de verdade: liga e desliga o servidor falso. Da regra ficam o novo, a 04 e a 03 (os 3
  // mais novos); a 02 sai; a 01 fica porque está protegida. As de antes da regra ficam todas.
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
  await expect.poll(() => existsSync(join(pasta, daRegra(2))), { timeout: 30_000 }).toBe(false)

  const restantes = readdirSync(pasta).filter((n) => n.endsWith('.zip'))
  for (let n = 1; n <= 12; n++) if (n !== 6) expect(restantes).toContain(nome(n))
  expect(restantes).not.toContain(nome(6))
  expect(restantes).toEqual(expect.arrayContaining([daRegra(1), daRegra(3), daRegra(4)]))
  const novo = restantes.filter((n) => n > daRegra(4))
  expect(novo).toHaveLength(1)
  expect(restantes).toHaveLength(15)
  const anotado = JSON.parse(readFileSync(meta, 'utf8'))
  expect(anotado[novo[0]]).toEqual({ tipo: 'desligar', regra: 2 })
  expect(anotado[nome(1)]?.protegido).toBe(true)
  // A anotação da que saiu é tirada logo depois do arquivo.
  await expect.poll(() => JSON.parse(readFileSync(meta, 'utf8'))[daRegra(2)]).toBeUndefined()
})
