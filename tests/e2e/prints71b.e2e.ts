import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, pagina, prepararPlay, pularTour, test } from './apoio'
import type { Page } from '@playwright/test'
import { arquivosFalsos } from './simulado'
import { simularMod } from './modSimulado'

// Prints do Passo 71b (página Criar servidor e aba de escolher mod), nos 3 temas, nas 2 línguas
// e numa janela pequena. Só tira foto: as conferências estão em criarServidor e criarDeMod.
const PRINTS = join(process.cwd(), '.teste', 'prints-71b')
const TEMAS = ['minecraft', 'escuro', 'claro'] as const
const IDIOMAS = ['pt-BR', 'en-US'] as const

const tema = (j: Page, t: string): Promise<void> =>
  j.evaluate((x) => (document.documentElement.dataset.tema = x), t)

for (const idioma of IDIOMAS) {
  test(`prints: página Criar servidor (${idioma})`, async ({ abrir }) => {
    mkdirSync(PRINTS, { recursive: true })
    const a = await abrir('app', (p) =>
      writeFileSync(join(p, 'appData', 'HubSquare', 'idioma.json'), JSON.stringify({ idioma }))
    )
    const j = a.janela
    await pularTour(j)
    await j.locator('[data-passo="servidor"]').getByRole('button').first().click()
    await expect(j.getByTestId('criar-servidor')).toBeVisible()
    for (const t of TEMAS) {
      await tema(j, t)
      await j.screenshot({ path: join(PRINTS, `criar-servidor-${idioma}-${t}.png`) })
    }
    await j.getByTestId('criar-servidor').getByRole('button', { expanded: false }).last().click()
    await j.screenshot({ path: join(PRINTS, `criar-servidor-${idioma}-mais-opcoes.png`) })
    await a.app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0]
      if (w.isMaximized()) w.unmaximize()
      w.setContentSize(1024, 640)
    })
    await j.screenshot({ path: join(PRINTS, `criar-servidor-${idioma}-pequena.png`) })
  })

  test(`prints: aba de escolher mod com o painel (${idioma})`, async ({ abrir, simulado }) => {
    mkdirSync(PRINTS, { recursive: true })
    simularMod(simulado!, arquivosFalsos().modJar)
    const a = await abrir('app', (p) => {
      prepararPlay(p)
      writeFileSync(join(p, 'appData', 'HubSquare', 'idioma.json'), JSON.stringify({ idioma }))
    })
    const j = a.janela
    await pagina(j, 'Instalações')
    await j
      .getByRole('button', { name: /^(\+ Nova instalação|\+ New installation)/ })
      .first()
      .click()
    await j.getByRole('dialog').getByRole('radio').nth(1).click()
    await expect(j.getByTestId('cartao-criando')).toBeVisible()
    const card = j.getByRole('listitem').filter({ hasText: 'Mod Escolhido' }).first()
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: /^(Escolher|Choose)/ }).click()
    await expect(j.getByTestId('painel-conferir-criar')).toBeVisible()
    for (const t of TEMAS) {
      await tema(j, t)
      await j.screenshot({ path: join(PRINTS, `escolher-mod-${idioma}-${t}.png`) })
    }
    await a.app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0]
      if (w.isMaximized()) w.unmaximize()
      w.setContentSize(1024, 640)
    })
    await j.screenshot({ path: join(PRINTS, `escolher-mod-${idioma}-pequena.png`) })
  })
}
