import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarPeloAssistente, expect, pagina, test, type AppDeTeste } from './apoio'
import { MC } from './simulado'

// Passo 41 (B4): servidor importado de um .zip com online-mode=false. O Painel avisa, "Ligar
// verificação de conta" grava online-mode=true e "Não ver de novo" vale só para aquele servidor.

const TAR = (process.env.SystemRoot ?? 'C:/Windows') + '/System32/tar.exe'
const RAIZ = join(__dirname, '..', '..', '.teste', 'e2e-arquivos')

// Um servidor de mentira num .zip: server.properties (com a linha online-mode) e um mundo.
function zipDoServidor(): string {
  const pasta = join(RAIZ, 'servidor-online-conteudo')
  rmSync(pasta, { recursive: true, force: true })
  mkdirSync(join(pasta, 'world'), { recursive: true })
  writeFileSync(
    join(pasta, 'server.properties'),
    'motd=Servidor Importado\nonline-mode=false\nserver-port=25565\n'
  )
  writeFileSync(join(pasta, 'world', 'level.dat'), 'nivel falso')
  const destino = join(RAIZ, 'Servidor Online.zip')
  rmSync(destino, { force: true })
  execFileSync(TAR, [
    '-a',
    '-cf',
    destino,
    '--format',
    'zip',
    '-C',
    pasta,
    'server.properties',
    'world'
  ])
  return destino
}

const online = (pasta: string): string =>
  /^online-mode=(.*)$/m.exec(readFileSync(join(pasta, 'server.properties'), 'utf8'))?.[1] ?? ''

// Servidores › Importar de arquivo .zip: o servidor novo vira o ativo. Devolve a pasta dele.
async function importar(a: AppDeTeste, nome: string): Promise<string> {
  const j = a.janela
  // O cartão do servidor ativo, na barra lateral, abre a tela Servidores.
  await j
    .getByRole('button', { name: /· Desligado$/ })
    .first()
    .click()
  await a.escolherArquivo(zipDoServidor())
  await j.getByRole('button', { name: 'Importar de arquivo .zip' }).click()
  const dialogo = j.getByRole('dialog')
  await expect(dialogo.getByText(/um servidor inteiro/)).toBeVisible({ timeout: 30_000 })
  await dialogo.getByRole('textbox').first().fill(nome)
  await dialogo.getByText(/Li e aceito o/).click({ position: { x: 4, y: 4 } })
  await dialogo.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(dialogo).toBeHidden({ timeout: 90_000 })
  return join(a.pasta, 'documents', 'HubSquare', 'servidores', nome)
}

test('aviso de online-mode=false: importar .zip mostra o aviso e o botão grava true', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarPeloAssistente(j, 'Primeiro', MC)
  const pasta = await importar(a, 'Importado')
  expect(existsSync(join(pasta, 'server.properties'))).toBe(true)
  // O app nunca muda o online-mode sozinho: o servidor importado chega como veio.
  expect(online(pasta)).toBe('false')

  // O Painel do servidor importado avisa, em português simples.
  await pagina(j, 'Painel')
  const aviso = j.getByRole('status').filter({ hasText: 'online-mode=false' })
  await expect(aviso).toBeVisible()
  await expect(aviso).toContainText('qualquer pessoa entra sem ter o Minecraft original')

  // Ligar a verificação de conta grava online-mode=true e o aviso dá lugar à confirmação.
  await aviso.getByRole('button', { name: 'Ligar verificação de conta' }).click()
  await expect(j.getByText('Verificação de conta ligada.')).toBeVisible()
  expect(online(pasta)).toBe('true')
  expect(JSON.parse(readFileSync(join(pasta, 'hubsquare.json'), 'utf8')).avisoOnlineOculto).toBe(
    undefined
  )
})

test('aviso de online-mode=false: "Não ver de novo" vale só para aquele servidor', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarPeloAssistente(j, 'Primeiro', MC)
  const escondido = await importar(a, 'Escondido')
  await pagina(j, 'Painel')
  const aviso = j.getByRole('status').filter({ hasText: 'online-mode=false' })
  await expect(aviso).toBeVisible()
  await aviso.getByRole('button', { name: 'Não ver de novo neste servidor' }).click()
  await expect(aviso).toBeHidden()
  expect(
    JSON.parse(readFileSync(join(escondido, 'hubsquare.json'), 'utf8')).avisoOnlineOculto
  ).toBe(true)
  expect(online(escondido)).toBe('false') // esconder o aviso não muda o servidor

  // Outro servidor importado do mesmo jeito ainda mostra o aviso.
  const outro = await importar(a, 'Outro')
  await pagina(j, 'Painel')
  await expect(aviso).toBeVisible()
  expect(online(outro)).toBe('false')
})
