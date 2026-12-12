import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import {
  type AppDeTeste,
  criarServidorPelaTela,
  expect,
  indiceDeInstalacoes,
  instalacaoSalva,
  irParaRota,
  virarAmigo,
  pastaServidor,
  test
} from './apoio'
import { MC } from './simulado'
import { OPCOES_CONFIG } from '../../src/shared/configuracoesRegras'
import { SECOES_CONFIGURACOES } from '../../src/shared/navegacaoRegras'

// Passo 57: Configurações em lista (ESPEC-UI seção 7). Toda opção de antes existe no lugar novo e
// grava no mesmo arquivo; a lista de seções anda pelo mouse e pelo teclado nos 3 tamanhos; o que
// pede confirmação não muda nada quando a pessoa cancela.

const ID = 'e'.repeat(32)
const IMAGEM = join(__dirname, '..', '..', 'build', 'logo', 'png', 'hubsquare-512.png')
const dados = (a: AppDeTeste): string => join(a.pasta, 'appData', 'HubSquare')
// O arquivo só aparece depois da primeira mudança salva: ausente conta como vazio.
const lerJson = (f: string): Record<string, unknown> => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'))
  } catch {
    return {}
  }
}
const json = (a: AppDeTeste, nome: string): Record<string, unknown> => lerJson(join(dados(a), nome))

async function abrirComInstalacao(
  abrir: (n?: string, p?: (pasta: string) => void) => Promise<AppDeTeste>
): Promise<AppDeTeste> {
  return abrir('app', (p) =>
    writeFileSync(
      join(p, 'appData', 'HubSquare', 'instalacoes.json'),
      JSON.stringify({ ignorados: [], instalacoes: [instalacaoSalva(p, ID, 'Minha instalação')] })
    )
  )
}

async function tamanho(a: AppDeTeste, w: number, h: number): Promise<void> {
  await a.app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const j = BrowserWindow.getAllWindows()[0]
      j.unmaximize()
      j.setContentSize(w, h)
    },
    [w, h]
  )
  await expect.poll(() => a.janela.evaluate(() => innerWidth)).toBe(w)
}

// Sem servidor: pula o tour e fica no modo amigo.
async function soJogar(j: Page): Promise<void> {
  await virarAmigo(j)
}

const linha = (j: Page, id: string): ReturnType<Page['locator']> => j.getByTestId(`opcao-${id}`)
const salvo = (j: Page): ReturnType<Page['locator']> => j.getByTestId('salvo')

