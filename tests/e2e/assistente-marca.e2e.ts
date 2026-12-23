import { expect, pularTour, test } from './apoio'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

// A página Criar servidor usa a marca atual: logo dos dois quadrados e o nome HubSquare.
const PRINTS = join(process.cwd(), '.teste', 'prints-assistente')

test('criar servidor: cabeçalho com a logo nova e o título da página', async ({ abrir }) => {
  mkdirSync(PRINTS, { recursive: true })
  const a = await abrir()
  const j = a.janela
  // Primeira abertura: pula o tour e abre a página Criar servidor pelo "Criar" do Início.
  await pularTour(j)
  await j.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  const titulo = j.getByRole('heading', { name: /^(Criar um servidor|Create a server)$/ })
  await expect(titulo.first()).toBeVisible()
  await expect(j.getByText(/ServSquare$/).filter({ hasText: /^(Criar|Create)/ })).toHaveCount(0)
  // A logo do cabeçalho é o componente Logo (SVG dos dois quadrados), não o ícone antigo.
  const logo = j.locator('header [data-logo]')
  await expect(logo).toHaveCount(1)
  await j.screenshot({ path: join(PRINTS, 'criar-servidor.png') })
})
