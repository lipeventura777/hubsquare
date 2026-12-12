import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, ligarServidorFalso, pagina, test } from './apoio'
import { RESPOSTAS_DOS_COMANDOS, semearComandos } from './comandosFalsos'
import { MC } from './simulado'

// Passo 39: o Console com o servidor falso: comando e resposta, histórico (seta para cima),
// autocompletar (árvore de comandos da versão) e favorito (gravado em console.json).

test('console: manda comando, vê a resposta, usa o histórico, o autocompletar e um favorito', async ({
  abrir
}) => {
  const a = await abrir('app', semearComandos)
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Console', MC)
  const servidor = await ligarServidorFalso(a, RESPOSTAS_DOS_COMANDOS)
  await pagina(j, 'Painel')
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 60_000
  })

  await pagina(j, 'Console')
  const campo = j.getByRole('combobox', { name: 'Comando do servidor' })
  const log = j.getByRole('log', { name: 'Console do servidor' })

  // Comando e resposta: o servidor recebe a linha e o que ele escreve aparece no console.
  await campo.fill('time set 6000')
  await campo.press('Enter')
  await expect(log.getByText('Set the time to 6000')).toBeVisible()
  await campo.fill('say olá pessoal')
  await campo.press('Enter')
  await expect(log.getByText('[Server] olá pessoal')).toBeVisible()
  expect(await servidor.comandos()).toEqual(
    expect.arrayContaining(['time set 6000', 'say olá pessoal'])
  )

  // Histórico: seta para cima volta ao último, de novo ao anterior, para baixo avança.
  await campo.press('ArrowUp')
  await expect(campo).toHaveValue('say olá pessoal')
  await campo.press('ArrowUp')
  await expect(campo).toHaveValue('time set 6000')
  await campo.press('ArrowDown')
  await expect(campo).toHaveValue('say olá pessoal')

  // Autocompletar: "time s" sugere "set" e o Tab completa.
  await campo.fill('time s')
  const sugestoes = j.getByRole('listbox', { name: 'Sugestões' })
  await expect(sugestoes.getByRole('option', { name: 'set' })).toBeVisible()
  await campo.press('Tab')
  await expect(campo).toHaveValue('time set ')
  await campo.fill('')

  // Favorito: o comando do histórico vai para os favoritos e fica salvo no console.json.
  await j.getByRole('button', { name: 'Favoritos' }).click()
  const painel = j.getByRole('dialog', { name: 'Comandos favoritos e histórico' })
  await painel.getByRole('button', { name: 'Salvar nos favoritos' }).first().click()
  const arquivo = join(a.pasta, 'appData', 'HubSquare', 'console.json')
  await expect
    .poll(() => (JSON.parse(readFileSync(arquivo, 'utf8')).favoritos ?? []).length)
    .toBeGreaterThan(0)
  const guardado = JSON.parse(readFileSync(arquivo, 'utf8'))
  expect(['time set 6000', 'say olá pessoal']).toContain(guardado.favoritos[0])
  await expect(painel.getByRole('button', { name: 'Tirar dos favoritos' }).first()).toBeVisible()
})
