import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, test, type AppDeTeste, importarPor } from './apoio'
import { MC } from './simulado'

// Servidor importado de um .zip com online-mode=false: o app grava online-mode=true antes do
// primeiro LIGAR e o Painel só explica o que foi feito, sem opção para desligar.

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
  // O item Servidores da barra lateral abre a tela Servidores.
  await j.locator('[data-nav="Servidores"]').click()
  await a.escolherArquivo(zipDoServidor())
  await importarPor(j, 'Importar de arquivo .zip')
  const dialogo = j.getByRole('dialog')
  await expect(dialogo.getByText(/um servidor inteiro/)).toBeVisible({ timeout: 30_000 })
  await dialogo.getByRole('textbox').first().fill(nome)
  await dialogo.getByText(/Li e aceito o/).click({ position: { x: 4, y: 4 } })
  await dialogo.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(dialogo).toBeHidden({ timeout: 90_000 })
  return join(a.pasta, 'documents', 'HubSquare', 'servidores', nome)
}

test('online-mode=false: importar .zip grava true e o Painel explica', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Primeiro', MC)
  const pasta = await importar(a, 'Importado')
  // Gravado na importação, antes de ligar pela primeira vez.
  expect(online(pasta)).toBe('true')
  const info = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(pasta, 'hubsquare.json'), 'utf8'))
  expect(info().onlineModeLigadoAoImportar).toBe(true)

  await pagina(j, 'Painel')
  const aviso = j.getByRole('status').filter({ hasText: 'online-mode=false' })
  await expect(aviso).toBeVisible()
  await expect(aviso).toContainText('O HubSquare ligou a verificação de conta')
  // Nada para desligar: só o botão que fecha o aviso.
  await expect(aviso.getByRole('button')).toHaveCount(1)
  await aviso.getByRole('button', { name: 'Entendi' }).click()
  await expect(aviso).toBeHidden()
  expect(info().avisoOnlineOculto).toBe(true)
  expect(online(pasta)).toBe('true')
})
