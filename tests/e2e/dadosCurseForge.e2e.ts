import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test, virarAmigo } from './apoio'
import { HOST_PROXY, MC, ligarCurseForge, type Simulado } from './simulado'

// Passo 37: do CurseForge, em disco, só os ids. Nome, tamanho, hash e página vêm da API na hora e
// ficam na memória. Aqui o CurseForge é simulado e os pedidos que chegam nele são contados.

const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

// Os dados que a "API" devolve. Cada texto é único para dar para procurar nos arquivos do app.
const JAR_BAIXAVEL = Buffer.from('jar-falso-baixavel-sem-nada-da-api')
const JAR_MANUAL = Buffer.from('jar-falso-manual-com-tamanho-proprio-0123456789')
const BAIXAVEL = {
  modId: 1001,
  fileId: 5001,
  nome: 'Plugin Baixavel Marcado',
  slug: 'plugin-baixavel-marcado',
  exibicao: 'Baixavel Marcado 9.9.9',
  arquivo: 'baixavel-marcado-9.9.9.jar',
  logo: 'https://media.forgecdn.net/avatars/thumbnails/marcador-logo-baixavel.png',
  sha1: sha('sha1', JAR_BAIXAVEL)
}
const MANUAL = {
  modId: 1002,
  fileId: 5002,
  nome: 'Plugin Manual Marcado',
  slug: 'plugin-manual-marcado',
  exibicao: 'Manual Marcado 8.8.8',
  arquivo: 'manual-marcado-8.8.8.jar',
  logo: 'https://media.forgecdn.net/avatars/thumbnails/marcador-logo-manual.png',
  sha1: sha('sha1', JAR_MANUAL),
  md5: sha('md5', JAR_MANUAL)
}

function modCF(m: typeof BAIXAVEL | typeof MANUAL, permite: boolean): Record<string, unknown> {
  return {
    id: m.modId,
    classId: 5,
    name: m.nome,
    slug: m.slug,
    summary: `Resumo ${m.slug}`,
    downloadCount: 1,
    links: {
      websiteUrl: `https://www.curseforge.com/minecraft/bukkit-plugins/${m.slug}`,
      wikiUrl: null,
      issuesUrl: null,
      sourceUrl: null
    },
    logo: { thumbnailUrl: m.logo },
    screenshots: [],
    authors: [{ name: 'autor' }],
    categories: [],
    allowModDistribution: permite,
    dateModified: '2026-11-01T00:00:00Z'
  }
}

function arquivoCF(
  m: typeof BAIXAVEL | typeof MANUAL,
  jar: Buffer,
  baixavel: boolean
): Record<string, unknown> {
  return {
    id: m.fileId,
    modId: m.modId,
    displayName: m.exibicao,
    fileName: m.arquivo,
    releaseType: 1,
    fileDate: '2026-11-01T00:00:00Z',
    fileLength: jar.length,
    downloadUrl: baixavel
      ? `https://edge.forgecdn.net/files/${Math.floor(m.fileId / 1000)}/${m.fileId % 1000}/${m.arquivo}`
      : null,
    gameVersions: [MC, 'Bukkit', 'Paper', 'Server'],
    hashes: [
      { value: sha('sha1', jar), algo: 1 },
      { value: sha('md5', jar), algo: 2 }
    ],
    dependencies: [],
    isAvailable: true
  }
}

