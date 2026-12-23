import {
  test as base,
  expect,
  _electron,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { iniciarSimulado, type Simulado } from './simulado'
import {
  completarRota,
  deAntigo,
  itemAtivo,
  type AreaDaRota,
  type Rota
} from '../../src/shared/navegacaoRegras'

// Abre o HubSquare compilado (out/) numa pasta de teste nova em .teste/e2e/, que some no fim.
// Nunca usa as pastas reais (HUBSQUARE_DADOS), nunca vai à internet no modo rápido
// (HUBSQUARE_DOWNLOADS + bloqueio de rede) e nunca abre o launcher nem a Microsoft Store: a
// abertura é interceptada e só anotada.

const RAIZ = join(__dirname, '..', '..')
const PASTAS = join(RAIZ, '.teste', 'e2e')

export interface AppDeTeste {
  app: ElectronApplication
  janela: Page
  pasta: string
  // O que o app tentou abrir como launcher (MinecraftLauncher.exe, explorer.exe, ms-windows-store).
  aberturas: () => Promise<string[]>
  // Pedidos do processo principal para fora da máquina/rede local.
  redeExterna: () => Promise<string[]>
  // Troca o diálogo "Abrir arquivo" do Windows por uma resposta pronta.
  escolherArquivo: (caminho: string) => Promise<void>
  // Troca o diálogo "Salvar como" por um caminho pronto (passo 40).
  salvarEm: (caminho: string) => Promise<void>
  // O que o app mandou para a Lixeira (o Windows não é tocado: a pasta vai para lixeira-simulada).
  lixeira: () => Promise<string[]>
  // Instalador do Forge/NeoForge de mentira: escreve a versão `id` (json) e o perfil `perfil` que o
  // instalador de verdade cria no launcher. `instaladorChamado` devolve os argumentos recebidos.
  instaladorFalso: (cfg: { id: string; versao: unknown; perfil: string }) => Promise<void>
  instaladorChamado: () => Promise<string[][]>
}

// Um MinecraftLauncher.exe falso (arquivo vazio) e o launcher_profiles.json com perfis antigos.
export function prepararLauncherFalso(pasta: string): Record<string, unknown> {
  const exe = join(pasta, 'pf86', 'Minecraft Launcher', 'MinecraftLauncher.exe')
  mkdirSync(join(exe, '..'), { recursive: true })
  writeFileSync(exe, '')
  const perfis = {
    profiles: {
      antigo1: { name: 'Meu 1.20', type: 'custom', lastVersionId: '1.20.4', icon: 'Grass' },
      antigo2: { name: '', type: 'latest-release', lastVersionId: 'latest-release' }
    },
    settings: { locale: 'pt-BR' },
    version: 3
  }
  const minecraft = join(pasta, 'appData', '.minecraft')
  mkdirSync(minecraft, { recursive: true })
  writeFileSync(join(minecraft, 'launcher_profiles.json'), JSON.stringify(perfis, null, 2))
  return perfis
}

async function abrirApp(
  pasta: string,
  simulado: Simulado | null,
  log: string[],
  argumentos: string[] = [],
  semAnimacao = false
): Promise<AppDeTeste> {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v
  delete env.ELECTRON_RUN_AS_NODE
  Object.assign(env, {
    HUBSQUARE_DADOS: pasta,
    'ProgramFiles(x86)': join(pasta, 'pf86'),
    ProgramFiles: join(pasta, 'pf'),
    TEMP: join(pasta, 'temp'),
    TMP: join(pasta, 'temp')
  })
  if (simulado) env.HUBSQUARE_DOWNLOADS = simulado.url
  // As pastas de teste começam vazias, como numa instalação nova. Os testes seguem no tema
  // Minecraft (o de quem já usa o app); tema.e2e.ts troca isso para testar a instalação nova.
  env.HUBSQUARE_TEMA_INICIAL ??= 'minecraft'
  mkdirSync(join(pasta, 'temp'), { recursive: true })

  // Com duas instâncias (dono e amigo), a segunda janela fica coberta pela primeira e o Chromium
  // para de renderizar quadros dela: o clique do Playwright espera o quadro e trava. Estes
  // parâmetros mantêm as janelas cobertas renderizando (só nos testes).
  const naoSuspender = [
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-background-timer-throttling',
    // Dono e amigo no mesmo runner: sem o fundo animado ("reduzir movimento") para o processador
    // não faltar e o servidor do convite responder dentro dos 5 s do amigo.
    ...(semAnimacao ? ['--force-prefers-reduced-motion'] : [])
  ]
  const app = await _electron.launch({
    args: [...naoSuspender, RAIZ, ...argumentos],
    cwd: RAIZ,
    env
  })
  app.process().stdout?.on('data', (d) => log.push(`[principal] ${d}`))
  app.process().stderr?.on('data', (d) => log.push(`[principal:erro] ${d}`))

  await app.evaluate(({ shell }, bloquear) => {
    const g = globalThis as unknown as Record<string, unknown>
    const req = (process as unknown as { mainModule: NodeJS.Module }).mainModule.require
    const cp = req('child_process')
    const { EventEmitter } = req('events')
    const aberturas: string[] = []
    const rede: string[] = []
    g.__aberturas = aberturas
    g.__rede = rede
    // Links e "Abrir pasta" só ficam anotados: nada abre navegador ou Explorer no teste.
    shell.openExternal = async (url: string) => void aberturas.push(`openExternal ${url}`)
    shell.openPath = async (p: string) => (aberturas.push(`openPath ${p}`), '')
    shell.showItemInFolder = (p: string) => void aberturas.push(`showItemInFolder ${p}`)
    // Passo 40: a Lixeira do Windows nunca é usada no teste. O app chama trashItem com o caminho de
    // sempre; aqui o caminho fica anotado e a pasta ou o arquivo vai para "lixeira-simulada".
    const lixeira: string[] = []
    g.__lixeira = lixeira
    shell.trashItem = async (p: string) => {
      const fs = req('fs')
      const caminho = req('path')
      lixeira.push(p)
      const destino = caminho.join(
        String(process.env.HUBSQUARE_DADOS),
        'lixeira-simulada',
        `${lixeira.length}-${caminho.basename(p)}`
      )
      fs.mkdirSync(caminho.dirname(destino), { recursive: true })
      fs.renameSync(p, destino)
    }
    const spawnOriginal = cp.spawn
    cp.spawn = function (cmd: string, args: string[] = [], ...resto: unknown[]) {
      const texto = [cmd, ...args].join(' ')
      if (/MinecraftLauncher\.exe$|explorer\.exe$|ms-windows-store/i.test(texto)) {
        aberturas.push(texto)
        const falso = new EventEmitter()
        Object.assign(falso, { unref: () => {} })
        setImmediate(() => falso.emit('spawn'))
        return falso
      }
      // Passo 63: o powercfg e a leitura da bateria nunca rodam de verdade no teste (mudariam a
      // ação da tampa deste PC). O powercfg falso guarda os valores e anota as chamadas; a bateria
      // vem de __bateria (0 = PC de mesa, o padrão).
      if (
        /powercfg\.exe$/i.test(cmd) ||
        (/powershell\.exe$/i.test(cmd) && args.join(' ').includes('Win32_Battery'))
      ) {
        const { PassThrough } = req('stream')
        const filho = new EventEmitter()
        const stdout = new PassThrough()
        Object.assign(filho, { stdout, stderr: new PassThrough() })
        const plano = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'
        g.__tampa ??= { ac: 1, dc: 1 }
        g.__powercfg ??= []
        const tampa = g.__tampa as { ac: number; dc: number }
        let saida = ''
        if (/powershell/i.test(cmd)) saida = String(g.__bateria ?? 0)
        else {
          ;(g.__powercfg as string[][]).push(args)
          if (args[0] === '/qh')
            saida = `GUID: ${plano}\n  0x0000000${tampa.ac}\n  0x0000000${tampa.dc}\n`
          else if (args[0] === '/getactivescheme') saida = `GUID: ${plano}`
          else if (args[0] === '/setacvalueindex') tampa.ac = Number(args[4])
          else if (args[0] === '/setdcvalueindex') tampa.dc = Number(args[4])
        }
        // O close só depois da saída inteira, como num processo de verdade.
        stdout.on('end', () => filho.emit('close', 0))
        setImmediate(() => stdout.end(saida))
        return filho
      }
      // Passo 73: o "java.exe -version" do Java recém-baixado. O do teste é um arquivo falso.
      if (/java\.exe$/i.test(cmd) && args.join(' ') === '-version') {
        const filho = new EventEmitter()
        setImmediate(() => filho.emit('close', 0))
        return filho
      }
      // Instalador de Forge/NeoForge falso (passo 40): só quando o teste pede (instaladorFalso).
      // O java.exe recebe "--installClient <.minecraft>": a versão pronta e o perfil que o
      // instalador de verdade cria no launcher são escritos aqui, e a saída é 0.
      if (g.__instaladorFalso && /java\.exe$/i.test(cmd) && args.includes('--installClient')) {
        const { PassThrough } = req('stream')
        const fs = req('fs')
        const caminho = req('path')
        const filho = new EventEmitter()
        Object.assign(filho, { stdout: new PassThrough(), stderr: new PassThrough() })
        const cfg = g.__instaladorFalso as { id: string; versao: unknown; perfil: string }
        ;(g.__instaladorArgs as string[][]).push(args)
        const mc = args[args.indexOf('--installClient') + 1]
        fs.mkdirSync(caminho.join(mc, 'versions', cfg.id), { recursive: true })
        fs.writeFileSync(
          caminho.join(mc, 'versions', cfg.id, `${cfg.id}.json`),
          JSON.stringify(cfg.versao)
        )
        const arqPerfis = caminho.join(mc, 'launcher_profiles.json')
        const perfis = JSON.parse(fs.readFileSync(arqPerfis, 'utf8'))
        perfis.profiles[cfg.perfil] = { name: cfg.perfil, lastVersionId: cfg.id, type: 'custom' }
        fs.writeFileSync(arqPerfis, JSON.stringify(perfis))
        setTimeout(() => filho.emit('close', 0), 50)
        return filho
      }
      // Servidor de Minecraft falso (passo 39): só quando o teste pede (ligarServidorFalso) e só o
      // java.exe do servidor (o "-Dstdout.encoding" é o que o app põe). Instaladores e o gerador
      // de relatórios do Java passam direto.
      if (
        g.__servidorFalsoAtivo &&
        /java\.exe$/i.test(cmd) &&
        args.includes('-Dstdout.encoding=UTF-8')
      ) {
        const { PassThrough } = req('stream')
        const filho = new EventEmitter()
        const stdout = new PassThrough()
        const stderr = new PassThrough()
        const stdin = new PassThrough()
        // Um pid que existe: o medidor de CPU e RAM do app lê o processo e para quando o servidor fecha.
        Object.assign(filho, { stdout, stderr, stdin, pid: process.pid, kill: () => sair(1) })
        const online = new Set<string>()
        const comandos: string[] = []
        const hora = (): string => new Date().toTimeString().slice(0, 8)
        const linha = (texto: string): void => void stdout.write(`[${hora()} INFO]: ${texto}\n`)
        let fechado = false
        function sair(codigo: number): void {
          if (fechado) return
          fechado = true
          setTimeout(() => filho.emit('close', codigo), 50)
        }
        const config = g.__servidorFalsoConfig as {
          respostas: [string, string][]
          travamentos?: { arquivo: string; linhas: string[] }[]
          pararEm?: number | null
        }
        let pendente = ''
        stdin.on('data', (d: Buffer) => {
          pendente += d.toString()
          const partes = pendente.split('\n')
          pendente = partes.pop() ?? ''
          for (const bruto of partes) {
            const cmd = bruto.trim().replace(/^\//, '')
            if (!cmd) continue
            comandos.push(cmd)
            if (cmd === 'stop') {
              linha('Stopping server')
              // Passo 63: salvar o mundo leva um tempo (pararEm ms); null = nunca termina sozinho.
              if (config.pararEm === null) continue
              setTimeout(() => sair(0), config.pararEm ?? 0)
            } else if (/^(minecraft:)?list$/.test(cmd)) {
              linha(
                `There are ${online.size} of a max of 20 players online: ${[...online].join(', ')}`
              )
            } else {
              const achou = config.respostas.find(([re]) => new RegExp(re).test(cmd))
              if (achou) {
                const m = new RegExp(achou[0]).exec(cmd)!
                for (const l of achou[1].split('\n'))
                  linha(l.replace(/\$(\d)/g, (_, n) => m[Number(n)] ?? ''))
              } else linha('Unknown or incomplete command, see below for error')
            }
          }
        })
        g.__servidorFalso = {
          entrar: (nome: string) => (online.add(nome), linha(`${nome} joined the game`)),
          sair: (nome: string) => (online.delete(nome), linha(`${nome} left the game`)),
          linha,
          cair: (codigo: number) => sair(codigo),
          comandos: () => [...comandos],
          jogadores: () => [...online]
        }
        // Como o servidor de verdade, cria o mundo (a pasta do level-name com o level.dat).
        const fs = req('fs')
        const { mkdirSync, readFileSync, writeFileSync } = fs
        const { join } = req('path')
        const cwd = String((resto[0] as { cwd?: string } | undefined)?.cwd ?? '')
        let nivel = 'world'
        try {
          nivel =
            /^level-name=(.*)$/m
              .exec(readFileSync(join(cwd, 'server.properties'), 'utf8'))?.[1]
              .trim() || 'world'
        } catch {
          // sem server.properties: o nome padrão
        }
        mkdirSync(join(cwd, nivel), { recursive: true })
        writeFileSync(join(cwd, nivel, 'level.dat'), 'level.dat falso')
        // Passo 41: um mod "que trava": se o .jar estiver em mods, o servidor falso escreve o erro
        // que ele causaria (as linhas vêm do teste) e fecha com código 1, como o de verdade.
        const trava = (config.travamentos ?? []).find((x) =>
          fs.existsSync(join(cwd, 'mods', x.arquivo))
        )
        setTimeout(() => {
          linha('Starting minecraft server version falso')
          if (trava) {
            for (const l of trava.linhas)
              stdout.write(`${l}
`)
            sair(1)
          } else linha('Done (0.5s)! For help, type "help"')
        }, 300)
        return filho
      }
      return spawnOriginal.call(this, cmd, args, ...resto)
    }
    const fetchOriginal = globalThis.fetch
    globalThis.fetch = (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada instanceof Request ? entrada.url : entrada)
      const local =
        /^https?:\/\/(127\.|localhost|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|26\.|100\.)/.test(
          url
        )
      if (!local) {
        rede.push(url)
        if (bloquear) return Promise.reject(new Error(`rede externa bloqueada no teste: ${url}`))
      }
      return fetchOriginal(entrada, init)
    }
  }, !!simulado)

  const janela = await app.firstWindow()
  janela.on('console', (m) => log.push(`[tela:${m.type()}] ${m.text()}`))
  janela.on('pageerror', (e) => log.push(`[tela:exceção] ${e.message}`))
  // A tela só carrega o que é do próprio app; imagens de CDNs etc. ficam de fora no teste.
  await app.context().route('**/*', (rota) => {
    const url = rota.request().url()
    if (
      /^(file|data|blob|devtools|chrome-extension|hubsquare-fundo):|^https?:\/\/(127\.0\.0\.1|localhost)/.test(
        url
      )
    ) {
      return rota.continue()
    }
    log.push(`[tela:bloqueado] ${url}`)
    return rota.abort()
  })
  await janela.waitForLoadState('domcontentloaded')

  return {
    app,
    janela,
    pasta,
    aberturas: () =>
      app.evaluate(() => (globalThis as unknown as { __aberturas: string[] }).__aberturas),
    redeExterna: () => app.evaluate(() => (globalThis as unknown as { __rede: string[] }).__rede),
    escolherArquivo: (caminho) =>
      app.evaluate(({ dialog }, c) => {
        dialog.showOpenDialog = (async () => ({
          canceled: false,
          filePaths: [c]
        })) as typeof dialog.showOpenDialog
      }, caminho),
    salvarEm: (caminho) =>
      app.evaluate(({ dialog }, c) => {
        dialog.showSaveDialog = (async () => ({
          canceled: false,
          filePath: c
        })) as typeof dialog.showSaveDialog
      }, caminho),
    lixeira: () => app.evaluate(() => (globalThis as unknown as { __lixeira: string[] }).__lixeira),
    instaladorFalso: (cfg) =>
      app.evaluate((_, c) => {
        const g = globalThis as unknown as Record<string, unknown>
        g.__instaladorFalso = c
        g.__instaladorArgs = []
      }, cfg),
    instaladorChamado: () =>
      app.evaluate(
        () => (globalThis as unknown as { __instaladorArgs: string[][] }).__instaladorArgs ?? []
      )
  }
}

// ---------- Servidor de Minecraft falso (passo 39) ----------
// O modo rápido não tem Java de verdade: o app liga o "servidor" de mentira abaixo, que escreve as
// mesmas linhas do Paper (Done, joined/left the game, resposta do list) e responde os comandos que
// o teste cadastrar em `respostas` ([expressão do comando, linha de resposta com $1, $2...]).
// Cada teste liga o seu; sem isso, o spawn do java.exe segue como sempre.
export type Resposta = [string, string]
export interface ServidorFalso {
  entrar: (nome: string) => Promise<void>
  sair: (nome: string) => Promise<void>
  linha: (texto: string) => Promise<void>
  cair: (codigo: number) => Promise<void>
  // O que o app mandou para o servidor (a linha digitada ou montada, sem a barra).
  comandos: () => Promise<string[]>
  jogadores: () => Promise<string[]>
}

export async function ligarServidorFalso(
  a: AppDeTeste,
  respostas: Resposta[] = [],
  // Passo 41: com o .jar `arquivo` na pasta mods, o servidor falso trava com estas linhas.
  travamentos: { arquivo: string; linhas: string[] }[] = [],
  // Passo 63: ms entre o "stop" e o Java fechar (salvando o mundo); null = não fecha sozinho.
  pararEm: number | null = 0
): Promise<ServidorFalso> {
  await a.app.evaluate(
    (_, [r, trava, parar]) => {
      const g = globalThis as unknown as Record<string, unknown>
      g.__servidorFalsoAtivo = true
      g.__servidorFalsoConfig = { respostas: r, travamentos: trava, pararEm: parar }
    },
    [respostas, travamentos, pararEm] as const
  )
  const fazer = <T>(f: string, ...args: unknown[]): Promise<T> =>
    a.app.evaluate(
      (_, [nome, valores]) => {
        const s = (
          globalThis as unknown as Record<string, Record<string, (...x: unknown[]) => unknown>>
        ).__servidorFalso
        return s[nome as string](...(valores as unknown[]))
      },
      [f, args] as [string, unknown[]]
    ) as Promise<T>
  return {
    entrar: (n) => fazer<void>('entrar', n),
    sair: (n) => fazer<void>('sair', n),
    linha: (t) => fazer<void>('linha', t),
    cair: (c) => fazer<void>('cair', c),
    comandos: () => fazer<string[]>('comandos'),
    jogadores: () => fazer<string[]>('jogadores')
  }
}

export const test = base.extend<{
  simulado: Simulado | null
  abrir: (
    nome?: string,
    preparar?: (pasta: string) => void,
    argumentos?: string[]
  ) => Promise<AppDeTeste>
}>({
  // Rápido: internet simulada. Lento (@lento): proxy para a internet de verdade com cache.
  // eslint-disable-next-line no-empty-pattern -- o Playwright exige o objeto de fixtures aqui
  simulado: async ({}, usar, info) => {
    const s = await iniciarSimulado(info.project.name === 'lento' ? 'proxy' : 'falso')
    await usar(s)
    await s.fechar()
    if (info.project.name !== 'lento') {
      expect(s.desconhecidos, 'pedidos que o servidor simulado não conhece').toEqual([])
    }
  },

  abrir: async ({ simulado }, usar, info) => {
    const abertos: { a: AppDeTeste; log: string[]; nome: string }[] = []
    await usar(async (nome = 'app', preparar, argumentos) => {
      const pasta = join(
        PASTAS,
        `${info.title.replace(/[^\w]+/g, '-').slice(0, 40)}-${nome}-${randomUUID().slice(0, 8)}`
      )
      mkdirSync(pasta, { recursive: true })
      // Fase I1: o app abre em português, como uma instalação que já escolheu o idioma. Quem
      // testa a primeira abertura apaga este arquivo no preparar.
      mkdirSync(join(pasta, 'appData', 'HubSquare'), { recursive: true })
      writeFileSync(join(pasta, 'appData', 'HubSquare', 'idioma.json'), '{"idioma":"pt-BR"}')
      preparar?.(pasta)
      const log: string[] = []
      const a = await abrirApp(
        pasta,
        simulado,
        log,
        argumentos,
        ['dono', 'amigo', 'bia', 'segunda'].includes(nome)
      )
      abertos.push({ a, log, nome })
      return a
    })
    const falhou = info.status !== info.expectedStatus
    for (const { a, log, nome } of abertos) {
      if (falhou) {
        await a.janela.screenshot({ path: info.outputPath(`falha-${nome}.png`) }).catch(() => {})
        const erros = join(a.pasta, 'appData', 'HubSquare', 'logs', 'erros.log')
        if (existsSync(erros)) copyFileSync(erros, info.outputPath(`erros-${nome}.log`))
      }
      const externos = info.project.name === 'lento' ? [] : await a.redeExterna().catch(() => [])
      const aberturas = await a.aberturas().catch(() => [])
      await a.app.close().catch(() => {})
      if (falhou) writeFileSync(info.outputPath(`log-${nome}.txt`), log.join('\n'))
      rmSync(a.pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
      expect(externos, 'o app foi à internet no modo rápido').toEqual([])
      expect(
        aberturas.filter((t) => /explorer\.exe|ms-windows-store/i.test(t)),
        'tentativa de abrir a Microsoft Store ou um app da Store'
      ).toEqual([])
    }
  }
})

export { expect }

// Atalhos de tela (Passo 54). Os testes ainda falam nas telas antigas ("Mods", "Opções"...) e na
// área de antes (ServSquare ou PlaySquare); aqui cada nome vira a rota nova (deAntigo) e o
// caminho até ela é feito com cliques de verdade: barra lateral, abas da página e divisões.
const areaDaJanela = new WeakMap<Page, AreaDaRota>()

export async function irParaRota(j: Page, rota: Rota): Promise<void> {
  const r = completarRota(rota)
  // Passo 60: o Explorar abre no último destino da barra lateral; o servidor é escolhido antes.
  if (r.pagina === 'Explorar' && r.aba === 'servidor') {
    await j.evaluate(() => localStorage.setItem('hubsquare:destinoExplorar', 'servidor'))
  }
  await j.locator(`[data-nav="${itemAtivo(r)}"]`).click()
  if (r.pagina === 'Servidor') {
    await j.locator('[data-testid="abrir-servidor"][data-ativo]').click()
  }
  if (r.pagina === 'Instalação') {
    // Passo 74: abre a instalação lembrada, como a antiga página Jogar (a escolhida ou a primeira).
    const lembrada = await j.evaluate(() => localStorage.getItem('hubsquare:instalacaoEscolhida'))
    const cartao = j.locator(`[data-testid="cartao-instalacao"][data-id="${lembrada}"]`)
    await j.locator('[data-testid="abrir-item"]').first().waitFor()
    await (
      lembrada && (await cartao.count())
        ? cartao.getByTestId('abrir-item')
        : j.locator('[data-testid="abrir-item"]').first()
    ).click()
  }
  if (r.pagina === 'Explorar') {
    if (r.aba === 'servidor') {
      await expect(
        j.getByTestId('cartao-destino').getByText('Servidor', { exact: true })
      ).toBeVisible()
    }
    // Passo 75: o Visual tem uma divisão só (Skins), sem chip no cabeçalho.
  } else if (r.aba && r.pagina !== 'Visual') {
    await j.getByTestId('cabecalho-pagina').locator(`[data-aba="${r.aba}"]`).click()
  }
  if (r.secao && r.pagina !== 'Explorar') {
    await j.locator(`[data-secao="${r.secao}"]`).first().click()
  }
  // Passo 57: nas Configurações do app o sub é um grupo da lista (rola até ele); o Fundo abre as
  // escolhas embaixo da linha.
  if (r.sub && r.pagina === 'Configurações') {
    const grupo = j.locator(`[data-grupo="${r.sub}"]`)
    await grupo.scrollIntoViewIfNeeded()
    if (r.sub === 'Fundo' && !(await j.getByTestId('escolha-do-fundo').count())) {
      await grupo.getByRole('button', { name: 'Escolher fundo' }).click()
    }
  } else if (r.sub) await j.locator(`[data-secao="${r.sub}"]`).last().click()
}

// Todas as páginas (as da barra, mais Servidor e Instalação quando existem) e, em cada uma, todas
// as abas do cabeçalho e as seções da lista lateral (Configurações). `visitar` recebe o caminho.
export async function visitarTelas(
  j: Page,
  visitar: (caminho: string) => Promise<void>
): Promise<void> {
  const paginas: Rota[] = [
    { pagina: 'Início' },
    { pagina: 'Servidores' },
    { pagina: 'Servidor' },
    { pagina: 'Instalações' },
    { pagina: 'Instalação' },
    { pagina: 'Explorar', aba: 'jogo' },
    { pagina: 'Explorar', aba: 'servidor' },
    { pagina: 'Visual' },
    { pagina: 'Configurações' }
  ]
  const nomes = (seletor: string, atributo: string): Promise<string[]> =>
    j
      .locator(seletor)
      .evaluateAll((els, a) => [...new Set(els.map((e) => e.getAttribute(a)!))], atributo)
  for (const r of paginas) {
    if (!(await j.locator(`[data-nav="${itemAtivo(r)}"]`).count())) continue // modo amigo
    await j.locator(`[data-nav="${itemAtivo(r)}"]`).click()
    if (r.pagina === 'Servidor' && !(await j.getByTestId('abrir-servidor').count())) continue
    if (r.pagina === 'Instalação' && !(await j.getByTestId('abrir-item').count())) continue
    if (r.pagina === 'Explorar' && r.aba === 'servidor') {
      if (!(await j.getByRole('combobox', { name: 'Instalando em' }).count())) continue
    }
    await irParaRota(j, r)
    await j.waitForTimeout(300) // a página anterior termina de sair
    const abas =
      r.pagina === 'Explorar'
        ? []
        : await nomes('[data-testid="cabecalho-pagina"] [data-aba]', 'data-aba')
    for (const aba of abas.length ? abas : [undefined]) {
      if (aba)
        await j.locator(`[data-testid="cabecalho-pagina"] [data-aba="${aba}"]`).last().click()
      const base = [r.pagina, r.pagina === 'Explorar' ? r.aba : aba].filter(Boolean).join(' › ')
      const secoes = await nomes('[data-testid="lista-de-secoes"] [data-secao]', 'data-secao')
      if (!secoes.length) {
        await visitar(base)
        continue
      }
      for (const secao of secoes) {
        await j.locator(`[data-testid="lista-de-secoes"] [data-secao="${secao}"]`).click()
        await visitar(`${base} › ${secao}`)
      }
    }
  }
}

export const area = async (j: Page, nome: 'ServSquare' | 'PlaySquare'): Promise<void> => {
  const a = nome === 'PlaySquare' ? 'play' : 'serv'
  areaDaJanela.set(j, a)
  await irParaRota(
    j,
    a === 'play' ? { pagina: 'Instalação', aba: 'Visão geral' } : { pagina: 'Servidor' }
  )
}
// Dono e amigo como duas instâncias no mesmo runner do GitHub: o app do amigo não recebe a resposta
// do servidor do convite (conexão e fetch funcionam fora do fluxo; causa no runner ainda aberta,
// docs/pendencias/ci-convite.md). Esses testes rodam no PC (npm run test:e2e) e ficam fora do CI.
export const soNoPc = (): void =>
  test.skip(!!process.env.GITHUB_ACTIONS, 'dono e amigo no mesmo runner do GitHub: roda só no PC')

export const pagina = async (j: Page, nome: string, aba?: string): Promise<void> => {
  const a = areaDaJanela.get(j) ?? 'serv'
  const outra = a === 'serv' ? 'play' : 'serv'
  // Nome que só existe na outra área (ex.: "Ajustes do jogo"), ou cujo item não está na barra
  // (Servidores no modo amigo): vale o da outra área.
  const r = deAntigo(a, nome, aba)
  // Importar e trocar o software recarregam a janela: sem a barra na tela, a contagem abaixo daria
  // zero e o teste iria parar no Início.
  await j.locator('[data-nav="Início"]').waitFor()
  const semItem = !(await j.locator(`[data-nav="${itemAtivo(completarRota(r))}"]`).count())
  return irParaRota(j, r.pagina === 'Início' || semItem ? deAntigo(outra, nome, aba) : r)
}

// Passo 74: a antiga fileira "Suas instalações" do Jogar virou a grade de Instalações. Abre a
// instalação pelo cartão e espera a Visão geral com o JOGAR.
export async function abrirInstalacao(j: Page, nome: string | RegExp): Promise<void> {
  await j.locator('[data-nav="Instalações"]').click()
  await j
    .getByTestId('cartao-instalacao')
    .filter({ hasText: nome })
    .first()
    .getByTestId('abrir-item')
    .click()
  await expect(j.getByTestId('destaque-jogar')).toBeVisible()
}

export const pastaServidor = (raiz: string, nome: string): string =>
  join(raiz, 'documents', 'HubSquare', 'servidores', nome)

// Página Criar servidor: Paper (recomendado), versão mais nova, nome, EULA e criar.
// ramMinima: o servidor vai ligar de verdade (teste lento); a RAM mínima cabe em qualquer PC.
// Passo 62: a primeira abertura mostra o tour. Esc fecha na hora e deixa no Início.
export async function pularTour(j: Page): Promise<void> {
  const tour = j.getByTestId('tour')
  await expect(tour).toBeVisible()
  await j.keyboard.press('Escape')
  await expect(tour).toHaveCount(0)
  await expect(j.locator('[data-nav="Início"]')).toHaveAttribute('aria-current', 'page')
}

// O modo só de jogo, trocado como em Configurações › Aparência (depois de pular o tour).
export async function virarAmigo(j: Page): Promise<void> {
  await pularTour(j)
  await j.evaluate(async () => {
    const r = await window.api.escolherModoApp('amigo')
    if (r.ok) window.dispatchEvent(new CustomEvent('hubsquare:modo', { detail: r.valor }))
  })
  await expect(j.locator('[data-nav="Servidores"]')).toHaveCount(0)
}

export async function criarServidorPelaTela(
  j: Page,
  nome: string,
  versao?: string,
  ramMinima = false
): Promise<void> {
  // Na primeira abertura, o tour; fechado, o Início tem "Criar um servidor". A página Criar servidor
  // nunca abre sozinha. Tenta de novo até abrir: o tour aparece um pouco depois da janela.
  const paginaCriar = j.getByTestId('criar-servidor')
  const tour = j.getByTestId('tour')
  await expect(async () => {
    if (await paginaCriar.isVisible()) return
    if (await tour.isVisible()) await j.keyboard.press('Escape')
    await j.locator('[data-nav="Início"]').click({ timeout: 2000 })
    await j
      .locator('[data-passo="servidor"]')
      .getByRole('button', { name: 'Criar' })
      .click({ timeout: 2000 })
    await expect(paginaCriar).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 60_000 })
  if (versao) await expect(j.getByLabel('Versão do jogo')).toContainText(versao)
  await j.getByLabel('Nome do servidor').fill(nome)
  if (ramMinima) {
    await j.getByRole('button', { name: 'Mais opções' }).click()
    await j.getByRole('slider', { name: /RAM do servidor/ }).press('Home')
  }
  await j.getByRole('checkbox', { name: /Li e aceito o/ }).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  // Criado, o app recarrega direto na página do servidor novo (sem tela "Pronto").
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 10 * 60_000
  })
}