test('cada opção de antes existe no lugar novo e grava no mesmo arquivo', async ({ abrir }) => {
  test.setTimeout(6 * 60_000)
  const a = await abrirComInstalacao(abrir)
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Lista', MC)

  // A tabela de antes e depois (src/shared/configuracoesRegras.ts): cada linha no lugar novo.
  for (const o of OPCOES_CONFIG) {
    await irParaRota(j, o.depois)
    if (o.id === 'apagar-imagem') {
      await linha(j, 'fundo').getByRole('button', { name: 'Escolher fundo' }).click()
    }
    await expect(linha(j, o.id).first(), `${o.id} (antes: ${o.antes})`).toBeAttached()
  }

  // Aparência: tudo salva na hora no aparencia.json, com o "Salvo" ao lado do título.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await j.locator('[data-tema-opcao="escuro"]').click()
  await expect.poll(() => json(a, 'aparencia.json').temaApp).toBe('escuro')
  await expect(salvo(j)).toHaveText('Salvo')
  await linha(j, 'tamanho').getByRole('radio', { name: '115%' }).click()
  await expect.poll(() => json(a, 'aparencia.json').tamanhoInterface).toBe(1.15)
  await linha(j, 'tamanho').getByRole('radio', { name: '100%' }).click()
  await expect.poll(() => json(a, 'aparencia.json').tamanhoInterface).toBe(1)
  const logo = linha(j, 'logo').getByRole('switch')
  const logoAntes = (await logo.getAttribute('aria-checked')) === 'true'
  await logo.click()
  await expect.poll(() => json(a, 'aparencia.json').logoNaBarra).toBe(!logoAntes)
  await linha(j, 'animacao-fundo').getByRole('radio', { name: /^Leve/ }).check({ force: true })
  await expect.poll(() => json(a, 'aparencia.json').animacaoFundo).toBe('leve')
  await linha(j, 'reduzir-animacoes').getByRole('switch').click()
  await expect.poll(() => json(a, 'aparencia.json').reduzirAnimacoes).toBe(true)

  // Jogo: o launcher salva na hora no ajustes-jogo.json.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  await linha(j, 'launcher-oficial').getByRole('switch').click()
  await expect.poll(() => json(a, 'ajustes-jogo.json').sempreLauncherOficial).toBe(true)
  await expect(salvo(j)).toHaveText('Salvo')

  // Atualizações: as duas chaves de antes, cada uma no seu arquivo.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Atualizações' })
  await linha(j, 'atualizar-app').getByRole('switch').click()
  await expect.poll(() => json(a, 'atualizacao-app.json').ligado).toBe(false)
  await linha(j, 'verificar-atualizacoes').getByRole('switch').click()
  await expect.poll(() => json(a, 'ajustes.json').verificarAtualizacoes).toBe(false)

  // Servidor › Geral: grupo com campos; o Salvar do fim grava o server.properties.
  const props = join(pastaServidor(a.pasta, 'Servidor Lista'), 'server.properties')
  await irParaRota(j, { pagina: 'Servidor', aba: 'Configurações', secao: 'Geral' })
  const salvar = j.getByTestId('opcoes-do-servidor').getByRole('button', { name: 'Salvar' })
  await expect(salvar).toBeDisabled() // nada mudou ainda
  await linha(j, 'porta').getByRole('spinbutton').fill('25570')
  await salvar.click()
  await expect.poll(() => readFileSync(props, 'utf8')).toMatch(/^server-port=25570$/m)
  await linha(j, 'max-jogadores').getByRole('spinbutton').fill('12')
  await salvar.click()
  await expect.poll(() => readFileSync(props, 'utf8')).toMatch(/^max-players=12$/m)

  // Automação: cada grupo salva só a parte dele no hubsquare.json.
  const info = join(pastaServidor(a.pasta, 'Servidor Lista'), 'hubsquare.json')
  await irParaRota(j, { pagina: 'Servidor', aba: 'Configurações', secao: 'Automação' })
  await linha(j, 'desligar-vazio').getByRole('switch').click()
  await linha(j, 'backup-agendado').getByRole('switch').click()
  await j
    .locator('fieldset', { has: linha(j, 'desligar-vazio') })
    .getByRole('button', { name: 'Salvar' })
    .click()
  await expect
    .poll(() => (lerJson(info).automacao as { vazio?: { ligado: boolean } })?.vazio?.ligado)
    .toBe(true)
  // O backup ainda não foi salvo (outro grupo).
  expect((lerJson(info).automacao as { backup: { ligado: boolean } }).backup.ligado).toBe(false)
  await j
    .locator('fieldset', { has: linha(j, 'backup-agendado') })
    .getByRole('button', { name: 'Salvar' })
    .click()
  await expect
    .poll(() => (lerJson(info).automacao as { backup: { ligado: boolean } }).backup.ligado)
    .toBe(true)

  // Instalação › Configurações: os campos do Editar, pelo mesmo editarInstalacao.
  await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
  await linha(j, 'nome-instalacao').getByRole('textbox').fill('Nome Novo')
  await j.getByRole('tabpanel').getByRole('button', { name: 'Salvar' }).click()
  await expect.poll(() => indiceDeInstalacoes(a).instalacoes[0].nome).toBe('Nome Novo')
  await expect(j.getByTestId('cabecalho-pagina').getByRole('heading', { level: 1 })).toHaveText(
    'Nome Novo'
  )
})

