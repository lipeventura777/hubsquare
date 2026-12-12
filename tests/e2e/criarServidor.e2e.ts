import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, pastaServidor, pularTour, test } from './apoio'
import { simularMod } from './modSimulado'
import { arquivosFalsos, MC } from './simulado'

// Passo 71b: a página Criar servidor (no lugar do assistente de seis etapas). Cada teste confere o
// que a pessoa vê e o que fica no disco.

const URL_MOJANG = 'piston-meta.mojang.com/mc/game/version_manifest_v2.json'

async function abrirPagina(j: Page): Promise<Locator> {
  await pularTour(j)
  await j.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  const pagina = j.getByTestId('criar-servidor')
  await expect(pagina).toBeVisible()
  // As versões carregam e a mais nova já vem escolhida.
  await expect(j.getByLabel('Versão do jogo')).toContainText(MC)
  return pagina
}

const eula = (j: Page): Locator => j.getByRole('checkbox', { name: /Li e aceito o/ })

async function escolherOpcao(j: Page, campo: Locator, nome: string | RegExp): Promise<void> {
  await campo.click()
  await j.getByRole('option', { name: nome }).click()
}

const lerProps = (pasta: string): Record<string, string> =>
  Object.fromEntries(
    readFileSync(join(pasta, 'server.properties'), 'utf8')
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/=(.*)/s).slice(0, 2) as [string, string])
  )

test('criar só com o padrão: marca o EULA e clica em Criar', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await abrirPagina(j)
  // Tudo à vista, nesta ordem, e Paper já marcado.
  await expect(j.getByRole('button', { name: /^Paper/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(j.getByLabel('Nome do servidor')).toHaveValue('Meu servidor')
  // "Mais opções" fechado: uma linha diz o que vai valer.
  await expect(j.getByRole('button', { name: 'Mais opções' })).toHaveAttribute(
    'aria-expanded',
    'false'
  )
  await expect(j.getByText(/GB de RAM · porta 25565 · até 10 jogadores/)).toBeVisible()
  await expect(eula(j)).not.toBeChecked()
  await expect(j.getByRole('button', { name: 'Criar servidor' })).toBeDisabled()
  await eula(j).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  // Direto para a página do servidor novo, sem tela "Pronto".
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 120_000
  })
  await expect(j.getByText('Tudo pronto!')).toHaveCount(0)
  const pasta = pastaServidor(a.pasta, 'Meu servidor')
  expect(readFileSync(join(pasta, 'eula.txt'), 'utf8')).toMatch(/eula=true/)
  const props = lerProps(pasta)
  expect(props['server-port']).toBe('25565')
  expect(props['max-players']).toBe('10')
})

test('criar com tudo de "Mais opções" mudado: o server.properties e a whitelist saem como pedido', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await abrirPagina(j)
  await j.getByLabel('Nome do servidor').fill('Servidor Cheio')
  await j.getByRole('button', { name: 'Mais opções' }).click()
  await escolherOpcao(j, j.getByLabel('Modo de jogo'), /Criativo|Creative/)
  await escolherOpcao(j, j.getByLabel('Dificuldade'), /Difícil|Hard/)
  await j.getByLabel('Máximo de jogadores').fill('5')
  await j.getByLabel('Porta do servidor').fill('25570')
  await j.getByRole('checkbox', { name: /PvP/ }).uncheck({ force: true })
  await j.getByLabel('Seu nome no jogo (opcional)').fill('AmigoTeste')
  await eula(j).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 120_000
  })
  const pasta = pastaServidor(a.pasta, 'Servidor Cheio')
  const props = lerProps(pasta)
  expect(props['gamemode']).toBe('creative')
  expect(props['difficulty']).toBe('hard')
  expect(props['max-players']).toBe('5')
  expect(props['server-port']).toBe('25570')
  expect(props['pvp']).toBe('false')
  const lista = JSON.parse(readFileSync(join(pasta, 'whitelist.json'), 'utf8')) as {
    name: string
  }[]
  expect(lista.map((x) => x.name)).toContain('AmigoTeste')
})