// Dono com servidor e convite numa porta própria do teste (nunca a 8788 de um HubSquare de
// verdade aberto no PC). Devolve o código e, para chamar a rota direto, o endereço e o token.
export async function donoComConvite(
  abrir: (nome?: string) => Promise<AppDeTeste>,
  versao: string,
  portaJogo?: number // Fase M5: o jogo numa porta do teste (o endereço do manifesto aponta para ela)
): Promise<{ dono: AppDeTeste; texto: string; endereco: string; token: string }> {
  const dono = await abrir('dono')
  await criarServidorPelaTela(dono.janela, 'Servidor Amigos', versao)
  if (portaJogo) {
    const props = join(pastaServidor(dono.pasta, 'Servidor Amigos'), 'server.properties')
    const linhas = readFileSync(props, 'utf8')
      .split(/\r?\n/)
      .filter((l) => !l.startsWith('server-port='))
    writeFileSync(props, [...linhas, `server-port=${portaJogo}`].join('\n'))
  }
  await pagina(dono.janela, 'Conexão')
  await dono.janela.getByRole('tab', { name: 'Convites' }).click()
  const porta = String(20000 + Math.floor(Math.random() * 20000))
  const campoPorta = dono.janela.getByLabel('Porta do convite (só leitura)')
  await expect(campoPorta).toHaveValue('8788')
  await campoPorta.fill(porta)
  await dono.janela.getByRole('button', { name: 'Salvar' }).click()
  await expect(campoPorta).toHaveValue(porta)
  await dono.janela.getByRole('button', { name: 'Convidar amigos' }).click()
  const codigo = dono.janela.getByText('Código (para ditar ou colar)').locator('..').locator('code')
  await expect(codigo).toContainText(`:${porta}#`)
  const texto = (await codigo.textContent())!.trim()
  const [endereco, token] = texto.split('#')
  return { dono, texto, endereco, token: token.replace(/-/g, '').toUpperCase() }
}

