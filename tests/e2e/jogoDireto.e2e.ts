import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  area,
  criarPeloAssistente,
  expect,
  jogoDiretoFalso,
  pagina,
  prepararLauncherFalso,
  test
} from './apoio'
import { MC } from './simulado'
import { NOME, SEGREDOS, TOKEN_MC, UUID, entrarNaConta, simularConta } from './contaSimulada'

// Passo 51: com a conta conectada e a posse do jogo conferida, o JOGAR abre o jogo direto pelo
// HubSquare (o "jogo" é um processo de mentira que grava os argumentos). Sem conta, ou com "Abrir o
// jogo pelo launcher oficial" ligado, o JOGAR abre o launcher oficial (simulado). O token só vai nos
// argumentos do jogo: nunca em arquivo do app.

const NOME_SERVIDOR = 'Direto'

// Todo arquivo da pasta de dados do app, menos a conta (cifrada).
function textosDoApp(pasta: string): string {
  const dados = join(pasta, 'appData', 'HubSquare')
  return readdirSync(dados, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && !d.parentPath.includes(`${join('HubSquare', 'conta')}`))
    .filter((d) => !/\.(jar|zip|ogg|png|exe)$/i.test(d.name))
    .map((d) => {
      try {
        return readFileSync(join(d.parentPath, d.name), 'latin1')
      } catch {
        return '' // arquivo do Chromium aberto pelo app (Cookies, cache): não é do HubSquare
      }
    })
    .join('\n')
}

test('JOGAR direto: com a conta abre o jogo com os argumentos certos e sem token em arquivo; com a opção, o launcher', async ({
  abrir,
  simulado
}) => {
  simularConta(simulado!)
  const a = await abrir('app', (p) => void prepararLauncherFalso(p))
  const j = a.janela
  await criarPeloAssistente(j, NOME_SERVIDOR, MC)
  await entrarNaConta(a)
  const argumentosDoJogo = join(a.pasta, 'argumentos-do-jogo.json')
  const jogo = await jogoDiretoFalso(a, argumentosDoJogo)
  try {
    await area(j, 'PlaySquare')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    const dialogo = j.getByRole('dialog')
    await expect(
      dialogo.getByText(`O jogo de ${NOME_SERVIDOR} está abrindo, com a sua conta.`)
    ).toBeVisible({
      timeout: 60_000
    })
    expect((await a.aberturas()).some((x) => /MinecraftLauncher\.exe$/i.test(x))).toBe(false)

    // Os argumentos que o jogo recebeu.
    await expect.poll(() => existsSync(argumentosDoJogo)).toBe(true)
    const args = JSON.parse(readFileSync(argumentosDoJogo, 'utf8')) as string[]
    const valor = (k: string): string => args[args.indexOf(k) + 1]
    expect(valor('--accessToken')).toBe(TOKEN_MC)
    expect(valor('--username')).toBe(NOME)
    expect(valor('--uuid')).toBe(UUID)
    expect(valor('--userType')).toBe('msa')
    expect(valor('--gameDir')).toContain(join('HubSquare', 'jogo'))
    expect(args).toContain('net.minecraft.client.main.Main')
    expect(args.some((x) => /^-Xmx\d+G$/.test(x))).toBe(true)
    const cp = valor('-cp').split(';')
    expect(cp.some((c) => c.endsWith(join('versions', MC, `${MC}.jar`)))).toBe(true)
    expect(cp.some((c) => c.endsWith('biblioteca-1.0.jar'))).toBe(true)
    // Os arquivos do jogo ficam na pasta compartilhada do HubSquare.
    const raiz = join(a.pasta, 'appData', 'HubSquare', 'minecraft')
    expect(existsSync(join(raiz, 'assets', 'indexes', 'teste.json'))).toBe(true)
    expect(readdirSync(join(raiz, 'assets', 'objects')).length).toBe(2)

    await dialogo.getByRole('button', { name: 'OK' }).click()
    await expect(j.getByText(/^JOGANDO · /)).toBeVisible({ timeout: 30_000 })
    await jogo.fechar()
    await expect(j.getByText(/Sessão encerrada/)).toBeVisible({ timeout: 30_000 })

    // O token não ficou em nenhum arquivo do app (logs, registro de erros, ações).
    const tudo = textosDoApp(a.pasta)
    for (const s of SEGREDOS) expect(tudo, 'segredo em arquivo do app').not.toContain(s)

    // Com "Abrir o jogo pelo launcher oficial" ligado, o JOGAR vai sempre pelo launcher.
    await pagina(j, 'Ajustes do jogo')
    await j.getByRole('switch', { name: 'Abrir o jogo pelo launcher oficial' }).click()
    await expect(
      j.getByRole('switch', { name: 'Abrir o jogo pelo launcher oficial' })
    ).toHaveAttribute('aria-checked', 'true')
    await pagina(j, 'Jogar')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await expect(
      j.getByText('Entre com a sua conta para abrir o jogo direto pelo HubSquare.')
    ).toHaveCount(0)
    expect((await a.aberturas()).some((x) => /MinecraftLauncher\.exe$/i.test(x))).toBe(true)
  } finally {
    await jogo.fechar().catch(() => {})
  }
})

