import { spawn } from 'node:child_process'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { temVersaoNova, versaoDoRelease } from '../shared/javaRegras'
import { t } from '../shared/i18n'
import type { EstadoJava } from '../shared/tipos'
import { gravarComSeguranca, lerTexto } from './config'
import { detalhar, ErroApp } from './erros'
import { aoLiberarJava, buscarPacotes, extrair, javaReservado, pastaDosJavas } from './java'
import { registrarErro } from './registroErros'
import { baixar } from './rede'

// Passo 73: confere uma vez por dia se há Java mais novo que o baixado e troca a pasta quando a
// pessoa pede. A pasta só muda quando ninguém usa aquele Java. Nada daqui atrasa o JOGAR nem o
// Ligar: eles sempre usam o que está na pasta.

interface Conferido {
  dia: string
  nova: { versao: string; link: string; checksum: string } | null
}

const arquivoConferencia = (): string => join(app.getPath('userData'), 'java-conferencia.json')
const hoje = (): string => new Date().toLocaleDateString('sv-SE') // AAAA-MM-DD no fuso do PC

async function lerConferencias(): Promise<Record<string, Conferido>> {
  try {
    return JSON.parse((await lerTexto(arquivoConferencia())) ?? '{}') as Record<string, Conferido>
  } catch {
    return {}
  }
}

const gravarConferencias = (c: Record<string, Conferido>): Promise<void> =>
  gravarComSeguranca(arquivoConferencia(), JSON.stringify(c, null, 2))

const pastaDe = (familia: number): string => join(pastaDosJavas(), String(familia))
const temExe = (pasta: string): boolean => existsSync(join(pasta, 'bin', 'java.exe'))

async function familias(): Promise<number[]> {
  const nomes = await readdir(pastaDosJavas()).catch(() => [] as string[])
  return nomes
    .filter((n) => /^\d+$/.test(n) && temExe(pastaDe(Number(n))))
    .map(Number)
    .sort((a, b) => a - b)
}

async function versaoInstalada(pasta: string): Promise<string | null> {
  const release = await lerTexto(join(pasta, 'release')).catch(() => null)
  return release ? versaoDoRelease(release) : null
}

let avisar: () => void = () => {}
export function aoMudarJavas(f: () => void): void {
  avisar = f
}

const baixando = new Set<number>()

export async function estadoDosJavas(): Promise<EstadoJava[]> {
  const conferidos = await lerConferencias()
  return Promise.all(
    (await familias()).map(async (familia) => {
      const versao = await versaoInstalada(pastaDe(familia))
      const nova = conferidos[familia]?.nova?.versao
      const esperando = temExe(`${pastaDe(familia)}.nova`)
      return {
        familia,
        versao,
        novaVersao: nova && temVersaoNova(versao, nova) ? nova : null,
        situacao: baixando.has(familia) ? 'baixando' : esperando ? 'esperando' : 'parado'
      } satisfies EstadoJava
    })
  )
}

// ---------- Conferência ----------

let conferindo: Promise<void> | null = null

// No máximo uma vez por dia por Java, com ou sem resposta. Sem rede não há aviso nenhum.
export function conferirJavas(): Promise<void> {
  conferindo ??= conferir()
    .catch(registrarErro('javaAtualizacao.ts', 'conferir a versão do Java'))
    .finally(() => (conferindo = null))
  return conferindo
}

async function conferir(): Promise<void> {
  let mudou = false
  for (const familia of await familias()) {
    const instalada = await versaoInstalada(pastaDe(familia))
    const conferidos = await lerConferencias()
    if (!instalada || conferidos[familia]?.dia === hoje()) continue
    let nova: Conferido['nova'] = null
    try {
      const pacote = (await buscarPacotes(familia))[0]
      const versao = pacote?.version?.openjdk_version
      if (versao && temVersaoNova(instalada, versao)) {
        const { link, checksum } = pacote.binary.package
        nova = {
          versao: versao.replace(/(\+\d+)?(-LTS)?$/, '').replace(/-b\d+$/, ''),
          link,
          checksum
        }
      }
    } catch {
      // sem internet ou API fora do ar: sem aviso e sem erro na tela
    }
    await gravarConferencias({ ...(await lerConferencias()), [familia]: { dia: hoje(), nova } })
    mudou = true
  }
  if (mudou) avisar()
}

// ---------- Atualizar ----------

const atualizando = new Map<unknown, Promise<void>>()

// Um pedido por família de cada vez: o segundo clique espera o mesmo download.
export function atualizarJava(familia: unknown): Promise<void> {
  let p = atualizando.get(familia)
  if (!p) {
    p = atualizarFamilia(familia).finally(() => atualizando.delete(familia))
    atualizando.set(familia, p)
  }
  return p
}

async function atualizarFamilia(familia: unknown): Promise<void> {
  if (typeof familia !== 'number' || !(await familias()).includes(familia)) {
    throw new ErroApp(t('p.java.semAtualizacao'))
  }
  if (temExe(`${pastaDe(familia)}.nova`)) return tentarTrocar(familia)
  const instalada = await versaoInstalada(pastaDe(familia))
  const nova = (await lerConferencias())[familia]?.nova
  if (!nova || !temVersaoNova(instalada, nova.versao)) {
    throw new ErroApp(t('p.java.semAtualizacao'))
  }
  baixando.add(familia)
  avisar()
  const base = pastaDosJavas()
  const trabalho = join(base, `${familia}.atualizando`)
  const zip = `${trabalho}.zip`
  try {
    await baixar(
      nova.link,
      zip,
      { algoritmo: 'sha256', valor: nova.checksum },
      `Baixando o Java ${familia}`,
      () => {},
      undefined,
      { tipo: 'java', versao: familia }
    )
    await rm(trabalho, { recursive: true, force: true })
    await mkdir(trabalho)
    await extrair(zip, trabalho)
    const [raiz] = await readdir(trabalho)
    const pronta = join(trabalho, raiz)
    await conferirQueRoda(familia, pronta, instalada)
    await rm(`${pastaDe(familia)}.nova`, { recursive: true, force: true })
    await rename(pronta, `${pastaDe(familia)}.nova`)
    // Só depois desta tentativa a tela diz "Esperando fechar".
    await tentarTrocar(familia)
  } finally {
    await rm(trabalho, { recursive: true, force: true }).catch(() => {})
    await rm(zip, { force: true }).catch(() => {})
    baixando.delete(familia)
    avisar()
  }
}

