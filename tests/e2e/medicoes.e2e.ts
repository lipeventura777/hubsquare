import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { type Locator, type Page } from '@playwright/test'
import {
  area,
  criarServidorPelaTela,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  pngDeTeste,
  test,
  type AppDeTeste
} from './apoio'
import { MC } from './simulado'
import { metadadosDeTeste, zipDeTeste, type LoaderDeTeste } from '../zipDeTeste'

// Medição de desempenho (npm run medir:desempenho). Sem internet: o servidor simulado dos e2e
// responde no lugar dos sites. Cada medida roda 3 vezes, num app novo, e vale a mediana. O
// resultado vai para docs/desempenho/medicoes.md, com a data, o commit e o rótulo (MEDIDA=...).
// PERFIL=1 grava os perfis de CPU da análise dos mods e do Explorar em .teste/perfis/.

const RODADAS = Number(process.env.RODADAS ?? 3)
const PARADO_S = Number(process.env.PARADO_SEGUNDOS ?? 180)
const ROTULO = process.env.MEDIDA ?? 'atual'
const PERFIL = process.env.PERFIL === '1'
// SO_TROCA=1: só a troca de telas (e o Explorar, que vem antes dela); não escreve no medicoes.md.
const SO_TROCA = process.env.SO_TROCA === '1'
const RAIZ = join(__dirname, '..', '..')
const TRABALHO = join(RAIZ, '.teste', 'medicao')
const PERFIS = join(RAIZ, '.teste', 'perfis')
const SAIDA = join(RAIZ, 'docs', 'desempenho', 'medicoes.md')
const NOME = 'Medicao'
const MODS = 150

// 150 .jar com metadados de verdade (Forge antigo e novo, NeoForge e Fabric) e uns 300 KB cada,
// com centenas de entradas, como um modpack.
function gerarJars(pasta: string): void {
  if (existsSync(pasta) && readdirSync(pasta).length === MODS) return
  rmSync(pasta, { recursive: true, force: true })
  mkdirSync(pasta, { recursive: true })
  const loaders: LoaderDeTeste[] = ['forgeAntigo', 'forge', 'neoforge', 'fabric']
  for (let i = 0; i < MODS; i++) {
    const loader = loaders[i % loaders.length]
    const id = `mod${i + 1}`
    const classes = Array.from({ length: 200 }, (_, k) => ({
      nome: `com/exemplo/${id}/Classe${k}.class`,
      dados: randomBytes(1400)
    }))
    const jar = zipDeTeste([
      { nome: 'META-INF/MANIFEST.MF', dados: 'Manifest-Version: 1.0\n' },
      metadadosDeTeste(loader, id),
      ...classes,
      { nome: `assets/${id}/textures.bin`, dados: randomBytes(20_000), guardar: true }
    ])
    writeFileSync(join(pasta, `${id}-${loader}-1.2.3.jar`), jar)
  }
}

// Copia a pasta de um app de teste trocando os caminhos absolutos gravados nos .json.
function copiarApp(origem: string, destino: string): void {
  cpSync(origem, destino, { recursive: true })
  const de = JSON.stringify(origem).slice(1, -1)
  const para = JSON.stringify(destino).slice(1, -1)
  const andar = (p: string): void => {
    for (const n of readdirSync(p)) {
      const c = join(p, n)
      if (statSync(c).isDirectory()) andar(c)
      else if (n.endsWith('.json')) {
        const texto = readFileSync(c, 'utf8')
        if (texto.includes(de)) writeFileSync(c, texto.split(de).join(para))
      }
    }
  }
  andar(destino)
}

const mediana = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

