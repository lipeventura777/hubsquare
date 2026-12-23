import { execFileSync } from 'node:child_process'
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
  criarServidorPelaTela,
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
  await criarServidorPelaTela(j, 'Servidor Copias', MC)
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

// Passo 67 (C2): Limpar backups antigos mostra quantos saem e quanto libera, e só apaga depois de
// confirmar. Segue a regra nova também nos de antes dela. O protegido fica.
test('Limpar backups antigos: confirma, apaga pela regra nova e deixa o protegido', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Limpeza', MC)
  const pasta = join(
    a.pasta,
    'documents',
    'HubSquare',
    'backups',
    basename(pastaServidor(a.pasta, 'Servidor Limpeza'))
  )
  // 10 backups de antes da regra, em janeiro (fora dos últimos 7 dias), de 1 KB cada.
  mkdirSync(pasta, { recursive: true })
  for (let n = 1; n <= 10; n++) writeFileSync(join(pasta, nome(n)), Buffer.alloc(1024, n))
  writeFileSync(
    join(pasta, 'hubsquare-backups.json'),
    JSON.stringify({ [nome(1)]: { protegido: true } })
  )
  const zips = (): string[] =>
    readdirSync(pasta)
      .filter((n) => n.endsWith('.zip'))
      .sort()

  await pagina(j, 'Cópias de segurança')
  await j.getByTestId('limpar-antigos').click()
  const dialogo = j.getByRole('dialog')
  // Ficam os 3 mais novos (8, 9 e 10) e o protegido (1): saem 6, 6 KB.
  await expect(dialogo).toContainText('Saem 6 backups feitos antes da regra nova. Isso libera')
  await expect(dialogo).toContainText('6 KB')
  // Cancelar não apaga nada.
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  expect(zips()).toHaveLength(10)

  await j.getByTestId('limpar-antigos').click()
  await j.getByRole('dialog').getByRole('button', { name: 'Apagar 6 backups' }).click()
  await expect.poll(zips).toEqual([nome(1), nome(8), nome(9), nome(10)])
  // Sem mais nada para limpar, o botão some.
  await expect(j.getByTestId('limpar-antigos')).toHaveCount(0)
})

// Passo 78b: um mundo chamado "--version" ou "@mundo" vira backup e volta como qualquer outro. O
// nome nunca é lido como opção do tar. O nome comum continua sem "./" no zip: com ele, o Explorer
// do Windows mostra o arquivo vazio.
for (const mundo of ['--version', '@mundo', 'world']) {
  test(`backup e restauração do mundo "${mundo}"`, async ({ abrir }) => {
    const a = await abrir()
    const j = a.janela
    await criarServidorPelaTela(j, 'Servidor Opcao', MC)
    const servidor = pastaServidor(a.pasta, 'Servidor Opcao')
    const dat = join(servidor, mundo, 'level.dat')
    writeFileSync(join(servidor, 'server.properties'), `level-name=${mundo}\nonline-mode=true\n`)
    mkdirSync(join(servidor, mundo), { recursive: true })
    writeFileSync(dat, 'original')

    await pagina(j, 'Cópias de segurança')
    // O mesmo pedido do botão Fazer backup do Início.
    const r = await j.evaluate(() => window.api.fazerBackup())
    expect(r).toMatchObject({ ok: true })
    const restaurar = j.getByRole('button', { name: 'Restaurar', exact: true })
    await expect(restaurar).toHaveCount(1)
    const backups = join(a.pasta, 'documents', 'HubSquare', 'backups', basename(servidor))
    const [zip] = readdirSync(backups).filter((n) => n.endsWith('.zip'))
    const lista = execFileSync(
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'),
      ['-tf', join(backups, zip)],
      { encoding: 'utf8' }
    ).split(/\r?\n/)
    expect(lista).toContain(mundo === 'world' ? 'world/level.dat' : `./${mundo}/level.dat`)

    // Restaurar guarda antes o mundo de agora: a lista ganha mais um.
    writeFileSync(dat, 'mudou depois do backup')
    await restaurar.click()
    await j.getByRole('dialog').getByRole('button', { name: 'Restaurar', exact: true }).click()
    await expect.poll(() => existsSync(dat) && readFileSync(dat, 'utf8')).toBe('original')
    await expect(restaurar).toHaveCount(2)
  })
}

// Passo 78b: dois backups no mesmo segundo. O segundo ganha -2 no nome, sem perder os segundos, e
// continua na lista. São três seguidos para que ao menos dois caiam no mesmo segundo.
test('backups no mesmo segundo aparecem todos na lista', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Rapido', MC)
  const mundo = join(pastaServidor(a.pasta, 'Servidor Rapido'), 'world')
  mkdirSync(mundo, { recursive: true })
  writeFileSync(join(mundo, 'level.dat'), 'original')
  const nomes = await j.evaluate(async () => {
    const feitos: string[] = []
    for (let i = 0; i < 3; i++) {
      const r = await window.api.fazerBackup()
      if (r.ok && r.valor) feitos.push(r.valor)
    }
    return feitos
  })
  expect(nomes).toHaveLength(3)
  for (const n of nomes) expect(n).toMatch(/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d(-\d)?\.zip$/)
  await pagina(j, 'Cópias de segurança')
  await expect(j.getByRole('button', { name: 'Restaurar', exact: true })).toHaveCount(3)
})
