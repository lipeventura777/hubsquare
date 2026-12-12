import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  instalacaoSalva,
  pagina,
  prepararPlay,
  test,
  type AppDeTeste
} from './apoio'
import { MC } from './simulado'

// Passo 59: o que o Jogar mostrava e sumia (pendências do Passo 56).

const duas = (p: string): void =>
  prepararPlay(
    p,
    ['Primeira', 'Segunda'].map((nome, i) => instalacaoSalva(p, String(i + 1).repeat(32), nome))
  )
const outraNoJogar = (a: AppDeTeste, nome: string): Promise<void> =>
  a.janela
    .locator('section[aria-labelledby="suas-instalacoes"]')
    .getByRole('button', { name: new RegExp(nome) })
    .click()

test('jogar: o erro ao gravar a memória continua depois de fechar o ajuste', async ({ abrir }) => {
  const a = await abrir('app', duas)
  const j = a.janela
  await pagina(j, 'Jogar')
  await j.getByRole('button', { name: 'Ajustar' }).click()
  // A gravação passa por um .tmp: uma pasta com esse nome faz ela falhar.
  mkdirSync(join(a.pasta, 'appData', 'HubSquare', 'instalacoes.json.tmp'))
  const slider = j.getByRole('slider', { name: /Memória do jogo/ })
  await slider.focus()
  await slider.press('ArrowRight')
  const erro = j.getByRole('alert')
  await expect(erro).toBeVisible()
  await j.getByRole('button', { name: 'Pronto' }).click()
  await expect(slider).toHaveCount(0)
  await expect(erro).toBeVisible()
})

test('jogar: o andamento continua à vista ao trocar de instalação', async ({ abrir }) => {
  const a = await abrir('app', duas)
  const j = a.janela
  // Um JOGAR que não termina: só interessa o que a tela mostra enquanto ele roda.
  await a.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('instalacoes:jogar')
    ipcMain.handle('instalacoes:jogar', () => new Promise(() => {}))
  })
  await pagina(j, 'Jogar')
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  const andamento = j.getByTestId('andamento-jogar')
  await expect(andamento.getByRole('progressbar')).toBeVisible()
  await outraNoJogar(a, 'Segunda')
  await expect(andamento.getByRole('progressbar')).toBeVisible()
  await expect(andamento).toContainText('Primeira')
  await outraNoJogar(a, 'Primeira')
  await expect(andamento).not.toContainText('Primeira')
})

test('conteúdo: se a primeira leitura falha, o erro aparece com Tentar de novo', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Sem Lista', MC)
  await a.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('instalados:listar')
    ipcMain.handle('instalados:listar', () => ({
      ok: false,
      erro: { mensagem: 'Não deu para ler a pasta.' }
    }))
  })
  await pagina(j, 'Mods', 'Conteúdo')
  await expect(j.getByRole('alert')).toContainText('Não deu para ler a pasta.')
  await expect(j.getByRole('button', { name: 'Tentar de novo' })).toBeVisible()
})