// Conta os pedidos que chegam no CurseForge simulado.
function simularCurseForge(s: Simulado): { chegaram: () => string[] } {
  ligarCurseForge(s)
  const mods = [modCF(BAIXAVEL, true), modCF(MANUAL, false)]
  const arquivos = [arquivoCF(BAIXAVEL, JAR_BAIXAVEL, true), arquivoCF(MANUAL, JAR_MANUAL, false)]
  const base = `${HOST_PROXY}/v1/mods`
  s.responder(base, (_q, caminho) => {
    const resto = caminho.slice(base.length)
    if (resto === '' || resto === '/search')
      return { json: { data: mods, pagination: { index: 0, pageSize: 24, totalCount: 2 } } }
    if (resto === '/files') return { json: { data: arquivos } }
    const m = resto.match(/^\/(\d+)(\/files)?$/)
    if (m && !m[2]) return { json: { data: mods.find((x) => String(x.id) === m[1]) } }
    if (m && m[2]) return { json: { data: arquivos.filter((x) => String(x.modId) === m[1]) } }
    return { status: 404, json: {} }
  })
  // O download passa pelo proxy: a CDN exige a chave, que só o proxy tem.
  s.responder(`${HOST_PROXY}/download/edge.forgecdn.net/files/`, (_q, caminho) => ({
    bytes: caminho.endsWith(BAIXAVEL.arquivo) ? JAR_BAIXAVEL : JAR_MANUAL
  }))
  return { chegaram: () => s.pedidos.filter((p) => p.startsWith(`${HOST_PROXY}/`)) }
}

// Todo arquivo da pasta de teste (dados, Documentos, tudo), pelo conteúdo.
function todosOsArquivos(pasta: string): string[] {
  const achados: string[] = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    const s = statSync(caminho, { throwIfNoEntry: false })
    if (!s) continue // temporário que o Chromium apagou entre a lista e a leitura
    if (s.isDirectory()) achados.push(...todosOsArquivos(caminho))
    else if (s.size < 20 * 1024 * 1024) achados.push(caminho)
  }
  return achados
}

function procurar(pasta: string, textos: string[]): string[] {
  const achados: string[] = []
  for (const arquivo of todosOsArquivos(pasta)) {
    let conteudo: string
    try {
      conteudo = readFileSync(arquivo, 'latin1')
    } catch {
      continue // arquivo do próprio Chromium, preso enquanto o app roda
    }
    for (const t of textos) if (conteudo.includes(t)) achados.push(`${arquivo}: ${t}`)
  }
  return achados
}

