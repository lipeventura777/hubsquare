import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { criarServidorPelaTela, expect, pagina, test, type AppDeTeste } from './apoio'
import { HOST_PROXY, MC, ligarCurseForge, type Simulado } from './simulado'

// Passo 36: no CurseForge nada é guardado nem buscado adiantado (termos da API); o Modrinth
// mantém o cache de 5 minutos. Os pedidos são contados no servidor simulado.

const gravada = (nome: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(__dirname, 'gravadas', nome), 'utf8'))

function buscaCurseForge(s: Simulado): void {
  ligarCurseForge(s)
  const g = gravada('curseforge-busca.json') as {
    data: Record<string, unknown>[]
    pagination: { totalCount: number }
  }
  s.responder(`${HOST_PROXY}/v1/mods/search`, (q) => {
    const index = Number(q.get('index'))
    const size = Number(q.get('pageSize'))
    const data = Array.from({ length: size }, (_, i) => ({
      ...g.data[0],
      id: 100_000 + index + i,
      name: `JEI ${index + i + 1}`
    }))
    return { json: { data, pagination: { index, pageSize: size, totalCount: 500 } } }
  })
  s.responder(`${HOST_PROXY}/v1/categories`, () => ({ json: { data: [] } }))
}

function buscaModrinth(s: Simulado): void {
  const g = gravada('modrinth-busca.json') as { hits: Record<string, unknown>[] }
  s.responder('api.modrinth.com/v2/search', (q) => {
    const offset = Number(q.get('offset'))
    const limit = Number(q.get('limit'))
    const hits = Array.from({ length: limit }, (_, i) => ({
      ...g.hits[0],
      project_id: `p${offset + i + 1}`,
      slug: `sodium-${offset + i + 1}`,
      title: `Sodium ${offset + i + 1}`
    }))
    return { json: { hits, offset, limit, total_hits: 500 } }
  })
}

// O index (CurseForge) ou o offset (Modrinth) de cada pedido de busca, na ordem em que chegaram.
const buscas = (s: Simulado, prefixo: string, campo: 'index' | 'offset'): number[] =>
  s.pedidos
    .filter((p) => p.startsWith(prefixo))
    .map((p) => Number(new URLSearchParams(p.split('?')[1]).get(campo)))
const buscasCF = (s: Simulado): number[] => buscas(s, `${HOST_PROXY}/v1/mods/search`, 'index')
const buscasModrinth = (s: Simulado): number[] => buscas(s, 'api.modrinth.com/v2/search', 'offset')

async function abrirExplorar(j: Page): Promise<void> {
  await pagina(j, 'Mods', 'Explorar')
}

async function comCurseForge(
  abrir: (nome?: string, preparar?: (pasta: string) => void) => Promise<AppDeTeste>
): Promise<Page> {
  const a = await abrir('app')
  await criarServidorPelaTela(a.janela, 'Servidor Cache', MC)
  await abrirExplorar(a.janela)
  await a.janela.getByRole('radio', { name: 'CurseForge', exact: true }).click()
  return a.janela
}

test('CurseForge: ir para a página 2 e voltar pede de novo, e nunca adianta a página 3', async ({
  abrir,
  simulado
}) => {
  buscaCurseForge(simulado!)
  const j = await comCurseForge(abrir)
  const mostrando = j.getByText(/^Mostrando /)
  await expect(mostrando).toHaveText('Mostrando 1–24 de 500')
  await j
    .getByRole('navigation', { name: 'Páginas' })
    .getByRole('button', { name: 'Página 2', exact: true })
    .click()
  await expect(mostrando).toHaveText('Mostrando 25–48 de 500')
  await j
    .getByRole('navigation', { name: 'Páginas' })
    .getByRole('button', { name: 'Página 1', exact: true })
    .click()
  await expect(mostrando).toHaveText('Mostrando 1–24 de 500')
  // A pré-busca (se existisse) dispara com o app parado, em até 3 s.
  await j.waitForTimeout(4500)
  expect(buscasCF(simulado!)).toEqual([0, 24, 0])
})

test('CurseForge: digitar não pede nada; só o Procurar pede, uma vez', async ({
  abrir,
  simulado
}) => {
  buscaCurseForge(simulado!)
  const j = await comCurseForge(abrir)
  await expect(j.getByText(/^Mostrando /)).toHaveText('Mostrando 1–24 de 500')
  await j.waitForTimeout(500)
  const antes = buscasCF(simulado!).length
  // Passo 60: no servidor Paper o Explorar abre em Plugins, o tipo que ele aceita.
  const campo = j.getByLabel(/^Procurar .+ no CurseForge$/)
  await campo.pressSequentially('sodiumxx', { delay: 25 })
  await j.waitForTimeout(1500)
  expect(buscasCF(simulado!).length).toBe(antes)
  await campo.press('Enter')
  await expect.poll(() => buscasCF(simulado!).length).toBe(antes + 1)
  await j.waitForTimeout(1500)
  expect(buscasCF(simulado!).length).toBe(antes + 1)
  const q = simulado!.pedidos.filter((p) => p.startsWith(`${HOST_PROXY}/v1/mods/search`)).at(-1)!
  expect(new URLSearchParams(q.split('?')[1]).get('searchFilter')).toBe('sodiumxx')
})

test('Modrinth: voltar para a página 1 não pede de novo dentro dos 5 minutos', async ({
  abrir,
  simulado
}) => {
  buscaModrinth(simulado!)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Cache', MC)
  await abrirExplorar(j)
  const mostrando = j.getByText(/^Mostrando /)
  await expect(mostrando).toHaveText('Mostrando 1–24 de 500')
  await j
    .getByRole('navigation', { name: 'Páginas' })
    .getByRole('button', { name: 'Página 2', exact: true })
    .click()
  await expect(mostrando).toHaveText('Mostrando 25–48 de 500')
  await j.waitForTimeout(500)
  const antes = buscasModrinth(simulado!).length
  await j
    .getByRole('navigation', { name: 'Páginas' })
    .getByRole('button', { name: 'Página 1', exact: true })
    .click()
  await expect(mostrando).toHaveText('Mostrando 1–24 de 500')
  await j.waitForTimeout(500)
  // A volta saiu do cache; só a pré-busca da página 2 (já guardada) ficaria de fora.
  expect(buscasModrinth(simulado!).length).toBe(antes)
  expect(buscasModrinth(simulado!).filter((o) => o === 0)).toHaveLength(1)
})
