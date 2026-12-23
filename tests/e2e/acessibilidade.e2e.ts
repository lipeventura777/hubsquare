import type { Page } from '@playwright/test'
import { criarServidorPelaTela, expect, irParaRota, test } from './apoio'
import type { Rota } from '../../src/shared/navegacaoRegras'
import { MC } from './simulado'

// Passo 58: revisão de acessibilidade das telas principais. Todo botão visível tem nome (texto,
// aria-label, aria-labelledby ou title), e com o Tamanho da interface em 130% numa janela de
// 1024 × 640 nenhuma tela passa da largura da janela.

const TELAS: Rota[] = [
  { pagina: 'Início' },
  { pagina: 'Servidores' },
  { pagina: 'Servidor', aba: 'Visão geral' },
  { pagina: 'Servidor', aba: 'Conteúdo' },
  { pagina: 'Servidor', aba: 'Jogadores' },
  { pagina: 'Servidor', aba: 'Configurações' },
  { pagina: 'Instalações' },
  { pagina: 'Instalação', aba: 'Visão geral' },
  { pagina: 'Explorar' },
  { pagina: 'Configurações', secao: 'Aparência' }
]

// Botões visíveis (fora da página que está saindo) sem nenhum nome acessível.
const botoesSemNome = (j: Page): Promise<string[]> =>
  j.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, [role="button"], a[href]')]
      .filter((b) => b.offsetParent !== null && !b.closest('[inert]'))
      .filter((b) => {
        const ref = b.getAttribute('aria-labelledby')
        const porRef = ref
          ? ref
              .split(/\s+/)
              .map((id) => document.getElementById(id)?.textContent ?? '')
              .join('')
          : ''
        const nome = b.getAttribute('aria-label') || porRef || b.title || b.textContent || ''
        return nome.trim() === ''
      })
      .map((b) => b.outerHTML.slice(0, 120))
  )

const sobraNaLargura = (j: Page): Promise<number> =>
  j.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('acessibilidade: botões com nome e 130% em 1024 × 640 sem passar da largura', async ({
  abrir
}) => {
  test.setTimeout(6 * 60_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Vila dos Amigos', MC)

  for (const rota of TELAS) {
    await irParaRota(j, rota)
    await expect(j.locator('[inert]')).toHaveCount(0)
    expect(await botoesSemNome(j), `botões sem nome em ${JSON.stringify(rota)}`).toEqual([])
  }

  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await j.getByRole('radio', { name: '130%' }).click()
  await a.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win.isMaximized()) win.unmaximize()
    win.setContentSize(1024, 640)
  })
  for (const rota of TELAS) {
    await irParaRota(j, rota)
    await expect(j.locator('[inert]')).toHaveCount(0)
    expect(await sobraNaLargura(j), `passou da largura em ${JSON.stringify(rota)}`).toBe(0)
    // A navegação continua ao alcance: o item ativo da barra lateral está na tela.
    await expect(j.locator('[data-nav][aria-current="page"]')).toBeInViewport()
  }

  // Passo 60: o Explorar travado e o seletor de destino também cabem em 130%.
  await irParaRota(j, { pagina: 'Servidor', aba: 'Conteúdo' })
  await j.getByTestId('adicionar-conteudo').click()
  await expect(j.getByRole('button', { name: 'Voltar para Vila dos Amigos' })).toBeInViewport()
  expect(await sobraNaLargura(j), 'passou da largura no Explorar travado').toBe(0)
  expect(await botoesSemNome(j), 'botões sem nome no Explorar travado').toEqual([])
  await j.locator('[data-nav="Explorar"]').click()
  await j.getByTestId('cartao-destino').getByRole('button').click() // Trocar ou Escolher
  const seletor = j.getByTestId('seletor-destino')
  await expect(seletor).toBeInViewport({ ratio: 1 })
  expect(await sobraNaLargura(j), 'passou da largura com o seletor aberto').toBe(0)
  expect(await botoesSemNome(j), 'botões sem nome no seletor').toEqual([])
})