test('CurseForge: instalar, gerar download manual e baixar não deixa nada da API em disco', async ({
  abrir,
  simulado
}) => {
  const cf = simularCurseForge(simulado!)
  const a = await abrir('app')
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor CF', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor CF')

  // Um plugin que o autor deixa baixar: instala e vira só ids no hubsquare-mods.json.
  const plano = await j.evaluate((id) => window.api.planejarMod(id, 'curseforge'), '1001')
  expect(plano.ok && plano.valor.itens.length).toBe(1)
  if (!plano.ok) return
  const instalado = await j.evaluate((t) => window.api.instalarMods(t), plano.valor.token)
  expect(instalado.ok).toBe(true)
  const lista = JSON.parse(readFileSync(join(servidor, 'hubsquare-mods.json'), 'utf8'))
  expect(lista.itens).toHaveLength(1)
  expect(lista.itens[0]).toMatchObject({
    projetoId: '1001',
    versaoId: '5001',
    arquivo: BAIXAVEL.arquivo,
    fonte: 'curseforge',
    titulo: '',
    versao: '',
    icone: null
  })
  expect(existsSync(join(servidor, 'plugins', BAIXAVEL.arquivo))).toBe(true)
  // O arquivo veio pelo /download do proxy, nunca direto da CDN.
  expect(simulado!.pedidos).toContain(
    `${HOST_PROXY}/download/edge.forgecdn.net/files/5/1/${BAIXAVEL.arquivo}`
  )
  expect(simulado!.pedidos.some((p) => p.startsWith('edge.forgecdn.net'))).toBe(false)

  // Instalados mostra o nome pelo arquivo (o .jar de mentira não declara nome).
  const doApp = await j.evaluate(() => window.api.listarMods())
  expect(doApp.ok && doApp.valor.itens.map((i) => i.titulo)).toEqual(['baixavel-marcado-9.9.9'])

  // Um que o autor não deixa baixar: vira pendência com só os ids em disco.
  const manual = await j.evaluate((id) => window.api.planejarMod(id, 'curseforge'), '1002')
  expect(manual.ok && manual.valor.manuais.length).toBe(1)
  if (!manual.ok) return
  expect((await j.evaluate((t) => window.api.instalarMods(t), manual.valor.token)).ok).toBe(true)
  const pendentes = JSON.parse(
    readFileSync(join(a.pasta, 'appData', 'HubSquare', 'downloads-pendentes.json'), 'utf8')
  )
  expect(pendentes.itens).toHaveLength(1)
  expect(Object.keys(pendentes.itens[0]).sort()).toEqual(
    ['alvo', 'fonte', 'id', 'nomeAlvo', 'projetoId', 'pronto', 'versaoId'].sort()
  )
  expect(pendentes.itens[0]).toMatchObject({ projetoId: '1002', versaoId: '5002' })

  // O assistente tem os detalhes na hora (da memória, buscados na API).
  const antes = await j.evaluate(() => window.api.listarDownloads())
  expect(antes.ok && antes.valor[0]).toMatchObject({
    titulo: MANUAL.nome,
    arquivo: MANUAL.arquivo,
    tamanho: JAR_MANUAL.length,
    estado: 'aguardando'
  })
  expect(antes.ok && antes.valor[0].semDetalhes).toBeFalsy()

  // Com a pendência criada, nada do CurseForge está em disco. O cache dos .jar grava o SHA-1 que o
  // app calcula do próprio arquivo, 1 s depois da análise: se já gravou, essa linha é dele.
  const cache = join(a.pasta, 'appData', 'HubSquare', 'cache-jars.json')
  const doArquivo = [BAIXAVEL.sha1, MANUAL.sha1].map((s) => `${cache}: ${s}`)
  expect(
    procurar(a.pasta, [
      MANUAL.arquivo,
      MANUAL.sha1,
      MANUAL.md5,
      MANUAL.nome,
      MANUAL.exibicao,
      MANUAL.slug,
      'marcador-logo-manual',
      BAIXAVEL.nome,
      BAIXAVEL.exibicao,
      BAIXAVEL.slug,
      BAIXAVEL.sha1,
      'marcador-logo-baixavel'
    ]).filter((x) => !doArquivo.includes(x))
  ).toEqual([])

  // O usuário baixa pelo site: o app reconhece pelo tamanho e pelo hash e instala.
  mkdirSync(join(a.pasta, 'downloads'), { recursive: true })
  writeFileSync(join(a.pasta, 'downloads', MANUAL.arquivo), JAR_MANUAL)
  await expect
    .poll(
      async () => {
        const l = await j.evaluate(() => window.api.listarDownloads())
        return l.ok ? l.valor[0]?.estado : null
      },
      { timeout: 60_000 }
    )
    .toBe('pronto')
  await expect
    .poll(() => existsSync(join(servidor, 'plugins', MANUAL.arquivo)), { timeout: 30_000 })
    .toBe(true)
  const depois = JSON.parse(readFileSync(join(servidor, 'hubsquare-mods.json'), 'utf8'))
  const registro = depois.itens.find((i: { arquivo: string }) => i.arquivo === MANUAL.arquivo)
  expect(registro).toMatchObject({
    projetoId: '1002',
    versaoId: '5002',
    fonte: 'curseforge',
    manual: true,
    titulo: '',
    sha1: ''
  })
  // A cópia local tem o SHA-1 como nome; o índice com nome, tamanho e página não existe mais.
  expect(existsSync(join(a.pasta, 'appData', 'HubSquare', 'downloads-manuais', MANUAL.sha1))).toBe(
    true
  )
  expect(
    existsSync(join(a.pasta, 'appData', 'HubSquare', 'downloads-manuais', 'indice.json'))
  ).toBe(false)
  // O cache dos .jar (passo 50) guarda, pelo caminho, o SHA-1 que o app calcula do próprio arquivo.
  // É o mesmo valor que a API dá, então o teste espera a gravação (1 s depois da análise) e confere
  // que cada entrada só tem o que sai do arquivo em disco. Antes, o resultado dependia do relógio.
  const jars = [BAIXAVEL.arquivo, MANUAL.arquivo].map((n) => join(servidor, 'plugins', n))
  expect((await j.evaluate(() => window.api.listarMods())).ok).toBe(true) // analisa os dois .jar
  await expect
    .poll(() => (existsSync(cache) ? Object.keys(JSON.parse(readFileSync(cache, 'utf8'))) : []), {
      timeout: 15_000
    })
    .toEqual(expect.arrayContaining(jars))
  for (const [caminho, g] of Object.entries(
    JSON.parse(readFileSync(cache, 'utf8')) as Record<string, Record<string, unknown>>
  )) {
    expect(Object.keys(g).every((k) => ['tamanho', 'mtimeMs', 'sha1', 'meta'].includes(k))).toBe(
      true
    )
    if (g.sha1 !== undefined) expect(g.sha1).toBe(sha('sha1', readFileSync(caminho)))
  }
  // Depois de tudo, o conteúdo de nenhum arquivo tem os dados da API.
  expect(
    procurar(a.pasta, [
      MANUAL.sha1,
      MANUAL.md5,
      MANUAL.nome,
      MANUAL.exibicao,
      MANUAL.slug,
      'marcador-logo-manual',
      BAIXAVEL.nome,
      BAIXAVEL.exibicao,
      BAIXAVEL.slug,
      BAIXAVEL.sha1,
      'marcador-logo-baixavel'
    ]).filter((x) => !doArquivo.includes(x))
  ).toEqual([])
  // O nome do .jar só aparece onde o .jar está, no registro que liga os ids a ele e no caminho
  // que o cache dos .jar usa como chave.
  const comONome = procurar(a.pasta, [MANUAL.arquivo]).map((x) => x.split(': ')[0])
  expect(comONome.sort()).toEqual([cache, join(servidor, 'hubsquare-mods.json')].sort())
  expect(cf.chegaram().length).toBeGreaterThan(0)
})

