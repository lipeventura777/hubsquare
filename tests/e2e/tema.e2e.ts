import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Locator, type Page } from '@playwright/test'
import { type AppDeTeste, expect, prepararPlay, pularTour, test, pagina } from './apoio'

// Passo 53: temas Minecraft, Escuro e Claro. A troca é na hora (sem recarregar a tela) e fica
// depois de reabrir o app; o fundo animado só existe no Minecraft; o tamanho da interface muda o
// zoom da janela; quem já usa o app fica no Minecraft e a instalação nova recebe a oferta uma vez.

// Os outros e2e abrem no Minecraft (apoio.ts). Aqui o app decide sozinho, como na vida real.
let antes: string | undefined
test.beforeEach(() => {
  antes = process.env.HUBSQUARE_TEMA_INICIAL
  process.env.HUBSQUARE_TEMA_INICIAL = 'nenhum'
})
test.afterEach(() => {
  if (antes === undefined) delete process.env.HUBSQUARE_TEMA_INICIAL
  else process.env.HUBSQUARE_TEMA_INICIAL = antes
})

const fundoAnimado = (j: Page): Locator => j.locator('.fixed.-z-10')
const corDoFundo = (j: Page): Promise<string> =>
  j.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim())
const zoom = (a: AppDeTeste): Promise<number> =>
  a.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.getZoomFactor()
  )
const salvo = (a: AppDeTeste): Record<string, unknown> =>
  JSON.parse(readFileSync(join(a.pasta, 'appData', 'HubSquare', 'aparencia.json'), 'utf8'))

test('tema: troca na hora, sem fundo animado no Escuro e no Claro, e fica depois de reabrir', async ({
  abrir
}) => {
  // Quem já usa o app (tem modo-app.json) e nunca escolheu um tema fica no Minecraft, sem oferta.
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  const html = j.locator('html')
  await expect(html).toHaveAttribute('data-tema', 'minecraft')
  await expect(fundoAnimado(j)).not.toHaveCount(0)
  await expect(j.getByRole('region', { name: 'Quer o visual do Minecraft?' })).toHaveCount(0)
  await expect.poll(() => salvo(a).temaApp).toBe('minecraft')

  await pagina(j, 'Aparência')
  // Marca na janela: se a tela recarregar, ela some.
  await j.evaluate(() => ((window as unknown as { marca: number }).marca = 53))
  const minecraft = await corDoFundo(j)

  await j.locator('[data-tema-opcao="escuro"]').click()
  await expect(html).toHaveAttribute('data-tema', 'escuro')
  await expect.poll(() => corDoFundo(j)).toBe('#16181a')
  expect(minecraft).not.toBe('#16181a')
  await expect(fundoAnimado(j)).toHaveCount(0)

  await j.locator('[data-tema-opcao="claro"]').click()
  await expect(html).toHaveAttribute('data-tema', 'claro')
  await expect.poll(() => corDoFundo(j)).toBe('#e8e6e0')
  await expect(fundoAnimado(j)).toHaveCount(0)
  await expect(j.locator('[data-tema-opcao="claro"]')).toHaveAttribute('aria-checked', 'true')
  expect(await j.evaluate(() => (window as unknown as { marca?: number }).marca)).toBe(53)

  // Tamanho da interface: o zoom da janela do Electron.
  expect(await zoom(a)).toBe(1)
  await j.getByRole('radio', { name: '115%' }).click()
  await expect.poll(() => zoom(a)).toBe(1.15)
  await expect.poll(() => salvo(a)).toMatchObject({ temaApp: 'claro', tamanhoInterface: 1.15 })

  // Reabrir o app com os mesmos dados: tema e tamanho continuam.
  await a.app.close()
  const b = await abrir('reaberto', (p) =>
    cpSync(join(a.pasta, 'appData'), join(p, 'appData'), { recursive: true })
  )
  await expect(b.janela.locator('html')).toHaveAttribute('data-tema', 'claro')
  await expect(fundoAnimado(b.janela)).toHaveCount(0)
  await expect.poll(() => zoom(b)).toBe(1.15)

  // E de volta ao Minecraft: o fundo animado volta.
  await pagina(b.janela, 'Aparência')
  await b.janela.locator('[data-tema-opcao="minecraft"]').click()
  await expect(b.janela.locator('html')).toHaveAttribute('data-tema', 'minecraft')
  await expect(fundoAnimado(b.janela)).not.toHaveCount(0)
})

