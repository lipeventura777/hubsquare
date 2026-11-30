import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarPeloAssistente, expect, pagina, pastaServidor, test } from './apoio'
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
  await criarPeloAssistente(j, 'Servidor Hangar', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Hangar')

  await pagina(j, 'Mods')
  await j.getByRole('tab', { name: 'Explorar', exact: true }).click()
  await j.getByRole('button', { name: 'Hangar', exact: true }).click()

  // A busca traz o plugin do simulado (nada de Modrinth nem de CurseForge na lista).
  await expect(j.getByText('Plugin Hangar Teste').first()).toBeVisible()
  await expect(j.getByText(/^Mostrando /)).toHaveText('Mostrando 1–1 de 1')
  await j.getByText('Plugin Hangar Teste').first().click()

  // Detalhes e instalação: o diálogo lista o arquivo; confirmar baixa e confere o SHA-256.
  await expect(j.getByRole('button', { name: /Voltar ao Explorar/ })).toBeVisible()
  await j.getByRole('button', { name: 'Instalar', exact: true }).first().click()
  const dialogo = j.getByRole('dialog')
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