// O amigo (outra instância, outra pasta) escolhe o modo amigo (Fase M6) e aceita o convite com
// o nick. Não precisa de servidor nenhum.
export async function amigoAceita(
  abrir: (nome?: string) => Promise<AppDeTeste>,
  texto: string,
  nick: string,
  _versao: string,
  recado = ''
): Promise<AppDeTeste> {
  const amigo = await abrir('amigo')
  await virarAmigo(amigo.janela)
  await pagina(amigo.janela, 'Instalações')
  await amigo.janela.getByRole('button', { name: 'Entrar com convite' }).click()
  await amigo.janela.getByLabel('Código ou link do convite').fill(texto)
  await amigo.janela.getByLabel('Seu nick no Minecraft').fill(nick)
  if (recado) await amigo.janela.getByLabel('Recado para o dono').fill(recado)
  await amigo.janela.getByRole('dialog').getByRole('button', { name: 'Entrar' }).click()
  return amigo
}

// Portas TCP em que o processo principal do app está escutando (Fase M6: modo amigo sem nenhuma).
// O processo que o Playwright abre é um intermediário: o PID certo é o de dentro do app.
export async function portasEscutando(a: AppDeTeste): Promise<number[]> {
  const pid = await a.app.evaluate(() => process.pid)
  const saida = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      // Sem nenhuma porta o cmdlet sai com erro; "exit 0" devolve a lista vazia.
      `Get-NetTCPConnection -State Listen -OwningProcess ${pid} -ErrorAction SilentlyContinue | ForEach-Object { $_.LocalPort }; exit 0`
    ],
    { encoding: 'utf8' }
  )
  return saida.split(/\s+/).filter(Boolean).map(Number)
}

