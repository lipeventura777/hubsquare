import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import {
  criarServidorPelaTela,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test
} from './apoio'
import { MC } from './simulado'

// Passo 61: o interruptor "Só quem está na lista pode entrar" e "Adicionar quem já entrou",
// conferidos no server.properties e no whitelist.json.

const UUID = (n: number): string => `069a79f4-44e9-4726-a5be-fca90e38aaf${n}`
const OFFLINE = '069a79f4-44e9-3726-a5be-fca90e38aaf9' // versão 3: de quando não conferia a conta
const CACHE = [
  { name: 'JaNaLista', uuid: UUID(1) },
  { name: 'Novato', uuid: UUID(2) },
  { name: 'SemConta', uuid: OFFLINE }
]
const LISTA = [{ uuid: UUID(1), name: 'JaNaLista', extra: 'fica' }]

const interruptor = (j: Page): ReturnType<Page['getByRole']> =>
  j.getByRole('switch', { name: 'Só quem está na lista pode entrar' })

async function preparar(
  j: Page,
  pasta: string,
  nome: string,
  lista = JSON.stringify(LISTA)
): Promise<{ ler: (arquivo: string) => string; abrir: () => Promise<void> }> {
  await criarServidorPelaTela(j, nome, MC)
  const servidor = pastaServidor(pasta, nome)
  writeFileSync(join(servidor, 'usercache.json'), JSON.stringify(CACHE))
  writeFileSync(join(servidor, 'whitelist.json'), lista)
  // Servidor novo já nasce com a whitelist ligada; os testes começam com ela desligada.
  const propriedades = join(servidor, 'server.properties')
  const novo = readFileSync(propriedades, 'utf8')
  expect(novo).toContain('white-list=true')
  writeFileSync(propriedades, novo.replace('white-list=true', 'white-list=false'))
  const ler = (arquivo: string): string => readFileSync(join(servidor, arquivo), 'utf8')
  const abrir = async (): Promise<void> => {
    await pagina(j, 'Jogadores')
    await j.getByRole('tab', { name: 'Whitelist' }).click()
  }
  return { ler, abrir }
}

test('whitelist com o servidor desligado: só a linha white-list muda e quem já entrou vai ao arquivo', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  const s = await preparar(j, a.pasta, 'Servidor Lista')
  const antes = s.ler('server.properties')
  expect(antes).toContain('white-list=false')
  await s.abrir()
  await expect(interruptor(j)).toHaveAttribute('aria-checked', 'false')

  await interruptor(j).click()
  await expect(interruptor(j)).toHaveAttribute('aria-checked', 'true')
  expect(s.ler('server.properties')).toBe(antes.replace('white-list=false', 'white-list=true'))

  // Só quem falta e tem conta de verdade, já marcado.
  const dialogo = j.getByRole('dialog', { name: 'Adicionar quem já entrou neste servidor' })
  await expect(dialogo.getByRole('checkbox')).toHaveCount(1)
  await expect(dialogo.getByRole('checkbox', { name: 'Novato' })).toBeChecked()
  await dialogo.getByRole('button', { name: 'Adicionar marcados' }).click()
  // O nome já está no diálogo, que só fecha depois de o app gravar o arquivo.
  await expect(dialogo).toHaveCount(0)
  await expect(j.getByText('Novato', { exact: true })).toBeVisible()
  expect(JSON.parse(s.ler('whitelist.json'))).toEqual([...LISTA, { uuid: UUID(2), name: 'Novato' }])

  await interruptor(j).click()
  await expect(interruptor(j)).toHaveAttribute('aria-checked', 'false')
  expect(s.ler('server.properties')).toBe(antes)

  // Adicionar e remover à mão continua valendo.
  await j.getByLabel('Nome no jogo').fill('SemConta')
  await j.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(j.getByText('SemConta', { exact: true })).toBeVisible()
  await j
    .getByRole('listitem')
    .filter({ hasText: 'SemConta' })
    .getByRole('button', { name: 'Remover' })
    .click()
  await expect(j.getByText('SemConta', { exact: true })).toHaveCount(0)
  expect(JSON.parse(s.ler('whitelist.json'))).toHaveLength(2)
})

test('whitelist com o servidor ligado: vai pelo console, confere a resposta e não grava arquivo', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  const s = await preparar(j, a.pasta, 'Servidor Vivo')
  const falso = await ligarServidorFalso(a, [
    // O servidor falso já põe o começo da linha do console.
    ['^whitelist on$', 'Whitelist is now turned on']
  ])
  expect((await j.evaluate(() => window.api.ligar())).ok).toBe(true)
  await s.abrir()
  await expect(interruptor(j)).toBeEnabled({ timeout: 60_000 })
  const propriedades = s.ler('server.properties')
  const lista = s.ler('whitelist.json')

  await interruptor(j).click()
  await expect(interruptor(j)).toHaveAttribute('aria-checked', 'true')
  const dialogo = j.getByRole('dialog', { name: 'Adicionar quem já entrou neste servidor' })
  await dialogo.getByRole('button', { name: 'Adicionar marcados' }).click()
  // O app também manda o "list" de tempos em tempos.
  const daWhitelist = async (): Promise<string[]> =>
    (await falso.comandos()).filter((c) => c.startsWith('whitelist'))
  await expect.poll(daWhitelist).toEqual(['whitelist on', 'whitelist add Novato'])
  // O servidor leva um tempo para gravar o arquivo: a lista na tela já mostra quem entrou.
  await expect(
    j.getByRole('listitem').filter({ hasText: 'Novato' }).getByRole('button', { name: 'Remover' })
  ).toBeVisible()
  expect(s.ler('server.properties')).toBe(propriedades)
  expect(s.ler('whitelist.json')).toBe(lista)

  // Sem resposta do servidor, o interruptor fica como estava e o erro aparece.
  await interruptor(j).click()
  await expect(j.getByText('O servidor não confirmou a mudança')).toBeVisible({ timeout: 30_000 })
  await expect(interruptor(j)).toHaveAttribute('aria-checked', 'true')
  expect(await daWhitelist()).toContain('whitelist off')
})

test('whitelist ilegível: mostra o erro e deixa o arquivo como estava', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  const s = await preparar(j, a.pasta, 'Servidor Quebrado', '{ estragado')
  await s.abrir()
  await expect(j.getByText('Não consegui ler este arquivo de lista').first()).toBeVisible()
  await interruptor(j).click()
  await expect(interruptor(j)).toHaveAttribute('aria-checked', 'true')
  await j.getByLabel('Nome no jogo').fill('Novato')
  await j.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(j.getByText('Não consegui ler este arquivo de lista').first()).toBeVisible()
  expect(s.ler('whitelist.json')).toBe('{ estragado')
})