test('migração: arquivos de antes perdem os dados da API, com cópia, e rodar de novo não muda nada', async ({
  abrir
}) => {
  const registroAntigo = {
    projetoId: '1002',
    versaoId: '5002',
    arquivo: MANUAL.arquivo,
    sha1: MANUAL.sha1,
    titulo: MANUAL.nome,
    versao: MANUAL.exibicao,
    icone: MANUAL.logo,
    fonte: 'curseforge'
  }
  const pendenciaAntiga = {
    id: 'p1',
    alvo: 'jogo:sumiu',
    nomeAlvo: 'Qualquer',
    titulo: MANUAL.nome,
    arquivo: MANUAL.arquivo,
    tamanho: JAR_MANUAL.length,
    sha1: MANUAL.sha1,
    md5: MANUAL.md5,
    url: `https://www.curseforge.com/minecraft/bukkit-plugins/${MANUAL.slug}/files/5002`,
    icone: MANUAL.logo,
    projetoId: '1002',
    versaoId: '5002',
    versao: MANUAL.exibicao,
    pronto: false
  }
  let antigos: Record<string, string> = {}
  const a = await abrir('app', (p) => {
    const dados = join(p, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    antigos['downloads-pendentes.json'] = JSON.stringify({ itens: [pendenciaAntiga] }, null, 2)
    writeFileSync(join(dados, 'downloads-pendentes.json'), antigos['downloads-pendentes.json'])
    mkdirSync(join(dados, 'downloads-manuais'), { recursive: true })
    antigos['downloads-manuais/indice.json'] = JSON.stringify(
      {
        [MANUAL.sha1]: {
          titulo: MANUAL.nome,
          arquivo: MANUAL.arquivo,
          tamanho: JAR_MANUAL.length,
          md5: MANUAL.md5,
          url: pendenciaAntiga.url
        }
      },
      null,
      2
    )
    writeFileSync(
      join(dados, 'downloads-manuais', 'indice.json'),
      antigos['downloads-manuais/indice.json']
    )
    // Um servidor de antes, já com os arquivos do passo anterior.
    const servidor = join(p, 'documents', 'HubSquare', 'servidores', 'Antigo')
    mkdirSync(servidor, { recursive: true })
    writeFileSync(
      join(servidor, 'hubsquare.json'),
      JSON.stringify({ nome: 'Antigo', tipo: 'paper', versao: MC, ram: 2 })
    )
    antigos['servidores/Antigo/hubsquare-mods.json'] = JSON.stringify(
      { itens: [registroAntigo], pendentes: [] },
      null,
      2
    )
    writeFileSync(
      join(servidor, 'hubsquare-mods.json'),
      antigos['servidores/Antigo/hubsquare-mods.json']
    )
    antigos['servidores/Antigo/hubsquare-explorar.json'] = JSON.stringify(
      {
        datapacks: [
          {
            projetoId: '9',
            versaoId: '90',
            titulo: 'Datapack Marcado',
            data: '2026-10-10T00:00:00Z',
            arquivo: 'dp.zip',
            versao: 'DP 1',
            fonte: 'curseforge',
            mundo: 'world'
          }
        ],
        amigos: [],
        resourcePack: null
      },
      null,
      2
    )
    writeFileSync(
      join(servidor, 'hubsquare-explorar.json'),
      antigos['servidores/Antigo/hubsquare-explorar.json']
    )
  })
  expect(a.janela).toBeTruthy()
  const dados = join(a.pasta, 'appData', 'HubSquare')
  const copias = join(dados, 'backups-migracao', 'curseforge-passo-37')
  const marcadores = [MANUAL.sha1, MANUAL.md5, MANUAL.nome, MANUAL.exibicao, 'Datapack Marcado']
  await expect
    .poll(() => existsSync(join(copias, 'servidores', 'Antigo', 'hubsquare-explorar.json')), {
      timeout: 30_000
    })
    .toBe(true)

  // A cópia é o arquivo de antes, igualzinho.
  for (const [rel, texto] of Object.entries(antigos)) {
    expect(readFileSync(join(copias, ...rel.split('/')), 'utf8')).toBe(texto)
  }
  // Os arquivos de verdade ficaram só com os ids.
  const mods = join(
    a.pasta,
    'documents',
    'HubSquare',
    'servidores',
    'Antigo',
    'hubsquare-mods.json'
  )
  expect(JSON.parse(readFileSync(mods, 'utf8')).itens[0]).toEqual({
    projetoId: '1002',
    versaoId: '5002',
    arquivo: MANUAL.arquivo,
    sha1: '',
    titulo: '',
    versao: '',
    icone: null,
    fonte: 'curseforge'
  })
  expect(readFileSync(join(dados, 'downloads-manuais', 'indice.json'), 'utf8').trim()).toBe('{}')
  const explorar = JSON.parse(
    readFileSync(
      join(a.pasta, 'documents', 'HubSquare', 'servidores', 'Antigo', 'hubsquare-explorar.json'),
      'utf8'
    )
  )
  expect(explorar.datapacks[0]).toMatchObject({
    titulo: '',
    data: '',
    versaoId: '90',
    arquivo: 'dp.zip'
  })
  const vivos = [
    join(dados, 'downloads-pendentes.json'),
    join(dados, 'downloads-manuais', 'indice.json'),
    mods
  ]
  for (const arquivo of vivos) {
    const texto = readFileSync(arquivo, 'utf8')
    for (const m of marcadores) expect(texto, `${arquivo} ainda tem ${m}`).not.toContain(m)
  }
  antigos = {}
})

// ---------- Convite: o dono manda só ids; o amigo lê o formato novo e o antigo ----------

const TOKEN = 'ABCD1234EFGH5678'

// Um "dono" de mentira: só serve o manifesto e responde os pedidos de entrada, como o de verdade.
async function donoFalso(
  manifesto: Record<string, unknown>
): Promise<{ codigo: string; fechar: () => Promise<void> }> {
  const servidor = createServer((req, res) => {
    const url = req.url ?? ''
    res.setHeader('content-type', 'application/json')
    if (req.method === 'GET' && url === `/convite/${TOKEN}/manifesto.json`)
      return res.end(JSON.stringify(manifesto))
    if (url.startsWith(`/convite/${TOKEN}/pedido`)) return res.end('{"situacao":"pendente"}')
    res.statusCode = 404
    res.end('{}')
  })
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok))
  const { port } = servidor.address() as AddressInfo
  return {
    codigo: `127.0.0.1:${port}#ABCD-1234-EFGH-5678`,
    fechar: () => new Promise((ok) => servidor.close(() => ok()))
  }
}

