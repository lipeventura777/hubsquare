import { type Page } from '@playwright/test'
import { criarServidorPelaTela, expect, test } from './apoio'
import { MC } from './simulado'

// Passo 59: trocar de tela pela barra lateral e pelo teclado leva menos de 100 ms até a tela nova
// aceitar clique. O relógio é o da própria janela: começa no clique (o Enter no botão focado
// também vira um clique) e para no primeiro quadro em que o alvo da tela nova está parado no mesmo
// lugar do quadro anterior e é ele que o ponteiro acerta. Cada tela é medida 3 vezes (mediana).

const LIMITE_MS = 100

// [item da barra, um controle que só a tela nova tem]
const TELAS: [string, string][] = [
  ['Servidores', '[data-testid="abrir-servidor"]'],
  ['Instalações', '[data-testid="conteudo"] h1 ~ * button, [data-testid="conteudo"] ul button'],
  ['Explorar', '[data-testid="conteudo"] [aria-label="Instalando em"]'],
  ['Configurações', '[data-testid="lista-de-secoes"] [role="tab"]']
  // Passo 74: o item Jogar saiu da barra; a Visão geral da instalação abre pela grade.
]

async function armar(j: Page, nav: string, alvo: string): Promise<void> {
  await j.evaluate(
    ([nav, alvo]) => {
      const w = window as unknown as { __troca: Promise<number> }
      const botao = document.querySelector(`[data-nav="${nav}"]`)!
      w.__troca = new Promise((pronto) => {
        botao.addEventListener(
          'click',
          () => {
            const t0 = performance.now()
            let antes = ''
            const quadro = (): void => {
              const el = document.querySelector(alvo)
              const r = el?.getBoundingClientRect()
              if (el && r && r.width > 0) {
                const lugar = `${r.x},${r.y}`
                const noPonto = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
                if (lugar === antes && el.contains(noPonto)) return pronto(performance.now() - t0)
                antes = lugar
              } else antes = ''
              requestAnimationFrame(quadro)
            }
            requestAnimationFrame(quadro)
          },
          { once: true, capture: true }
        )
      })
    },
    [nav, alvo]
  )
}

for (const modo of ['mouse', 'teclado'] as const) {
  test(`trocar de tela pela barra lateral (${modo}) leva menos de ${LIMITE_MS} ms`, async ({
    abrir
  }) => {
    const a = await abrir(modo)
    const j = a.janela
    await criarServidorPelaTela(j, 'Servidor Veloz', MC)
    // Uma instalação, para Jogar, Instalações e Explorar terem o que mostrar.
    const criada = await j.evaluate(
      (versao) =>
        window.api.criarInstalacao({ nome: 'Instalação Veloz', versao, loader: 'vanilla', ram: 2 }),
      MC
    )
    expect(criada.ok).toBe(true)
    const lentas: string[] = []
    for (const [nav, alvo] of TELAS) {
      const tempos: number[] = []
      for (let i = 0; i < 3; i++) {
        await j.locator('[data-nav="Início"]').click()
        await expect(j.locator('[data-nav="Início"]')).toHaveAttribute('aria-current', 'page')
        await j.waitForTimeout(400) // a entrada anterior termina
        const botao = j.locator(`[data-nav="${nav}"]`)
        if (modo === 'teclado') await botao.focus()
        await armar(j, nav, alvo)
        if (modo === 'teclado') await j.keyboard.press('Enter')
        else await botao.click()
        tempos.push(
          await j.evaluate(() => (window as unknown as { __troca: Promise<number> }).__troca)
        )
      }
      const mediana = Math.round(tempos.sort((x, y) => x - y)[1])
      console.log(`[velocidade] ${modo} ${nav}: ${mediana} ms`)
      if (mediana >= LIMITE_MS) lentas.push(`${nav}: ${mediana} ms`)
    }
    expect(lentas).toEqual([])
  })
}