test('lista de seções: mouse e teclado nos 3 tamanhos e as abas na janela pequena', async ({
  abrir
}) => {
  test.setTimeout(4 * 60_000)
  const a = await abrirComInstalacao(abrir)
  const j = a.janela
  await soJogar(j)
  // A página que sai fica inerte por cima por um instante: vale só a nova.
  const lista = j.locator('[data-testid="lista-de-secoes"]:not([inert] *)')
  const titulo = j.locator('[role=tabpanel]:not([inert] *)').getByRole('heading', { level: 2 })
  const secoes = Object.keys(SECOES_CONFIGURACOES)

  for (const [w, h] of [
    [1024, 640],
    [1366, 768],
    [1920, 1080]
  ] as const) {
    await tamanho(a, w, h)
    await irParaRota(j, { pagina: 'Configurações' })
    // Com 100%, a lista fica à esquerda nos três tamanhos.
    await expect(lista).toHaveCSS('flex-direction', 'column')
    for (const s of secoes) {
      await lista.locator(`[data-secao="${s}"]`).click()
      await expect(lista.locator(`[data-secao="${s}"]`)).toHaveAttribute('aria-selected', 'true')
      await expect(titulo).toHaveText(s)
    }
    // Teclado: setas, Home e End; o foco vai junto e o painel acompanha.
    await lista.locator('[aria-selected="true"]').focus()
    await j.keyboard.press('Home')
    await expect(lista.locator('[data-secao="Aparência"]')).toBeFocused()
    await j.keyboard.press('ArrowDown')
    await expect(lista.locator('[data-secao="Jogo"]')).toBeFocused()
    await expect(titulo).toHaveText('Jogo')
    await j.keyboard.press('End')
    await expect(lista.locator('[data-secao="Ajuda e problemas"]')).toBeFocused()
    await expect(lista.locator('[data-secao="Avançado"]')).toHaveCount(0)
    await j.keyboard.press('ArrowDown') // dá a volta
    await expect(titulo).toHaveText('Aparência')
    // Só a seção ativa entra no Tab; o próximo Tab vai para o painel.
    await expect(lista.locator('[tabindex="0"]')).toHaveCount(1)
  }

  // Janela pequena (1024 com a interface em 130%): a lista vira uma linha de abas no topo, e as
  // setas para os lados andam.
  await tamanho(a, 1024, 640)
  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await linha(j, 'tamanho').getByRole('radio', { name: '130%' }).click()
  await expect(lista).toHaveCSS('flex-direction', 'row')
  const caixaLista = (await lista.boundingBox())!
  const caixaPainel = (await j.getByRole('tabpanel').boundingBox())!
  expect(caixaLista.y + caixaLista.height).toBeLessThanOrEqual(caixaPainel.y + 1)
  await lista.locator('[aria-selected="true"]').focus()
  await j.keyboard.press('ArrowRight')
  await expect(titulo).toHaveText('Jogo')
  await j.keyboard.press('ArrowLeft')
  await expect(titulo).toHaveText('Aparência')
  await linha(j, 'tamanho').getByRole('radio', { name: '100%' }).click()
  await expect(lista).toHaveCSS('flex-direction', 'column')

  // Cada controle aponta para o rótulo e a explicação da própria linha (aria-describedby).
  const interruptor = linha(j, 'reduzir-animacoes').getByRole('switch')
  const descrito = await interruptor.getAttribute('aria-describedby')
  expect(descrito).toBeTruthy()
  await expect(j.locator(`[id="${descrito}"]`)).toHaveText(/movimentos|Windows/)
  const seletor = linha(j, 'idioma').getByRole('combobox')
  await expect(seletor).toHaveAccessibleName('Idioma')
  await expect(seletor).toHaveAccessibleDescription(/Language/)
  // Grupos de opções são fieldset com legend.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  await expect(j.getByRole('group', { name: 'Memória padrão' })).toBeVisible()
})

test('o que pede confirmação não muda nada quando a pessoa cancela', async ({ abrir }) => {
  test.setTimeout(4 * 60_000)
  const a = await abrirComInstalacao(abrir)
  const j = a.janela

  await soJogar(j)

  // Pasta das instalações: cancelar o seletor do Windows deixa a pasta como estava.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Pastas e downloads' })
  const caminho = linha(j, 'pasta-instalacoes').locator('p.font-mono')
  await expect(caminho).not.toHaveText('')
  const antes = await caminho.textContent()
  await a.app.evaluate(({ dialog }) => {
    dialog.showOpenDialog = (async () => ({
      canceled: true,
      filePaths: []
    })) as typeof dialog.showOpenDialog
  })
  await j.getByRole('button', { name: 'Escolher outra pasta' }).click()
  await j.waitForTimeout(500)
  await expect(caminho).toHaveText(antes!)
  expect(json(a, 'ajustes-jogo.json').pastaInstalacoes ?? null).toBe(null)
  await expect(linha(j, 'downloads-manuais').locator('li')).toHaveCount(0)
  await j.getByRole('button', { name: 'Adicionar pasta' }).click()
  await j.waitForTimeout(500)
  await expect(linha(j, 'downloads-manuais').locator('li')).toHaveCount(0)

  // Apagar uma imagem de fundo: Cancelar deixa a imagem na pasta e no fundo.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência', sub: 'Fundo' })
  await a.escolherArquivo(IMAGEM)
  await j.getByRole('button', { name: 'Escolher uma imagem…' }).click()
  await expect.poll(() => json(a, 'aparencia.json').fundoApp).toMatchObject({ tipo: 'imagem' })
  const fundos = join(dados(a), 'fundos')
  await expect.poll(() => existsSync(fundos) && readdirSync(fundos).length).toBe(1)
  await linha(j, 'apagar-imagem').getByRole('button', { name: 'Apagar' }).click()
  const dialogo = j.locator('dialog[open]')
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialogo).toHaveCount(0)
  expect(readdirSync(fundos)).toHaveLength(1)
  expect(json(a, 'aparencia.json').fundoApp).toMatchObject({ tipo: 'imagem' })

  // Mudança não salva: sair pergunta. "Continuar editando" fica no lugar com o rascunho; "Sair
  // sem salvar" sai sem gravar nada.
  await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
  const nome = linha(j, 'nome-instalacao').getByRole('textbox')
  await nome.fill('Rascunho')
  await j.locator('[data-nav="Início"]').click()
  const sair = j.locator('dialog[open]')
  await expect(sair).toContainText('Sair sem salvar?')
  await sair.getByRole('button', { name: 'Continuar editando' }).click()
  await expect(sair).toHaveCount(0)
  await expect(nome).toHaveValue('Rascunho')
  await expect(j.locator('[data-nav="Instalações"]')).toHaveAttribute('aria-current', 'page')
  expect(indiceDeInstalacoes(a).instalacoes[0].nome).toBe('Minha instalação')
  // Pelo teclado: Esc no diálogo também cancela.
  await j.locator('[data-nav="Início"]').click()
  await expect(sair).toBeVisible()
  await j.keyboard.press('Escape')
  await expect(sair).toHaveCount(0)
  await expect(nome).toHaveValue('Rascunho')
  await j.locator('[data-nav="Início"]').click()
  await sair.getByRole('button', { name: 'Sair sem salvar' }).click()
  await expect(j.locator('[data-nav="Início"]')).toHaveAttribute('aria-current', 'page')
  expect(indiceDeInstalacoes(a).instalacoes[0].nome).toBe('Minha instalação')
  // Na volta, o campo mostra o valor salvo e sair não pergunta mais.
  await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
  await expect(linha(j, 'nome-instalacao').getByRole('textbox')).toHaveValue('Minha instalação')
  await j.locator('[data-nav="Início"]').click()
  await expect(j.locator('dialog[open]')).toHaveCount(0)
})

