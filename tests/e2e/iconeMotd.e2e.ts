import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { MC } from './simulado'

// Passo 39: Opções › Gerais, ícone e MOTD. O ícone escolhido vira o server-icon.png de 64×64 e o
// MOTD (com acento e §) é gravado no server.properties como o Minecraft lê (\uXXXX e \n).

// Um PNG de 2×2 pixels (só para o recorte do app ter o que desenhar).
const PNG_2X2 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8Dwn4GBgYGBgYEBAA0XAgH8rM6jAAAAAElFTkSuQmCC',
  'base64'
)

// Tira os escapes do .properties (\uXXXX e \n) para comparar com o que a pessoa digitou.
const lerEscapes = (valor: string): string =>
  valor
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\n/g, '\n')
    .replace(/\\([!#=:])/g, '$1') // o .properties protege estes caracteres com a barra

test('ícone e MOTD: trocar os dois grava server-icon.png e o motd do server.properties', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Icone', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Icone')
  const arquivoPng = join(a.pasta, 'icone-de-exemplo.png')
  writeFileSync(arquivoPng, PNG_2X2)

  await pagina(j, 'Opções')
  // Ícone: escolhe a imagem, confirma o recorte e o PNG de 64×64 aparece na pasta do servidor.
  expect(existsSync(join(servidor, 'server-icon.png'))).toBe(false)
  await j.locator('input[type="file"]').first().setInputFiles(arquivoPng)
  await expect(j.getByRole('heading', { name: 'Recortar o ícone' })).toBeVisible()
  await j.getByRole('button', { name: 'Usar este ícone' }).click()
  await expect(j.getByRole('button', { name: 'Remover ícone' })).toBeVisible()
  const png = readFileSync(join(servidor, 'server-icon.png'))
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([64, 64])

  // MOTD: duas linhas com acento; salva e confere no server.properties.
  await j.getByRole('textbox', { name: /^Linha 1/ }).fill('Olá, mundo!')
  await j.getByRole('textbox', { name: /^Linha 2/ }).fill('Servidor de teste')
  await j
    .getByTestId('opcoes-do-servidor')
    .getByRole('button', { name: 'Salvar', exact: true })
    .click()
  const propriedades = join(servidor, 'server.properties')
  await expect
    .poll(() => {
      const linha = /^motd=(.*)$/m.exec(readFileSync(propriedades, 'utf8'))?.[1] ?? ''
      return lerEscapes(linha)
    })
    .toBe('Olá, mundo!\nServidor de teste')
  // Gravado do jeito que serve em UTF-8 e ISO-8859-1: o acento vira á.
  expect(readFileSync(propriedades, 'utf8')).toMatch(/^motd=Ol\\u00e1, mundo\\!/m)

  // Tirar o ícone apaga o arquivo.
  await j.getByRole('button', { name: 'Remover ícone' }).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Remover', exact: true }).click()
  await expect.poll(() => existsSync(join(servidor, 'server-icon.png'))).toBe(false)
})