const manifestoDoDono = (manuais: unknown, formato: number): Record<string, unknown> => ({
  formato,
  conviteId: 'convite-dono-falso',
  versao: 1,
  servidor: 'Dono Falso',
  minecraft: MC,
  loader: 'vanilla',
  versaoLoader: null,
  arquivos: [],
  proibidos: [],
  semLink: [],
  manuais,
  enderecos: ['127.0.0.1:25565'],
  geradoEm: '2026-11-28T00:00:00Z'
})

// O que o 1.5.x mandava: nome, tamanho, hashes e página do arquivo.
const manualAntigo = {
  titulo: MANUAL.nome,
  url: `https://www.curseforge.com/minecraft/bukkit-plugins/${MANUAL.slug}/files/${MANUAL.fileId}`,
  arquivo: MANUAL.arquivo,
  tamanho: JAR_MANUAL.length,
  sha1: MANUAL.sha1,
  md5: MANUAL.md5
}

for (const [rotulo, formato, manuais] of [
  ['formato antigo (1.5.x)', 1, [manualAntigo]],
  ['formato novo (só ids)', 2, [{ projetoId: '1002', versaoId: '5002' }]]
] as const) {
  test(`amigo recebe convite no ${rotulo}: pendência só com ids, detalhes na hora`, async ({
    abrir,
    simulado
  }) => {
    const cf = simularCurseForge(simulado!)
    const dono = await donoFalso(manifestoDoDono(manuais, formato))
    try {
      const amigo = await abrir('amigo')
      const j = amigo.janela
      await virarAmigo(j)
      await pagina(j, 'Instalações')
      await j.getByRole('button', { name: 'Entrar com convite' }).click()
      await j.getByLabel('Código ou link do convite').fill(dono.codigo)
      await j.getByLabel('Seu nick no Minecraft').fill('AmigoTeste')
      await j.getByRole('dialog').getByRole('button', { name: 'Entrar' }).click()
      await expect(j.getByText('Dono Falso').first()).toBeVisible({ timeout: 60_000 })

      const lista = await j.evaluate(() => window.api.listarInstalacoes())
      const id = lista.ok ? lista.valor[0].id : ''
      expect(id).not.toBe('')
      const r = await j.evaluate((i) => window.api.instalarInstalacao(i, { atualizar: true }), id)
      expect(r.ok).toBe(true)

      // O assistente mostra o que a API (ou o manifesto antigo) disse, sem gravar nada.
      const baixar = await j.evaluate(() => window.api.listarDownloads())
      expect(baixar.ok && baixar.valor).toHaveLength(1)
      expect(baixar.ok && baixar.valor[0]).toMatchObject({
        titulo: MANUAL.nome,
        arquivo: MANUAL.arquivo,
        tamanho: JAR_MANUAL.length
      })
      const pedidosDeDetalhes = cf.chegaram().filter((p) => p.includes('/mods/files'))
      // Os dados do formato antigo não são gravados, então nos dois formatos o app pergunta uma vez.
      expect(pedidosDeDetalhes.length).toBe(1)

      const pendentes = JSON.parse(
        readFileSync(join(amigo.pasta, 'appData', 'HubSquare', 'downloads-pendentes.json'), 'utf8')
      )
      expect(pendentes.itens[0]).toMatchObject({
        projetoId: formato === 1 ? '' : '1002',
        versaoId: '5002'
      })
      expect(pendentes.itens[0].arquivo).toBeUndefined()
      expect(pendentes.itens[0].sha1).toBeUndefined()
      // Os manifestos guardados na instalação também ficam só com os ids.
      expect(
        procurar(amigo.pasta, [MANUAL.arquivo, MANUAL.sha1, MANUAL.md5, MANUAL.nome, MANUAL.slug])
      ).toEqual([])
    } finally {
      await dono.fechar()
    }
  })
}