// O bioma de quem nunca escolheu um segue o tema do Windows (biomaDoTema: escuro → Dia, claro →
// Dia claro). Os testes perguntam ao próprio app, para passar em qualquer Windows (o do CI é claro).
export async function biomaPadrao(a: AppDeTeste): Promise<'dia' | 'diaClaro'> {
  return (await a.app.evaluate(({ nativeTheme }) => nativeTheme.shouldUseDarkColors))
    ? 'dia'
    : 'diaClaro'
}

// ---------- Passo 40: PlaySquare ----------

// Uma instalação já salva (instalacoes.json), no formato que o app grava.
export function instalacaoSalva(
  p: string,
  id: string,
  nome: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id,
    nome,
    pasta: join(p, 'documents', 'HubSquare', 'jogo', nome),
    versao: '1.21.1',
    loader: 'vanilla',
    versaoLoader: null,
    ram: 4,
    origem: { tipo: 'zero' },
    criada: '2026-11-20',
    ultimoUso: null,
    arquivoImagem: null,
    fundo: null,
    ...extra
  }
}

// Modo amigo (só o PlaySquare, sem servidor) com o launcher falso e as instalações dadas.
export function prepararPlay(p: string, instalacoes: Record<string, unknown>[] = []): void {
  prepararLauncherFalso(p)
  const dados = join(p, 'appData', 'HubSquare')
  writeFileSync(join(dados, 'modo-app.json'), JSON.stringify({ modo: 'amigo' }))
  writeFileSync(join(dados, 'instalacoes.json'), JSON.stringify({ ignorados: [], instalacoes }))
}

