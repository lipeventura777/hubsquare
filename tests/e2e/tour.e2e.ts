import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { type AppDeTeste, expect, irParaRota, test, virarAmigo } from './apoio'

// Passo 62: o tour da primeira abertura. Um balão ao lado de cada item da barra lateral, com a
// tela do item atrás; no fim, o Início. "Rever o tour" fica em Configurações › Ajuda e problemas.

const PARADAS = [
  ['Início', 'Seu resumo: o que jogar, seu servidor e o que precisa de atenção.'],
  ['Servidores', 'Crie um servidor e ligue para jogar com os amigos.'],
  ['Jogar', 'Escolha a instalação e clique em JOGAR.'],
  ['Instalações', 'Cada instalação tem a sua versão, o seu loader e os seus mods.'],
  ['Explorar', 'Ache mods, plugins e modpacks e instale com um clique.'],
  ['Configurações', 'Tema, idioma, conta e modo do app ficam aqui.']
] as const

const balao = (j: Page): ReturnType<Page['getByTestId']> => j.getByTestId('tour')
const botao = (j: Page, nome: string): ReturnType<Page['getByRole']> =>
  balao(j).getByRole('button', { name: nome, exact: true })

// O balão inteiro dentro da janela e sem cobrir o item destacado.
async function conferirLugar(j: Page, pagina: string): Promise<void> {
  const caixa = await balao(j).boundingBox()
  const item = await j.locator(`[data-nav="${pagina}"]`).boundingBox()
  const janela = await j.evaluate(() => ({ w: innerWidth, h: innerHeight }))
  expect(caixa && item, pagina).toBeTruthy()
  if (!caixa || !item) return
  expect(caixa.x, pagina).toBeGreaterThanOrEqual(0)
  expect(caixa.y, pagina).toBeGreaterThanOrEqual(0)
  expect(caixa.x + caixa.width, pagina).toBeLessThanOrEqual(janela.w + 0.5)
  expect(caixa.y + caixa.height, pagina).toBeLessThanOrEqual(janela.h + 0.5)
  const separados =
    caixa.x >= item.x + item.width ||
    item.x >= caixa.x + caixa.width ||
    caixa.y >= item.y + item.height ||
    item.y >= caixa.y + caixa.height
  expect(separados, `balão cobre o item ${pagina}`).toBe(true)
}

// Confere a parada n (começando em 1) de um tour com `total` paradas.
async function naParada(
  j: Page,
  n: number,
  total: number,
  [pagina, frase]: readonly [string, string]
): Promise<void> {
  const b = balao(j)
  await expect(b).toHaveAccessibleName(`Passo ${n} de ${total} ${pagina}`)
  await expect(b).toHaveAccessibleDescription(frase)
  await expect(b.getByRole('heading')).toHaveText(pagina)
  await expect(j.locator(`[data-nav="${pagina}"]`)).toHaveAttribute('aria-current', 'page')
  await expect(j.getByTestId('tour-destaque')).toBeAttached()
  // Nada abre sozinho durante o tour.
  await expect(j.getByText('Que tipo de servidor?')).toHaveCount(0)
  await expect(j.getByRole('region', { name: 'Quer o visual do Minecraft?' })).toHaveCount(0)
  await conferirLugar(j, pagina)
}

async function noInicioSemTour(j: Page): Promise<void> {
  await expect(balao(j)).toHaveCount(0)
  await expect(j.getByTestId('tour-destaque')).toHaveCount(0)
  await expect(j.locator('[data-nav="Início"]')).toHaveAttribute('aria-current', 'page')
  await expect(j.locator('[inert]')).toHaveCount(0)
}

async function reverOTour(j: Page): Promise<void> {
  await irParaRota(j, { pagina: 'Configurações', secao: 'Ajuda e problemas' })
  await j.getByTestId('opcao-tour').getByRole('button', { name: 'Começar' }).click()
  await expect(balao(j)).toBeVisible()
}

test('tour: a primeira abertura passa pelas 6 paradas, termina no Início e não volta', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await expect(balao(j)).toBeVisible()
  for (const [i, parada] of PARADAS.entries()) {
    await naParada(j, i + 1, 6, parada)
    // A janela atrás não aceita clique (o balão fica fora dela).
    await expect(j.locator('[inert]').first()).toBeAttached()
    if (i < PARADAS.length - 1) await botao(j, 'Próximo').click()
  }
  await expect(botao(j, 'Próximo')).toHaveCount(0)
  await botao(j, 'Começar').click()
  await noInicioSemTour(j)
  // O assistente não abre sozinho; o Início leva a ele.
  await expect(j.getByText('Que tipo de servidor?')).toHaveCount(0)
  await expect(j.locator('[data-passo="servidor"]')).toBeVisible()

  // Segunda abertura com os mesmos dados: sem tour.
  await a.app.close()
  const b = await abrir('segunda', (p) =>
    cpSync(join(a.pasta, 'appData'), join(p, 'appData'), { recursive: true })
  )
  // Sem servidor, numa abertura seguinte, o app abre no Início, sem tour e sem o assistente.
  await noInicioSemTour(b.janela)
  await expect(b.janela.getByText('Que tipo de servidor?')).toHaveCount(0)
  await expect(b.janela.locator('[data-passo="servidor"]')).toBeVisible()
  // Aberto pelo Criar, o assistente tem Cancelar mesmo sem servidor: volta ao Início.
  await b.janela.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  await expect(b.janela.getByText('Que tipo de servidor?')).toBeVisible()
  await b.janela.getByRole('button', { name: 'Cancelar' }).click()
  await expect(b.janela.getByText('Que tipo de servidor?')).toHaveCount(0)
  await expect(b.janela.locator('[data-nav="Início"]')).toHaveAttribute('aria-current', 'page')
})

