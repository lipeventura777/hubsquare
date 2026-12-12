import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { contraste, misturar, type Rgb } from '../../src/shared/contrasteRegras'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { arquivosFalsos, MC, type Simulado } from './simulado'

// Passo 39: Explorar no Hangar (só em servidores Paper). O Hangar é simulado: busca, projeto,
// versões, a página do projeto e o download com o SHA-256. O plugin instalado cai em plugins/ e é
// anotado no hubsquare-mods.json com a fonte "hangar".

const ARQUIVO = 'PluginHangar-2.0.0.jar'
const ID = 777

function simularHangar(s: Simulado, jar: Buffer): void {
  const projeto = {
    id: ID,
    name: 'Plugin Hangar Teste',
    namespace: { owner: 'Dono', slug: 'PluginHangar' },
    stats: { downloads: 1234, stars: 5 },
    category: 'misc',
    description: 'Um plugin de teste do Hangar.',
    lastUpdated: '2026-11-01T00:00:00Z',
    avatarUrl: null,
    settings: { links: [{ links: [] }], license: { name: 'MIT', url: null, type: null } }
  }
  const versao = {
    id: 9001,
    name: '2.0.0',
    createdAt: '2026-11-01T00:00:00Z',
    description: null,
    channel: { name: 'Release' },
    downloads: {
      PAPER: {
        fileInfo: {
          name: ARQUIVO,
          sizeBytes: jar.length,
          sha256Hash: createHash('sha256').update(jar).digest('hex')
        },
        externalUrl: null,
        downloadUrl: `https://hangarcdn.papermc.io/plugins/Dono/PluginHangar/versions/2.0.0/PAPER/${ARQUIVO}`
      }
    },
    pluginDependencies: { PAPER: [] },
    platformDependencies: { PAPER: [MC] }
  }
  s.responder('hangar.papermc.io/api/v1/projects', (_q, caminho) => {
    const resto = caminho.slice('hangar.papermc.io/api/v1/projects'.length)
    if (resto === '') return { json: { pagination: { count: 1 }, result: [projeto] } }
    if (resto === `/${ID}`) return { json: projeto }
    if (resto === `/${ID}/versions`) return { json: { result: [versao] } }
    return { status: 404, json: {} }
  })
  s.responder('hangar.papermc.io/api/v1/pages/main/', () => ({
    bytes: Buffer.from('# Plugin Hangar Teste\n\nFaz coisas.')
  }))
  s.responder('hangarcdn.papermc.io/plugins/', () => ({ bytes: jar }))
}

test('hangar: busca um plugin, instala e anota a fonte', async ({ abrir, simulado }) => {
  const jar = readFileSync(arquivosFalsos().caminhoPlugin)
  simularHangar(simulado!, jar)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Hangar', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Hangar')

  await pagina(j, 'Mods', 'Explorar')
  await j.getByRole('radio', { name: 'Hangar', exact: true }).click()

  // A busca traz o plugin do simulado (nada de Modrinth nem de CurseForge na lista).
  await expect(j.getByText('Plugin Hangar Teste').first()).toBeVisible()
  await expect(j.getByText(/^Mostrando /)).toHaveText('Mostrando 1–1 de 1')
  await j.getByText('Plugin Hangar Teste').first().click()

  // Detalhes e instalação: o diálogo lista o arquivo; confirmar baixa e confere o SHA-256.
  await expect(j.getByTestId('painel-conteudo')).toBeVisible()
  await j.locator('[data-acao-principal]').click()
  // O diálogo do plano abre por cima do painel, que também é um diálogo.
  const dialogo = j.locator('dialog[open]')
  await expect(dialogo.getByRole('listitem')).toContainText('Plugin Hangar Teste')
  await dialogo.getByRole('button', { name: 'Instalar', exact: true }).click()

  await expect
    .poll(() => existsSync(join(servidor, 'plugins', ARQUIVO)), { timeout: 30_000 })
    .toBe(true)
  expect(readFileSync(join(servidor, 'plugins', ARQUIVO)).equals(jar)).toBe(true)
  const lista = JSON.parse(readFileSync(join(servidor, 'hubsquare-mods.json'), 'utf8'))
  expect(lista.itens[0]).toMatchObject({
    projetoId: String(ID),
    versaoId: '9001',
    arquivo: ARQUIVO,
    fonte: 'hangar'
  })
  // Veio do CDN do Hangar (pelo simulado), não do Modrinth.
  expect(
    simulado!.pedidos.some((p) => p.startsWith(`hangarcdn.papermc.io/plugins/Dono/PluginHangar`))
  ).toBe(true)
})

// Contraste do Passo 53 no painel aberto: cada texto visível sobre as camadas de fundo dele
// (o próprio painel e o que estiver entre ele e o texto), por cima do véu, com branco ou preto
// atrás. Controles desligados e enfeites escondidos (a letra do ícone sem imagem) ficam de fora,
// como na WCAG.
async function conferirContraste(j: Page): Promise<void> {
  const dados = await j.evaluate(() => {
    const painel = document.querySelector('aside[role=dialog]')!
    const veu = getComputedStyle(painel.previousElementSibling!).backgroundColor
    const textos: { texto: string; cor: string; fundos: string[] }[] = []
    for (const el of painel.querySelectorAll<HTMLElement>('*')) {
      const proprio = [...el.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()
      )
      if (
        !proprio ||
        !el.getClientRects().length ||
        el.closest('[disabled],[aria-disabled=true],[aria-hidden=true]')
      )
        continue
      const fundos: string[] = []
      for (let e: Element | null = el; e && e !== painel.parentElement; e = e.parentElement)
        fundos.unshift(getComputedStyle(e).backgroundColor)
      textos.push({
        texto: el.textContent!.trim().slice(0, 40),
        cor: getComputedStyle(el).color,
        fundos
      })
    }
    return { veu, textos }
  })
  const lerCor = (v: string): { rgb: Rgb; alfa: number } => {
    const [r, g, b, a = '1'] = /\(([^)]+)\)/
      .exec(v)![1]
      .split(',')
      .map((p) => p.trim())
    return { rgb: [Number(r), Number(g), Number(b)], alfa: Number(a) }
  }
  expect(dados.textos.length).toBeGreaterThan(5)
  for (const atras of [
    [255, 255, 255],
    [0, 0, 0]
  ] as Rgb[]) {
    const veu = lerCor(dados.veu)
    const base = misturar(veu.rgb, veu.alfa, atras)
    for (const { texto, cor, fundos } of dados.textos) {
      const fundo = fundos.map(lerCor).reduce((f, c) => misturar(c.rgb, c.alfa, f), base)
      const c = lerCor(cor)
      const razao = contraste(misturar(c.rgb, c.alfa, fundo), fundo)
      expect(razao, `"${texto}" com ${atras} atrás`).toBeGreaterThanOrEqual(4.5)
    }
  }
}

