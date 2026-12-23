import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import {
  criarServidorPelaTela,
  expect,
  irParaRota,
  ligarServidorFalso,
  pularTour,
  test
} from './apoio'
import { type Simulado, zip } from './simulado'

// Passo 73: o app avisa quando o Java que ele baixou tem versão mais nova e troca com um clique.

const API = 'api.adoptium.net/v3/assets/latest/21/hotspot'
const LINK = 'github.com/adoptium/temurin21-binaries/releases/download/java-novo.zip'
const AVISO = 'Saiu uma versão mais nova do Java 21, com correções de segurança.'

const javaDe = (pasta: string, ...resto: string[]): string =>
  join(pasta, 'appData', 'HubSquare', 'java', ...resto)

function javaInstalado(pasta: string): void {
  mkdirSync(javaDe(pasta, '21', 'bin'), { recursive: true })
  writeFileSync(javaDe(pasta, '21', 'bin', 'java.exe'), 'antigo')
  writeFileSync(javaDe(pasta, '21', 'release'), 'JAVA_VERSION="21.0.13"\r\n')
}

const versaoNaPasta = (pasta: string): string =>
  readFileSync(javaDe(pasta, '21', 'release'), 'utf8').trim()

function adoptium(s: Simulado, checksum?: string): void {
  const pacote = zip('java-novo', {
    'jdk-21.0.13.1+2-jre/bin/java.exe': 'novo',
    'jdk-21.0.13.1+2-jre/release': 'JAVA_VERSION="21.0.13.1"\r\n'
  })
  const sha = checksum ?? createHash('sha256').update(pacote).digest('hex')
  s.responder(API, () => ({
    json: [
      {
        binary: { package: { link: `https://${LINK}`, checksum: sha } },
        version: { openjdk_version: '21.0.13.1+2-LTS' }
      }
    ]
  }))
  s.responder(LINK, () => ({ bytes: pacote }))
}

const pedidos = (s: Simulado): number => s.pedidos.filter((p) => p.includes(API)).length

async function abrirAtualizacoes(j: Page): Promise<void> {
  await irParaRota(j, { pagina: 'Configurações', secao: 'Atualizações' })
}

test('java: atualizar com nada aberto troca a pasta, e a conferência é uma vez por dia', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  adoptium(s)
  const { janela: j, pasta } = await abrir()
  await pularTour(j)
  javaInstalado(pasta)

  await abrirAtualizacoes(j)
  const linha = j.getByTestId('java-21')
  await expect(linha.getByText(AVISO)).toBeVisible()
  await expect(linha.getByText('Versão 21.0.13')).toBeVisible()
  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await abrirAtualizacoes(j)
  await expect(linha.getByText(AVISO)).toBeVisible()
  expect(pedidos(s)).toBe(1)

  await linha.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(linha.getByText('Versão 21.0.13.1')).toBeVisible({ timeout: 60_000 })
  await expect(linha.getByText(AVISO)).toBeHidden()
  expect(versaoNaPasta(pasta)).toBe('JAVA_VERSION="21.0.13.1"')
  expect(readFileSync(javaDe(pasta, '21', 'bin', 'java.exe'), 'utf8')).toBe('novo')
  for (const sobra of ['21.nova', '21.antiga', '21.atualizando', '21.atualizando.zip'])
    expect(existsSync(javaDe(pasta, sobra)), sobra).toBe(false)
})

test('java: com o servidor ligado a troca espera e entra ao desligar', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  adoptium(s)
  const a = await abrir()
  const { janela: j, pasta } = a
  javaInstalado(pasta)
  await ligarServidorFalso(a)
  await criarServidorPelaTela(j, 'Servidor do Java')
  await irParaRota(j, { pagina: 'Servidor' })
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  const desligar = j.getByRole('button', { name: 'Desligar', exact: true })
  await expect(desligar).toBeVisible({ timeout: 30_000 })

  const saude = j.getByTestId('saude-java')
  await expect(saude.getByText(AVISO)).toBeVisible()
  await saude.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(saude.getByText('Esperando fechar')).toBeVisible({ timeout: 60_000 })
  expect(versaoNaPasta(pasta)).toBe('JAVA_VERSION="21.0.13"')

  await desligar.click()
  // Entra sozinha, sem outro clique. A pasta some por um instante entre os dois renames.
  await expect
    .poll(() => existsSync(javaDe(pasta, '21', 'release')) && versaoNaPasta(pasta), {
      timeout: 60_000
    })
    .toBe('JAVA_VERSION="21.0.13.1"')
  await expect(saude).toBeHidden()
})