test('tour: teclado, foco preso, Voltar, Pular, Esc e Rever o tour', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await naParada(j, 1, 6, PARADAS[0])
  // O foco vai para o balão.
  await expect(balao(j)).toBeFocused()
  await expect(botao(j, 'Voltar')).toBeDisabled()

  // Setas trocam de parada e não passam do começo.
  await j.keyboard.press('ArrowRight')
  await naParada(j, 2, 6, PARADAS[1])
  await j.keyboard.press('ArrowLeft')
  await naParada(j, 1, 6, PARADAS[0])
  await j.keyboard.press('ArrowLeft')
  await naParada(j, 1, 6, PARADAS[0])

  // Botões: Próximo e Voltar.
  await botao(j, 'Próximo').click()
  await botao(j, 'Próximo').click()
  await naParada(j, 3, 6, PARADAS[2])
  await botao(j, 'Voltar').click()
  await naParada(j, 2, 6, PARADAS[1])

  // Tab dá a volta só entre os botões do balão.
  const dentro = (): Promise<boolean> =>
    j.evaluate(() => !!document.activeElement?.closest('[data-testid="tour"]'))
  for (let i = 0; i < 5; i++) {
    await j.keyboard.press('Tab')
    expect(await dentro()).toBe(true)
  }
  for (let i = 0; i < 4; i++) {
    await j.keyboard.press('Shift+Tab')
    expect(await dentro()).toBe(true)
  }

  // Pular fecha na hora e vai para o Início, com o foco no item dele.
  await botao(j, 'Pular').click()
  await noInicioSemTour(j)
  await expect(j.locator('[data-nav="Início"]')).toBeFocused()

  // Rever o tour: começa de novo no 1; Esc fecha no meio e volta ao Início.
  await reverOTour(j)
  await naParada(j, 1, 6, PARADAS[0])
  await j.keyboard.press('ArrowRight')
  await j.keyboard.press('ArrowRight')
  await naParada(j, 3, 6, PARADAS[2])
  await j.keyboard.press('Escape')
  await noInicioSemTour(j)
})

test('tour: no modo amigo são 5 paradas, sem Servidores', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await virarAmigo(j)
  await reverOTour(j)
  const amigo = PARADAS.filter(([p]) => p !== 'Servidores')
  for (const [i, parada] of amigo.entries()) {
    await naParada(j, i + 1, 5, parada)
    await botao(j, i < amigo.length - 1 ? 'Próximo' : 'Começar').click()
  }
  await noInicioSemTour(j)
})

async function janela(a: AppDeTeste, w: number, h: number): Promise<void> {
  await a.app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0]
      if (win.isMaximized()) win.unmaximize()
      win.setContentSize(w, h)
    },
    [w, h]
  )
}

test('tour: 1024 × 640 a 130% e sem animações, o balão cabe e a barra recolhida volta', async ({
  abrir
}) => {
  const a = await abrir('pequena', (p) => {
    const dados = join(p, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(
      join(dados, 'aparencia.json'),
      JSON.stringify({ bioma: 'dia', tamanhoInterface: 1.3, reduzirAnimacoes: true })
    )
  })
  const j = a.janela
  await janela(a, 1024, 640)
  await expect.poll(() => j.evaluate(() => Math.round(innerWidth))).toBeLessThan(800)
  // A barra estaria recolhida nessa largura: o tour abre e depois devolve.
  const barra = j.getByTestId('recolher-barra')
  await expect(barra).toHaveAttribute('aria-expanded', 'true')
  // Sem movimento: o anel troca de lugar sem transição.
  expect(
    await j.getByTestId('tour-destaque').evaluate((el) => getComputedStyle(el).transitionDuration)
  ).toBe('0s')
  for (const [i, parada] of PARADAS.entries()) {
    await naParada(j, i + 1, 6, parada)
    if (i < PARADAS.length - 1) await j.keyboard.press('ArrowRight')
  }
  // Ctrl+B não mexe na barra durante o tour (nem na escolha guardada).
  await j.keyboard.press('Control+B')
  await expect(barra).toHaveAttribute('aria-expanded', 'true')
  await j.keyboard.press('Escape')
  await noInicioSemTour(j)
  await expect(barra).toHaveAttribute('aria-expanded', 'false')
})