test('EULA desmarcado: o Criar fica desligado, nada é criado e a marca não é lembrada', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await abrirPagina(j)
  const criar = j.getByRole('button', { name: 'Criar servidor' })
  await expect(criar).toBeDisabled()
  await expect(j.getByText('Marque o EULA para criar o servidor.')).toBeVisible()
  await eula(j).check({ force: true })
  await expect(criar).toBeEnabled()
  await eula(j).uncheck({ force: true })
  await expect(criar).toBeDisabled()
  // Nome vazio também desliga, com o erro ligado ao campo.
  await eula(j).check({ force: true })
  await j.getByLabel('Nome do servidor').fill('')
  await expect(criar).toBeDisabled()
  await expect(j.getByLabel('Nome do servidor')).toHaveAttribute('aria-invalid', 'true')
  expect(existsSync(pastaServidor(a.pasta, 'Meu servidor'))).toBe(false)
  // Sair e voltar: o EULA volta desmarcado.
  await j.getByRole('button', { name: 'Cancelar' }).click()
  await expect(j.getByTestId('criar-servidor')).toHaveCount(0)
  await j.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  await expect(eula(j)).not.toBeChecked()
})

test('trocar o tipo com a lista de versões lenta: a resposta atrasada do tipo antigo não troca a versão', async ({
  abrir,
  simulado
}) => {
  const velha = '1.20.1'
  const pacote = (v: string): string => `https://piston-meta.mojang.com/v1/packages/teste/${v}.json`
  simulado!.responder(URL_MOJANG, () => ({
    json: {
      latest: { release: MC },
      versions: [
        { id: MC, type: 'release', url: pacote(MC) },
        { id: velha, type: 'release', url: pacote(velha) }
      ]
    }
  }))
  // A lista do Paper demora e só traz a versão velha.
  simulado!.responder('fill.papermc.io/v3/projects/paper', (_q, caminho) =>
    caminho === 'fill.papermc.io/v3/projects/paper'
      ? { json: { versions: { '1.20': [velha] } }, atraso: 3000 }
      : { status: 404, json: {} }
  )
  const a = await abrir()
  const j = a.janela
  await pularTour(j)
  await j.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  await expect(j.getByTestId('criar-servidor')).toBeVisible()
  await j.getByLabel('Nome do servidor').fill('Nome que fica')
  await j.getByRole('button', { name: /^Vanilla/ }).click()
  await expect(j.getByLabel('Versão do jogo')).toContainText(MC)
  // Passa o atraso do Paper: a versão continua a do Vanilla e o resto do formulário não se mexeu.
  await j.waitForTimeout(4000)
  await expect(j.getByLabel('Versão do jogo')).toContainText(MC)
  await expect(j.getByLabel('Versão do jogo')).not.toContainText(velha)
  await expect(j.getByRole('button', { name: /^Vanilla/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(j.getByLabel('Nome do servidor')).toHaveValue('Nome que fica')
})

test('lista de versões falhando: o erro aparece na Versão, com "Tentar de novo"', async ({
  abrir,
  simulado
}) => {
  let falha = true
  simulado!.responder('fill.papermc.io/v3/projects/paper', (_q, caminho) =>
    caminho !== 'fill.papermc.io/v3/projects/paper'
      ? { status: 404, json: {} }
      : falha
        ? { status: 500, json: {} }
        : { json: { versions: { '1.21': [MC] } } }
  )
  const a = await abrir()
  const j = a.janela
  await pularTour(j)
  await j.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  const erro = j.locator('#erro-versao')
  await expect(erro).toBeVisible({ timeout: 60_000 })
  await expect(j.getByLabel('Versão do jogo')).toHaveAttribute('aria-describedby', 'erro-versao')
  await expect(j.getByRole('button', { name: 'Criar servidor' })).toBeDisabled()
  falha = false
  await erro.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(j.getByLabel('Versão do jogo')).toContainText(MC)
  await expect(erro).toHaveCount(0)
})

test('criação falhando: volta para a página com tudo preenchido e o erro', async ({
  abrir,
  simulado
}) => {
  // O jar do Paper não baixa.
  simulado!.responder('fill-data.papermc.io/', () => ({ status: 404, json: {} }))
  const a = await abrir()
  const j = a.janela
  await abrirPagina(j)
  await j.getByLabel('Nome do servidor').fill('Vai Falhar')
  await j.getByRole('button', { name: 'Mais opções' }).click()
  await j.getByLabel('Porta do servidor').fill('25599')
  await eula(j).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(j.getByRole('alert').first()).toBeVisible({ timeout: 90_000 })
  // Nada se perdeu e dá para tentar de novo.
  await expect(j.getByLabel('Nome do servidor')).toHaveValue('Vai Falhar')
  await expect(j.getByLabel('Porta do servidor')).toHaveValue('25599')
  await expect(eula(j)).toBeChecked()
  await expect(j.getByRole('button', { name: 'Criar servidor' })).toBeEnabled()
  // Segue na página: nada de recarregar nem de tela "Pronto".
  await expect(j.getByTestId('criar-servidor')).toBeVisible()
})

test('mod falhando depois de criar: o servidor nasce e o aviso vive na página dele, até a pessoa fechar', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  simularMod(simulado!, jar, undefined, { falharDownload: { ligado: true } })
  const a = await abrir()
  const j = a.janela
  await abrirPagina(j)
  await j.getByRole('button', { name: 'Escolher um mod ou modpack' }).click()
  await j
    .getByRole('listitem')
    .filter({ hasText: 'Mod Escolhido' })
    .first()
    .getByRole('button', { name: 'Escolher' })
    .click()
  await expect(j.getByText('Começando por Mod Escolhido')).toBeVisible()
  await eula(j).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 120_000
  })
  expect(existsSync(pastaServidor(a.pasta, 'Mod Escolhido'))).toBe(true)
  const aviso = j.getByTestId('aviso-de-criacao')
  await expect(aviso).toContainText('Não consegui instalar o mod Mod Escolhido')
  // Sobrevive ao recarregar do app.
  await j.reload()
  await expect(j.getByTestId('aviso-de-criacao')).toBeVisible({ timeout: 60_000 })
  // E só sai quando a pessoa fecha.
  await j.getByRole('button', { name: 'Fechar o aviso' }).click()
  await expect(j.getByTestId('aviso-de-criacao')).toHaveCount(0)
  await j.reload()
  await expect(j.locator('[data-nav="Servidores"]')).toBeVisible({ timeout: 60_000 })
  await expect(j.getByTestId('aviso-de-criacao')).toHaveCount(0)
  const mods = join(pastaServidor(a.pasta, 'Mod Escolhido'), 'mods')
  expect(existsSync(mods) ? readdirSync(mods) : []).toEqual([])
})

