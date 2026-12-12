import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import {
  criarServidorPelaTela,
  expect,
  instalacaoSalva,
  pagina,
  pastaServidor,
  prepararPlay,
  test
} from './apoio'
import { arquivosFalsos, MC, type Simulado } from './simulado'

// Passo 60: o destino do Explorar. Pelo "Adicionar conteúdo" o destino vem travado, com a faixa
// "Voltar para"; pela barra lateral, o cartão "Instalando em" com o seletor. O arquivo instalado é
// conferido no disco, na pasta do destino escolhido.

const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

// Um projeto do Modrinth simulado (mod de Fabric ou plugin de Paper), com busca, detalhes,
// versões e o arquivo.
function simularProjeto(
  s: Simulado,
  jar: Buffer,
  {
    id,
    titulo,
    tipo,
    loader
  }: { id: string; titulo: string; tipo: 'mod' | 'plugin'; loader: string }
): string {
  const arquivo = `${titulo.replace(/ /g, '')}-1.0.0.jar`
  const url = `https://cdn.modrinth.com/data/${id}/versions/V${id.slice(1)}/${arquivo}`
  const projeto = {
    id,
    slug: id.toLowerCase(),
    title: titulo,
    description: 'Um projeto de exemplo.',
    body: '',
    icon_url: null,
    project_type: tipo,
    downloads: 10,
    followers: 2,
    license: { id: 'MIT', name: 'MIT', url: null },
    gallery: [],
    source_url: null,
    wiki_url: null,
    discord_url: null,
    issues_url: null,
    categories: ['utility'],
    client_side: tipo === 'mod' ? 'required' : 'unsupported',
    server_side: tipo === 'mod' ? 'optional' : 'required'
  }
  const versao = {
    id: `V${id.slice(1)}`,
    project_id: id,
    version_number: '1.0.0',
    name: '1.0.0',
    version_type: 'release',
    status: 'listed',
    date_published: '2026-11-01T00:00:00Z',
    game_versions: [MC],
    loaders: [loader],
    files: [
      {
        hashes: { sha1: sha('sha1', jar), sha512: sha('sha512', jar) },
        url,
        filename: arquivo,
        primary: true,
        size: jar.length
      }
    ],
    dependencies: []
  }
  s.responder('api.modrinth.com/v2/search', () => ({
    json: {
      hits: [
        {
          project_id: id,
          project_type: tipo,
          slug: id.toLowerCase(),
          author: 'autor',
          title: titulo,
          description: 'Um projeto de exemplo.',
          categories: ['utility', loader],
          display_categories: ['utility'],
          versions: [MC],
          downloads: 10,
          follows: 2,
          icon_url: '',
          date_created: '2026-01-01T00:00:00Z',
          date_modified: '2026-11-01T00:00:00Z',
          latest_version: MC,
          license: 'MIT',
          client_side: projeto.client_side,
          server_side: projeto.server_side,
          gallery: []
        }
      ],
      offset: 0,
      limit: 24,
      total_hits: 1
    }
  }))
  s.responder(`api.modrinth.com/v2/project/${id}`, (_q, caminho) => ({
    json: caminho.endsWith('/version') ? [versao] : projeto
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({ json: [projeto] }))
  s.responder('api.modrinth.com/v2/version_files', () => ({
    json: { [sha('sha1', jar)]: versao }
  }))
  s.responder(`cdn.modrinth.com/data/${id}/`, () => ({ bytes: jar }))
  return arquivo
}

// O diálogo do plano abre por cima do painel; confirmar instala.
async function confirmarPlano(j: Page, titulo: string): Promise<void> {
  const dialogo = j.locator('dialog[open]')
  await expect(dialogo.getByRole('listitem')).toContainText(titulo)
  await dialogo.getByRole('button', { name: 'Instalar', exact: true }).click()
}

const tipoDeConteudo = (j: Page): ReturnType<Page['getByRole']> =>
  j.getByRole('radiogroup', { name: 'Tipo de conteúdo' })

test('servidor: Adicionar conteúdo trava o destino, instala no lugar certo e Voltar volta', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().pluginJar
  const arquivo = simularProjeto(simulado!, jar, {
    id: 'PPPPPPPP',
    titulo: 'Plugin Destino',
    tipo: 'plugin',
    loader: 'paper'
  })
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Destino', MC)
  const plugins = join(pastaServidor(a.pasta, 'Servidor Destino'), 'plugins')

  await pagina(j, 'Mods')
  await j.getByTestId('adicionar-conteudo').click()

  // Faixa de volta, nada de seletor e só os tipos que o Paper aceita.
  await expect(j.getByRole('button', { name: 'Voltar para Servidor Destino' })).toBeVisible()
  await expect(j.getByTestId('cartao-destino')).toHaveCount(0)
  await expect(tipoDeConteudo(j).getByRole('radio', { name: 'Plugins' })).toBeChecked()
  await expect(tipoDeConteudo(j).getByRole('radio', { name: 'Mods', exact: true })).toHaveCount(0)
  await expect(tipoDeConteudo(j).getByRole('radio', { name: 'Modpacks' })).toHaveCount(0)
  await expect(j.getByRole('textbox', { name: /^Procurar plugins/ })).toHaveAttribute(
    'placeholder',
    `Procurar plugins para Paper ${MC}`
  )

  // A fonte aparece no cartão e no painel de detalhes.
  const cartao = j.getByRole('listitem').filter({ hasText: 'Plugin Destino' }).first()
  await expect(cartao).toContainText('Modrinth')
  await j.getByText('Plugin Destino').first().click()
  await expect(j.getByTestId('painel-conteudo')).toContainText('Modrinth')
  await j.locator('[data-acao-principal]').click()
  await confirmarPlano(j, 'Plugin Destino')

  // O plugin cai em plugins/ do servidor, com o mesmo conteúdo, e o aviso diz onde.
  const caminho = join(plugins, arquivo)
  await expect.poll(() => existsSync(caminho), { timeout: 30_000 }).toBe(true)
  expect(sha('sha1', readFileSync(caminho))).toBe(sha('sha1', jar))
  await expect(j.getByTestId('aviso-instalado')).toContainText('Instalado em Servidor Destino')

  // Voltar leva para a aba Conteúdo do servidor.
  await j.keyboard.press('Escape')
  await j.getByRole('button', { name: 'Voltar para Servidor Destino' }).click()
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page')
  await expect(j.getByRole('tab', { name: 'Conteúdo', selected: true })).toBeVisible()
  await expect(j.getByTestId('adicionar-conteudo')).toBeVisible()

  // Explorar pela barra lateral sai do modo travado: volta o cartão "Instalando em".
  await j.locator('[data-nav="Explorar"]').click()
  await expect(j.getByTestId('cartao-destino')).toBeVisible()
  await expect(j.getByRole('button', { name: /^Voltar para/ })).toHaveCount(0)
})

test('instalação: barra lateral sem destino, Vanilla apagada e Instalar pede o destino', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  const arquivo = simularProjeto(simulado!, jar, {
    id: 'MMMMMMMM',
    titulo: 'Mod Destino',
    tipo: 'mod',
    loader: 'fabric'
  })
  let jogo = ''
  const a = await abrir('app', (p) => {
    jogo = join(p, 'documents', 'HubSquare', 'jogo')
    prepararPlay(p, [
      instalacaoSalva(p, 'a'.repeat(32), 'Meu Fabric', { loader: 'fabric' }),
      instalacaoSalva(p, 'b'.repeat(32), 'Outra', { loader: 'fabric' }),
      instalacaoSalva(p, 'c'.repeat(32), 'Pura', { loader: 'vanilla' })
    ])
  })
  const j = a.janela

  // Mais de uma instalação e nada lembrado: o cartão pede a escolha.
  await pagina(j, 'Explorar')
  const cartaoDestino = j.getByTestId('cartao-destino')
  await expect(cartaoDestino).toContainText('Escolha onde instalar')
  await expect(j.getByText('Mod Destino').first()).toBeVisible()

  // Instalar sem destino abre o seletor. A Vanilla fica apagada e diz o motivo.
  await j.getByRole('button', { name: 'Instalar: Mod Destino' }).click()
  const seletor = j.getByTestId('seletor-destino')
  await expect(seletor).toBeVisible()
  const pura = seletor.locator('[data-linha]').filter({ hasText: 'Pura' })
  await expect(pura).toHaveAttribute('aria-disabled', 'true')
  await expect(pura).toHaveAccessibleDescription('Vanilla: não aceita mods')
  await expect(seletor.getByRole('button', { name: 'Versão e loader' })).toBeVisible()
  await expect(seletor.getByRole('button', { name: /Nova instalação/ })).toBeVisible()
  // A linha apagada continua no caminho do teclado.
  await pura.focus()
  await expect(pura).toBeFocused()
  // Clicar nela não escolhe nada (force: o Playwright não clica em aria-disabled).
  await pura.click({ force: true })
  await expect(seletor).toBeVisible()

  // Escolher a "Outra": a instalação segue sozinha até o plano.
  await seletor.locator('[data-linha]').filter({ hasText: 'Outra' }).click()
  await expect(cartaoDestino).toContainText('Outra')
  await expect(cartaoDestino).toContainText('Instalação')
  await confirmarPlano(j, 'Mod Destino')
  const caminho = join(jogo, 'Outra', 'mods', arquivo)
  await expect.poll(() => existsSync(caminho), { timeout: 30_000 }).toBe(true)
  expect(sha('sha1', readFileSync(caminho))).toBe(sha('sha1', jar))
  expect(existsSync(join(jogo, 'Meu Fabric', 'mods', arquivo))).toBe(false)
  await expect(j.getByTestId('aviso-instalado')).toContainText('Instalado em Outra')

  // O app lembra o destino: ao voltar ao Explorar, a "Outra" já vem escolhida.
  await j.keyboard.press('Escape')
  await pagina(j, 'Instalações')
  await pagina(j, 'Explorar')
  await expect(cartaoDestino).toContainText('Outra')

  // Trocar abre o seletor com a escolhida marcada; Esc fecha e devolve o foco ao botão.
  const trocar = cartaoDestino.getByRole('button', { name: 'Trocar' })
  await trocar.click()
  const marcada = j.getByTestId('seletor-destino').locator('[data-linha][aria-current="true"]')
  await expect(marcada).toContainText('Outra')
  await expect(marcada).toBeFocused()
  await j.keyboard.press('Escape')
  await expect(trocar).toBeFocused()
})

