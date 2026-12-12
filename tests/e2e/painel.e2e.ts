import { readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test
} from './apoio'
import { MC } from './simulado'

// Passo 39: o Painel com um servidor de mentira (apoio.ts › ligarServidorFalso): ligar, ver o
// estado mudar, jogador entrar e sair, desligar e a cópia ao desligar.

test('painel: liga o servidor, vê um jogador entrar e sair e desliga com backup', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Painel', MC)
  const servidor = await ligarServidorFalso(a)
  await pagina(j, 'Painel')

  // Desligado: o botão grande oferece ligar.
  const ligar = j.getByRole('button', { name: 'Ligar', exact: true })
  await expect(ligar).toBeVisible()
  await ligar.click()

  // Ligando, depois ligado: o botão passa a desligar e o console mostra o "Done".
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  await expect(j.getByText(/Done \(0\.5s\)!/)).toBeVisible()

  // Um jogador entra: aviso dentro do app e nome na lista de jogadores online.
  await servidor.entrar('Alex')
  await expect(j.getByText('entrou no servidor').first()).toBeVisible()
  await expect(j.getByRole('button', { name: 'Alex' }).first()).toBeVisible()
  expect(await servidor.jogadores()).toEqual(['Alex'])

  // Ele sai: sai da lista.
  await servidor.sair('Alex')
  await expect(j.getByText('saiu do servidor').first()).toBeVisible()
  await expect(j.getByRole('button', { name: 'Alex' })).toHaveCount(0)

  // Desligar: o app manda "stop", o servidor fecha e o backup ao desligar aparece no disco.
  await j.getByRole('button', { name: 'Desligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  expect(await servidor.comandos()).toContain('stop')
  const pasta = pastaServidor(a.pasta, 'Servidor Painel')
  const backups = join(a.pasta, 'documents', 'HubSquare', 'backups', basename(pasta))
  await expect
    .poll(() => readdirSync(backups).filter((n) => n.endsWith('.zip')).length, { timeout: 30_000 })
    .toBeGreaterThan(0)
})
