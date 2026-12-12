import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  expect,
  indiceDeInstalacoes,
  instalacaoSalva,
  pagina,
  pastaServidor,
  prepararPlay,
  pularTour,
  test,
  type AppDeTeste
} from './apoio'
import type { Locator, Page } from '@playwright/test'
import { arquivosFalsos, MC } from './simulado'
import { simularMod } from './modSimulado'

// Passo 71: criar uma instalação ou um servidor a partir de um mod do Modrinth. O mod simulado é
// de Fabric para o MC de sempre; o teste confere a versão, o loader e o arquivo no disco.

const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

const VELHA = '1.20.1'

// Abre a escolha de um mod pelo diálogo "Nova instalação" (Instalações › + Nova instalação).
async function abrirEscolhaDeInstalacao(j: Page): Promise<void> {
  await pagina(j, 'Instalações')
  await j.getByRole('button', { name: '+ Nova instalação' }).first().click()
  const novo = j.getByRole('dialog')
  await expect(novo.getByRole('radio', { name: 'Do zero', exact: true })).toBeVisible()
  await novo.getByRole('radio', { name: 'De um mod ou modpack' }).click()
  // O Explorar normal: com a barra lateral e o cartão "Criando".
  await expect(j.getByTestId('cartao-criando')).toContainText('Criando: Nova instalação')
  await expect(j.locator('[data-nav="Instalações"]')).toBeVisible()
}

// O Selecao do app é uma lista própria (botão e opções), não um <select>.
async function escolherOpcao(j: Page, campo: Locator, nome: string | RegExp): Promise<void> {
  await campo.click()
  await j.getByRole('option', { name: nome }).click()
}

const cardDo = (j: Page, titulo: string): ReturnType<Page['getByRole']> =>
  j.getByRole('listitem').filter({ hasText: titulo }).first()

const painelDe = (j: Page): ReturnType<Page['getByRole']> =>
  j.getByRole('complementary', { name: 'Conferir e criar' })

const contar = (a: AppDeTeste): number => indiceDeInstalacoes(a).instalacoes.length

test('instalação: escolher não cria nada; Criar instalação cria na versão e no loader do mod e instala o arquivo', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  const { arquivo } = simularMod(simulado!, jar)
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)

  // A tela cheia perdeu tudo o que não serve: sem Fonte, sem "Esconder o que já está instalado",
  // sem "Mudar". Ficam Mods e Modpacks, a busca, a versão do Minecraft, a ordem e as páginas.
  await expect(j.getByRole('radio', { name: 'Shaders' })).toHaveCount(0)
  await expect(j.getByRole('radio', { name: 'Modrinth' })).toHaveCount(0)
  await expect(j.getByText('Esconder o que já está instalado')).toHaveCount(0)
  await expect(j.getByRole('button', { name: 'Mudar', exact: true })).toHaveCount(0)
  await expect(j.getByLabel('Versão do Minecraft')).toBeVisible()
  // O servidor simulado devolve 26 projetos: a tela cheia aparece com a grade cheia.
  await expect(j.getByRole('listitem').filter({ hasText: 'Mod Extra' }).first()).toBeVisible()

  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  const painel = painelDe(j)
  await expect(painel).toBeVisible()
  await expect(cardDo(j, 'Mod Escolhido')).toContainText('Escolhido')
  // Escolher não criou nada.
  expect(contar(a)).toBe(0)
  await expect(painel.getByLabel('Nome da instalação')).toHaveValue('Mod Escolhido')
  await expect(painel.getByLabel('Versão do Minecraft')).toContainText(MC)
  await expect(painel.getByLabel('Loader')).toContainText('Fabric')
  expect(contar(a)).toBe(0)

  await painel.getByLabel('Nome da instalação').fill('Minha com mod')
  await painel.getByRole('button', { name: 'Criar instalação' }).click()
  await expect.poll(() => contar(a), { timeout: 60_000 }).toBe(1)
  const criada = indiceDeInstalacoes(a).instalacoes[0] as { nome: string; pasta: string }
  expect(criada).toMatchObject({
    nome: 'Minha com mod',
    versao: MC,
    loader: 'fabric',
    origem: { tipo: 'zero' }
  })
  const caminho = join(criada.pasta, 'mods', arquivo)
  await expect.poll(() => existsSync(caminho), { timeout: 30_000 }).toBe(true)
  expect(sha('sha1', readFileSync(caminho))).toBe(sha('sha1', jar))
  // Deu certo: vai para a instalação nova.
  await expect(j.getByRole('heading', { name: 'Minha com mod' }).first()).toBeVisible({
    timeout: 30_000
  })
})