test('só pelo teclado: a ordem do Tab é a da tela e Enter cria', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await abrirPagina(j)
  await j.getByRole('button', { name: 'Escolher um mod ou modpack' }).focus()
  const ordem: (() => Locator)[] = [
    () => j.getByRole('button', { name: /^Paper/ }),
    () => j.getByRole('button', { name: /^Vanilla/ }),
    () => j.getByRole('button', { name: /^Fabric/ }),
    () => j.getByRole('button', { name: /^Forge/ }),
    () => j.getByRole('button', { name: /^NeoForge/ }),
    () => j.getByLabel('Versão do jogo'),
    () => j.getByLabel('Nome do servidor'),
    () => j.getByRole('button', { name: 'Mais opções' }),
    () => eula(j)
  ]
  for (const passo of ordem) {
    await j.keyboard.press('Tab')
    await expect(passo()).toBeFocused()
  }
  await j.keyboard.press('Space')
  await expect(eula(j)).toBeChecked()
  // O link do EULA, o link do .hubserver e o Cancelar vêm antes do Criar.
  for (let i = 0; i < 4; i++) await j.keyboard.press('Tab')
  await expect(j.getByRole('button', { name: 'Criar servidor' })).toBeFocused()
  await j.keyboard.press('Enter')
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 120_000
  })
})
