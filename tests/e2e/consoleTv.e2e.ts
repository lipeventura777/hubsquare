import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  irParaRota,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test,
  type AppDeTeste,
  type Resposta
} from './apoio'
import { MC } from './simulado'

// Passo 74b: console de TV. O "salvando" aparece com o backup agendado (o servidor falso só
// responde o save-off; o "Saved the game" vem quando o teste manda) e some quando termina. As
// luzes têm nome, o visor diz o estado em texto e nada pisca com "Reduzir animações". Os botões
// novos: Fonte - e Fonte + (lembrado), Só avisos, Copiar, Limpar a tela e o Desligar com confirmação.

const SO_PAUSA: Resposta[] = [
  ['^save-off$', 'Automatic saving is now disabled'],
  ['^save-on$', 'Automatic saving is now enabled']
]

async function adiantarRelogio(a: AppDeTeste, ms: number): Promise<void> {
  await a.app.evaluate((_, soma) => {
    const g = globalThis as unknown as { __agoraDeVerdade?: () => number }
    g.__agoraDeVerdade ??= Date.now.bind(Date)
    const agora = g.__agoraDeVerdade
    Date.now = () => agora() + soma
  }, ms)
}

async function ligarNoConsole(a: AppDeTeste): Promise<void> {
  const j = a.janela
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console' })
  await j.getByTestId('console-tv').getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByTestId('console-tv')).toHaveAttribute('data-estado-painel', 'ligado', {
    timeout: 60_000
  })
}

test('console de TV: "salvando" durante o backup agendado, luzes com nome e nada piscando com Reduzir animações', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor TV', MC)
  const servidor = await ligarServidorFalso(a, SO_PAUSA)

  await pagina(j, 'Automação')
  const backup = j.locator('[data-grupo="backup"]')
  await backup.getByRole('switch', { name: 'Fazer backup com o servidor ligado' }).click()
  await backup.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(j.getByTestId('salvo')).toHaveText('Salvo')

  await ligarNoConsole(a)
  const tv = j.getByTestId('console-tv')
  const visor = j.getByTestId('visor-tv')
  await expect(visor.getByRole('status')).toHaveText('LIGADO')
  await expect(j.getByRole('img', { name: 'Luz de ligado ou salvando: acesa' })).toBeVisible()
  await expect(j.getByRole('img', { name: 'Luz de desligado: apagada' })).toBeVisible()

  // Passam 7 horas: o backup agendado começa. O save-all fica esperando o "Saved the game".
  await adiantarRelogio(a, 7 * 60 * 60_000)
  await expect(tv).toHaveAttribute('data-estado-painel', 'salvando', { timeout: 60_000 })
  await expect(visor.getByRole('status')).toHaveText('SALVANDO')
  await expect(
    j.getByRole('img', { name: 'Luz de ligado ou salvando: piscando azul, salvando' })
  ).toBeVisible()
  await expect(j.getByTestId('status-servidor')).toHaveText('Ligado. Salvando o mundo.')
  // O resto do app continua vendo "ligado": a barra lateral não muda.
  await expect(j.locator('[data-nav="Servidores"]')).not.toContainText('Salvando')

  // Reduzir animações: a luz azul e a palavra do visor param de piscar; a cor e o texto ficam.
  await j.evaluate(() => document.documentElement.setAttribute('data-reduzir-animacoes', ''))
  const animacao = (seletor: string): Promise<string> =>
    j.locator(seletor).evaluate((e) => getComputedStyle(e).animationName)
  expect(await animacao('[data-testid="luz-ligado"]')).toBe('none')
  expect(await animacao('[data-testid="visor-tv"] [role="status"]')).toBe('none')
  await expect(j.getByTestId('luz-ligado')).toHaveAttribute('data-luz', 'azul')
  await j.evaluate(() => document.documentElement.removeAttribute('data-reduzir-animacoes'))

  // O jogo salvou: o backup compacta e termina; o painel volta para "ligado".
  await servidor.linha('Saved the game')
  await expect(tv).toHaveAttribute('data-estado-painel', 'ligado', { timeout: 60_000 })
  await expect(visor.getByRole('status')).toHaveText('LIGADO')
  const pasta = join(
    a.pasta,
    'documents',
    'HubSquare',
    'backups',
    basename(pastaServidor(a.pasta, 'Servidor TV'))
  )
  await expect
    .poll(() => (existsSync(pasta) ? readdirSync(pasta).filter((n) => n.endsWith('.zip')) : []))
    .toHaveLength(1)
})

