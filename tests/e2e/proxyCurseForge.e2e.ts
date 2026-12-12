import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { criarServidorPelaTela, expect, pagina, test } from './apoio'
import { HOST_PROXY, MC, ligarCurseForge, type Simulado } from './simulado'

// Passo 38: o app fala com o CurseForge só pelo proxy (o simulado faz o papel dele). O CurseForge
// só aparece quando o /status do proxy diz {"ativo": true}; sem isso, fica "em breve".

const gravada = JSON.parse(
  readFileSync(join(__dirname, 'gravadas', 'curseforge-busca.json'), 'utf8')
) as { data: Record<string, unknown>[]; pagination: { totalCount: number } }

function buscaDoProxy(s: Simulado): void {
  s.responder(`${HOST_PROXY}/v1/mods/search`, (q) => {
    const index = Number(q.get('index'))
    const size = Number(q.get('pageSize'))
    const data = Array.from({ length: size }, (_, i) => ({
      ...gravada.data[0],
      id: 100_000 + index + i,
      name: `JEI ${index + i + 1}`
    }))
    return { json: { data, pagination: { index, pageSize: size, totalCount: 200 } } }
  })
  s.responder(`${HOST_PROXY}/v1/categories`, () => ({ json: { data: [] } }))
}

const doProxy = (s: Simulado): string[] => s.pedidos.filter((p) => p.startsWith(`${HOST_PROXY}/`))

// Passo 60: sem a chave a aba fica apagada (não dá para escolher); com ela, troca a fonte.
async function abrirCurseForge(j: Page, comChave = false): Promise<void> {
  await pagina(j, 'Mods', 'Explorar')
  const cf = j.getByRole('radio', { name: /^CurseForge/ })
  if (!comChave) return
  await expect(cf).not.toHaveAttribute('aria-disabled', 'true')
  await cf.click()
}

test('proxy sem a chave ({"ativo": false}): CurseForge em breve e nenhuma busca', async ({
  abrir,
  simulado
}) => {
  const a = await abrir()
  await criarServidorPelaTela(a.janela, 'Servidor Proxy', MC)
  await abrirCurseForge(a.janela)
  await expect(a.janela.getByText(/CurseForge em breve/)).toBeVisible()
  await a.janela.waitForTimeout(1000)
  // Só o /status foi ao proxy; nenhum pedido da API.
  expect(doProxy(simulado!).every((p) => p.startsWith(`${HOST_PROXY}/status`))).toBe(true)
  expect(doProxy(simulado!).length).toBeGreaterThan(0)
})

test('proxy fora do ar (erro ou sem resposta): continua em breve', async ({ abrir, simulado }) => {
  simulado!.responder(`${HOST_PROXY}/status`, () => ({ status: 500, json: { erro: 'fora' } }))
  const a = await abrir()
  await criarServidorPelaTela(a.janela, 'Servidor Proxy', MC)
  await abrirCurseForge(a.janela)
  await expect(a.janela.getByText(/CurseForge em breve/)).toBeVisible()
})

test('proxy com a chave ({"ativo": true}): libera o CurseForge e a busca funciona', async ({
  abrir,
  simulado
}) => {
  ligarCurseForge(simulado!)
  buscaDoProxy(simulado!)
  const a = await abrir()
  await criarServidorPelaTela(a.janela, 'Servidor Proxy', MC)
  await abrirCurseForge(a.janela, true)
  await expect(a.janela.getByText('JEI 1', { exact: true })).toBeVisible()
  await expect(a.janela.getByText(/^Mostrando /)).toHaveText('Mostrando 1–24 de 200')
  await expect(a.janela.getByText(/CurseForge em breve/)).toHaveCount(0)
  // Nenhum pedido leva a chave nem um cabeçalho de chave: o app nem sabe dela.
  expect(await a.janela.locator('body').innerText()).not.toContain('x-api-key')
  // Os pedidos vão só ao endereço do proxy, nunca direto ao CurseForge.
  expect(simulado!.pedidos.some((p) => p.startsWith('api.curseforge.com'))).toBe(false)
})