export const perfisDoLauncher = (
  a: AppDeTeste
): { profiles: Record<string, Record<string, unknown>> } =>
  JSON.parse(readFileSync(join(a.pasta, 'appData', '.minecraft', 'launcher_profiles.json'), 'utf8'))

export const indiceDeInstalacoes = (
  a: AppDeTeste
): { instalacoes: Record<string, unknown>[]; ignorados: string[] } =>
  JSON.parse(readFileSync(join(a.pasta, 'appData', 'HubSquare', 'instalacoes.json'), 'utf8'))

// O "jogo aberto": um processo chamado javaw.exe com --gameDir da instalação, que é o que o app
// procura (Fase P4). É uma cópia do Node, nunca o Java nem o Minecraft de verdade. Fica aberto até
// o teste chamar `sair` (fecha com o código dado) ou `matar`.
export interface JogoFalso {
  sair: () => void
  matar: () => void
  saiu: Promise<number | null>
}
export function abrirJogoFalso(pastaInstalacao: string, codigo = 0): JogoFalso {
  const exe = join(RAIZ, '.teste', 'e2e-arquivos', 'javaw.exe')
  if (!existsSync(exe)) {
    mkdirSync(join(exe, '..'), { recursive: true })
    copyFileSync(process.execPath, exe)
  }
  const script = `process.stdin.once('data', () => process.exit(${codigo})); process.stdin.resume()`
  const filho = spawn(exe, ['-e', script, '--', '--gameDir', pastaInstalacao], {
    stdio: ['pipe', 'ignore', 'ignore'],
    windowsHide: true
  })
  const saiu = new Promise<number | null>((ok) => filho.on('exit', (c) => ok(c)))
  return { sair: () => void filho.stdin?.write('x'), matar: () => void filho.kill(), saiu }
}

