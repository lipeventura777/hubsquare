import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, instalacaoSalva, pagina, prepararPlay, test, removerDoConteudo } from './apoio'
import { arquivosFalsos, MC, type Simulado } from './simulado'

// Passo 40: PlaySquare › Explorar e Conteúdo. São os mesmos componentes da tela Mods, apontados
// para a instalação. Instala um mod do Modrinth simulado numa instalação Fabric (arquivo na pasta
// mods dela, nunca na de um servidor) e remove depois pelo Conteúdo.

const ID = 'f'.repeat(32)
const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

function simularModrinth(s: Simulado, jar: Buffer): void {
  const projeto = {
    id: 'AAAAAAAA',
    slug: 'mod-de-teste',
    title: 'Mod de Teste',
    description: 'Um mod de exemplo.',
    body: '',
    icon_url: null,
    project_type: 'mod',
    downloads: 10,
    followers: 2,
    license: { id: 'MIT', name: 'MIT', url: null },
    gallery: [],
    source_url: null,
    wiki_url: null,
    discord_url: null,
    issues_url: null,
    categories: ['utility'],
    client_side: 'required',
    server_side: 'optional'
  }
  const versao = {
    id: 'BBBBBBBB',
    project_id: 'AAAAAAAA',
    version_number: '1.0.0',
    name: '1.0.0',
    version_type: 'release',
    status: 'listed',
    date_published: '2026-11-01T00:00:00Z',
    game_versions: [MC],
    loaders: ['fabric'],
    files: [
      {
        hashes: { sha1: sha('sha1', jar), sha512: sha('sha512', jar) },
        url: 'https://cdn.modrinth.com/data/AAAAAAAA/versions/BBBBBBBB/mod-de-teste-1.0.0.jar',
        filename: 'mod-de-teste-1.0.0.jar',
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
          project_id: 'AAAAAAAA',
          project_type: 'mod',
          slug: 'mod-de-teste',
          author: 'autor',
          title: 'Mod de Teste',
          description: 'Um mod de exemplo.',
          categories: ['utility', 'fabric'],
          display_categories: ['utility'],
          versions: [MC],
          downloads: 10,
          follows: 2,
          icon_url: '',
          date_created: '2026-01-01T00:00:00Z',
          date_modified: '2026-11-01T00:00:00Z',
          latest_version: MC,
          license: 'MIT',
          client_side: 'required',
          server_side: 'optional',
          gallery: []
        }
      ],
      offset: 0,
      limit: 24,
      total_hits: 1
    }
  }))
  s.responder('api.modrinth.com/v2/project/AAAAAAAA', (_q, caminho) => ({
    json: caminho.endsWith('/version') ? [versao] : projeto
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({ json: [projeto] }))
  s.responder('api.modrinth.com/v2/version_files', () => ({
    json: { [sha('sha1', jar)]: versao }
  }))
}

test('Explorar e Conteúdo do jogador: instala um mod na instalação e remove depois', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  simularModrinth(simulado!, jar)
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Meu Fabric')
    prepararPlay(p, [
      instalacaoSalva(p, ID, 'Meu Fabric', { loader: 'fabric' }),
      instalacaoSalva(p, 'e'.repeat(32), 'Outra', { loader: 'fabric' })
    ])
  })
  const j = a.janela
  const outra = join(a.pasta, 'documents', 'HubSquare', 'jogo', 'Outra', 'mods')

  // Passo 55: Conteúdo › Adicionar conteúdo abre o Explorar com esta instalação de destino; a
  // busca traz o mod simulado e os filtros já vêm da instalação.
  await pagina(j, 'Conteúdo')
  await j.getByTestId('adicionar-conteudo').click()
  await expect(j.getByRole('button', { name: 'Voltar para Meu Fabric' })).toBeVisible()
  await j.getByText('Mod de Teste').first().click()
  await j.getByRole('button', { name: 'Instalar no meu jogo' }).first().click()
  // O diálogo do plano abre por cima do painel, que também é um diálogo.
  const dialogo = j.locator('dialog[open]')
  await expect(dialogo.getByRole('listitem')).toContainText('Mod de Teste')
  await dialogo.getByRole('button', { name: 'Instalar', exact: true }).click()

  // O arquivo cai na pasta mods da instalação (conferido pelo hash) e fica anotado.
  const arquivo = join(pasta, 'mods', 'mod-de-teste-1.0.0.jar')
  await expect.poll(() => existsSync(arquivo), { timeout: 30_000 }).toBe(true)
  expect(sha('sha1', readFileSync(arquivo))).toBe(sha('sha1', jar))
  const lista = JSON.parse(readFileSync(join(pasta, 'hubsquare-mods.json'), 'utf8'))
  expect(lista.itens[0]).toMatchObject({ projetoId: 'AAAAAAAA', arquivo: 'mod-de-teste-1.0.0.jar' })
  // A outra instalação não recebe nada.
  expect(existsSync(join(outra, 'mod-de-teste-1.0.0.jar'))).toBe(false)

  // Conteúdo: o mod aparece como "Meu"; remover pede confirmação e tira o arquivo da pasta.
  // Passo 56: os detalhes são um painel por cima; Esc fecha antes de trocar de página.
  await j.keyboard.press('Escape')
  await expect(j.getByTestId('painel-conteudo')).toBeHidden()
  // Passo 60: o Voltar leva para a aba Conteúdo desta instalação.
  await j.getByRole('button', { name: 'Voltar para Meu Fabric' }).click()
  await expect(j.getByRole('tab', { name: 'Conteúdo', selected: true })).toBeVisible()
  await expect(j.getByRole('heading', { name: 'Meu Fabric' })).toBeVisible()
  await expect(j.getByText('Mod de Teste').first()).toBeVisible()
  await expect(j.getByText('Meu', { exact: true }).first()).toBeVisible()
  await removerDoConteudo(j, 'Mod de Teste')
  await expect(j.getByRole('button', { name: 'Desfazer' })).toBeVisible()
  expect(existsSync(arquivo)).toBe(false)
})
