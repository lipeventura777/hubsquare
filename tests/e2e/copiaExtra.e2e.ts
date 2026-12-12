import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  ligarServidorFalso,
  pagina,
  pastaServidor,
  test
} from './apoio'
import { MC } from './simulado'

// Passo 65 (C3/C4): "Guardar também uma cópia em..." copia o backup conferido para a pasta
// escolhida. Quando a pasta some, o backup normal continua e um aviso diz o motivo.

const zips = (pasta: string): string[] =>
  existsSync(pasta) ? readdirSync(pasta).filter((n) => /^\d{4}-.*\.zip$/.test(n)) : []

test('cópia extra: copia o backup para a pasta escolhida; se a pasta some, avisa e o backup continua', async ({
  abrir
}) => {
  test.setTimeout(4 * 60_000)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Copia', MC)
  await ligarServidorFalso(a)
  const pastaSrv = basename(pastaServidor(a.pasta, 'Servidor Copia'))
  const backups = join(a.pasta, 'documents', 'HubSquare', 'backups', pastaSrv)
  const pendrive = join(a.pasta, 'pendrive')
  const naCopia = join(pendrive, `HubSquare - ${pastaSrv}`)
  mkdirSync(pendrive)

  // Ligar a opção abre o seletor de pastas (trocado pela pasta pronta).
  await pagina(j, 'Cópias de segurança')
  const linha = j.getByTestId('copia-extra')
  const chave = linha.getByRole('switch', { name: 'Guardar também uma cópia em...' })
  await expect(chave).not.toBeChecked()
  await a.escolherArquivo(pendrive)
  await chave.click()
  await expect(chave).toBeChecked()
  await expect(linha).toContainText(`Cópias em ${pendrive}`)
  // Passo 67 (D2): caminho comprido em uma linha, cortado com reticências. O caminho inteiro fica
  // na dica do mouse e no texto (o leitor de tela lê tudo).
  const caminho = linha.getByTestId('copia-extra-pasta')
  await expect(caminho).toHaveAttribute('title', `Cópias em ${pendrive}`)
  await expect(caminho).toHaveText(`Cópias em ${pendrive}`)
  await expect(caminho).toHaveCSS('text-overflow', 'ellipsis')
  await expect(caminho).toHaveCSS('white-space', 'nowrap')

  const ligarEDesligar = async (): Promise<void> => {
    await pagina(j, 'Painel')
    await j.getByRole('button', { name: 'Ligar', exact: true }).click()
    await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
      timeout: 60_000
    })
    await j.getByRole('button', { name: 'Desligar', exact: true }).click()
    await expect(j.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible({
      timeout: 60_000
    })
  }

  // Backup ao desligar: vai para a pasta normal e, conferido, uma cópia vai para a escolhida.
  await ligarEDesligar()
  await expect.poll(() => zips(backups).length, { timeout: 30_000 }).toBe(1)
  await expect.poll(() => zips(naCopia), { timeout: 30_000 }).toEqual(zips(backups))
  expect(readdirSync(naCopia).filter((n) => n.startsWith('criando-'))).toEqual([])

  // A pasta some (pen drive tirado): o próximo backup sai normal e a tela avisa.
  rmSync(pendrive, { recursive: true, force: true })
  await ligarEDesligar()
  await expect.poll(() => zips(backups).length, { timeout: 30_000 }).toBe(2)
  await pagina(j, 'Cópias de segurança')
  await expect(
    j.getByText(
      'A pasta da cópia extra não foi encontrada. Os backups normais continuam sendo feitos.'
    )
  ).toBeVisible({ timeout: 30_000 })
  expect(existsSync(join(backups, 'copia-extra-falhou.json'))).toBe(true)
  expect(existsSync(pendrive)).toBe(false) // a pasta escolhida não é recriada

  // Desligar a opção esquece a pasta e o aviso.
  await chave.click()
  await expect(chave).not.toBeChecked()
  await expect(j.getByText(/A pasta da cópia extra não foi encontrada/)).toHaveCount(0)
  expect(existsSync(join(backups, 'copia-extra-falhou.json'))).toBe(false)
})
