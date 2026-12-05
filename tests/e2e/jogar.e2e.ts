import { expect, instalacaoSalva, pagina, perfisDoLauncher, prepararPlay, test } from './apoio'

// Passo 56: a tela Jogar mostra a instalação escolhida em destaque e troca com um clique na
// fileira "Suas instalações" (sem menu escondido). O JOGAR usa a escolhida: o launcher simulado
// recebe o perfil dela e de nenhuma outra.

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const C = 'c'.repeat(32)

test('Jogar: trocar na fileira muda o destaque e o JOGAR usa a instalação escolhida', async ({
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
  const escolhida = j.locator('[data-testid="cartao-jogar"][aria-pressed="true"]')
  await expect(nome).toHaveText('Primeira')

  // A fileira mostra as instalações e o cartão de nova; a escolhida tem o selo.
  await expect(j.getByTestId('cartao-jogar')).toHaveCount(3)
  await expect(escolhida).toHaveAttribute('data-instalacao', 'Primeira')
  await expect(escolhida.getByText('Escolhida')).toBeVisible()
  await expect(j.getByRole('combobox', { name: 'Instalação' })).toHaveCount(0)
  // Sem conta, o JOGAR diz que abre pelo launcher oficial (embaixo dele e na linha Conta).
  await expect(j.getByTestId('como-abre')).toHaveText('Abre pelo launcher oficial')
  await expect(j.getByText('Memória', { exact: true })).toBeVisible()
  await expect(j.getByText('Conta', { exact: true })).toBeVisible()

  // Trocar com um clique: o destaque e a marca mudam juntos.
  await j.locator('[data-testid="cartao-jogar"][data-instalacao="Segunda"]').click()
  await expect(nome).toHaveText('Segunda')
  await expect(escolhida).toHaveAttribute('data-instalacao', 'Segunda')
  await expect(j.getByText('Escolhida')).toHaveCount(1)

  // "Nova instalação" abre Instalações com o diálogo de criar; voltar mantém a escolhida.
  await j.getByTestId('jogar-nova-instalacao').click()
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
