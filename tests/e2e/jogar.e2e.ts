import { expect, instalacaoSalva, pagina, perfisDoLauncher, prepararPlay, test } from './apoio'

// Passo 56: o JOGAR mostra a instalação escolhida em destaque e usa só ela: o launcher simulado
// recebe o perfil dela e de nenhuma outra. Passo 74: a página Jogar saiu; o destaque fica na Visão
// geral da instalação e a troca é pelo cartão em Instalações.

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const C = 'c'.repeat(32)

test('Jogar: trocar pela grade muda o destaque e o JOGAR usa a instalação escolhida', async ({
  abrir
}) => {
  const a = await abrir('app', (p) =>
    prepararPlay(p, [
      instalacaoSalva(p, A, 'Primeira'),
      instalacaoSalva(p, B, 'Segunda'),
      instalacaoSalva(p, C, 'Terceira')
    ])
  )
  const j = a.janela
  await pagina(j, 'Jogar')
  const destaque = j.getByTestId('destaque-jogar')
  const nome = destaque.getByRole('heading', { level: 2 })
  await expect(nome).toHaveText('Primeira')
  await expect(j.locator('[data-nav="Instalações"]')).toHaveAttribute('aria-current', 'page')

  // A Visão geral tem um JOGAR só (o do cabeçalho some) e nenhum seletor de instalação.
  await expect(j.getByRole('button', { name: /^(JOGAR|ATUALIZAR E JOGAR)$/ })).toHaveCount(1)
  await expect(j.getByRole('combobox', { name: 'Instalação' })).toHaveCount(0)
  // Sem conta, o JOGAR diz que abre pelo launcher oficial (embaixo dele e na linha Conta).
  await expect(j.getByTestId('como-abre')).toHaveText('Abre pelo launcher oficial')
  await expect(j.getByText('Memória', { exact: true })).toBeVisible()
  await expect(j.getByText('Conta', { exact: true })).toBeVisible()

  // Trocar: a grade de Instalações mostra as três e o cartão de nova; abrir a Segunda.
  await j.locator('[data-nav="Instalações"]').click()
  await expect(j.getByTestId('cartao-instalacao')).toHaveCount(3)
  await j
    .locator('[data-testid="cartao-instalacao"][data-instalacao="Segunda"]')
    .getByTestId('abrir-item')
    .click()
  await expect(nome).toHaveText('Segunda')

  // "Nova instalação" abre o diálogo de criar; voltar ao Jogar mantém a escolhida.
  await j.locator('[data-nav="Instalações"]').click()
  await j.getByTestId('cartao-nova-instalacao').click()
  await expect(j.getByRole('dialog')).toBeVisible()
  await j.keyboard.press('Escape')
  await pagina(j, 'Jogar')
  await expect(nome).toHaveText('Segunda')

  // JOGAR grava o perfil só da escolhida no launcher simulado.
  await destaque.getByRole('button', { name: /^(JOGAR|ATUALIZAR E JOGAR)$/ }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  const perfis = perfisDoLauncher(a).profiles
  expect(perfis[`hubsquare-${B}`]).toMatchObject({ name: 'Segunda' })
  expect(perfis[`hubsquare-${A}`]).toBeUndefined()
  expect(perfis[`hubsquare-${C}`]).toBeUndefined()
})
