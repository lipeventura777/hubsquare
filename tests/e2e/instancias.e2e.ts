import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import {
  criarServidorPelaTela,
  expect,
  filtrarConteudo,
  instalacaoSalva,
  pagina,
  pastaServidor,
  prepararPlay,
  removerDoConteudo,
  test
} from './apoio'
import { arquivosFalsos, MC } from './simulado'

// Passo 55: listas de Servidores e Instalações com mais informação, a página de cada instância
// com as abas da ESPEC e a aba Conteúdo única (filtros, ativar, remover e Adicionar conteúdo).

const UM = 'a'.repeat(32)
const DOIS = 'b'.repeat(32)

// As abas da página, na ordem, e as setas do teclado trocando a aba escolhida.
async function conferirAbas(j: Page, nomes: string[]): Promise<void> {
  // O nome de cada aba (a marca de aviso, quando tem, fica no rótulo escondido).
  const abas = j.getByRole('tablist').first().getByRole('tab')
  await expect(abas).toHaveCount(nomes.length)
  for (const [i, nome] of nomes.entries()) await expect(abas.nth(i)).toContainText(nome)
  const escolhida = j.getByRole('tab', { selected: true }).first()
  const antes = await escolhida.textContent()
  await escolhida.focus()
  await j.keyboard.press('ArrowRight')
  await expect(j.getByRole('tab', { selected: true }).first()).not.toHaveText(antes ?? '')
}

test('Servidores e Conteúdo do servidor: colunas, abas, ativar, remover e Adicionar', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Lista', MC)
  const plugins = join(pastaServidor(a.pasta, 'Servidor Lista'), 'plugins')
  mkdirSync(plugins, { recursive: true })
  copyFileSync(arquivosFalsos().caminhoPlugin, join(plugins, 'PluginDeTeste-1.0.0.jar'))
  copyFileSync(arquivosFalsos().caminhoPlugin, join(plugins, 'OutroPlugin-1.0.0.jar'))

  // Passo 75: a linha diz o estado e o tempo (nunca ligado); o que é, o último backup (nenhum, em
  // aviso) e o tamanho ficam no cartão Pasta do servidor, na Visão geral.
  await j.locator('[data-nav="Servidores"]').click()
  const linha = j.locator('[data-testid="linha-servidor"][data-servidor="Servidor Lista"]')
  await expect(linha.locator('[data-coluna="estado"]')).toHaveText(
    'Desligado. Ainda não foi ligado'
  )
  await expect(linha.getByRole('button', { name: 'Ligar Servidor Lista' })).toBeVisible()
  await expect(j.getByTestId('status-servidores')).toHaveText('1 servidor.')

  // Procurar filtra pelo nome (sem diferença de maiúscula); sem resultado, a lista diz isso.
  const procurar = j.getByRole('searchbox', { name: 'Procurar' })
  await procurar.fill('nada assim')
  await expect(linha).toHaveCount(0)
  await expect(j.getByText('Nenhum servidor com esse nome.')).toBeVisible()
  await procurar.fill('LISTA')
  await expect(linha).toBeVisible()
  await procurar.fill('')

  // A página do servidor abre com as abas da ESPEC (e as setas trocam a aba).
  await linha.getByTestId('abrir-servidor').click()
  await conferirAbas(j, [
    'Visão geral',
    'Conteúdo',
    'Console',
    'Jogadores',
    'Mundos e backups',
    'Arquivos',
    'Desempenho',
    'Configurações'
  ])
  await j
    .getByRole('tab', { name: /^Visão geral/ })
    .first()
    .click()
  const pastaDoServidor = j.getByTestId('pasta-do-servidor')
  await expect(pastaDoServidor.locator('[data-coluna="conteudo"]')).toContainText('Plugins · 2')
  await expect(pastaDoServidor.locator('[data-coluna="backup"] dd')).toHaveText('Nenhum')
  await expect(pastaDoServidor.locator('[data-coluna="backup"] dd')).toHaveClass(/text-aviso/)
  await expect(pastaDoServidor.locator('[data-coluna="tamanho"]')).toContainText(/\d.*B/)

  // Conteúdo: etiquetas com contagem, interruptor e remover pelo menu, conferidos no disco.
  await pagina(j, 'Mods')
  await expect(j.getByRole('button', { name: /^Tudo[^0-9]*2$/ })).toBeVisible()
  await filtrarConteudo(j, /^Plugins/)
  const interruptor = j.getByRole('switch').first()
  await expect(interruptor).toHaveAttribute('aria-checked', 'true')
  await interruptor.click()
  await expect
    .poll(
      () =>
        existsSync(join(plugins, 'OutroPlugin-1.0.0.jar.disabled')) ||
        existsSync(join(plugins, 'PluginDeTeste-1.0.0.jar.disabled'))
    )
    .toBe(true)
  await j.getByRole('switch', { checked: false }).first().click()
  await expect
    .poll(
      () =>
        existsSync(join(plugins, 'OutroPlugin-1.0.0.jar')) &&
        existsSync(join(plugins, 'PluginDeTeste-1.0.0.jar'))
    )
    .toBe(true)
  await removerDoConteudo(j)
  await expect(j.getByRole('button', { name: 'Desfazer' })).toBeVisible()
  await expect(j.getByRole('button', { name: /^Tudo[^0-9]*1$/ })).toBeVisible()

  // Nada de botão vermelho "Remover" em cada linha.
  await expect(j.getByRole('button', { name: 'Remover', exact: true })).toHaveCount(0)

  // Adicionar conteúdo abre o Explorar com o servidor de destino.
  await j.getByTestId('adicionar-conteudo').click()
  await expect(j.getByRole('button', { name: /^Voltar para / })).toBeVisible()
})