test('JOGAR direto falhou: "Abrir pelo launcher oficial" vai ao launcher sem tentar o direto de novo', async ({
  abrir,
  simulado
}) => {
  simularConta(simulado!)
  const a = await abrir('app', (p) => void prepararLauncherFalso(p))
  const j = a.janela
  await criarPeloAssistente(j, NOME_SERVIDOR, MC)
  await entrarNaConta(a)
  const jogo = await jogoDiretoFalso(a, join(a.pasta, 'argumentos-do-jogo.json'), true)
  await area(j, 'PlaySquare')
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  const botao = j.getByRole('dialog').getByRole('button', { name: 'Abrir pelo launcher oficial' })
  await expect(botao).toBeVisible({ timeout: 60_000 })
  expect(await jogo.tentativas()).toBe(1)
  expect((await a.aberturas()).some((x) => /MinecraftLauncher.exe$/i.test(x))).toBe(false)

  await botao.click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  expect((await a.aberturas()).some((x) => /MinecraftLauncher.exe$/i.test(x))).toBe(true)
  expect(await jogo.tentativas()).toBe(1)
})

test('JOGAR sem conta: abre pelo launcher oficial e diz por quê', async ({ abrir }) => {
  const a = await abrir('app', (p) => void prepararLauncherFalso(p))
  const j = a.janela
  await criarPeloAssistente(j, NOME_SERVIDOR, MC)
  const argumentosDoJogo = join(a.pasta, 'argumentos-do-jogo.json')
  const jogo = await jogoDiretoFalso(a, argumentosDoJogo)
  try {
    await area(j, 'PlaySquare')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await expect(
      j.getByText('Entre com a sua conta para abrir o jogo direto pelo HubSquare.')
    ).toBeVisible()
    expect((await a.aberturas()).some((x) => /MinecraftLauncher\.exe$/i.test(x))).toBe(true)
    expect(existsSync(argumentosDoJogo)).toBe(false)
  } finally {
    await jogo.fechar().catch(() => {})
  }
})

// Passo 65, parte B: com o servidor escolhido na linha "Servidor", o JOGAR direto abre já
// conectado (1.21.1: --quickPlayMultiplayer). Pelo launcher oficial, o endereço vai para a área de
// transferência com um aviso. "Nenhum" volta a abrir normal.
test('JOGAR com o servidor escolhido: entra direto; pelo launcher copia o endereço; Nenhum abre normal', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(4 * 60_000)
  simularConta(simulado!)
  const a = await abrir('app', (p) => void prepararLauncherFalso(p))
  const j = a.janela
  await criarPeloAssistente(j, NOME_SERVIDOR, MC)
  await entrarNaConta(a)
  const argumentosDoJogo = join(a.pasta, 'argumentos-do-jogo.json')
  const jogo = await jogoDiretoFalso(a, argumentosDoJogo)
  const escolher = async (opcao: string): Promise<void> => {
    const escolha = j.getByTestId('escolha-entrar')
    await escolha.getByRole('combobox', { name: /Ao jogar, entrar em/ }).click()
    await j.getByRole('option', { name: opcao, exact: true }).click()
    await expect(escolha).toContainText(opcao)
  }
  try {
    await area(j, 'PlaySquare')
    await escolher(NOME_SERVIDOR)
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    const dialogo = j.getByRole('dialog')
    await expect(
      dialogo.getByText(`O jogo de ${NOME_SERVIDOR} está abrindo, com a sua conta.`)
    ).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => existsSync(argumentosDoJogo)).toBe(true)
    const args = JSON.parse(readFileSync(argumentosDoJogo, 'utf8')) as string[]
    const i = args.indexOf('--quickPlayMultiplayer')
    expect(i).toBeGreaterThan(-1)
    expect(args[i + 1]).toMatch(/^localhost:\d+$/)
    expect(args).not.toContain('--quickPlayPath')
    expect(args).not.toContain('--server')
    expect(args.some((x) => x.includes('${'))).toBe(false)
    await dialogo.getByRole('button', { name: 'OK' }).click()
    await expect(j.getByText(/^JOGANDO · /)).toBeVisible({ timeout: 30_000 })
    await jogo.fechar()
    await expect(j.getByText(/Sessão encerrada/)).toBeVisible({ timeout: 30_000 })

    // "Nenhum": abre direto como antes, sem argumento de servidor e sem aviso.
    await escolher('Nenhum')
    rmSync(argumentosDoJogo, { force: true })
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(
      dialogo.getByText(`O jogo de ${NOME_SERVIDOR} está abrindo, com a sua conta.`)
    ).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => existsSync(argumentosDoJogo)).toBe(true)
    const semServidor = JSON.parse(readFileSync(argumentosDoJogo, 'utf8')) as string[]
    expect(semServidor).not.toContain('--quickPlayMultiplayer')
    expect(semServidor).not.toContain('--server')
    await expect(j.getByText(/Copiamos localhost/)).toHaveCount(0)
    await dialogo.getByRole('button', { name: 'OK' }).click()
    await jogo.fechar()
    await expect(j.getByText(/Sessão encerrada/)).toBeVisible({ timeout: 30_000 })

    // Pelo launcher oficial o jogo abre normal: o endereço fica copiado e o aviso diz isso.
    await escolher(NOME_SERVIDOR)
    await pagina(j, 'Ajustes do jogo')
    await j.getByRole('switch', { name: 'Abrir o jogo pelo launcher oficial' }).click()
    await pagina(j, 'Jogar')
    await a.app.evaluate(({ clipboard }) => clipboard.writeText(''))
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await expect(
      j.getByText(/Pelo launcher oficial, o jogo abre normal\. Copiamos localhost:\d+/)
    ).toBeVisible()
    expect(await a.app.evaluate(({ clipboard }) => clipboard.readText())).toBe(args[i + 1])
  } finally {
    await jogo.fechar().catch(() => {})
  }
})