test('console de TV: Fonte, Só avisos, Copiar, Limpar a tela e Desligar com confirmação', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor TV', MC)
  const servidor = await ligarServidorFalso(a)
  await ligarNoConsole(a)
  await servidor.linha('Preparing spawn area: 84%')
  await servidor.linha("Can't keep up! Is the server overloaded? Running 2104ms behind")
  const log = j.getByTestId('console-tv').getByRole('log')
  await expect(log).toContainText('Preparing spawn area')

  // Passo 75 (B3): em Servidores, a linha embaixo do nome diz há quanto tempo está ligado.
  await j.locator('[data-nav="Servidores"]').click()
  await expect(
    j.locator('[data-testid="linha-servidor"][data-servidor="Servidor TV"] [data-coluna="estado"]')
  ).toHaveText(/^Ligado há 1 min(\. Endereço \S+)?$/)
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console' })

  // Fonte + aumenta a letra e fica lembrada depois de recarregar.
  const tamanho = (): Promise<string> =>
    j.locator('[data-console-tv]').evaluate((e) => getComputedStyle(e).fontSize)
  expect(await tamanho()).toBe('13px')
  await j.getByRole('button', { name: 'Aumentar a letra do console' }).click()
  expect(await tamanho()).toBe('14px')
  await j.reload()
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console' })
  expect(await tamanho()).toBe('14px')
  await j.getByRole('button', { name: 'Diminuir a letra do console' }).click()
  expect(await tamanho()).toBe('13px')

  // Só avisos: só o "Can't keep up" fica na tela; desligar volta tudo.
  await j.getByRole('button', { name: 'Só avisos' }).click()
  await expect(j.getByRole('button', { name: 'Só avisos' })).toHaveAttribute('aria-pressed', 'true')
  await expect(log).toContainText("Can't keep up")
  await expect(log).not.toContainText('Preparing spawn area')

  // Copiar leva as linhas da tela (com Só avisos, só os avisos).
  await j.getByRole('button', { name: 'Copiar', exact: true }).click()
  const copiado = await a.app.evaluate(({ clipboard }) => clipboard.readText())
  expect(copiado).toContain("Can't keep up")
  expect(copiado).not.toContain('Preparing spawn area')
  await j.getByRole('button', { name: 'Só avisos' }).click()
  await expect(log).toContainText('Preparing spawn area')

  // Rolar sozinho começa ligado e desliga no clique.
  const rolar = j.getByRole('button', { name: 'Rolar sozinho' })
  await expect(rolar).toHaveAttribute('aria-pressed', 'true')
  await rolar.click()
  await expect(rolar).toHaveAttribute('aria-pressed', 'false')
  await rolar.click()

  // Limpar a tela: as linhas somem só da tela. Linha nova continua chegando, e o histórico do
  // processo principal continua inteiro (outra aba e volta: tudo de novo).
  await j.getByRole('button', { name: 'Limpar', exact: true }).click()
  await expect(log).not.toContainText('Preparing spawn area')
  await expect(log).toContainText('Tela limpa. O log continua salvo em Logs.')
  await servidor.linha('Linha depois de limpar')
  await expect(log).toContainText('Linha depois de limpar')
  const historico = await j.evaluate(async () =>
    (await window.api.lerConsole()).historico.map((l) => l.texto).join('\n')
  )
  expect(historico).toContain('Preparing spawn area')
  const latest = join(pastaServidor(a.pasta, 'Servidor TV'), 'logs', 'latest.log')
  if (existsSync(latest)) expect(readFileSync(latest, 'utf8')).not.toBe('')
  await irParaRota(j, { pagina: 'Servidor', aba: 'Jogadores' })
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console' })
  await expect(log).toContainText('Preparing spawn area')

  // Os canais levam às divisões do Console. Com a TV na tela, os chips das divisões saem (Passo 75).
  await expect(j.locator('[role="tab"][data-secao]')).toHaveCount(0)
  await j.getByTestId('console-tv').getByRole('button', { name: 'Logs', exact: true }).click()
  await expect(j.locator('[data-secao="Logs"]')).toHaveAttribute('aria-selected', 'true')
  await j.locator('[data-secao="Ao vivo"]').click()

  // Desligar pede confirmação; Cancelar não desliga.
  const tv = j.getByTestId('console-tv')
  await tv.getByRole('button', { name: 'Desligar', exact: true }).click()
  const dialogo = j.getByRole('dialog', { name: 'Desligar o servidor?' })
  await expect(dialogo).toContainText('Um backup é feito ao desligar.')
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await expect(tv).toHaveAttribute('data-estado-painel', 'ligado')
  await tv.getByRole('button', { name: 'Desligar', exact: true }).click()
  await dialogo.getByRole('button', { name: 'Desligar', exact: true }).click()
  await expect(tv).toHaveAttribute('data-estado-painel', 'desligado', { timeout: 60_000 })
  await expect(j.getByTestId('visor-tv').getByRole('status')).toHaveText('DESLIGADO')
  await expect(j.getByRole('img', { name: 'Luz de desligado: acesa' })).toBeVisible()
  await expect(tv.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible()
})