test('Instalações, página da instalação e Adicionar conteúdo na instalação certa', async ({
  abrir
}) => {
  const a = await abrir('app', (p) =>
    prepararPlay(p, [
      instalacaoSalva(p, UM, 'Meu Fabric', { loader: 'fabric' }),
      instalacaoSalva(p, DOIS, 'Outra', { loader: 'fabric' })
    ])
  )
  const j = a.janela

  // Explorar sem instalação escolhida pede uma antes de instalar.
  await pagina(j, 'Explorar')
  await expect(j.getByTestId('cartao-destino')).toContainText('Escolha onde instalar')

  // Cartões com o que é, versão e JOGAR; o último cria outra.
  await pagina(j, 'Instalações')
  const cartao = j.locator('[data-testid="cartao-instalacao"][data-instalacao="Meu Fabric"]')
  await expect(cartao.locator('[data-campo="o-que-e"]')).toHaveText('Minecraft puro, sem mods')
  await expect(cartao).toContainText(`Fabric ${MC}`)
  await expect(j.getByTestId('cartao-nova-instalacao')).toBeVisible()
  // Nenhuma foi jogada: sem o selo no cartão e sem a frase na barra de status.
  await expect(j.getByText('Última jogada', { exact: true })).toHaveCount(0)
  await expect(j.getByText(/foi a última jogada/)).toHaveCount(0)

  // A página da instalação: abas da ESPEC e a ação principal no cabeçalho.
  await cartao.getByTestId('abrir-item').click()
  // Passo 74: a Visão geral repete o nome no destaque; o título da página é o h1.
  await expect(j.getByRole('heading', { name: 'Meu Fabric', level: 1 })).toBeVisible()
  await conferirAbas(j, ['Visão geral', 'Conteúdo', 'Mundos', 'Capturas', 'Configurações'])

  // Conteúdo › Adicionar conteúdo: o Explorar abre com esta instalação de destino.
  await j.getByRole('tab', { name: 'Conteúdo' }).click()
  await j.getByTestId('adicionar-conteudo').click()
  await expect(j.getByRole('button', { name: 'Voltar para Meu Fabric' })).toBeVisible()
  await expect(j.getByTestId('cartao-destino')).toHaveCount(0)
})

test('estado vazio de Instalações: Nova instalação e Entrar com convite', async ({ abrir }) => {
  const a = await abrir('app', (p) => prepararPlay(p, []))
  const j = a.janela
  await pagina(j, 'Instalações')
  // Os dois botões ficam só no estado vazio, sem repetir no cabeçalho.
  await expect(j.getByRole('button', { name: '+ Nova instalação', exact: true })).toHaveCount(1)
  await expect(j.getByRole('button', { name: 'Entrar com convite' })).toHaveCount(1)
})
