import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  irParaRota,
  ligarServidorFalso,
  pagina,
  test
} from './apoio'
import { MC } from './simulado'

// Passo 63, parte B. O powercfg e a bateria são falsos (apoio.ts): o teste nunca muda a tampa
// deste PC. Configurações do app › Jogo › Servidor ligado.

type Energia = { bloqueando: boolean; tampaTrocada: boolean }

test('não deixar o PC suspender: ligado por padrão e só com o servidor no ar', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Energia', MC)
  await ligarServidorFalso(a)
  const energia = (): Promise<Energia> =>
    j.evaluate(async () => {
      const r = await window.api.estadoEnergia()
      if (!r.ok) throw new Error(r.erro.mensagem)
      return r.valor
    })

  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  const opcao = j.getByTestId('opcao-nao-suspender')
  await expect(opcao).toContainText('A tela pode apagar normalmente')
  await expect(opcao.getByRole('switch')).toBeChecked()
  // PC de mesa (sem bateria): a opção da tampa nem aparece.
  await expect(j.getByTestId('opcao-tampa-fechada')).toHaveCount(0)
  expect((await energia()).bloqueando).toBe(false)

  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  expect((await energia()).bloqueando).toBe(true)
  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
  await expect.poll(async () => (await energia()).bloqueando).toBe(false)

  // Desligada, o servidor no ar não segura o PC.
  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  await opcao.getByRole('switch').click()
  await expect(opcao.getByRole('switch')).not.toBeChecked()
  await pagina(j, 'Painel')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  expect((await energia()).bloqueando).toBe(false)
  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
})

test('tampa fechada no notebook: confirma, troca com o servidor no ar e devolve ao desligar', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  // Antes de qualquer tela: o app lê se é notebook uma vez só.
  // Notebook na bateria, com a tampa em "suspender" (1) na tomada e "hibernar" (2) na bateria.
  await a.app.evaluate(({ powerMonitor }) => {
    const g = globalThis as unknown as Record<string, unknown>
    g.__bateria = 1
    g.__tampa = { ac: 1, dc: 2 }
    powerMonitor.isOnBatteryPower = () => true
  })
  await criarServidorPelaTela(j, 'Notebook', MC)
  await ligarServidorFalso(a)
  const tampa = (): Promise<{ ac: number; dc: number }> =>
    a.app.evaluate(() => (globalThis as unknown as { __tampa: { ac: number; dc: number } }).__tampa)

  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  const opcao = j.getByTestId('opcao-tampa-fechada')
  await expect(opcao.getByRole('switch')).not.toBeChecked()
  // Ligar pede confirmação; Cancelar deixa como estava.
  await opcao.getByRole('switch').click()
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText('pode esquentar')
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await expect(opcao.getByRole('switch')).not.toBeChecked()
  await opcao.getByRole('switch').click()
  await j.getByRole('dialog').getByRole('button', { name: 'Ligar a opção' }).click()
  await expect(opcao.getByRole('switch')).toBeChecked()
  // Passo 64, A6: a linha que explica o que acontece com uma mudança feita à mão.
  await expect(opcao).toContainText('volta ao valor antigo quando ele desligar')
  // Sem servidor no ar, nada muda no Windows.
  expect(await tampa()).toEqual({ ac: 1, dc: 2 })

  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  await expect.poll(tampa).toEqual({ ac: 0, dc: 0 })
  const guardado = join(a.pasta, 'appData', 'HubSquare', 'tampa-original.json')
  expect(existsSync(guardado)).toBe(true)
  // B3: na bateria, o aviso aparece no servidor.
  await expect(j.getByTestId('aviso-bateria')).toContainText('cai quando a bateria acabar')

  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
  await expect.poll(tampa).toEqual({ ac: 1, dc: 2 })
  expect(existsSync(guardado)).toBe(false)
  await expect(j.getByTestId('aviso-bateria')).toHaveCount(0)
})

// Passo 64, A5: o app fechou de repente e o arquivo da tampa ficou estragado. Ao abrir, o app
// não roda nada com ele, registra o erro, avisa antes de apagar e o aviso fica até "Entendi".
test('arquivo da tampa estragado: avisa para conferir no Windows e não roda o powercfg', async ({
  abrir
}) => {
  const a = await abrir('app', (pasta) =>
    writeFileSync(join(pasta, 'appData', 'HubSquare', 'tampa-original.json'), '{ estragado')
  )
  const j = a.janela
  await criarServidorPelaTela(j, 'Tampa Estragada', MC)
  await pagina(j, 'Painel')
  const aviso = j.getByTestId('aviso-tampa')
  await expect(aviso).toContainText('Configurações › Energia')
  const guardado = join(a.pasta, 'appData', 'HubSquare', 'tampa-original.json')
  expect(existsSync(guardado)).toBe(false)
  const chamadas = await a.app.evaluate(
    () => (globalThis as unknown as { __powercfg?: string[][] }).__powercfg ?? []
  )
  expect(chamadas.some((c) => /^\/set/i.test(c[0]))).toBe(false) // nada mudou no Windows
  const erros = readFileSync(join(a.pasta, 'appData', 'HubSquare', 'logs', 'erros.log'), 'utf8')
  expect(erros).toContain('tampa-original.json')
  // Passo 65 (A5): o aviso fica marcado em disco até o "Entendi".
  const marca = join(a.pasta, 'appData', 'HubSquare', 'tampa-conferir.json')
  await expect.poll(() => existsSync(marca)).toBe(true)

  await aviso.getByRole('button', { name: 'Entendi' }).click()
  await expect(aviso).toHaveCount(0)
  await expect.poll(() => existsSync(marca)).toBe(false)
})

// Passo 65 (A4): a primeira leitura da energia falha. A tela mostra o erro com "Tentar de novo",
// e tentar de novo lê de verdade (o canal original do app).
test('energia: leitura que falhou mostra o erro e Tentar de novo lê de novo', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Energia Erro', MC)
  await a.app.evaluate(({ ipcMain }) => {
    type Tratador = (...x: unknown[]) => unknown
    const mapa = (ipcMain as unknown as { _invokeHandlers?: Map<string, Tratador> })._invokeHandlers
    const original = mapa?.get('energia:estado')
    if (!original) throw new Error('canal energia:estado não encontrado')
    let falhas = 1
    ipcMain.removeHandler('energia:estado')
    // Só a leitura de Configurações (com notebook) falha; o aviso do servidor lê sem notebook.
    ipcMain.handle('energia:estado', (e, comNotebook: unknown) =>
      comNotebook === true && falhas-- > 0
        ? {
            ok: false,
            erro: { mensagem: 'Leitura de energia falhou no teste.', detalhes: 'teste' }
          }
        : original(e, comNotebook)
    )
  })
  await irParaRota(j, { pagina: 'Configurações', secao: 'Jogo' })
  await expect(j.getByText('Leitura de energia falhou no teste.')).toBeVisible()
  await expect(j.getByTestId('opcao-nao-suspender')).toHaveCount(0)
  await j.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(j.getByTestId('opcao-nao-suspender')).toBeVisible()
  await expect(j.getByText('Leitura de energia falhou no teste.')).toHaveCount(0)
})
