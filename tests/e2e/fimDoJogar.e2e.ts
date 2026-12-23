import type { Page } from '@playwright/test'
import {
  type AppDeTeste,
  abrirInstalacao,
  expect,
  instalacaoSalva,
  pagina,
  prepararPlay,
  test
} from './apoio'
import { FABRIC_LOADER, MC, type Simulado } from './simulado'

// Passo 74b (E3): o diálogo do fim do JOGAR aparece em qualquer página. O perfil do Fabric demora
// 4 s no simulado: a pessoa troca de página no meio e o "Tudo pronto" aparece onde ela está. Na
// Visão geral (JOGAR no destaque), um diálogo só.

const ID = '7'.repeat(32)
const PERFIL = `meta.fabricmc.net/v2/versions/loader/${MC}/${FABRIC_LOADER}/profile/json`

// Uma instalação Fabric cujo perfil demora 4 s no simulado.
async function abrirComPerfilLento(
  abrir: (nome: string, preparar: (pasta: string) => void) => Promise<AppDeTeste>,
  simulado: Simulado | null
): Promise<Page> {
  simulado!.responder(PERFIL, () => ({
    json: { id: `fabric-loader-${FABRIC_LOADER}-${MC}` },
    atraso: 4000
  }))
  const a = await abrir('app', (p) =>
    prepararPlay(p, [
      instalacaoSalva(p, ID, 'Fabric Lento', {
        loader: 'fabric',
        versaoLoader: FABRIC_LOADER,
        versao: MC
      })
    ])
  )
  return a.janela
}

test('fim do JOGAR: o diálogo aparece na página para onde a pessoa foi, e só um', async ({
  abrir,
  simulado
}) => {
  const j = await abrirComPerfilLento(abrir, simulado)

  await pagina(j, 'Instalações')
  await j
    .locator('[data-testid="cartao-instalacao"][data-instalacao="Fabric Lento"]')
    .getByRole('button', { name: 'JOGAR', exact: true })
    .click()
  // No meio do JOGAR (o perfil ainda não chegou), vai para Configurações.
  await expect.poll(() => simulado!.pedidos.some((p) => p.includes('/profile/json'))).toBe(true)
  await j.locator('[data-nav="Configurações"]').click()
  await expect(j.locator('[data-nav="Configurações"]')).toHaveAttribute('aria-current', 'page')
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText(/Clique em JOGAR no launcher/, { timeout: 60_000 })
  await expect(dialogo).toHaveCount(1)
  await expect(j.locator('[data-nav="Configurações"]')).toHaveAttribute('aria-current', 'page')
  await dialogo.getByRole('button', { name: 'OK' }).click()
  await expect(dialogo).toHaveCount(0)
})

// Depois do primeiro JOGAR o botão fica em ABRINDO O LAUNCHER (espera o jogo abrir), então este
// caso começa num app novo.
test('fim do JOGAR: na Visão geral da instalação, um diálogo só', async ({ abrir, simulado }) => {
  const j = await abrirComPerfilLento(abrir, simulado)
  const dialogo = j.getByRole('dialog')
  await abrirInstalacao(j, 'Fabric Lento')
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(dialogo).toContainText(/Clique em JOGAR no launcher/, { timeout: 60_000 })
  await expect(dialogo).toHaveCount(1)
  await dialogo.getByRole('button', { name: 'OK' }).click()
  await expect(dialogo).toHaveCount(0)
})

// Se o JOGAR falha depois de a pessoa sair da página que o começou, o erro aparece onde ela está.
test('fim do JOGAR: um erro depois de trocar de página aparece na página nova', async ({
  abrir,
  simulado
}) => {
  const j = await abrirComPerfilLento(abrir, simulado)
  simulado!.responder(PERFIL, () => ({ status: 500, json: {}, atraso: 4000 }))
  await pagina(j, 'Instalações')
  await j
    .locator('[data-testid="cartao-instalacao"][data-instalacao="Fabric Lento"]')
    .getByRole('button', { name: 'JOGAR', exact: true })
    .click()
  await expect.poll(() => simulado!.pedidos.some((p) => p.includes('/profile/json'))).toBe(true)
  await j.locator('[data-nav="Configurações"]').click()
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText('O jogo não abriu', { timeout: 60_000 })
  await expect(dialogo).toHaveCount(1)
  await dialogo.getByRole('button', { name: 'OK' }).click()
  await expect(dialogo).toHaveCount(0)
})
