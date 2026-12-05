import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
  criarPeloAssistente,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test,
  type AppDeTeste,
  type Resposta
} from './apoio'
import { MC } from './simulado'

// Passo 39: Automação com o servidor falso. O relógio do processo principal é adiantado pelo teste
// (Date.now somado a um tempo), então "15 minutos vazio" e "6 horas" passam em segundos. A
// verificação do app roda a cada 15 s: o teste espera a próxima.

const SALVAR: Resposta[] = [
  ['^save-off$', 'Automatic saving is now disabled'],
  ['^save-all flush$', 'Saved the game'],
  ['^save-on$', 'Automatic saving is now enabled']
]

// Só neste processo e só neste teste: o app inteiro lê o tempo pelo Date.now.
async function adiantarRelogio(a: AppDeTeste, ms: number): Promise<void> {
  await a.app.evaluate((_, soma) => {
    const g = globalThis as unknown as { __agoraDeVerdade?: () => number }
    g.__agoraDeVerdade ??= Date.now.bind(Date)
    const agora = g.__agoraDeVerdade
    Date.now = () => agora() + soma
  }, ms)
}

async function ligar(a: AppDeTeste): Promise<void> {
  await pagina(a.janela, 'Painel')
  await a.janela.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(a.janela.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
}

const acoes = (a: AppDeTeste): string => {
  const arquivo = join(pastaServidor(a.pasta, 'Servidor Automacao'), 'hubsquare-acoes.log')
  return existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : ''
}

test('automação: desliga o servidor vazio depois do tempo e anota a ação', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarPeloAssistente(j, 'Servidor Automacao', MC)
  const servidor = await ligarServidorFalso(a)

  await pagina(j, 'Automação')
  // Passo 57: cada grupo da lista tem o próprio Salvar.
  const vazio = j.locator('[data-grupo="vazio"]')
  await vazio.getByRole('switch', { name: 'Desligar quando ninguém estiver jogando' }).click()
  await vazio.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(j.getByTestId('salvo')).toHaveText('Salvo')
  const info = join(pastaServidor(a.pasta, 'Servidor Automacao'), 'hubsquare.json')
  await expect
    .poll(() => JSON.parse(readFileSync(info, 'utf8')).automacao?.vazio?.ligado)
    .toBe(true)

  await ligar(a)
  // Passam 20 minutos sem ninguém (o padrão é desligar com 15): na próxima verificação, desliga.
  await adiantarRelogio(a, 20 * 60_000)
  await expect(j.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  expect(await servidor.comandos()).toContain('stop')
  expect(acoes(a)).toContain('Desligado por ficar 15 min vazio.')

  // A ação aparece em Registro de eventos › Ações do app.
  await pagina(j, 'Registro de eventos', 'Ações do app')
  await expect(j.getByText('Desligado por ficar 15 min vazio.')).toBeVisible()
})

test('automação: faz o backup agendado com o servidor ligado', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarPeloAssistente(j, 'Servidor Automacao', MC)
  const servidor = await ligarServidorFalso(a, SALVAR)

  await pagina(j, 'Automação')
  const backup = j.locator('[data-grupo="backup"]')
  await backup.getByRole('switch', { name: 'Fazer backup com o servidor ligado' }).click()
  await backup.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(j.getByTestId('salvo')).toHaveText('Salvo')

  await ligar(a)
  const pasta = join(
    a.pasta,
    'documents',
    'HubSquare',
    'backups',
    basename(pastaServidor(a.pasta, 'Servidor Automacao'))
  )
  expect(existsSync(pasta) ? readdirSync(pasta).filter((n) => n.endsWith('.zip')) : []).toEqual([])
  // Passam 7 horas (o padrão é a cada 6): o app pausa o salvamento, salva, compacta e volta.
  await adiantarRelogio(a, 7 * 60 * 60_000)
  await expect
    .poll(
      () => (existsSync(pasta) ? readdirSync(pasta).filter((n) => n.endsWith('.zip')).length : 0),
      {
        timeout: 60_000
      }
    )
    .toBe(1)
  await expect
    .poll(() => acoes(a), { timeout: 30_000 })
    .toContain('Backup agendado feito com o servidor ligado')
  // O servidor continua ligado e recebeu os três comandos, nesta ordem.
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible()
  await expect
    .poll(async () => (await servidor.comandos()).filter((c) => c.startsWith('save-')))
    .toEqual(['save-off', 'save-all flush', 'save-on'])
})
