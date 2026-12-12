import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { criarServidorPelaTela, expect, test, pagina } from './apoio'
import { MC } from './simulado'

// Logo nova (cubo chunk): a marca aparece no topo da barra lateral (pequena, 32 px, com o nome)
// e em Sobre (completa, 64 px). Prints em .teste/prints-logo/.

const PRINTS = join(__dirname, '..', '..', '.teste', 'prints-logo')

// Qual versão cada logo mostra (o componente marca em data-logo) e o tamanho na tela.
const versoes = (j: Page): Promise<{ tamanho: number; versao: string }[]> =>
  j.evaluate(() =>
    [...document.querySelectorAll('[data-logo]')]
      .filter((e) => !e.closest('[data-previa-logo]'))
      .map((e) => ({
        tamanho: Math.round(e.getBoundingClientRect().width),
        versao: e.getAttribute('data-logo') ?? ''
      }))
  )

for (const bioma of ['diaClaro', 'noite'] as const) {
  test(`marca na barra lateral e em Sobre (${bioma})`, async ({ abrir }) => {
    mkdirSync(PRINTS, { recursive: true })
    const a = await abrir(bioma, (p) => {
      const dados = join(p, 'appData', 'HubSquare')
      mkdirSync(dados, { recursive: true })
      writeFileSync(join(dados, 'aparencia.json'), JSON.stringify({ bioma, vidroLeve: false }))
    })
    const j = a.janela

    // Barra lateral: a pequena de 32 px com o nome (o criarServidorPelaTela pula o tour).
    await criarServidorPelaTela(j, 'Servidor Marca', MC)
    const nav = j.getByTestId('barra-lateral')
    await expect(nav.getByText('Hub', { exact: true })).toBeVisible()
    await expect(nav.getByText('Square', { exact: true })).toBeVisible()
    expect(await versoes(j)).toEqual([{ tamanho: 32, versao: 'pequena' }])
    await j.waitForTimeout(400)
    const caixa = await nav.boundingBox()
    await j.screenshot({
      path: join(PRINTS, `barra-lateral-${bioma}.png`),
      clip: { x: 0, y: 0, width: (caixa?.x ?? 0) + (caixa?.width ?? 180) + 10, height: 420 }
    })

    // Sobre: a completa de 64 px com o nome (e a pequena da barra lateral continua lá).
    await pagina(j, 'Registro de eventos', 'Ações do app')
    await j.locator('[data-grupo="Sobre"]').scrollIntoViewIfNeeded()
    await expect.poll(() => versoes(j)).toContainEqual({ tamanho: 64, versao: 'completa' })
    await j.waitForTimeout(400)
    await j.screenshot({ path: join(PRINTS, `sobre-${bioma}.png`) })
  })
}
