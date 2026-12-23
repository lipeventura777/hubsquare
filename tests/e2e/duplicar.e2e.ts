import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { criarServidorPelaTela, expect, pastaServidor, test } from './apoio'
import { MC } from './simulado'

// Passo 65 (D): Duplicar no menu ⋯ da tela Servidores cria "<nome> (teste)", desligado, na
// próxima porta livre, sem backups, logs e caches. O original não muda.

const NOME = 'Servidor Dup'

// Cada arquivo da pasta com tamanho e data: o "retrato" do original antes e depois.
function retrato(pasta: string): string[] {
  return readdirSync(pasta, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => {
      const c = join(d.parentPath, d.name)
      const s = statSync(c)
      return `${relative(pasta, c)} ${s.size} ${s.mtimeMs}`
    })
    .sort()
}

test('duplicar: cria a cópia desligada, sem backups, logs e caches; o original não muda', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, NOME, MC)
  const original = pastaServidor(a.pasta, NOME)
  const backups = join(a.pasta, 'documents', 'HubSquare', 'backups')
  // Um mundo, registros, um relatório de travamento, cache e um backup do original.
  mkdirSync(join(original, 'world'), { recursive: true })
  writeFileSync(join(original, 'world', 'level.dat'), 'mundo')
  writeFileSync(join(original, 'world', 'session.lock'), '')
  mkdirSync(join(original, 'logs'), { recursive: true })
  writeFileSync(join(original, 'logs', 'latest.log'), 'registro')
  mkdirSync(join(original, 'crash-reports'), { recursive: true })
  writeFileSync(join(original, 'crash-reports', 'crash.txt'), 'travou')
  mkdirSync(join(original, 'cache'), { recursive: true })
  writeFileSync(join(original, 'cache', 'mojang.jar'), 'cache')
  mkdirSync(join(backups, basename(original)), { recursive: true })
  writeFileSync(join(backups, basename(original), '2026-12-01_10-00-00.zip'), 'backup')
  // O convite e os pedidos do original (conteúdo de mentira) e um webhook do Discord ligado. O link
  // é de mentira também: o teste nunca manda nada ao Discord.
  writeFileSync(
    join(original, 'hubsquare-convite.json'),
    JSON.stringify({ token: 'convite-teste' })
  )
  writeFileSync(join(original, 'hubsquare-pedidos.json'), JSON.stringify({ pedidos: [] }))
  const salvo = await j.evaluate(() =>
    window.api.salvarDiscord({
      ligado: true,
      link: 'https://discord.com/api/webhooks/1234567890/link-de-teste',
      eventos: { ligou: true, desligou: true, caiu: true, religou: true },
      incluirEndereco: false
    })
  )
  expect(salvo.ok && salvo.valor.ligado && salvo.valor.temLink).toBe(true)
  const discord = join(a.pasta, 'appData', 'HubSquare', 'discord')
  const guardados = readdirSync(discord)
  expect(guardados).toHaveLength(1)
  // Passo 70 (B): o original tem o horário ligado (e uma outra regra da automação, para ver que ela
  // vai igual para a cópia).
  const comHorario = await j.evaluate(async () => {
    const lida = await window.api.lerAutomacao()
    if (!lida.ok) return lida
    return window.api.salvarAutomacao({
      ...lida.valor.config,
      horario: { ligado: true, dias: [1, 3], liga: '09:00', desliga: '11:00' }
    })
  })
  expect(comHorario.ok && comHorario.valor.config.horario.ligado).toBe(true)
  const porta = (pasta: string): string =>
    /^server-port=(\d+)$/m.exec(readFileSync(join(pasta, 'server.properties'), 'utf8'))?.[1] ?? ''
  const portaOriginal = porta(original)
  const antes = retrato(original)

  await j.locator('[data-nav="Servidores"]').click()
  await j.getByRole('button', { name: `Mais ações para ${NOME}` }).click()
  await j.getByRole('menuitem', { name: 'Duplicar', exact: true }).click()
  const dialogo = j.getByRole('dialog')
  const novaPorta = String(Number(portaOriginal) + 1)
  await expect(
    dialogo.getByText(`Cria ${NOME} (teste), desligado, na porta ${novaPorta}.`, { exact: false })
  ).toBeVisible({ timeout: 30_000 })
  await expect(dialogo.getByText(/A cópia ocupa .+\. Livre no disco: .+\./)).toBeVisible()
  await dialogo.getByRole('button', { name: 'Duplicar', exact: true }).click()
  await expect(dialogo).toBeHidden({ timeout: 60_000 })
  await expect(j.getByRole('button', { name: `Mais ações para ${NOME} (teste)` })).toBeVisible()

  // No disco: a cópia tem o mundo e a porta nova; sem logs, travamentos, cache nem session.lock.
  const copia = join(original, '..', `${NOME} (teste)`)
  expect(existsSync(join(copia, 'world', 'level.dat'))).toBe(true)
  expect(existsSync(join(copia, 'world', 'session.lock'))).toBe(false)
  expect(existsSync(join(copia, 'logs'))).toBe(false)
  expect(existsSync(join(copia, 'crash-reports'))).toBe(false)
  expect(existsSync(join(copia, 'cache'))).toBe(false)
  expect(porta(copia)).toBe(novaPorta)
  const info = JSON.parse(readFileSync(join(copia, 'hubsquare.json'), 'utf8'))
  expect(info.nome).toBe(`${NOME} (teste)`)
  expect(info.idFixo).toBeUndefined()
  // O horário da cópia nasce desligado, com os dias e as horas do original; o original segue ligado.
  expect(info.automacao.horario).toEqual({
    ligado: false,
    dias: [1, 3],
    liga: '09:00',
    desliga: '11:00'
  })
  expect(
    JSON.parse(readFileSync(join(original, 'hubsquare.json'), 'utf8')).automacao.horario.ligado
  ).toBe(true)
  // Sem convite nem pedidos: eles ficam com o original.
  expect(existsSync(join(copia, 'hubsquare-convite.json'))).toBe(false)
  expect(existsSync(join(copia, 'hubsquare-pedidos.json'))).toBe(false)
  // O webhook é do servidor de origem: a cópia não ganha arquivo, e o Discord dela começa desligado.
  expect(readdirSync(discord)).toEqual(guardados)
  await j
    .locator(`[data-testid="linha-servidor"][data-servidor="${NOME} (teste)"]`)
    .getByTestId('abrir-servidor')
    .click()
  const doDiscord = await j.evaluate(() => window.api.lerDiscord())
  expect(doDiscord.ok && doDiscord.valor).toMatchObject({ ligado: false, temLink: false })
  // Sem backups: a pasta de backups da cópia não existe.
  expect(existsSync(join(backups, `${NOME} (teste)`))).toBe(false)
  // O original ficou igual, e o backup dele também.
  expect(retrato(original)).toEqual(antes)
  expect(porta(original)).toBe(portaOriginal)
  expect(readdirSync(join(backups, basename(original)))).toContain('2026-12-01_10-00-00.zip')
})
