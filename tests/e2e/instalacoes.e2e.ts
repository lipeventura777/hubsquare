import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, indiceDeInstalacoes, pagina, perfisDoLauncher, prepararPlay, test } from './apoio'
import { MC } from './simulado'

// Passo 40: PlaySquare › Instalações. Criar do zero, editar (nome, versão e memória) e apagar.
// O perfil do launcher simulado acompanha cada passo e a pasta vai para a Lixeira (simulada: o
// app chama shell.trashItem com o caminho de sempre e o teste só anota e guarda a pasta).

const OUTRA = '1.20.4'

test('instalações: cria, edita nome, versão e memória, e apaga mandando a pasta para a Lixeira', async ({
  abrir,
  simulado
}) => {
  // Duas versões no Mojang simulado, para trocar a versão na edição.
  simulado!.responder('piston-meta.mojang.com/mc/game/version_manifest_v2.json', () => ({
    json: {
      latest: { release: MC },
      versions: [
        {
          id: MC,
          type: 'release',
          url: `https://piston-meta.mojang.com/v1/packages/teste/${MC}.json`
        },
        {
          id: OUTRA,
          type: 'release',
          url: `https://piston-meta.mojang.com/v1/packages/teste/${OUTRA}.json`
        }
      ]
    }
  }))
  const a = await abrir('app', (p) => prepararPlay(p))
  const j = a.janela
  await pagina(j, 'Instalações')

  // Criar do zero: nome, Vanilla, a versão mais nova e a memória de sempre.
  await j.getByRole('button', { name: '+ Nova instalação' }).first().click()
  const novo = j.getByRole('dialog')
  await novo.getByRole('textbox', { name: 'Nome' }).fill('Teste Um')
  await expect(novo.getByRole('combobox', { name: 'Versão do Minecraft' })).toContainText(MC)
  await novo.getByRole('slider', { name: 'Memória (RAM)' }).press('Home')
  await novo.getByRole('button', { name: 'Criar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Mais ações para Teste Um' })).toBeVisible()

  let indice = indiceDeInstalacoes(a)
  expect(indice.instalacoes).toHaveLength(1)
  const criada = indice.instalacoes[0] as { id: string; pasta: string; ram: number }
  expect(criada).toMatchObject({
    nome: 'Teste Um',
    versao: MC,
    loader: 'vanilla',
    origem: { tipo: 'zero' }
  })
  expect(criada.pasta).toBe(join(a.pasta, 'documents', 'HubSquare', 'jogo', 'Teste Um'))
  const ramCriada = criada.ram

  // JOGAR grava o perfil no launcher simulado, sem mexer nos perfis que já existiam.
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
  const chave = `hubsquare-${criada.id}`
  expect(perfisDoLauncher(a).profiles[chave]).toMatchObject({
    name: 'Teste Um',
    lastVersionId: MC,
    gameDir: criada.pasta
  })
  expect(String(perfisDoLauncher(a).profiles[chave].javaArgs)).toContain(`-Xmx${ramCriada}G`)
  expect(perfisDoLauncher(a).profiles.antigo1).toBeTruthy()
  expect(existsSync(criada.pasta)).toBe(true)

  // Editar: novo nome, a outra versão e mais memória.
  await j.getByRole('button', { name: 'Mais ações para Teste Um' }).click()
  await j.getByRole('menuitem', { name: 'Editar' }).click()
  const edicao = j.getByRole('dialog')
  await edicao.getByRole('textbox', { name: 'Nome' }).fill('Teste Dois')
  await edicao.getByRole('combobox', { name: 'Versão do Minecraft' }).click()
  await j.getByRole('option', { name: OUTRA }).click()
  const ram = edicao.getByRole('slider', { name: 'Memória (RAM)' })
  await ram.press('End')
  const ramNova = Number(await ram.inputValue())
  expect(ramNova).toBeGreaterThan(ramCriada)
  await edicao.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Mais ações para Teste Dois' })).toBeVisible()

  indice = indiceDeInstalacoes(a)
  expect(indice.instalacoes[0]).toMatchObject({
    id: criada.id,
    nome: 'Teste Dois',
    versao: OUTRA,
    ram: ramNova
  })
  // A pasta continua a mesma (o nome do card muda, os mundos e prints ficam onde estão).
  expect((indice.instalacoes[0] as { pasta: string }).pasta).toBe(criada.pasta)

  // O perfil acompanha na próxima vez que o JOGAR roda.
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
  const perfil = perfisDoLauncher(a).profiles[chave]
  expect(perfil).toMatchObject({ name: 'Teste Dois', lastVersionId: OUTRA })
  expect(String(perfil.javaArgs)).toContain(`-Xmx${ramNova}G`)

  // Algo dentro da pasta (um mundo): vai junto para a Lixeira.
  mkdirSync(join(criada.pasta, 'saves', 'Mundo'), { recursive: true })
  writeFileSync(join(criada.pasta, 'saves', 'Mundo', 'level.dat'), 'nivel')

  // Apagar: confirma, a instalação sai da lista, o perfil sai do launcher e a pasta vai para a Lixeira.
  await j.getByRole('button', { name: 'Mais ações para Teste Dois' }).click()
  await j.getByRole('menuitem', { name: 'Apagar…' }).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Apagar', exact: true }).click()
  await expect(j.getByText('Nenhuma instalação ainda')).toBeVisible()
  expect(indiceDeInstalacoes(a).instalacoes).toEqual([])
  expect(perfisDoLauncher(a).profiles[chave]).toBeUndefined()
  expect(perfisDoLauncher(a).profiles.antigo1).toBeTruthy()
  expect(await a.lixeira()).toEqual([criada.pasta])
  expect(existsSync(criada.pasta)).toBe(false)
  expect(
    existsSync(join(a.pasta, 'lixeira-simulada', '1-Teste Um', 'saves', 'Mundo', 'level.dat'))
  ).toBe(true)
})