test('instalação: trocar a versão e o loader recalcula o outro; a instalação sai com a combinação escolhida', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  const versoes = [
    { id: 'VNOVA0001', jogos: [MC], loaders: ['fabric'], arquivo: 'ModNovo-2.0.0.jar' },
    { id: 'VVELHA001', jogos: [VELHA], loaders: ['fabric', 'forge'], arquivo: 'ModVelho-1.0.0.jar' }
  ]
  simularMod(simulado!, jar, versoes)
  // O Minecraft e o Fabric também conhecem a versão velha.
  const pacote = (v: string): string => `https://piston-meta.mojang.com/v1/packages/teste/${v}.json`
  simulado!.responder('piston-meta.mojang.com/mc/game/version_manifest_v2.json', () => ({
    json: {
      latest: { release: MC },
      versions: [
        { id: MC, type: 'release', url: pacote(MC) },
        { id: VELHA, type: 'release', url: pacote(VELHA) }
      ]
    }
  }))
  simulado!.responder('meta.fabricmc.net/v2/versions/game', () => ({
    json: [
      { version: MC, stable: true },
      { version: VELHA, stable: true }
    ]
  }))
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  const painel = painelDe(j)
  const mc = painel.getByLabel('Versão do Minecraft')
  const loader = painel.getByLabel('Loader')
  // A que o projeto indica vem marcada.
  await expect(mc).toContainText(MC)
  // Só as versões que o projeto publicou, com a indicada marcada.
  await mc.click()
  await expect(j.getByRole('option')).toHaveCount(2)
  await expect(j.getByRole('option', { name: /indicada/ })).toHaveCount(1)
  await j.keyboard.press('Escape')

  // Forge só existe na versão velha: trocar o loader leva a versão junto.
  await escolherOpcao(j, loader, 'Forge')
  await expect(mc).toContainText(VELHA)
  // Trocar a versão para a nova tira o Forge e volta para o Fabric.
  await escolherOpcao(j, mc, new RegExp('^' + MC.replace(/\./g, '\\.')))
  await expect(loader).toContainText('Fabric')
  // A combinação que sai: 1.20.1 com Fabric.
  await escolherOpcao(j, mc, VELHA)
  await expect(loader).toContainText('Fabric')
  expect(contar(a)).toBe(0)
  await painel.getByRole('button', { name: 'Criar instalação' }).click()
  await expect.poll(() => contar(a), { timeout: 60_000 }).toBe(1)
  const criada = indiceDeInstalacoes(a).instalacoes[0] as { pasta: string }
  expect(criada).toMatchObject({ versao: VELHA, loader: 'fabric' })
  const caminho = join(criada.pasta, 'mods', 'ModVelho-1.0.0.jar')
  await expect.poll(() => existsSync(caminho), { timeout: 30_000 }).toBe(true)
  expect(existsSync(join(criada.pasta, 'mods', 'ModNovo-2.0.0.jar'))).toBe(false)
})

test('instalação: o filtro de versão chega à busca e vale na partida do painel', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  simularMod(simulado!, jar, [
    { id: 'VNOVA0001', jogos: [MC], loaders: ['fabric'], arquivo: 'ModNovo-2.0.0.jar' },
    { id: 'VVELHA001', jogos: [VELHA], loaders: ['fabric'], arquivo: 'ModVelho-1.0.0.jar' }
  ])
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)
  await expect(j.getByRole('listitem').filter({ hasText: 'Mod Extra' }).first()).toBeVisible()
  // O filtro pede ao Modrinth só os projetos dessa versão: os de enfeite (1.19.4) somem.
  await escolherOpcao(j, j.getByLabel('Versão do Minecraft'), VELHA)
  await expect(j.getByRole('listitem').filter({ hasText: 'Mod Extra' })).toHaveCount(0)
  await expect
    .poll(() =>
      simulado!.pedidos.some(
        (p) =>
          p.startsWith('api.modrinth.com/v2/search') &&
          decodeURIComponent(p).includes('versions:' + VELHA)
      )
    )
    .toBe(true)
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  // O filtro vale primeiro: o painel abre na versão filtrada, não na que o app indicaria.
  await expect(painelDe(j).getByLabel('Versão do Minecraft')).toContainText(VELHA)
})

