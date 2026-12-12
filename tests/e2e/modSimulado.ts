import { createHash } from 'node:crypto'
import { MC, type Simulado } from './simulado'

// Passo 71b: um projeto do Modrinth simulado ("Mod Escolhido") para os testes de criar a partir de
// um mod, usado pelos testes da aba de escolha e da página Criar servidor.

const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

export interface VersaoDoMod {
  id: string
  jogos: string[]
  loaders: string[]
  arquivo: string
}

// Um projeto "Mod Escolhido" com as versões pedidas e mais 25 de enfeite (a grade cheia), todos
// no Modrinth simulado. A busca respeita o filtro de versão do Minecraft (facets versions:X).
export function simularMod(
  s: Simulado,
  jar: Buffer,
  versoes: VersaoDoMod[] = [
    { id: 'VMMMMMMM', jogos: [MC], loaders: ['fabric'], arquivo: 'ModDeTeste-1.0.0.jar' }
  ],
  extras: { tipo?: 'mod' | 'modpack'; falharDownload?: { ligado: boolean } } = {}
): { arquivo: string; arquivos: Record<string, string> } {
  const id = 'MMMMMMMM'
  const tipo = extras.tipo ?? 'mod'
  const projeto = {
    id,
    slug: 'mod-de-teste',
    title: 'Mod Escolhido',
    description: 'Um mod de exemplo.',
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
    client_side: 'required',
    server_side: 'required'
  }
  const publicadas = versoes.map((v, i) => ({
    id: v.id,
    project_id: id,
    name: '1.0.' + i,
    version_number: '1.0.' + i,
    version_type: 'release',
    status: 'listed',
    date_published: `2026-11-0${9 - i}T00:00:00Z`,
    game_versions: v.jogos,
    loaders: v.loaders,
    files: [
      {
        hashes: { sha1: sha('sha1', jar), sha512: sha('sha512', jar) },
        url: `https://cdn.modrinth.com/data/${id}/versions/${v.id}/${v.arquivo}`,
        filename: v.arquivo,
        primary: true,
        size: jar.length
      }
    ],
    dependencies: []
  }))
  const hit = (
    pid: string,
    titulo: string,
    jogos: string[],
    ambiente = 'required'
  ): Record<string, unknown> => ({
    project_id: pid,
    project_type: tipo,
    slug: titulo.toLowerCase().replace(/\W+/g, '-'),
    author: 'autor',
    title: titulo,
    description: 'Um mod de exemplo.',
    categories: ['utility', 'fabric'],
    display_categories: ['utility'],
    versions: jogos,
    downloads: 10,
    follows: 2,
    icon_url: '',
    date_created: '2026-01-01T00:00:00Z',
    date_modified: '2026-11-01T00:00:00Z',
    latest_version: jogos[0],
    license: 'MIT',
    client_side: ambiente,
    server_side: ambiente,
    gallery: []
  })
  const todos = [
    hit(id, 'Mod Escolhido', [...new Set(versoes.flatMap((v) => v.jogos))]),
    ...Array.from({ length: 25 }, (_, n) =>
      hit(`EXTRA${n}`.padEnd(8, 'X'), `Mod Extra ${n + 1}`, ['1.19.4'])
    )
  ]
  s.responder('api.modrinth.com/v2/search', (q) => {
    const facets = JSON.parse(q.get('facets') ?? '[]') as string[][]
    const versao = facets
      .flat()
      .find((f) => f.startsWith('versions:'))
      ?.slice(9)
    const lista = todos.filter((h) => !versao || h.versions.includes(versao))
    const inicio = Number(q.get('offset') ?? 0)
    const limite = Number(q.get('limit') ?? 24)
    return {
      json: {
        hits: lista.slice(inicio, inicio + limite),
        offset: inicio,
        limit: limite,
        total_hits: lista.length
      }
    }
  })
  // Como o Modrinth: a lista de versões respeita game_versions e loaders do pedido.
  s.responder(`api.modrinth.com/v2/project/${id}`, (q, caminho) => {
    if (!caminho.endsWith('/version')) return { json: projeto }
    const jogos = JSON.parse(q.get('game_versions') ?? '[]') as string[]
    const loaders = JSON.parse(q.get('loaders') ?? '[]') as string[]
    return {
      json: publicadas.filter(
        (v) =>
          (!jogos.length || v.game_versions.some((g) => jogos.includes(g))) &&
          (!loaders.length || v.loaders.some((l) => loaders.includes(l)))
      )
    }
  })
  // As versões do Minecraft que o filtro do Explorar oferece.
  s.responder('api.modrinth.com/v2/tag/game_version', () => ({
    json: [...new Set([...versoes.flatMap((v) => v.jogos), '1.19.4'])].map((version) => ({
      version,
      version_type: 'release'
    }))
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({ json: [projeto] }))
  s.responder('api.modrinth.com/v2/version_files', () => ({
    json: { [sha('sha1', jar)]: publicadas[0] }
  }))
  s.responder(`cdn.modrinth.com/data/${id}/`, () =>
    extras.falharDownload?.ligado ? { status: 404, json: {} } : { bytes: jar }
  )
  return {
    arquivo: versoes[0].arquivo,
    arquivos: Object.fromEntries(versoes.map((v) => [v.id, v.arquivo]))
  }
}
