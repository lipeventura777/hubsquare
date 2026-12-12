import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, ligarServidorFalso, pagina, test } from './apoio'
import { RESPOSTAS_DOS_COMANDOS, semearComandos } from './comandosFalsos'
import { MC } from './simulado'

// Passo 39: a Central de comandos com o servidor falso. Uma ação de cada aba que não depende de
// plugin, conferida pelo que o servidor recebeu e pela resposta traduzida na tela, e um atalho
// criado e usado (guardado em atalhos.json).

test('comandos: uma ação de cada aba e um atalho personalizado', async ({ abrir }) => {
  const a = await abrir('app', semearComandos)
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Comandos', MC)
  const servidor = await ligarServidorFalso(a, RESPOSTAS_DOS_COMANDOS)
  await pagina(j, 'Painel')
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  await servidor.entrar('Alex')

  await pagina(j, 'Comandos')
  // As divisões do Console vêm depois das abas da página (Jogadores existe nas duas).
  const aba = (nome: string): ReturnType<typeof j.getByRole> =>
    j.getByRole('tab', { name: nome, exact: true }).last()
  const recebeu = (comando: string): Promise<void> =>
    expect.poll(async () => (await servidor.comandos()).includes(comando)).toBe(true)

  // Mundo: tempo, clima e dificuldade.
  await aba('Mundo').click()
  await j.getByRole('button', { name: 'Dia', exact: true }).click()
  await recebeu('time set 1000')
  await expect(j.getByText(/Horário definido para 1000/)).toBeVisible()
  await j.getByRole('button', { name: 'Tempo limpo' }).click()
  await recebeu('weather clear')
  await expect(j.getByText('Clima definido para limpo')).toBeVisible()
  await j.getByRole('button', { name: 'Difícil', exact: true }).click()
  await recebeu('difficulty hard')
  await expect(j.getByText('A dificuldade foi definida para hard')).toBeVisible()

  // Regras do jogo: liga uma regra (o app leu os valores com "gamerule <nome>" antes).
  await aba('Regras do jogo').click()
  await expect(j.getByText(/regras nesta versão/)).toBeVisible()
  await j.getByRole('switch').first().click()
  await expect
    .poll(async () =>
      (await servidor.comandos()).some((c) => /^gamerule keep_inventory true$/.test(c))
    )
    .toBe(true)

  // Jogadores: escolhe o jogador online e dá OP.
  await aba('Jogadores').click()
  await j.getByRole('button', { name: /Alex/ }).first().click()
  await j.getByRole('button', { name: 'Dar OP' }).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Dar OP' }).click() // pede confirmação
  await recebeu('op Alex')
  await expect(j.getByText('Alex virou operador do servidor')).toBeVisible()

  // Itens: procura, escolhe e dá para o jogador.
  await aba(/^Itens/).click()
  await j.getByRole('textbox', { name: 'Procurar item' }).fill('diamond')
  await j
    .getByRole('button', { name: /diamond/ })
    .first()
    .click()
  await j.getByRole('button', { name: 'Alex' }).click() // para quem
  await j.getByRole('button', { name: 'Dar', exact: true }).click()
  await recebeu('give Alex minecraft:diamond 64')

  // Efeitos: escolhe e aplica.
  await aba(/^Efeitos/).click()
  await j.getByRole('textbox', { name: 'Procurar efeito' }).fill('speed')
  await j.getByRole('button', { name: /speed/ }).first().click()
  await j.getByRole('button', { name: 'Alex' }).click() // para quem
  await j.getByRole('button', { name: 'Aplicar o efeito' }).click()
  await expect
    .poll(async () =>
      (await servidor.comandos()).some((c) => /^effect give Alex minecraft:speed /.test(c))
    )
    .toBe(true)

  // Mensagens: chat como o servidor.
  await aba('Mensagens').click()
  await j.getByRole('textbox', { name: 'Mensagem', exact: true }).first().fill('bem-vindos')
  await j.getByRole('button', { name: 'Enviar' }).first().click()
  await recebeu('say bem-vindos')

  // Atalhos: cria um atalho com dois comandos e usa. Fica em atalhos.json.
  await aba('Atalhos').click()
  await j.getByRole('button', { name: 'Novo atalho' }).click()
  await j.getByRole('textbox', { name: 'Nome', exact: true }).fill('Manhã limpa')
  await j.getByRole('textbox', { name: /Comandos/ }).fill('time set 0\nweather clear')
  await j.getByRole('button', { name: 'Salvar atalho' }).click()
  const arquivo = join(a.pasta, 'appData', 'HubSquare', 'atalhos.json')
  await expect
    .poll(() =>
      JSON.parse(readFileSync(arquivo, 'utf8')).some(
        (x: { nome: string }) => x.nome === 'Manhã limpa'
      )
    )
    .toBe(true)
  await j.getByRole('button', { name: 'Manhã limpa' }).click()
  await recebeu('time set 0')
})