// O java.exe novo tem que abrir, e o release dele tem que ser mesmo mais novo que o instalado.
async function conferirQueRoda(
  familia: number,
  pasta: string,
  instalada: string | null
): Promise<void> {
  const exe = join(pasta, 'bin', 'java.exe')
  await new Promise<void>((resolver, falhar) => {
    const erro = (detalhe: string): ErroApp =>
      new ErroApp(t('p.java.novoNaoAbriu', { versao: familia }), detalhe)
    const filho = spawn(exe, ['-version'], { windowsHide: true, timeout: 30_000 })
    let saida = ''
    filho.stderr?.on('data', (d) => (saida += d))
    filho.on('error', (e) => falhar(erro(detalhar(e))))
    filho.on('close', (codigo) => (codigo === 0 ? resolver() : falhar(erro(saida))))
  })
  if (!temVersaoNova(instalada, await versaoInstalada(pasta))) {
    throw new ErroApp(t('p.java.versaoEstranha', { versao: familia }))
  }
}

// ---------- A troca ----------

// Java aberto a partir desta pasta (inclusive o jogo que continuou depois de o app fechar).
// null: não deu para saber, e então não troca.
function emUsoPorProcesso(pasta: string): Promise<boolean | null> {
  const powershell = join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe'
  )
  return new Promise((resolver) => {
    const filho = spawn(
      powershell,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process -Filter \"Name='javaw.exe' OR Name='java.exe'\" | ForEach-Object { $_.ExecutablePath }"
      ],
      { windowsHide: true, timeout: 15_000 }
    )
    let saida = ''
    filho.stdout?.on('data', (d) => (saida += d))
    filho.on('error', () => resolver(null))
    filho.on('close', (codigo) => {
      if (codigo !== 0) return resolver(null)
      const marca = `${pasta}\\`.toLowerCase()
      resolver(saida.split(/\r?\n/).some((l) => l.trim().toLowerCase().startsWith(marca)))
    })
  })
}

const trocando = new Map<number, Promise<void>>()

export function tentarTrocar(familia: number): Promise<void> {
  let p = trocando.get(familia)
  if (!p) {
    p = trocar(familia).finally(() => trocando.delete(familia))
    trocando.set(familia, p)
  }
  return p
}

async function trocar(familia: number): Promise<void> {
  const pasta = pastaDe(familia)
  const nova = `${pasta}.nova`
  const antiga = `${pasta}.antiga`
  // Fechado no meio de uma troca: a anterior volta antes de qualquer coisa.
  if (!existsSync(pasta) && temExe(antiga)) renameSync(antiga, pasta)
  if (!temExe(nova) || javaReservado(familia)) return
  if ((await emUsoPorProcesso(pasta)) !== false) return
  // Daqui até o fim não há await: nenhuma reserva nova entra no meio da troca.
  if (javaReservado(familia)) return
  try {
    rmSync(antiga, { recursive: true, force: true })
    renameSync(pasta, antiga)
  } catch {
    return // algum programa segura a pasta: tenta de novo depois
  }
  try {
    renameSync(nova, pasta)
  } catch (e) {
    renameSync(antiga, pasta)
    throw new ErroApp(t('p.java.novoNaoAbriu', { versao: familia }), detalhar(e))
  }
  await rm(antiga, { recursive: true, force: true }).catch(() => {})
  const conferidos = await lerConferencias()
  if (conferidos[familia]) {
    await gravarConferencias({ ...conferidos, [familia]: { ...conferidos[familia], nova: null } })
  }
  avisar()
}

export async function tentarTrocarTodos(): Promise<void> {
  const nomes = await readdir(pastaDosJavas()).catch(() => [] as string[])
  for (const n of nomes) {
    const m = /^(\d+)\.nova$/.exec(n)
    if (m)
      await tentarTrocar(Number(m[1])).catch(registrarErro('javaAtualizacao.ts', 'trocar o Java'))
  }
}

// Ligado na abertura do app. Sobras de um download interrompido saem; a troca pendente continua.
export async function iniciarJavas(): Promise<void> {
  const base = pastaDosJavas()
  const nomes = await readdir(base).catch(() => [] as string[])
  for (const n of nomes) {
    if (/^\d+\.atualizando(\.zip)?$/.test(n)) {
      await rm(join(base, n), { recursive: true, force: true }).catch(() => {})
    }
  }
  // Quem acabou de soltar o Java ainda pode estar fechando o processo.
  aoLiberarJava(() => void setTimeout(() => void tentarTrocarTodos(), 1000))
  // O jogo aberto por outra sessão do app não solta reserva nenhuma: olha de tempos em tempos.
  setInterval(() => void tentarTrocarTodos(), 15_000).unref()
  setInterval(() => void conferirJavas(), 60 * 60_000).unref()
  await tentarTrocarTodos()
  await conferirJavas()
}
