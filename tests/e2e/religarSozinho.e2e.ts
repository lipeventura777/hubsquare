import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { criarServidorPelaTela, expect, ligarServidorFalso, pagina, test } from './apoio'
import { MC } from './simulado'

// Passo 64, parte B (servidor falso). Queda = o Java fechou sem ninguém pedir. O app espera
// 10, 30 e 60 s antes de religar e para na quarta queda em 10 minutos.

const textoDoConsole = (j: Page): Promise<string> =>
  j.evaluate(async () => (await window.api.lerConsole()).historico.map((l) => l.texto).join('\n'))

test('caiu: religa sozinho em 10 s; desligar pela pessoa não religa', async ({ abrir }) => {
  test.setTimeout(120_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Religa Sozinho', MC)
  const srv = await ligarServidorFalso(a)
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })

  await srv.cair(1)
  const aviso = j.getByTestId('aviso-queda')
  await expect(aviso).toContainText('Religando em instantes')
  await expect(botao).toHaveText('Ligar')
  await expect(aviso).toContainText('religou sozinho', { timeout: 30_000 })
  await expect(botao).toHaveText('Desligar')
  expect(await textoDoConsole(j)).toContain('[ServSquare] O servidor caiu. Religando em 10 s.')
  await expect(aviso.getByRole('button', { name: 'Ver o motivo' })).toBeVisible()

  // Desligar pela pessoa: nunca religa.
  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
  await j.waitForTimeout(15_000)
  await expect(botao).toHaveText('Ligar')
  await aviso.getByRole('button', { name: 'Entendi' }).click()
  await expect(aviso).toHaveCount(0)
})

test('caiu 4 vezes em 10 minutos: religa 3 vezes e para', async ({ abrir }) => {
  test.setTimeout(300_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Cai Sempre', MC)
  const srv = await ligarServidorFalso(a)
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  const aviso = j.getByTestId('aviso-queda')

  for (const espera of [10, 30, 60]) {
    await srv.cair(1)
    await expect(aviso).toContainText('Religando em instantes')
    expect(await textoDoConsole(j)).toContain(`Religando em ${espera} s.`)
    await expect(aviso).toContainText('religou sozinho', { timeout: (espera + 20) * 1000 })
    await expect(botao).toHaveText('Desligar')
  }

  await srv.cair(1)
  await expect(aviso).toContainText('Tentei religar 3 vezes e parei')
  expect(await textoDoConsole(j)).toContain('caiu 4 vezes em 10 minutos')
  await j.waitForTimeout(15_000)
  await expect(botao).toHaveText('Ligar')

  // A pessoa liga: a contagem recomeça e o aviso sai.
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  await expect(aviso).toHaveCount(0)
})

// Passo 65 (A5): o app fechou antes do "Entendi". Ao abrir, os dois avisos voltam. A queda que
// esperava para religar vira "não deu para religar" (o app fechou antes de tentar).
test('avisos guardados de queda e da tampa voltam ao abrir e saem com Entendi', async ({
  abrir
}) => {
  const quando = new Date(2026, 11, 10, 14, 5).getTime()
  const a = await abrir('app', (pasta) => {
    const dados = join(pasta, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(
      join(dados, 'queda.json'),
      JSON.stringify({ quando, resultado: 'esperando', relatorio: false })
    )
    writeFileSync(join(dados, 'tampa-conferir.json'), '{"desde":1}')
  })
  const j = a.janela
  await criarServidorPelaTela(j, 'Avisos Guardados', MC)
  await pagina(j, 'Painel')
  const dados = join(a.pasta, 'appData', 'HubSquare')

  const queda = j.getByTestId('aviso-queda')
  await expect(queda).toContainText('Caiu às 14:05 e não deu para religar.')
  await queda.getByRole('button', { name: 'Entendi' }).click()
  await expect(queda).toHaveCount(0)
  await expect.poll(() => existsSync(join(dados, 'queda.json'))).toBe(false)

  const tampa = j.getByTestId('aviso-tampa')
  await expect(tampa).toContainText('Configurações › Energia')
  await tampa.getByRole('button', { name: 'Entendi' }).click()
  await expect(tampa).toHaveCount(0)
  await expect.poll(() => existsSync(join(dados, 'tampa-conferir.json'))).toBe(false)
})