test('convite do dono: o .jar baixado à mão vai como ids, sem nome, tamanho, hash nem página', async ({
  abrir,
  simulado
}) => {
  simularCurseForge(simulado!)
  const a = await abrir('app', (p) => {
    const servidor = join(p, 'documents', 'HubSquare', 'servidores', 'Dono Manual')
    mkdirSync(join(servidor, 'mods'), { recursive: true })
    writeFileSync(
      join(servidor, 'hubsquare.json'),
      JSON.stringify({
        nome: 'Dono Manual',
        tipo: 'fabric',
        versao: MC,
        versaoLoader: '0.16.14',
        ram: 2
      })
    )
    writeFileSync(join(servidor, 'mods', MANUAL.arquivo), JAR_MANUAL)
    writeFileSync(
      join(servidor, 'hubsquare-mods.json'),
      JSON.stringify({
        itens: [
          {
            projetoId: '1002',
            versaoId: '5002',
            arquivo: MANUAL.arquivo,
            sha1: '',
            titulo: '',
            versao: '',
            icone: null,
            fonte: 'curseforge',
            manual: true
          }
        ],
        pendentes: []
      })
    )
  })
  const j = a.janela
  await pagina(j, 'Conexão')
  await j.getByRole('tab', { name: 'Convites' }).click()
  const porta = String(20000 + Math.floor(Math.random() * 20000))
  const campoPorta = j.getByLabel('Porta do convite (só leitura)')
  await campoPorta.fill(porta)
  await j.getByRole('button', { name: 'Salvar' }).click()
  await expect(campoPorta).toHaveValue(porta)
  await j.getByRole('button', { name: 'Convidar amigos' }).click()
  const codigo = j.getByText('Código (para ditar ou colar)').locator('..').locator('code')
  await expect(codigo).toContainText(`:${porta}#`)
  const [endereco, token] = (await codigo.textContent())!.trim().split('#')

  const r = await fetch(
    `http://${endereco}/convite/${token.replace(/-/g, '').toUpperCase()}/manifesto.json`
  )
  const manifesto = await r.json()
  expect(manifesto.formato).toBe(2)
  expect(manifesto.manuais).toEqual([{ projetoId: '1002', versaoId: '5002' }])
  // O .jar nunca vai (nem como arquivo, nem como aviso "sem link").
  expect(manifesto.arquivos).toEqual([])
  expect(manifesto.semLink).toEqual([])
  expect(JSON.stringify(manifesto)).not.toContain(MANUAL.arquivo)
  // Nada do CurseForge no disco do dono (o nome do .jar fica só onde o .jar e o registro estão).
  expect(procurar(a.pasta, [MANUAL.sha1, MANUAL.md5, MANUAL.nome, MANUAL.slug])).toEqual([])
})
