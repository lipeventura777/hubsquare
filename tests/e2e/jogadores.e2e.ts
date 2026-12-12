import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { MC } from './simulado'

// Passo 39: Jogadores com o servidor desligado (o app mexe direto nos arquivos): detalhes de
// um jogador, dar e tirar OP, banir e desbanir, conferidos em ops.json e banned-players.json.

const UUID = '069a79f4-44e9-4726-a5be-fca90e38aaf5' // da conta AmigoTeste no simulado da Mojang
const lerLista = (arquivo: string): { uuid: string; name: string }[] =>
  existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : []

test('jogadores: abre os detalhes, dá e tira OP, bane e desbane', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Jogadores', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Jogadores')
  // Quem já entrou no servidor aparece na lista (o usercache.json é do próprio Minecraft).
  writeFileSync(
    join(servidor, 'usercache.json'),
    JSON.stringify([{ name: 'AmigoTeste', uuid: UUID, expiresOn: '2027-01-01 00:00:00 +0000' }])
  )

  await pagina(j, 'Jogadores')
  await j.getByRole('tab', { name: 'Todos' }).click()
  await j.getByRole('button', { name: /AmigoTeste/ }).click()
  await expect(j.getByRole('heading', { name: 'AmigoTeste' })).toBeVisible()
  await expect(j.getByText('Offline').first()).toBeVisible()

  // OP: liga e desliga no ops.json.
  const operador = j.getByRole('switch', { name: 'Operador' })
  await operador.click()
  await expect
    .poll(() => lerLista(join(servidor, 'ops.json')).map((o) => o.name))
    .toEqual(['AmigoTeste'])
  expect(lerLista(join(servidor, 'ops.json'))[0].uuid).toBe(UUID)
  await operador.click()
  await expect.poll(() => lerLista(join(servidor, 'ops.json'))).toEqual([])

  // Banir: liga e desliga no banned-players.json.
  const banido = j.getByRole('switch', { name: 'Banido' })
  await banido.click()
  await expect
    .poll(() => lerLista(join(servidor, 'banned-players.json')).map((b) => b.name))
    .toEqual(['AmigoTeste'])
  await banido.click()
  await expect.poll(() => lerLista(join(servidor, 'banned-players.json'))).toEqual([])
})
