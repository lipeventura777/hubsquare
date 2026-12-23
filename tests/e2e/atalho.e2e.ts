import { join } from 'node:path'
import { expect, instalacaoSalva, pagina, perfisDoLauncher, prepararPlay, test } from './apoio'

// Passo 40: atalho na área de trabalho. O atalho criado pelo app leva "--jogar=<id>"; abrir o app
// com esse argumento cai na tela Jogar da instalação certa (não na primeira da lista) e o JOGAR
// abre só o launcher simulado. A área de trabalho é a pasta de teste, nunca a do PC.

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const preparar = (p: string): void =>
  prepararPlay(p, [instalacaoSalva(p, A, 'Primeira'), instalacaoSalva(p, B, 'Segunda')])

test('atalho: o app criado leva --jogar=<id> e abrir com ele vai direto para o Jogar da instalação', async ({
  abrir
}) => {
  const a = await abrir('app', preparar)
  const j = a.janela
  await pagina(j, 'Instalações')

  // Criar o atalho da segunda instalação, pelo menu do card.
  await j.getByRole('button', { name: 'Mais ações para Segunda' }).click()
  await j.getByRole('menuitem', { name: 'Criar atalho na área de trabalho' }).click()
  await expect(j.getByText(/Atalho "Segunda - HubSquare" criado na área de trabalho/)).toBeVisible()

  // O .lnk existe na área de trabalho do teste e aponta para o HubSquare com o id certo.
  const lnk = join(a.pasta, 'desktop', 'Segunda - HubSquare.lnk')
  const atalho = await a.app.evaluate(({ shell }, c) => shell.readShortcutLink(c), lnk)
  expect(atalho.args).toContain(`--jogar=${B}`)
  expect(atalho.args).not.toContain(A)

  // Abrir o app como o atalho abre: mesmos argumentos, outra pasta de dados.
  const argumento = /--jogar=[0-9a-f]{32}/.exec(atalho.args)![0]
  const b = await abrir('atalho', preparar, [argumento])
  const k = b.janela
  await expect(k.getByRole('heading', { name: 'Segunda', level: 2 })).toBeVisible()
  // Passo 74: abre a Visão geral da instalação do atalho, com Instalações marcado na barra.
  await expect(k.locator('[data-nav="Instalações"]')).toHaveAttribute('aria-current', 'page')
  await expect(k.getByTestId('destaque-jogar').getByRole('heading', { level: 2 })).toHaveText(
    'Segunda'
  )

  // JOGAR chama o launcher simulado e grava o perfil da instalação do atalho.
  await k.getByRole('button', { name: /^(JOGAR|ATUALIZAR E JOGAR)$/ }).click()
  await expect(k.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  expect((await b.aberturas()).some((t) => /MinecraftLauncher\.exe$/i.test(t))).toBe(true)
  const perfis = perfisDoLauncher(b).profiles
  expect(perfis[`hubsquare-${B}`]).toMatchObject({ name: 'Segunda' })
  expect(perfis[`hubsquare-${A}`]).toBeUndefined()
})