// Um PNG de verdade (RGB, uma cor só), para quem precisa que o Electron consiga abrir a imagem.
export function pngDeTeste(
  largura = 32,
  altura = 18,
  rgb: [number, number, number] = [60, 140, 80]
): Buffer {
  const crcTabela = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (b: Buffer): number => {
    let c = 0xffffffff
    for (const x of b) c = crcTabela[(c ^ x) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const bloco = (tipo: string, dados: Buffer): Buffer => {
    const corpo = Buffer.concat([Buffer.from(tipo), dados])
    const tamanho = Buffer.alloc(4)
    tamanho.writeUInt32BE(dados.length)
    const soma = Buffer.alloc(4)
    soma.writeUInt32BE(crc(corpo))
    return Buffer.concat([tamanho, corpo, soma])
  }
  const cabecalho = Buffer.alloc(13)
  cabecalho.writeUInt32BE(largura, 0)
  cabecalho.writeUInt32BE(altura, 4)
  cabecalho.set([8, 2, 0, 0, 0], 8) // 8 bits, RGB
  const linha = Buffer.concat([Buffer.from([0]), Buffer.from(Array(largura).fill(rgb).flat())])
  const pixels = deflateSync(Buffer.concat(Array(altura).fill(linha)))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('IDAT', pixels),
    bloco('IEND', Buffer.alloc(0))
  ])
}