test('instalação: modpack só mostra versão e loader para ler; nome e memória valem', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  simularMod(simulado!, jar, undefined, { tipo: 'modpack' })
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)
  await j.getByRole('radio', { name: 'Modpacks' }).click()
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  const painel = painelDe(j)
  await expect(painel).toBeVisible()
  await expect(painel.getByText('Versão e loader vêm do modpack')).toBeVisible()
  await expect(painel.getByLabel('Loader')).toHaveCount(0)
  await expect(painel.getByLabel('Nome da instalação')).toBeVisible()
  await expect(painel.getByRole('slider', { name: /Memória/ })).toBeVisible()
  expect(contar(a)).toBe(0)
})

test('instalação: cancelar volta para onde a pessoa estava e não cria nada', async ({
  abrir,
  simulado
}) => {
  simularMod(simulado!, arquivosFalsos().modJar)
  const a = await abrir('app', (p) =>
    prepararPlay(p, [instalacaoSalva(p, 'a'.repeat(32), 'Base', { loader: 'fabric' })])
  )
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  await expect(painelDe(j)).toBeVisible()
  await j.getByTestId('cartao-criando').getByRole('button', { name: 'Cancelar' }).click()
  await expect(j.getByRole('button', { name: '+ Nova instalação' }).first()).toBeVisible()
  await expect(j.getByTestId('cartao-criando')).toHaveCount(0)
  expect(contar(a)).toBe(1)
  // O último destino do Explorar não mudou: o Explorar da barra lateral segue normal.
  await j.locator('[data-nav="Explorar"]').click()
  await expect(j.getByTestId('cartao-criando')).toHaveCount(0)
  await expect(j.getByTestId('cartao-destino')).toBeVisible()
})

test('instalação: o mod falha depois de a instalação nascer; tentar de novo não cria uma segunda', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  const falha = { ligado: true }
  const { arquivo } = simularMod(simulado!, jar, undefined, { falharDownload: falha })
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  await painelDe(j).getByRole('button', { name: 'Criar instalação' }).click()
  await expect(painelDe(j).getByText(/foi criada, mas não consegui instalar o mod/)).toBeVisible({
    timeout: 60_000
  })
  expect(contar(a)).toBe(1)
  falha.ligado = false
  await painelDe(j).getByRole('button', { name: 'Tentar instalar o mod de novo' }).click()
  const pasta = (indiceDeInstalacoes(a).instalacoes[0] as { pasta: string }).pasta
  await expect.poll(() => existsSync(join(pasta, 'mods', arquivo)), { timeout: 60_000 }).toBe(true)
  expect(contar(a)).toBe(1)
})

test('instalação: só pelo teclado, do Escolher ao Criar instalação', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  const { arquivo } = simularMod(simulado!, jar)
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await abrirEscolhaDeInstalacao(j)
  const escolher = cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' })
  await escolher.focus()
  await j.keyboard.press('Enter')
  const painel = painelDe(j)
  await expect(painel).toBeVisible()
  // A ordem do Tab é a da tela: nome, versão, loader, memória, Criar, Fechar.
  await expect(painel.getByRole('heading', { name: 'Conferir e criar' })).toBeFocused()
  await j.keyboard.press('Tab')
  await expect(painel.getByLabel('Nome da instalação')).toBeFocused()
  await j.keyboard.press('Tab')
  await expect(painel.getByLabel('Versão do Minecraft')).toBeFocused()
  await j.keyboard.press('Tab')
  await expect(painel.getByLabel('Loader')).toBeFocused()
  await j.keyboard.press('Tab')
  await expect(painel.getByRole('slider')).toBeFocused()
  await j.keyboard.press('Tab')
  await expect(painel.getByRole('button', { name: 'Criar instalação' })).toBeFocused()
  await j.keyboard.press('Enter')
  await expect.poll(() => contar(a), { timeout: 60_000 }).toBe(1)
  const pasta = (indiceDeInstalacoes(a).instalacoes[0] as { pasta: string }).pasta
  await expect.poll(() => existsSync(join(pasta, 'mods', arquivo)), { timeout: 30_000 }).toBe(true)
})

