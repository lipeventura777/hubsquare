import { criarServidorPelaTela, expect, ligarServidorFalso, pagina, test } from './apoio'
import { MC } from './simulado'

// Passo 63, parte A (servidor falso). Desligando, o botão diz o motivo e não aceita clique; o
// Ligar volta sozinho quando o Java fecha e liga de primeira (sem "Espere a tarefa atual").
// Se o Java não fecha em 60 s, a pessoa pode forçar; o app nunca força sozinho.

test('desligar e religar logo em seguida', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Religar Rapido', MC)
  await ligarServidorFalso(a, [], [], 1500)
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })

  await botao.click()
  await expect(botao).toHaveText('Desligando: salvando o mundo')
  await expect(botao).toBeDisabled()
  // Volta sozinho, sem recarregar a tela, e liga de primeira.
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  await expect(j.getByRole('dialog')).toHaveCount(0) // nenhum "Não deu certo"

  // Arruma: desliga de novo.
  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
})

test('Java que não fecha: oferece forçar depois de 60 s e nunca força sozinho', async ({
  abrir
}) => {
  test.setTimeout(180_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Nao Fecha', MC)
  await ligarServidorFalso(a, [], [], null)
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  await botao.click()
  await expect(botao).toHaveText('Desligando: salvando o mundo')

  const forcar = j.getByTestId('forcar-desligamento')
  // Antes era 30 s e o app matava sozinho: aos 45 s o servidor ainda está desligando.
  await j.waitForTimeout(45_000)
  await expect(botao).toHaveText('Desligando: salvando o mundo')
  await expect(forcar).toHaveCount(0)
  await expect(forcar).toBeVisible({ timeout: 25_000 })

  // Cancelar no diálogo não força.
  await forcar.click()
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText('pode perder o que ainda não foi salvo')
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await expect(botao).toHaveText('Desligando: salvando o mundo')

  await forcar.click()
  await j.getByRole('dialog').getByRole('button', { name: 'Forçar desligamento' }).click()
  await expect(botao).toHaveText('Ligar', { timeout: 10_000 })
  // Desligado à força não conta como normal: sem o backup automático do mundo pela metade.
  const console_ = await j.evaluate(async () =>
    (await window.api.lerConsole()).historico.map((l) => l.texto).join('\n')
  )
  expect(console_).toContain('Desligamento forçado a pedido')
  expect(console_).not.toContain('Fazendo backup do mundo')
})