// Funções que mais gastam tempo próprio num perfil de CPU (.cpuprofile do V8).
function maisCaras(perfil: {
  nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number } }[]
  samples: number[]
  timeDeltas: number[]
}): string[] {
  const porNo = new Map(perfil.nodes.map((n) => [n.id, n.callFrame]))
  const tempo = new Map<string, number>()
  perfil.samples.forEach((id, i) => {
    const f = porNo.get(id)
    if (!f || ['(idle)', '(program)', '(root)'].includes(f.functionName)) return
    const arquivo = f.url.split(/[\\/]/).pop() || '(nativo)'
    const chave = `${f.functionName || '(anônima)'} · ${arquivo}:${f.lineNumber + 1}`
    tempo.set(chave, (tempo.get(chave) ?? 0) + (perfil.timeDeltas[i] ?? 0))
  })
  return [...tempo.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, us]) => `${k} (${(us / 1000).toFixed(0)} ms)`)
}

// Perfil de CPU do processo principal (inspector do Node dentro do Electron).
async function perfilPrincipal(a: AppDeTeste, ligar: boolean): Promise<unknown> {
  return a.app.evaluate(async (_, ligar) => {
    const g = globalThis as unknown as Record<string, unknown>
    const req = (process as unknown as { mainModule: NodeJS.Module }).mainModule.require
    if (ligar) {
      const { Session } = req('inspector')
      const s = new Session()
      s.connect()
      g.__perfil = s
      await new Promise((r) => s.post('Profiler.enable', () => s.post('Profiler.start', r)))
      return null
    }
    const s = g.__perfil as { post: (m: string, cb: (e: unknown, r: unknown) => void) => void }
    return new Promise((r) =>
      s.post('Profiler.stop', (_e, res) => r((res as { profile: unknown }).profile))
    )
  }, ligar)
}

async function gravarPerfis(
  nome: string,
  a: AppDeTeste,
  acao: () => Promise<void>
): Promise<string[]> {
  const cdp = await a.janela.context().newCDPSession(a.janela)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.start')
  await perfilPrincipal(a, true)
  await acao()
  const principal = (await perfilPrincipal(a, false)) as Parameters<typeof maisCaras>[0]
  const { profile: tela } = await cdp.send('Profiler.stop')
  mkdirSync(PERFIS, { recursive: true })
  writeFileSync(join(PERFIS, `${ROTULO}-${nome}-principal.cpuprofile`), JSON.stringify(principal))
  writeFileSync(join(PERFIS, `${ROTULO}-${nome}-tela.cpuprofile`), JSON.stringify(tela))
  return [
    `**${nome}, processo principal:**`,
    ...maisCaras(principal).map((l, i) => `${i + 1}. ${l}`),
    '',
    `**${nome}, janela:**`,
    ...maisCaras(tela as Parameters<typeof maisCaras>[0]).map((l, i) => `${i + 1}. ${l}`),
    ''
  ]
}

// O que conta como "pronto" em cada tela.
const painelPronto = (j: Page): Locator => j.getByRole('button', { name: 'Ligar', exact: true })
const instaladosProntos = (j: Page): Locator =>
  j.getByRole('button', { name: new RegExp(`^Plugins[^0-9]*${MODS}$`) })

// Passo 55: o relógio começa no clique que abre o Conteúdo, a partir da Visão geral do servidor
// (um clique, como a barra no Passo 50). Antes, o caminho passava por Servidores e pela linha.
async function abrirInstalados(j: Page): Promise<number> {
  // O app abre no Início: a Visão geral do servidor fica pronta fora do relógio.
  const aba = j.getByTestId('cabecalho-pagina').locator('[data-aba="Conteúdo"]')
  if (!(await aba.count())) await pagina(j, 'Painel')
  await expect(aba).toBeVisible()
  const inicio = Date.now()
  await aba.click()
  await expect(instaladosProntos(j)).toBeVisible({ timeout: 300_000 })
  return Date.now() - inicio
}

// Primeiro card do Explorar com a imagem já desenhada.
async function primeiraImagem(j: Page): Promise<void> {
  await expect
    .poll(
      () =>
        j.evaluate(() =>
          [...document.querySelectorAll<HTMLImageElement>('img[src*="cdn.modrinth.com"]')].some(
            (i) => i.complete && i.naturalWidth > 0
          )
        ),
      { timeout: 120_000, intervals: [25] }
    )
    .toBe(true)
}

