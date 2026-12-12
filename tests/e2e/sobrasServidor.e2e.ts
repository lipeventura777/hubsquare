import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, test } from './apoio'
import { MC } from './simulado'

// Passo 70 (C): o que o app guarda pelo id do servidor, fora da pasta dele, sai quando o servidor
// sai: o link do Discord (`discord/<id>.bin`) e a janela do horário (`horario.json`). Na abertura,
// as sobras de servidores que já não existem também saem.

const NOME = 'Servidor Sobras'

test('apagar o servidor apaga o link do Discord; na abertura saem as sobras de servidores apagados', async ({
  abrir
}) => {
  const a = await abrir('app', (pasta) => {
    const dados = join(pasta, 'appData', 'HubSquare')
    mkdirSync(join(dados, 'discord'), { recursive: true })
    writeFileSync(join(dados, 'discord', 'servidor-que-nao-existe.bin'), 'sobra')
    writeFileSync(
      join(dados, 'horario.json'),
      JSON.stringify({ id: 'servidor-que-nao-existe', inicio: 1, fim: 2, fimFeito: false })
    )
  })
  const j = a.janela
  const dados = join(a.pasta, 'appData', 'HubSquare')
  const discord = join(dados, 'discord')

  // Abertura: nenhum servidor tem aquele id, então a sobra e a janela do horário saem.
  await expect.poll(() => existsSync(join(discord, 'servidor-que-nao-existe.bin'))).toBe(false)
  expect(existsSync(join(dados, 'horario.json'))).toBe(false)

  await criarServidorPelaTela(j, NOME, MC)
  const salvo = await j.evaluate(() =>
    window.api.salvarDiscord({
      ligado: true,
      link: 'https://discord.com/api/webhooks/1234567890/link-de-teste',
      eventos: { ligou: true, desligou: true, caiu: true, religou: true },
      incluirEndereco: false
    })
  )
  expect(salvo.ok && salvo.valor.temLink).toBe(true)
  const atual = await j.evaluate(() => window.api.servidorAtual())
  if (!atual.ok || !atual.valor) throw new Error('sem servidor atual')
  const { id } = atual.valor
  expect(readdirSync(discord)).toEqual([`${id}.bin`])

  const apagado = await j.evaluate(([i, n]) => window.api.apagarServidor(i, n), [id, NOME])
  expect(apagado.ok).toBe(true)
  expect(existsSync(join(discord, `${id}.bin`))).toBe(false)
})