// Passo 75 (B4): ligar de novo com a TV aberta não mostra a TPS da vez anterior (a leitura nova
// fica sem resposta aqui), e a TV lê o histórico do console uma vez só ao abrir.
test('console de TV: religar não mostra a TPS anterior e a TV lê o console uma vez', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor TV', MC)
  await ligarServidorFalso(a)
  await a.app.evaluate(({ ipcMain }) => {
    type Tratador = (...x: unknown[]) => Promise<{ ok: boolean; valor?: object }>
    const mapa = (ipcMain as unknown as { _invokeHandlers?: Map<string, Tratador> })._invokeHandlers
    const desempenho = mapa?.get('desempenho:visao')
    const console = mapa?.get('servidor:console')
    if (!desempenho || !console) throw new Error('canais não encontrados')
    const g = globalThis as unknown as { __tpsResponde: boolean; __leiturasConsole: number }
    g.__tpsResponde = true
    g.__leiturasConsole = 0
    ipcMain.removeHandler('desempenho:visao')
    ipcMain.handle('desempenho:visao', async (e) => {
      if (!g.__tpsResponde) return new Promise(() => {})
      const r = await desempenho(e)
      return r.ok ? { ...r, valor: { ...r.valor, tps: 19.5, tpsDisponivel: true } } : r
    })
    ipcMain.removeHandler('servidor:console')
    ipcMain.handle('servidor:console', (e) => {
      g.__leiturasConsole++
      return console(e)
    })
  })
  const leituras = (): Promise<number> =>
    a.app.evaluate(() => (globalThis as unknown as { __leiturasConsole: number }).__leiturasConsole)

  // Abrir a TV lê o console 6 vezes (painel, visor, linhas e o resto da página). Antes do conserto
  // eram 7: o Console da TV também ouvia e lia o histórico para ele mesmo, além das linhas da TV.
  await irParaRota(j, { pagina: 'Servidor', aba: 'Jogadores' })
  await a.app.evaluate(() => {
    ;(globalThis as unknown as { __leiturasConsole: number }).__leiturasConsole = 0
  })
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console' })
  const tv = j.getByTestId('console-tv')
  await expect(tv).toBeVisible()
  await j.waitForTimeout(1500)
  expect(await leituras()).toBe(6)

  await tv.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(tv).toHaveAttribute('data-estado-painel', 'ligado', { timeout: 60_000 })
  const visor = j.getByTestId('visor-tv')
  await expect(visor).toContainText('TPS 19.5')

  // Desliga e liga de novo; a leitura nova não chega, e a TPS antiga não pode aparecer.
  await a.app.evaluate(() => {
    ;(globalThis as unknown as { __tpsResponde: boolean }).__tpsResponde = false
  })
  await j.evaluate(() => window.api.desligar())
  await expect(tv).toHaveAttribute('data-estado-painel', 'desligado', { timeout: 60_000 })
  await tv.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(tv).toHaveAttribute('data-estado-painel', 'ligado', { timeout: 60_000 })
  await expect(visor).toContainText('jogador')
  await expect(visor).not.toContainText('TPS')
})

test('Servidores: o "Ligado há" anda sozinho com a página parada', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Relógio', MC)
  await ligarServidorFalso(a)
  await ligarNoConsole(a)
  // Relógio falso na tela, correndo normal; depois pula 5 minutos sem nada acontecer.
  await j.clock.install()
  await j.clock.resume()
  await j.locator('[data-nav="Servidores"]').click()
  const linha = j.locator(
    '[data-testid="linha-servidor"][data-servidor="Servidor Relógio"] [data-coluna="estado"]'
  )
  await expect(linha).toHaveText(/^Ligado há 1 min/)
  await j.clock.fastForward('05:00')
  // Arredonda para baixo: de 0 a 1 min no começo, 5 min depois do pulo. Sem esperar outro
  // evento do app recarregar a lista (2 s no máximo).
  await expect(linha).toHaveText(/^Ligado há 5 min/, { timeout: 2000 })
})