test('@medicao desempenho do app', async ({ abrir, simulado }) => {
  test.setTimeout(90 * 60_000)
  const s = simulado!
  // Explorar com 24 resultados por página e ícones no CDN do Modrinth.
  s.responder('api.modrinth.com/v2/search', (q) => {
    const termo = q.get('query') ?? ''
    const offset = Number(q.get('offset') ?? 0)
    const limit = Number(q.get('limit') ?? 24)
    const hits = Array.from({ length: limit }, (_, i) => ({
      project_id: `p${offset + i + 1}`,
      project_type: 'mod',
      slug: `projeto-${offset + i + 1}`,
      author: 'autor',
      title: `${termo || 'Projeto'} ${offset + i + 1}`,
      description: 'Um mod de exemplo para a medição.',
      categories: ['optimization'],
      display_categories: ['optimization'],
      versions: [MC],
      downloads: 1000,
      follows: 10,
      icon_url: `https://cdn.modrinth.com/data/p${offset + i + 1}/projeto.png`,
      client_side: 'optional',
      server_side: 'optional'
    }))
    return { json: { hits, offset, limit, total_hits: 2400 } }
  })
  const icone = pngDeTeste(96, 96)

  const jars = join(TRABALHO, 'jars')
  gerarJars(jars)

  // Um app com um servidor Paper e os 150 .jar em plugins, que cada rodada copia.
  const modelo = join(TRABALHO, 'modelo')
  rmSync(modelo, { recursive: true, force: true })
  {
    const a = await abrir('modelo')
    await criarServidorPelaTela(a.janela, NOME, MC)
    await a.app.close()
    cpSync(jars, join(pastaServidor(a.pasta, NOME), 'plugins'), { recursive: true })
    copiarApp(a.pasta, modelo)
  }
  const abrirCopia = (nome: string, de = modelo): Promise<AppDeTeste> =>
    abrir(nome, (p) => {
      rmSync(p, { recursive: true, force: true })
      copiarApp(de, p)
      const aparencia = join(p, 'appData', 'HubSquare', 'aparencia.json')
      const atual = existsSync(aparencia) ? JSON.parse(readFileSync(aparencia, 'utf8')) : {}
      writeFileSync(
        aparencia,
        JSON.stringify({ ...atual, animacaoFundo: 'completa', vidroLeve: false })
      )
    })
  const comIcones = async (a: AppDeTeste): Promise<void> => {
    await a.app.context().route('https://cdn.modrinth.com/**', async (rota) => {
      await new Promise((r) => setTimeout(r, 40)) // um pouco de rede
      await rota.fulfill({ status: 200, contentType: 'image/png', body: icone })
    })
  }

  const r: Record<string, number[]> = {}
  const anotar = (k: string, v: number): void => void (r[k] ??= []).push(v)
  const perfis: string[] = []

  for (let rodada = 1; rodada <= RODADAS; rodada++) {
    // a. Abrir o app até o Painel com o LIGAR na tela. b. Análise dos 150 mods.
    if (!SO_TROCA) {
      const inicio = Date.now()
      const a = await abrirCopia(`a${rodada}`)
      await expect(painelPronto(a.janela)).toBeVisible({ timeout: 120_000 })
      anotar('abrir', Date.now() - inicio)
      if (PERFIL && rodada === 1) {
        let ms = 0
        perfis.push(
          ...(await gravarPerfis(
            'analise',
            a,
            async () => void (ms = await abrirInstalados(a.janela))
          ))
        )
        anotar('analise', ms)
      } else anotar('analise', await abrirInstalados(a.janela))
      // A mesma lista de novo, na mesma sessão.
      await pagina(a.janela, 'Painel')
      await expect(painelPronto(a.janela)).toBeVisible()
      anotar('analiseDeNovo', await abrirInstalados(a.janela))
      await a.app.close()
      // Reabrir o app na mesma pasta: o que ficou guardado em disco vale?
      const b = await abrirCopia(`b${rodada}`, a.pasta)
      await expect(painelPronto(b.janela)).toBeVisible({ timeout: 120_000 })
      anotar('analiseReaberto', await abrirInstalados(b.janela))
    }
    // c. Explorar até a primeira imagem, e uma busca. d. Troca entre as telas.
    {
      const a = await abrirCopia(`c${rodada}`)
      await comIcones(a)
      const j = a.janela
      await expect(painelPronto(j)).toBeVisible({ timeout: 120_000 })
      // Passo 60: o relógio começa no clique em Explorar na barra. Com um servidor só, ele já vem
      // como destino (antes, começava na escolha do servidor em "Instalando em").
      const abrirExplorar = async (): Promise<number> => {
        const inicio = Date.now()
        await j.locator('[data-nav="Explorar"]').click()
        await primeiraImagem(j)
        return Date.now() - inicio
      }
      if (PERFIL && rodada === 1) {
        let ms = 0
        perfis.push(
          ...(await gravarPerfis('explorar', a, async () => void (ms = await abrirExplorar())))
        )
        anotar('explorar', ms)
      } else anotar('explorar', await abrirExplorar())
      const busca = j.getByRole('textbox', { name: /^Procurar/ })
      await busca.fill('Sodium')
      const inicio = Date.now()
      await busca.press('Enter')
      await expect(j.getByText('Sodium 1', { exact: true }).first()).toBeVisible({
        timeout: 60_000
      })
      await primeiraImagem(j)
      anotar('busca', Date.now() - inicio)

      const telas: [string, () => Locator][] = [
        ['Opções', () => j.getByTestId('opcoes-do-servidor')],
        ['Jogadores', () => j.getByRole('tab', { name: 'Todos', exact: true })],
        ['Painel', () => painelPronto(j)],
        ['Console', () => j.getByRole('combobox', { name: 'Comando do servidor' })]
      ]
      const trocas: number[] = []
      for (const [tela, pronta] of telas) {
        const t0 = Date.now()
        await pagina(j, tela)
        await expect(pronta()).toBeVisible()
        trocas.push(Date.now() - t0)
      }
      const t0 = Date.now()
      await area(j, 'PlaySquare')
      await expect(j.getByRole('button', { name: /^(jogar|instalar)$/i }).first()).toBeVisible()
      trocas.push(Date.now() - t0)
      const t1 = Date.now()
      await area(j, 'ServSquare')
      await expect(j.locator('[data-nav="Servidores"][aria-current="page"]')).toBeVisible()
      trocas.push(Date.now() - t1)
      anotar('troca', mediana(trocas))
      // Passo 63: do clique em Desligar até o Ligar ser aceito (servidor falso; o Java de verdade
      // salvando o mundo fica no teste @lento religar.e2e.ts). Tenta o Ligar a cada 25 ms.
      if (!SO_TROCA) {
        await ligarServidorFalso(a)
        await pagina(j, 'Painel')
        const botao = j.getByTestId('ligar-desligar')
        await botao.click()
        await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
        const t2 = Date.now()
        await botao.click()
        await expect
          .poll(async () => (await j.evaluate(() => window.api.ligar())).ok, {
            timeout: 120_000,
            intervals: [25]
          })
          .toBe(true)
        anotar('religar', Date.now() - t2)
        await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
        await botao.click()
        await expect(botao).toHaveText('Ligar', { timeout: 60_000 })
      }
      await a.app.close()
    }
    // e. Memória depois de 3 min parado e CPU com o fundo animado.
    if (!SO_TROCA) {
      const a = await abrirCopia(`e${rodada}`)
      const j = a.janela
      await expect(painelPronto(j)).toBeVisible({ timeout: 120_000 })
      await j.waitForTimeout(PARADO_S * 1000)
      const mem = await a.app.evaluate(({ app }) => {
        const m = app.getAppMetrics()
        const soma = (tipo: string): number =>
          m.filter((x) => x.type === tipo).reduce((t, x) => t + x.memory.workingSetSize, 0) / 1024
        return { principal: soma('Browser'), janela: soma('Tab') }
      })
      anotar('memPrincipal', Math.round(mem.principal))
      anotar('memJanela', Math.round(mem.janela))
      const cpu = async (): Promise<number> => {
        const medir = (): Promise<number> =>
          a.app.evaluate(({ app }) =>
            app
              .getAppMetrics()
              .filter((x) => ['Browser', 'Tab', 'GPU'].includes(x.type))
              .reduce((t, x) => t + x.cpu.percentCPUUsage, 0)
          )
        await medir() // zera a contagem
        await j.waitForTimeout(10_000)
        return medir()
      }
      const janela = (acao: 'focus' | 'minimize' | 'blur' | 'restore'): Promise<void> =>
        a.app.evaluate(({ BrowserWindow }, acao) => {
          BrowserWindow.getAllWindows()[0][acao]()
        }, acao)
      await janela('focus')
      anotar('cpuNaTela', Math.round((await cpu()) * 10) / 10)
      await janela('minimize')
      await j.waitForTimeout(2000)
      anotar('cpuMinimizado', Math.round((await cpu()) * 10) / 10)
      await janela('restore')
      await janela('blur')
      await j.waitForTimeout(35_000) // o fundo pausa depois de 30 s sem foco
      anotar('cpuSemFoco', Math.round((await cpu()) * 10) / 10)
      await a.app.close()
    }
  }

  if (SO_TROCA) return console.log(`troca: ${mediana(r.troca)} ms (${r.troca.join(' · ')})`)
  const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: RAIZ,
    encoding: 'utf8'
  }).trim()
  const sujo = execFileSync('git', ['status', '--porcelain', '--', 'src'], {
    cwd: RAIZ,
    encoding: 'utf8'
  }).trim()
  const linhas: [string, string, string][] = [
    ['abrir', 'Abrir o app até o Painel usável', 'ms'],
    ['analise', `Analisar ${MODS} .jar (Mods › Instalados, app recém-aberto)`, 'ms'],
    ['analiseDeNovo', 'A mesma lista de novo, na mesma sessão', 'ms'],
    ['analiseReaberto', 'A mesma lista depois de reabrir o app', 'ms'],
    ['explorar', 'Abrir o Explorar até a primeira imagem', 'ms'],
    ['busca', 'Uma busca no Explorar até a primeira imagem', 'ms'],
    ['troca', 'Troca entre telas e áreas (mediana)', 'ms'],
    ['religar', 'Desligar até poder religar (servidor falso, mundo pequeno)', 'ms'],
    ['memPrincipal', `Memória do processo principal depois de ${PARADO_S} s parado`, 'MB'],
    ['memJanela', `Memória da janela depois de ${PARADO_S} s parado`, 'MB'],
    ['cpuNaTela', 'CPU com o fundo animado na tela (10 s)', '%'],
    ['cpuMinimizado', 'CPU com a janela minimizada (10 s)', '%'],
    ['cpuSemFoco', 'CPU com a janela fora de foco (10 s)', '%']
  ]
  mkdirSync(join(SAIDA, '..'), { recursive: true })
  if (!existsSync(SAIDA))
    writeFileSync(
      SAIDA,
      '# Medições de desempenho\n\nGerado por `npm run medir:desempenho`. Cada medida roda 3 vezes, num app novo, sem internet (servidor simulado dos testes). Vale a mediana; entre colchetes, as 3 rodadas.\n'
    )
  appendFileSync(
    SAIDA,
    [
      '',
      `## ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · ${commit}${sujo ? ' (com mudanças não salvas em src)' : ''} · ${ROTULO}`,
      '',
      '| Medida | Mediana | Rodadas |',
      '| --- | --- | --- |',
      ...linhas.map(
        ([k, nome, un]) =>
          `| ${nome} | ${mediana(r[k] ?? [0])} ${un} | ${(r[k] ?? []).join(' · ')} |`
      ),
      '',
      ...(perfis.length
        ? ['### Funções que mais gastam tempo (perfil de CPU, 1ª rodada)', '', ...perfis]
        : []),
      ''
    ].join('\n')
  )
})