// Passo 59: salvar a janela mostra o número normalizado e desliga o Salvar.
test('jogo › janela: "0800" sobre 800 salvo vira 800 e o Salvar desliga', async ({ abrir }) => {
  const a = await abrirComInstalacao(abrir)
  const j = a.janela
  await soJogar(j)
  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  const grupo = j.getByTestId('opcao-janela-do-jogo')
  await grupo.getByRole('switch').click() // sai do "deixar o launcher decidir": 1280 x 720
  const largura = j.getByRole('textbox', { name: 'Largura' })
  const salvar = j.getByRole('button', { name: 'Salvar tamanho' })
  await largura.fill('800')
  await salvar.click()
  await expect
    .poll(() => json(a, 'ajustes-jogo.json').resolucao)
    .toEqual({
      largura: 800,
      altura: 720
    })
  await expect(salvar).toBeDisabled()
  await largura.fill('0800')
  await expect(salvar).toBeEnabled()
  await salvar.click()
  await expect(largura).toHaveValue('800')
  await expect(salvar).toBeDisabled()
})

// Passo 59: enquanto um grupo do Jogo salva, o outro espera. Os dois gravam o mesmo arquivo.
test('jogo: salvando a memória, a janela fica travada', async ({ abrir }) => {
  const a = await abrirComInstalacao(abrir)
  const j = a.janela
  await soJogar(j)
  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  const janela = j.getByTestId('opcao-janela-do-jogo').getByRole('switch')
  await expect(janela).toBeEnabled()
  // Uma gravação que não termina.
  await a.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('ajustesJogo:salvar')
    ipcMain.handle('ajustesJogo:salvar', () => new Promise(() => {}))
  })
  await j.getByTestId('opcao-memoria-padrao').getByRole('switch').click()
  await expect(janela).toBeDisabled()
})

// Passo 59: uma versão salva que saiu do catálogo continua escolhida, sem a tela trocar sozinha.
test('instalação: versão fora do catálogo continua escolhida', async ({ abrir }) => {
  const a = await abrir('app', (p) =>
    writeFileSync(
      join(p, 'appData', 'HubSquare', 'instalacoes.json'),
      JSON.stringify({
        ignorados: [],
        instalacoes: [instalacaoSalva(p, ID, 'Minha instalação', { versao: '1.0.0-antiga' })]
      })
    )
  )
  const j = a.janela
  await soJogar(j)
  await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
  const campo = linha(j, 'versao-instalacao').getByRole('combobox', { name: 'Versão do Minecraft' })
  await expect(campo).toContainText('1.0.0-antiga')
  await j.waitForTimeout(500)
  await expect(campo).toContainText('1.0.0-antiga')
  await expect(j.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled()
})
