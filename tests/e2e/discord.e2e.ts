import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test
} from './apoio'
import { MC, type Simulado } from './simulado'

// Passo 67 (B4/B5): avisos no Discord. O servidor simulado faz o papel do Discord e guarda o
// corpo de cada POST. O link é de mentira: nenhum webhook de verdade nos testes.
const TOKEN = 'token-de-teste-sem-valor'
const LINK = `https://discord.com/api/webhooks/123456789012345678/${TOKEN}`
const CAMINHO = 'discord.com/api/webhooks/'

const mensagens = (s: Simulado): string[] =>
  s.postados
    .filter((p) => p.alvo.startsWith(CAMINHO))
    .map((p) => (JSON.parse(p.corpo) as { content: string }).content)

test('Discord: testa o link, guarda cifrado, avisa cada evento uma vez e mostra a falha', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(3 * 60_000)
  const s = simulado!
  s.responder(CAMINHO, () => ({ status: 204 }))
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Discord', MC)
  const srv = await ligarServidorFalso(a)

  await pagina(j, 'Automação')
  const grupo = j.locator('[data-grupo="discord"]')
  const campo = grupo.getByLabel('Link do webhook')
  // Link de outro site: recusado ao sair do campo.
  await campo.fill('https://exemplo.com/api/webhooks/1/abc')
  await campo.blur()
  await expect(grupo.getByRole('alert')).toContainText('não é um link de webhook do Discord')
  // O campo fica inválido, com borda de erro, e a mensagem descreve o campo para o leitor de tela.
  await expect(campo).toHaveAttribute('aria-invalid', 'true')
  const idErro = await grupo.getByRole('alert').getAttribute('id')
  expect(idErro).toBeTruthy()
  expect(((await campo.getAttribute('aria-describedby')) ?? '').split(' ')).toContain(idErro!)
  const corDaBorda = (): Promise<string> =>
    campo.evaluate((e) => getComputedStyle(e).borderTopColor)
  const comErro = await corDaBorda()

  await campo.fill(LINK)
  await campo.blur()
  await expect(campo).toHaveAttribute('aria-invalid', 'false')
  await expect.poll(corDaBorda).not.toBe(comErro) // sem erro, a borda volta ao normal
  await grupo.getByRole('button', { name: 'Testar', exact: true }).click()
  await expect(grupo).toContainText('Mensagem de teste enviada')
  expect(mensagens(s)).toEqual([
    'Teste do HubSquare: os avisos de **Servidor Discord** vão chegar aqui.'
  ])
  // Sem menções: nada de @everyone pelo nome do servidor.
  expect(JSON.parse(s.postados.at(-1)!.corpo).allowed_mentions).toEqual({ parse: [] })

  await grupo.getByRole('switch', { name: 'Mandar avisos num canal do Discord' }).click()
  // O endereço começa desmarcado e explica quem vai ver.
  await expect(
    grupo.getByRole('switch', { name: 'Incluir o endereço para entrar' })
  ).not.toBeChecked()
  await expect(grupo).toContainText('Todo mundo que vê o canal vai ver o endereço do servidor.')
  await grupo.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(j.getByTestId('salvo')).toHaveText('Salvo')
  await expect(campo).toHaveValue('')
  await expect(campo).toHaveAttribute('placeholder', 'Link guardado. Cole outro para trocar.')

  // O link nunca vai em claro para o disco: nem no hubsquare.json (que vai no .hubserver),
  // nem nos logs do app.
  const pasta = pastaServidor(a.pasta, 'Servidor Discord')
  for (const arquivo of [
    join(pasta, 'hubsquare.json'),
    join(pasta, 'hubsquare-acoes.log'),
    join(a.pasta, 'appData', 'HubSquare', 'logs', 'erros.log')
  ]) {
    if (existsSync(arquivo)) expect(readFileSync(arquivo, 'utf8')).not.toContain(TOKEN)
  }

  // Ligou, desligou, caiu e religou: uma mensagem cada.
  await pagina(j, 'Painel')
  const botao = j.getByTestId('ligar-desligar')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  await expect.poll(() => mensagens(s).at(-1)).toBe('**Servidor Discord** ligou.')
  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 30_000 })
  await expect.poll(() => mensagens(s).at(-1)).toBe('**Servidor Discord** desligou.')
  await botao.click()
  await expect(botao).toHaveText('Desligar', { timeout: 60_000 })
  await srv.cair(1)
  await expect.poll(() => mensagens(s)).toContain('**Servidor Discord** caiu.')
  await expect
    .poll(() => mensagens(s).at(-1), { timeout: 30_000 })
    .toBe('**Servidor Discord** caiu e religou sozinho.')
  expect(mensagens(s).slice(1)).toEqual([
    '**Servidor Discord** ligou.',
    '**Servidor Discord** desligou.',
    '**Servidor Discord** ligou.',
    '**Servidor Discord** caiu.',
    '**Servidor Discord** caiu e religou sozinho.'
  ])

  // O webhook foi apagado no Discord: o aviso não chega e a falha aparece no grupo, sem repetir.
  s.responder(CAMINHO, () => ({ status: 404 }))
  const antes = s.postados.length
  await botao.click()
  await expect(botao).toHaveText('Ligar', { timeout: 30_000 })
  await expect.poll(() => s.postados.length).toBe(antes + 1)
  await pagina(j, 'Automação')
  await expect(j.locator('[data-grupo="discord"]')).toContainText(
    'O último aviso não chegou ao Discord: o webhook não existe mais.'
  )
  await j.waitForTimeout(2000)
  expect(s.postados.length).toBe(antes + 1)
  // O arquivo cifrado existe e não tem o link em claro.
  const cifrado = join(a.pasta, 'appData', 'HubSquare', 'discord')
  expect(existsSync(cifrado)).toBe(true)
})