test('java: hash errado deixa o antigo e a tela diz o que houve', async ({ abrir, simulado }) => {
  const s = simulado!
  adoptium(s, 'a'.repeat(64))
  const { janela: j, pasta } = await abrir()
  await pularTour(j)
  javaInstalado(pasta)

  await abrirAtualizacoes(j)
  await j.getByTestId('java-21').getByRole('button', { name: 'Atualizar', exact: true }).click()
  const alerta = j.getByRole('alert')
  await expect(alerta).toContainText('O arquivo do Java 21 veio corrompido', { timeout: 60_000 })
  await expect(alerta).not.toContainText(/falha|vulner/i)
  await expect(j.getByTestId('java-21').getByText('Versão 21.0.13', { exact: true })).toBeVisible()
  expect(versaoNaPasta(pasta)).toBe('JAVA_VERSION="21.0.13"')
  expect(existsSync(javaDe(pasta, '21.nova'))).toBe(false)
})

test('java: sem internet não há aviso nem erro, e não tenta de novo no mesmo dia', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  s.responder(API, () => ({ status: 503, json: {} }))
  const { janela: j, pasta } = await abrir()
  await pularTour(j)
  javaInstalado(pasta)

  await abrirAtualizacoes(j)
  const linha = j.getByTestId('java-21')
  await expect(linha.getByText('Versão 21.0.13')).toBeVisible()
  await expect
    .poll(() => existsSync(join(pasta, 'appData', 'HubSquare', 'java-conferencia.json')))
    .toBe(true)
  const antes = pedidos(s)
  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await abrirAtualizacoes(j)
  await expect(linha.getByRole('button', { name: 'Atualizar' })).toHaveCount(0)
  await expect(j.getByRole('alert')).toHaveCount(0)
  expect(pedidos(s)).toBe(antes)
})

// O que segura a troca depois de reabrir o app: o jogo continua aberto e o app não o iniciou.
test('java: um processo que já usa o Java segura a troca até fechar', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  adoptium(s)
  const { janela: j, pasta } = await abrir()
  await pularTour(j)
  javaInstalado(pasta)
  // Um java.exe de verdade (cópia do node), aberto por fora do app.
  const exe = javaDe(pasta, '21', 'bin', 'java.exe')
  copyFileSync(process.execPath, exe)
  const jogo = spawn(exe, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true })
  try {
    await abrirAtualizacoes(j)
    const linha = j.getByTestId('java-21')
    await linha.getByRole('button', { name: 'Atualizar', exact: true }).click()
    // "Esperando fechar" só aparece depois que o app procurou e achou o processo.
    await expect(linha.getByText('Esperando fechar')).toBeVisible({ timeout: 60_000 })
    expect(versaoNaPasta(pasta)).toBe('JAVA_VERSION="21.0.13"')

    const saiu = new Promise((ok) => jogo.once('exit', ok))
    jogo.kill()
    await saiu
    await expect(linha.getByText('Versão 21.0.13.1')).toBeVisible({ timeout: 60_000 })
  } finally {
    jogo.kill()
  }
})

test('java: dois pedidos de atualizar ao mesmo tempo baixam uma vez só', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  adoptium(s)
  const { janela: j, pasta } = await abrir()
  await pularTour(j)
  javaInstalado(pasta)
  await abrirAtualizacoes(j)
  await expect(j.getByTestId('java-21').getByText(AVISO)).toBeVisible()

  const respostas = await j.evaluate(() =>
    Promise.all([window.api.atualizarJava(21), window.api.atualizarJava(21)])
  )
  expect(respostas.map((r) => r.ok)).toEqual([true, true])
  expect(s.pedidos.filter((p) => p.includes(LINK))).toHaveLength(1)
  await expect.poll(() => versaoNaPasta(pasta)).toBe('JAVA_VERSION="21.0.13.1"')
})

test('java: a troca pendente entra depois de reabrir o app, sem conferir de novo no dia', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  let jogo: ReturnType<typeof spawn> | undefined
  try {
    // Como o app deixou ao fechar: a versão nova baixada ao lado e o jogo ainda usando a antiga.
    const { janela: j, pasta } = await abrir('app', (p) => {
      javaInstalado(p)
      const exe = javaDe(p, '21', 'bin', 'java.exe')
      copyFileSync(process.execPath, exe)
      mkdirSync(javaDe(p, '21.nova', 'bin'), { recursive: true })
      writeFileSync(javaDe(p, '21.nova', 'bin', 'java.exe'), 'novo')
      writeFileSync(javaDe(p, '21.nova', 'release'), 'JAVA_VERSION="21.0.13.1"\r\n')
      writeFileSync(
        join(p, 'appData', 'HubSquare', 'java-conferencia.json'),
        JSON.stringify({ 21: { dia: new Date().toLocaleDateString('sv-SE'), nova: null } })
      )
      jogo = spawn(exe, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true })
    })
    await pularTour(j)
    await abrirAtualizacoes(j)
    const linha = j.getByTestId('java-21')
    await expect(linha.getByText('Esperando fechar')).toBeVisible()
    expect(versaoNaPasta(pasta)).toBe('JAVA_VERSION="21.0.13"')

    const saiu = new Promise((ok) => jogo!.once('exit', ok))
    jogo!.kill()
    await saiu
    await expect(linha.getByText('Versão 21.0.13.1')).toBeVisible({ timeout: 60_000 })
    expect(pedidos(s)).toBe(0)
  } finally {
    jogo?.kill()
  }
})