test('tema: instalação nova segue o Windows e oferece o Minecraft uma vez', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  const html = j.locator('html')
  await expect(html).toHaveAttribute('data-tema', /^(escuro|claro)$/)
  await expect(fundoAnimado(j)).toHaveCount(0)
  // Passo 62: a primeira abertura mostra o tour no tema do Windows. A oferta do canto espera o
  // tour acabar e aparece uma vez só.
  const oferta = (p: Page): Locator =>
    p.getByRole('region', { name: 'Quer o visual do Minecraft?' })
  await expect(j.getByTestId('tour')).toBeVisible()
  await expect(oferta(j)).toHaveCount(0)
  await pularTour(j)
  await expect(oferta(j)).toBeVisible()
  await oferta(j).getByRole('button', { name: 'Usar o Minecraft' }).click()
  await expect(html).toHaveAttribute('data-tema', 'minecraft')
  await expect(fundoAnimado(j)).not.toHaveCount(0)
  await expect
    .poll(() => salvo(a))
    .toMatchObject({ temaApp: 'minecraft', oferecerMinecraft: false })

  // "Agora não": continua no tema do Windows. Ao reabrir, nem o tour nem a oferta voltam.
  await a.app.close()
  const b = await abrir('outra')
  await pularTour(b.janela)
  await oferta(b.janela).getByRole('button', { name: 'Agora não' }).click()
  await expect.poll(() => salvo(b)).toMatchObject({ temaApp: 'sistema', oferecerMinecraft: false })
  await b.app.close()
  const c = await abrir('outra-reaberta', (p) =>
    cpSync(join(b.pasta, 'appData'), join(p, 'appData'), { recursive: true })
  )
  await expect(c.janela.locator('html')).toHaveAttribute('data-tema', /^(escuro|claro)$/)
  // Sem servidor, numa abertura seguinte, o app abre no Início (o assistente só pelo Criar).
  await expect(c.janela.locator('[data-nav="Início"]')).toHaveAttribute('aria-current', 'page')
  await expect(c.janela.getByTestId('criar-servidor')).toHaveCount(0)
  await expect(c.janela.getByTestId('tour')).toHaveCount(0)
  await expect(oferta(c.janela)).toHaveCount(0)
})

// Passo 62: fechar no meio do tour, sem responder a oferta: na volta, segue o Windows e a oferta
// continua esperando.
test('tema: fechar no meio do tour mantém o tema do Windows e a oferta', async ({ abrir }) => {
  const a = await abrir()
  await expect(a.janela.getByTestId('tour')).toBeVisible()
  await a.janela.keyboard.press('ArrowRight')
  await a.app.close()
  const b = await abrir('volta', (p) =>
    cpSync(join(a.pasta, 'appData'), join(p, 'appData'), { recursive: true })
  )
  const j = b.janela
  await expect(j.locator('html')).toHaveAttribute('data-tema', /^(escuro|claro)$/)
  await expect(j.getByTestId('tour')).toHaveCount(0)
  await expect(j.getByRole('region', { name: 'Quer o visual do Minecraft?' })).toBeVisible()
  expect(salvo(b)).toMatchObject({ temaApp: 'sistema', oferecerMinecraft: true })
})

// Passo 59: fechar o app logo depois de uma mudança (antes do atraso de gravação) não perde nada.
test('tema: responder a oferta ou mudar a aparência e fechar na mesma hora grava', async ({
  abrir
}) => {
  const comOferta = (p: string): void => {
    prepararPlay(p)
    writeFileSync(
      join(p, 'appData', 'HubSquare', 'aparencia.json'),
      JSON.stringify({ bioma: 'dia', temaApp: 'escuro', oferecerMinecraft: true })
    )
  }
  const oferta = (j: Page): Locator =>
    j.getByRole('region', { name: 'Quer o visual do Minecraft?' })

  const a = await abrir('oferta', comOferta)
  await oferta(a.janela).getByRole('button', { name: 'Usar o Minecraft' }).click()
  await a.app.close()
  expect(salvo(a)).toMatchObject({ temaApp: 'minecraft', oferecerMinecraft: false })

  const b = await abrir('tamanho', comOferta)
  await pagina(b.janela, 'Aparência')
  await b.janela.getByRole('radio', { name: '115%' }).click()
  await b.app.close()
  expect(salvo(b)).toMatchObject({ tamanhoInterface: 1.15, oferecerMinecraft: true })
})

// Passo 59: com "Seguir o Windows", a troca de tema do Windows vale na hora (tela e janela).
test('tema: Seguir o Windows acompanha a troca de tema com o app aberto', async ({ abrir }) => {
  const a = await abrir('app', (p) => {
    prepararPlay(p)
    writeFileSync(
      join(p, 'appData', 'HubSquare', 'aparencia.json'),
      JSON.stringify({ bioma: 'dia', temaApp: 'sistema' })
    )
  })
  // Fingir o Windows: themeSource muda o prefers-color-scheme e dispara o 'updated'.
  const windows = (fonte: 'dark' | 'light'): Promise<void> =>
    a.app.evaluate(({ nativeTheme }, f) => void (nativeTheme.themeSource = f), fonte)
  const janela = (): Promise<string> =>
    a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor())
  const html = a.janela.locator('html')
  await expect(a.janela.locator('[data-nav="Instalações"]')).toBeVisible()
  // O Playwright finge o tema claro na página; sem isso ela segue o nativeTheme, como fora do teste.
  await a.janela.emulateMedia({ colorScheme: null })
  // Começa no claro: o PC do teste pode estar no escuro, e o primeiro passo precisa ser uma troca.
  for (const [fonte, tema, cor] of [
    ['light', 'claro', '#E8E6E0'],
    ['dark', 'escuro', '#16181A'],
    ['light', 'claro', '#E8E6E0'],
    ['dark', 'escuro', '#16181A']
  ] as const) {
    await windows(fonte)
    await expect(html).toHaveAttribute('data-tema', tema)
    await expect.poll(janela).toBe(cor)
  }
  // O guardado para a próxima abertura é a escolha: com o Windows trocado, o app já abre certo.
  expect(await a.janela.evaluate(() => localStorage.getItem('hubsquare-tema'))).toBe('sistema')
})
