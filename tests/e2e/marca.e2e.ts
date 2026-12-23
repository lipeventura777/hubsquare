import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { criarServidorPelaTela, expect, test, pagina } from './apoio'
import { MC } from './simulado'

// Logo dos dois quadrados (Passo 74b): a marca aparece no topo da barra lateral (32 px, com o
// nome) e em Sobre (64 px). No Claro, o quadrado âmbar ganha o contorno escuro; nos outros temas,
// não. Prints em .teste/prints-logo/.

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

    // Barra lateral: a de 32 px com o nome (o criarServidorPelaTela pula o tour).
    await criarServidorPelaTela(j, 'Servidor Marca', MC)
    const nav = j.getByTestId('barra-lateral')
    await expect(nav.getByText('Hub', { exact: true })).toBeVisible()
    await expect(nav.getByText('Square', { exact: true })).toBeVisible()
    expect(await versoes(j)).toEqual([{ tamanho: 32, versao: 'dois-quadrados' }])
    await j.waitForTimeout(400)
    const caixa = await nav.boundingBox()
    await j.screenshot({
      path: join(PRINTS, `barra-lateral-${bioma}.png`),
      clip: { x: 0, y: 0, width: (caixa?.x ?? 0) + (caixa?.width ?? 180) + 10, height: 420 }
    })

    // Contorno do âmbar: só no Claro (escuro, #0f3138); nos outros temas, da cor do âmbar.
    const contorno = (): Promise<string> =>
      j.evaluate(() => {
        const r = document.querySelector('[data-marca-barra] [data-logo] rect:nth-child(2)')
        return r ? getComputedStyle(r).fill : ''
      })
    expect(await contorno()).toBe('rgb(226, 169, 59)')
    await j.evaluate(() => (document.documentElement.dataset.tema = 'claro'))
    expect(await contorno()).toBe('rgb(15, 49, 56)')
    await j.waitForTimeout(400)
    await j.screenshot({
      path: join(PRINTS, `barra-lateral-claro-${bioma}.png`),
      clip: { x: 0, y: 0, width: (caixa?.x ?? 0) + (caixa?.width ?? 180) + 10, height: 420 }
    })
    await j.evaluate(() => (document.documentElement.dataset.tema = 'escuro'))
    expect(await contorno()).toBe('rgb(226, 169, 59)')

    // Sobre: a de 64 px com o nome (e a de 32 px da barra lateral continua lá).
    await pagina(j, 'Registro de eventos', 'Ações do app')
    await j.locator('[data-grupo="Sobre"]').scrollIntoViewIfNeeded()
    await expect.poll(() => versoes(j)).toContainEqual({ tamanho: 64, versao: 'dois-quadrados' })
    await j.waitForTimeout(400)
    await j.screenshot({ path: join(PRINTS, `sobre-${bioma}.png`) })
  })
}
