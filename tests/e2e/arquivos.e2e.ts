import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { MC } from './simulado'

// Passo 39: Arquivos. Navega por uma pasta, edita e salva um arquivo de texto (confere no disco) e
// tenta sair da pasta do servidor: o app recusa e nada fora dela é lido nem gravado.

test('arquivos: navega, edita e salva um texto e recusa sair da pasta do servidor', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Arquivos', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Arquivos')
  mkdirSync(join(servidor, 'config'), { recursive: true })
  writeFileSync(join(servidor, 'config', 'ajustes.txt'), 'volume=1\n')

  // Navega: pasta do servidor, entra em "config" e abre o arquivo.
  await pagina(j, 'Arquivos')
  await j.getByRole('button', { name: 'config', exact: true }).click()
  await j.getByRole('button', { name: 'ajustes.txt', exact: true }).click()
  const editor = j.getByRole('textbox', { name: /Conteúdo de/ })
  await expect(editor).toHaveValue('volume=1\n')

  // Edita e salva: o arquivo no disco muda.
  await editor.fill('volume=7\nmodo=teste\n')
  await expect(j.getByText('Alterações não salvas')).toBeVisible()
  await j.getByRole('button', { name: 'Salvar' }).click()
  await expect
    .poll(() => readFileSync(join(servidor, 'config', 'ajustes.txt'), 'utf8'))
    .toBe('volume=7\nmodo=teste\n')
  await expect(j.getByText('Alterações não salvas')).toHaveCount(0)

  // Sair da pasta: com ".." e com caminho absoluto, a leitura, a listagem e a gravação são recusadas.
  const sentinela = join(dirname(servidor), 'fora-da-pasta.txt')
  writeFileSync(sentinela, 'intocado')
  const recusas = await j.evaluate(async (absoluto) => {
    const r = [
      await window.api.listarArquivos('..'),
      await window.api.lerArquivoTexto('../fora-da-pasta.txt'),
      await window.api.salvarArquivoTexto('../fora-da-pasta.txt', 'invadido'),
      await window.api.lerArquivoTexto(absoluto)
    ]
    return r.map((x) => (x.ok ? 'passou' : x.erro.mensagem))
  }, sentinela)
  const mensagem =
    'Esse caminho fica fora da pasta do servidor (ou tem um nome que o Windows não aceita), então o app não abre.'
  expect(recusas).toEqual([mensagem, mensagem, mensagem, mensagem])
  expect(readFileSync(sentinela, 'utf8')).toBe('intocado')
  expect(existsSync(join(servidor, 'hubsquare.json'))).toBe(true)
})
