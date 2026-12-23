import {
  criarServidorPelaTela,
  expect,
  irParaRota,
  ligarServidorFalso,
  pagina,
  test
} from './apoio'
import type { Page } from '@playwright/test'
import { MC } from './simulado'

const FORCAR = 'Forçar desligamento'

// Passo 64, A2 e A3 (servidor falso que nunca fecha depois do "stop"). Quem espera o Java para de
// esperar em 60 s e mostra o Forçar; o app nunca força sozinho e a automação não religa.

const textoDoConsole = (j: Page): Promise<string> =>
  j.evaluate(async () => (await window.api.lerConsole()).historico.map((l) => l.texto).join('\n'))

test('sair com o Java travado: a janela volta com o Forçar, Continuar esperando espera', async ({
  abrir
}) => {
  test.setTimeout(200_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Sair Travado', MC)
  await ligarServidorFalso(a, [], [], null)
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })

  // Na bandeja, sai do app (como o "Sair" da bandeja).
  const visivel = (): Promise<boolean> =>
    a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible() ?? false)
  await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
  await a.app.evaluate(({ app }) => app.quit())
  const travado = j.getByTestId('java-travado')
  await j.waitForTimeout(45_000)
  expect(await visivel()).toBe(false) // ainda esperando em silêncio
  await expect(travado).toBeHidden() // o diálogo fica na página, fechado

  await expect.poll(visivel, { timeout: 25_000 }).toBe(true)
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText('O servidor ainda não fechou')
  await expect(dialogo).toContainText('pode perder o que ainda não foi salvo')

  // Continuar esperando: o aviso fecha e o app continua aberto, esperando o Java.
  await dialogo.getByRole('button', { name: 'Continuar esperando' }).click()
  await expect(travado).toBeHidden()
  await j.waitForTimeout(2000)
  expect((await j.evaluate(() => window.api.lerConsole())).estado).toBe('desligando')

  // Passo 74b: na aba Console (a TV), o Forçar desligamento do cabeçalho continua à vista.
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console' })
  await expect(j.getByTestId('console-tv')).toBeVisible()
  await expect(j.getByRole('button', { name: FORCAR, exact: true })).toBeVisible()

  // Sair de novo mostra o aviso outra vez; Forçar fecha o Java e o app sai.
  await a.app.evaluate(({ app }) => app.quit())
  await expect(travado).toBeVisible({ timeout: 10_000 })
  const fechou = a.app.waitForEvent('close', { timeout: 30_000 })
  await dialogo.getByRole('button', { name: 'Forçar desligamento' }).click()
  await fechou
})

test('reinício agendado com o Java travado: para de esperar, avisa e não religa', async ({
  abrir
}) => {
  test.setTimeout(300_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Reinicio Travado', MC)
  await ligarServidorFalso(a, [], [], null)
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })

  // Reinício todo dia, daqui a 2 minutos (o relógio do PC, como o app usa).
  const salvo = await j.evaluate(async () => {
    const d = new Date(Date.now() + 2 * 60_000)
    const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return window.api.salvarAutomacao({
      vazio: { ligado: false, minutos: 15 },
      reinicio: { ligado: true, dias: [0, 1, 2, 3, 4, 5, 6], hora },
      backup: { ligado: false, horas: 6 }
    })
  })
  expect(salvo.ok).toBe(true)

  // O reinício pede o "stop"; o Java não fecha.
  await expect(botao).toHaveText('Desligando: salvando o mundo', { timeout: 150_000 })
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText('O servidor não desligou a tempo', { timeout: 75_000 })
  expect(await textoDoConsole(j)).toContain('A automação parou de esperar e não vai religar')

  await dialogo.getByRole('button', { name: 'Forçar desligamento' }).click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
  // A automação verifica a cada 15 s: depois de duas rodadas, o servidor continua desligado.
  await j.waitForTimeout(35_000)
  await expect(botao).toHaveText('Ligar')
  expect(await textoDoConsole(j)).not.toMatch(
    /Ligando Reinicio Travado[\s\S]*Ligando Reinicio Travado/
  )
})