test('Vanilla escolhida: estado vazio em vez de cartões com Instalar', async ({ abrir }) => {
  const a = await abrir('app', (p) => {
    prepararPlay(p, [instalacaoSalva(p, 'c'.repeat(32), 'Pura', { loader: 'vanilla' })])
  })
  const j = a.janela
  // Uma instalação só: ela já vem escolhida. Mods não cabem numa Vanilla.
  await pagina(j, 'Explorar')
  await expect(j.getByTestId('cartao-destino')).toContainText('Pura')
  await tipoDeConteudo(j).getByRole('radio', { name: 'Mods', exact: true }).click()
  await expect(j.getByText('Pura usa Vanilla e não aceita mods.')).toBeVisible()
  await expect(j.getByRole('button', { name: 'Trocar destino' })).toBeVisible()
  await expect(j.getByRole('button', { name: /^Instalar/ })).toHaveCount(0)
  // O atalho do tipo leva ao que ela aceita.
  await j.getByRole('button', { name: 'Ver resource packs' }).click()
  await expect(tipoDeConteudo(j).getByRole('radio', { name: 'Resource packs' })).toBeChecked()
})

test('CurseForge sem chave: aba apagada com "em breve" e o Filtros continua', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Fontes', MC)
  await a.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.unmaximize()
    w.setContentSize(1024, 640)
  })
  await expect.poll(() => j.evaluate(() => innerWidth)).toBe(1024)
  await pagina(j, 'Explorar')
  const fontes = j.getByRole('radiogroup', { name: 'Fonte' })
  const cf = fontes.getByRole('radio', { name: /CurseForge/ })
  await expect(cf).toHaveAttribute('aria-disabled', 'true')
  await expect(cf).toContainText('em breve')
  await expect(j.getByText(/CurseForge em breve: ele chega/)).toBeVisible()
  await expect(fontes.getByRole('radio', { name: 'Modrinth' })).toBeChecked()
  // Clicar não troca a fonte, e o botão dos filtros fica na tela.
  await cf.click({ force: true })
  await expect(fontes.getByRole('radio', { name: 'Modrinth' })).toBeChecked()
  await expect(j.getByRole('button', { name: /^Filtros/ })).toBeVisible()
  // A opção "Fonte" saiu dos filtros.
  await j.getByRole('button', { name: /^Filtros/ }).click()
  await expect(j.getByRole('group', { name: 'Fonte' })).toHaveCount(0)
})
