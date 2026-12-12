import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { MC } from './simulado'

// Passo 39: Registro de eventos. Um relatório de travamento de mentira na pasta do servidor
// aparece na lista com a causa que o app identifica (causaTravamento.ts), e o log aceita busca.

test('registro de eventos: o travamento aparece com a causa provável e o log tem busca', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Registro', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Registro')
  mkdirSync(join(servidor, 'crash-reports'), { recursive: true })
  writeFileSync(
    join(servidor, 'crash-reports', 'crash-2026-11-28_10.00.00-server.txt'),
    [
      '---- Minecraft Crash Report ----',
      "[10:00:00] [Server thread/ERROR]: Could not load 'plugins/PluginQueda.jar' in folder 'plugins'",
      'org.bukkit.plugin.InvalidPluginException: abnormal plugin type'
    ].join('\n')
  )
  mkdirSync(join(servidor, 'logs'), { recursive: true })
  writeFileSync(
    join(servidor, 'logs', 'latest.log'),
    '[10:00:00 INFO]: Starting minecraft server\n[10:00:01 INFO]: Done (1.2s)! For help, type "help"\n'
  )

  await pagina(j, 'Registro de eventos')

  // Travamentos: o arquivo na lista e a causa traduzida pelo app.
  await j.getByRole('tab', { name: 'Relatórios de travamento' }).click()
  await expect(
    j.getByRole('button', { name: /crash-2026-11-28_10\.00\.00-server\.txt/ })
  ).toBeVisible()
  await expect(j.getByText('Causa provável:')).toBeVisible()
  await expect(
    j.getByText(
      'O plugin "PluginQueda.jar" não carregou. Ele pode ser de outra versão do jogo; atualize ou remova o plugin.'
    )
  ).toBeVisible()

  // Logs: o latest.log abre e a busca filtra as linhas.
  await j.getByRole('tab', { name: 'Logs' }).click()
  await expect(j.getByText(/Starting minecraft server/)).toBeVisible()
  await j.getByLabel('Buscar no log').fill('Done')
  await expect(j.getByText(/Done \(1\.2s\)/)).toBeVisible()
  await expect(j.getByText(/Starting minecraft server/)).toHaveCount(0)
})
