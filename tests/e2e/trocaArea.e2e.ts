import { type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, test } from './apoio'
import { MC } from './simulado'

// Passo 54: a troca Serv/Play virou os grupos ServSquare e PlaySquare da barra lateral. Nos cinco
// biomas: os nomes dos grupos e dos itens cabem inteiros, o item ativo segue o clique, o canto do
// item vem do token e os prints da barra vão para .teste/prints-v3/.

const PASTA = join(__dirname, '..', '..', '.teste', 'prints-v3')
const BIOMAS = ['diaClaro', 'dia', 'noite', 'mar', 'nether'] as const

const fotoDaBarra = async (j: Page, nome: string): Promise<void> => {
  await j.waitForTimeout(450) // a cor do item ativo termina de trocar
  const caixa = await j.getByTestId('barra-lateral').boundingBox()
  await j.screenshot({
    path: join(PASTA, `${nome}.png`),
    clip: { x: 0, y: 0, width: (caixa?.width ?? 232) + 24, height: caixa?.height ?? 640 }
  })
}

for (const bioma of BIOMAS) {
  test(`grupos Serv/Play no bioma ${bioma}: nomes inteiros e item ativo pelo clique`, async ({
    abrir
  }) => {
    mkdirSync(PASTA, { recursive: true })
    const a = await abrir(bioma, (p) => {
      const dados = join(p, 'appData', 'HubSquare')
      mkdirSync(dados, { recursive: true })
      writeFileSync(join(dados, 'aparencia.json'), JSON.stringify({ bioma, vidroLeve: false }))
    })
    const j = a.janela
    await criarServidorPelaTela(j, 'Servidor Abas', MC)
    const barra = j.getByTestId('barra-lateral')
    const servidores = j.locator('[data-nav="Servidores"]')
    const jogar = j.locator('[data-nav="Instalações"]') // Passo 74: o Jogar saiu da barra

    // Os dois grupos, com o nome escrito, e nenhum rótulo cortado.
    await expect(barra.getByText('ServSquare', { exact: true })).toBeVisible()
    await expect(barra.getByText('PlaySquare', { exact: true })).toBeVisible()
    const inteiros = (): Promise<string[]> =>
      j.evaluate(() =>
        [...document.querySelectorAll('[data-testid="barra-lateral"] [data-nav] span.truncate')]
          .map((s) => s as HTMLElement)
          .filter((s) => s.scrollWidth > s.clientWidth + 1)
          .map((s) => s.textContent ?? '')
      )
    expect(await inteiros(), 'rótulo cortado na barra').toEqual([])

    // Canto do item pelo token --raio-item (Passo 53, em rem: medido num elemento de prova).
    // A prova fica dentro do item: o token pode depender da fonte de quem usa.
    const raios = await j.evaluate(() => {
      const botao = document.querySelector('[data-nav="Servidores"]')!
      const prova = document.createElement('div')
      prova.style.borderRadius = 'var(--raio-item)'
      botao.append(prova)
      const item = parseFloat(getComputedStyle(prova).borderTopLeftRadius)
      prova.remove()
      return { item, botao: parseFloat(getComputedStyle(botao).borderTopLeftRadius) }
    })
    expect(raios.botao).toBeCloseTo(raios.item, 2)

    await expect(servidores).toHaveAttribute('aria-current', 'page')
    await fotoDaBarra(j, `depois-${bioma}-serv`)
    await jogar.click()
    await expect(jogar).toHaveAttribute('aria-current', 'page')
    await expect(servidores).not.toHaveAttribute('aria-current')
    await fotoDaBarra(j, `depois-${bioma}-play`)
    expect(await inteiros(), 'rótulo cortado no PlaySquare').toEqual([])

    // Teclado: Enter no item focado também troca.
    await servidores.focus()
    await j.keyboard.press('Enter')
    await expect(servidores).toHaveAttribute('aria-current', 'page')
  })
}