// Passo 56: o painel de detalhes é o mesmo no Explorar e no Conteúdo. Foco preso dentro dele, Esc
// fecha e devolve o foco ao que abriu, e instalar e remover pelo rodapé mexem no disco.
test('painel: abre do Explorar e do Conteúdo, prende o foco e instala e remove', async ({
  abrir,
  simulado
}) => {
  const jar = readFileSync(arquivosFalsos().caminhoPlugin)
  simularHangar(simulado!, jar)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Painel', MC)
  const plugin = join(pastaServidor(a.pasta, 'Servidor Painel'), 'plugins', ARQUIVO)
  const painel = j.getByRole('dialog', { name: 'Plugin Hangar Teste' })
  const focoNoPainel = (): Promise<boolean> =>
    j.evaluate(
      () => !!document.querySelector('aside[role=dialog]')?.contains(document.activeElement)
    )

  // No Minecraft o painel é de vidro: o contraste do Passo 53 vale para o que está na tela.
  await pagina(j, 'Aparência', 'Tema')
  await j.locator('[data-tema-opcao="minecraft"]').click()
  await expect(j.locator('html')).toHaveAttribute('data-tema', 'minecraft')

  await pagina(j, 'Mods', 'Explorar')
  await j.getByRole('radio', { name: 'Hangar', exact: true }).click()
  const card = j.getByRole('button', { name: /Plugin Hangar Teste/ }).first()
  await card.focus()
  await card.press('Enter')
  await expect(painel).toBeVisible()
  await expect(painel.getByText('Veio de')).toBeVisible()
  await conferirContraste(j)
  // A lista continua montada e visível atrás do véu.
  await expect(j.getByText(/^Mostrando /)).toBeVisible()
  expect(await focoNoPainel()).toBe(true)
  // Passo 59: logo ao abrir, com o foco no próprio painel, o Shift+Tab não sai dele.
  await j.keyboard.press('Shift+Tab')
  expect(await focoNoPainel()).toBe(true)
  for (let n = 0; n < 25; n++) {
    await j.keyboard.press(n % 5 === 4 ? 'Shift+Tab' : 'Tab')
    expect(await focoNoPainel()).toBe(true)
  }
  await j.keyboard.press('Escape')
  await expect(painel).toBeHidden()
  await expect(card).toBeFocused()

  // "Instalar" no cartão abre o painel com o foco na ação principal do rodapé; ela instala, e o
  // arquivo cai em plugins/.
  await j.getByRole('button', { name: 'Instalar: Plugin Hangar Teste' }).click()
  const acao = painel.locator('[data-acao-principal]')
  await expect(acao).toBeFocused()
  // Passo 59: o aviso da ação fica no rodapé, à vista em qualquer aba.
  await painel.getByRole('tab', { name: 'Versões' }).click()
  await acao.click()
  await j.locator('dialog[open]').getByRole('button', { name: 'Instalar', exact: true }).click()
  await expect.poll(() => existsSync(plugin), { timeout: 30_000 }).toBe(true)
  await expect(painel.getByText(/Instalado na pasta plugins/)).toBeVisible()
  await expect(painel.getByTestId('painel-conteudo')).toHaveAttribute('data-aba', 'versoes')
  await j.keyboard.press('Escape')
  await expect(painel).toBeHidden()

  // Conteúdo: o mesmo painel pelo menu da linha; Remover no rodapé tira o arquivo do disco.
  await pagina(j, 'Mods', 'Conteúdo')
  await j.getByRole('button', { name: 'Mais ações para Plugin Hangar Teste' }).click()
  await j.getByRole('menuitem', { name: 'Detalhes', exact: true }).click()
  const doConteudo = j.getByRole('dialog', { name: /Plugin Hangar Teste/ })
  await expect(doConteudo.getByTestId('painel-conteudo')).toBeVisible()
  // Passo 59: o id que veio do Hangar não vai para o Modrinth.
  const aoModrinth = simulado!.pedidos
    .filter((p) => p.startsWith('api.modrinth.com/v2/projects'))
    .map(decodeURIComponent)
  expect(aoModrinth.filter((p) => p.includes(`"${ID}"`))).toEqual([])
  await conferirContraste(j)
  for (const aba of ['Versões', 'Configuração', 'Visão geral']) {
    await doConteudo.getByRole('tab', { name: aba }).click()
  }
  await doConteudo.getByRole('button', { name: 'Remover', exact: true }).click()
  await j.locator('dialog[open]').getByRole('button', { name: 'Remover', exact: true }).click()
  await expect.poll(() => existsSync(plugin), { timeout: 30_000 }).toBe(false)
})
