import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, indiceDeInstalacoes, pagina, perfisDoLauncher, prepararPlay, test } from './apoio'

// Passo 40: PlaySquare › Ajustes do jogo. A memória padrão e o tamanho da janela vão para o
// ajustes-jogo.json (pasta de dados) e valem na próxima instalação e no próximo JOGAR: o perfil do
// launcher leva -Xmx e o campo resolution. O app não escreve o options.txt por aqui (ele só mexe
// na linha resourcePacks, ao preparar uma instalação de servidor).

const lerAjustes = (pasta: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(pasta, 'appData', 'HubSquare', 'ajustes-jogo.json'), 'utf8'))

test('ajustes do jogo: memória e tamanho da janela são gravados e chegam ao perfil do launcher', async ({
  abrir
}) => {
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await pagina(j, 'Ajustes do jogo')

  // Memória padrão (Passo 57: interruptor na lista): tira a sugestão, escolhe o mínimo e salva.
  await j.getByRole('switch', { name: /Usar a sugestão do app/ }).click()
  const memoria = j.getByRole('slider', { name: 'Memória das instalações novas' })
  await memoria.press('Home')
  const minimo = Number(await memoria.inputValue())
  await j.getByRole('button', { name: 'Salvar memória' }).click()
  await expect(j.getByTestId('salvo')).toHaveText('Salvo')
  await expect.poll(() => lerAjustes(a.pasta).memoriaPadrao).toBe(minimo)

  // Janela: tira o "deixar o launcher decidir"; letras digitadas no campo não ficam.
  await j.getByRole('switch', { name: 'Deixar o Minecraft Launcher decidir o tamanho' }).click()
  await expect.poll(() => lerAjustes(a.pasta).resolucao).toEqual({ largura: 1280, altura: 720 })
  const largura = j.getByRole('textbox', { name: 'Largura' })
  await largura.fill('16x0D0')
  await expect(largura).toHaveValue('1600')
  await j.getByRole('textbox', { name: 'Altura' }).fill('900')
  await j.getByRole('button', { name: 'Salvar tamanho' }).click()
  await expect.poll(() => lerAjustes(a.pasta).resolucao).toEqual({ largura: 1600, altura: 900 })

  // Fora do limite (640×480 a 7680×4320): o app recusa e o valor antigo continua.
  await largura.fill('300')
  await j.getByRole('button', { name: 'Salvar tamanho' }).click()
  await expect(j.getByText(/640×480/).first()).toBeVisible()
  expect(lerAjustes(a.pasta).resolucao).toEqual({ largura: 1600, altura: 900 })

  // Uma instalação nova nasce com a memória padrão e o JOGAR leva tudo para o perfil.
  // O 300 recusado ainda está no campo: sair pergunta (Passo 57) e o arquivo não muda.
  await pagina(j, 'Instalações')
  await j
    .locator('dialog[open]')
    .getByRole('button', { name: 'Sair sem salvar', exact: true })
    .click()
  expect(lerAjustes(a.pasta).resolucao).toEqual({ largura: 1600, altura: 900 })
  await j.getByRole('button', { name: '+ Nova instalação' }).first().click()
  const novo = j.getByRole('dialog')
  await novo.getByRole('textbox', { name: 'Nome' }).fill('Com Ajustes')
  await expect(novo.getByRole('combobox', { name: 'Versão do Minecraft' })).not.toHaveText(
    'Carregando...'
  )
  await novo.getByRole('button', { name: 'Criar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Mais ações para Com Ajustes' })).toBeVisible()
  const criada = indiceDeInstalacoes(a).instalacoes[0] as { id: string; pasta: string; ram: number }
  expect(criada.ram).toBe(minimo)

  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  const perfil = perfisDoLauncher(a).profiles[`hubsquare-${criada.id}`]
  expect(perfil.resolution).toEqual({ width: 1600, height: 900 })
  expect(String(perfil.javaArgs)).toContain(`-Xmx${minimo}G`)
  // Nada aqui escreve o options.txt do jogador.
  expect(existsSync(join(criada.pasta, 'options.txt'))).toBe(false)
})
