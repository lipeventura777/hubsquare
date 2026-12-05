import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, instalacaoSalva, irParaRota, prepararPlay, test } from './apoio'

// Passo 61: Configurações › Avançado saiu, a Conta não explica onde fica guardada e as instalações
// não mostram mais Perfis de mods. Os perfis salvos continuam no arquivo.

const ORGANIZACAO = JSON.stringify({
  perfis: [{ nome: 'Leve', ativos: [], criado: '2026-11-01T00:00:00.000Z' }]
})

test('remoções: sem Avançado, sem texto da conta guardada e sem Perfis de mods na instalação', async ({
  abrir
}) => {
  let arquivo = ''
  const a = await abrir('app', (p) => {
    const i = instalacaoSalva(p, 'um', 'Com mods', { loader: 'fabric', versaoLoader: '0.16.9' })
    prepararPlay(p, [i])
    mkdirSync(String(i.pasta), { recursive: true })
    arquivo = join(String(i.pasta), 'hubsquare-organizacao.json')
    writeFileSync(arquivo, ORGANIZACAO)
  })
  const j = a.janela

  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await expect(j.locator('[data-secao="Avançado"]')).toHaveCount(0)
  await expect(j.getByTestId('opcao-modo-do-app')).toBeVisible()

  await irParaRota(j, { pagina: 'Configurações', secao: 'Conta Microsoft' })
  await expect(j.getByRole('button', { name: /Entrar/ }).first()).toBeVisible()
  await expect(j.getByText('A conta fica só neste PC')).toHaveCount(0)

  await irParaRota(j, { pagina: 'Instalações' })
  await j.getByRole('button', { name: 'Com mods', exact: true }).first().click()
  await j.getByRole('tab', { name: 'Conteúdo' }).click()
  await expect(j.getByTestId('adicionar-conteudo')).toBeVisible()
  await expect(j.getByText('Perfis de mods')).toHaveCount(0)
  expect(readFileSync(arquivo, 'utf8')).toBe(ORGANIZACAO)
})