test('explorar normal: a barra lateral segue com a fonte, o Instalar e o cartão de destino', async ({
  abrir,
  simulado
}) => {
  simularMod(simulado!, arquivosFalsos().modJar)
  const a = await abrir('app', (p) =>
    prepararPlay(p, [instalacaoSalva(p, 'a'.repeat(32), 'Base', { loader: 'fabric' })])
  )
  const j = a.janela
  await j.locator('[data-nav="Explorar"]').click()
  await expect(j.getByTestId('cartao-destino')).toBeVisible()
  await expect(j.getByRole('radio', { name: 'Shaders' })).toBeVisible()
  await expect(j.getByText('Esconder o que já está instalado')).toBeVisible()
  await expect(cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Instalar' })).toBeVisible()
})

test('servidor: começar por um mod preenche tipo, versão e nome; o mod trava os dois até "Tirar o mod"; o EULA continua com a pessoa', async ({
  abrir,
  simulado
}) => {
  const jar = arquivosFalsos().modJar
  const { arquivo } = simularMod(simulado!, jar)
  const a = await abrir()
  const j = a.janela
  await pularTour(j)
  await j.locator('[data-passo="servidor"]').getByRole('button', { name: 'Criar' }).click()
  await expect(j.getByTestId('criar-servidor')).toBeVisible()
  // Já tinha escrito um nome: o nome da pessoa fica.
  await j.getByLabel('Nome do servidor').fill('Meu nome')
  await j.getByRole('button', { name: 'Escolher um mod ou modpack' }).click()
  await expect(j.getByTestId('cartao-criando')).toContainText('Criando: Novo servidor')
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  // Para servidor, escolher não abre painel: volta para a página com o que já estava preenchido.
  await expect(j.getByTestId('criar-servidor')).toBeVisible()
  await expect(j.getByLabel('Nome do servidor')).toHaveValue('Meu nome')
  await expect(j.getByRole('button', { name: 'Fabric' })).toHaveAttribute('aria-pressed', 'true')
  await expect(j.getByRole('button', { name: /^Paper/ })).toBeDisabled()
  await expect(j.getByLabel('Versão do jogo')).toBeDisabled()
  await expect(j.getByLabel('Versão do jogo')).toContainText(MC)
  await expect(j.getByText('Começando por Mod Escolhido')).toBeVisible()
  // O EULA continua desmarcado e o Criar, desligado.
  await expect(j.getByRole('checkbox', { name: /Li e aceito o/ })).not.toBeChecked()
  await expect(j.getByRole('button', { name: 'Criar servidor' })).toBeDisabled()

  // Tirar o mod destrava tipo e versão.
  await j.getByRole('button', { name: 'Tirar o mod' }).click()
  await expect(j.getByLabel('Versão do jogo')).toBeEnabled()
  await expect(j.getByRole('button', { name: /^Paper/ })).toBeEnabled()

  // De novo com o mod: agora cria e o mod entra em mods/.
  await j.getByRole('button', { name: 'Escolher um mod ou modpack' }).click()
  await cardDo(j, 'Mod Escolhido').getByRole('button', { name: 'Escolher' }).click()
  await expect(j.getByText('Começando por Mod Escolhido')).toBeVisible()
  await expect(j.getByRole('checkbox', { name: /Li e aceito o/ })).not.toBeChecked()
  await j.getByRole('checkbox', { name: /Li e aceito o/ }).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 120_000
  })
  const mods = join(pastaServidor(a.pasta, 'Meu nome'), 'mods')
  await expect.poll(() => existsSync(join(mods, arquivo)), { timeout: 30_000 }).toBe(true)
  expect(readdirSync(mods)).toContain(arquivo)
})