// ---------- Passo 51: JOGAR direto ----------
// Quando o app abre o Java do jogo (argumentos com --accessToken), entra no lugar um "jogo" de
// mentira (o Node copiado como javaw.exe) que grava os argumentos recebidos em `arquivo`, escreve
// a linha que o jogo de verdade escreve ao entrar e fica aberto até `fechar`.
export async function jogoDiretoFalso(
  a: AppDeTeste,
  arquivo: string,
  fechaSozinho = false // o "jogo" sai com erro antes de abrir
): Promise<{ fechar: () => Promise<void>; tentativas: () => Promise<number> }> {
  const exe = join(RAIZ, '.teste', 'e2e-arquivos', 'javaw.exe')
  if (!existsSync(exe)) {
    mkdirSync(join(exe, '..'), { recursive: true })
    copyFileSync(process.execPath, exe)
  }
  await a.app.evaluate(
    (_, { exe, arquivo, fechaSozinho }) => {
      const req = (process as unknown as { mainModule: NodeJS.Module }).mainModule.require
      const cp = req('child_process')
      const original = cp.spawn
      const g = globalThis as unknown as Record<string, unknown>
      cp.spawn = function (cmd: string, args: string[], ...resto: unknown[]) {
        if (
          /javaw?\.exe$/i.test(String(cmd)) &&
          Array.isArray(args) &&
          args.includes('--accessToken')
        ) {
          g.__tentativas = Number(g.__tentativas ?? 0) + 1
          const script = fechaSozinho
            ? 'process.exit(1)'
            : `require('fs').writeFileSync(${JSON.stringify(arquivo)}, JSON.stringify(process.argv.slice(1))); console.log('[main/INFO]: Setting user: falso'); setInterval(() => {}, 1000)`
          const filho = original.call(this, exe, ['-e', script, '--', ...args], ...resto)
          g.__jogoDireto = filho
          return filho
        }
        return original.call(this, cmd, args, ...resto)
      }
    },
    { exe, arquivo, fechaSozinho }
  )
  return {
    tentativas: () =>
      a.app.evaluate(() =>
        Number((globalThis as unknown as { __tentativas?: number }).__tentativas ?? 0)
      ),
    fechar: () =>
      a.app.evaluate(() => {
        ;(globalThis as unknown as { __jogoDireto?: { kill: () => void } }).__jogoDireto?.kill()
      })
  }
}

// Passo 55: na tela Servidores, .zip, .hubserver e modpack ficam no menu Importar.
export async function importarPor(j: Page, item: string): Promise<void> {
  await j.getByRole('button', { name: 'Importar', exact: true }).click()
  await j.getByRole('menuitem', { name: item }).click()
}

// Passo 55: o Conteúdo filtra por etiqueta (Tudo, Mods, Datapacks, Outros, Atualizações...).
export async function filtrarConteudo(j: Page, nome: string | RegExp): Promise<void> {
  await j
    .getByRole('group', { name: 'O que está instalado' })
    .getByRole('button', { name: nome })
    .click()
}

// Passo 55: Remover fica no menu ⋯ de cada linha do Conteúdo (sem botão vermelho na linha).
export async function removerDoConteudo(j: Page, titulo?: string): Promise<void> {
  const menu = j.getByRole('button', {
    name: titulo ? `Mais ações para ${titulo}` : /^Mais ações para /
  })
  await menu.first().click()
  await j.getByRole('menuitem', { name: 'Remover', exact: true }).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Remover', exact: true }).click()
}
