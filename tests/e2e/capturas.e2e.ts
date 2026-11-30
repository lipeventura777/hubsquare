import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, instalacaoSalva, pagina, pngDeTeste, prepararPlay, test } from './apoio'

// Passo 40: PlaySquare › Capturas de tela. Um PNG na pasta screenshots da instalação aparece na
// galeria; apagar pede confirmação e manda o arquivo para a Lixeira (simulada, pelo caminho que o
// app usa).

const ID = 'c'.repeat(32)

test('capturas de tela: o print aparece na galeria e apagar manda para a Lixeira', async ({
  abrir
}) => {
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Com Prints')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Com Prints')])
    mkdirSync(join(pasta, 'screenshots'), { recursive: true })
    writeFileSync(join(pasta, 'screenshots', '2026-11-28_10.00.00.png'), pngDeTeste())
    // Arquivo que não é print (nome fora do padrão ou não é PNG) nunca entra na galeria.
    writeFileSync(join(pasta, 'screenshots', 'anotacoes.txt'), 'não é print')
  })
  const j = a.janela
  await pagina(j, 'Capturas de tela')

  const miniatura = j.getByRole('img', { name: 'Print de Com Prints' })
  await expect(miniatura).toHaveCount(1)
  await miniatura.click()
  const dialogo = j.getByRole('dialog')
  await expect(dialogo.getByRole('button', { name: 'Copiar' })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Apagar…' }).click()

  // A confirmação diz o que vai acontecer; só o segundo "Apagar" manda o arquivo embora.
  const alvo = join(pasta, 'screenshots', '2026-11-28_10.00.00.png')
  expect(existsSync(alvo)).toBe(true)
  await expect(dialogo.getByText(/Lixeira/)).toBeVisible()
  await dialogo.getByRole('button', { name: 'Apagar', exact: true }).click()
  await expect.poll(() => a.lixeira()).toEqual([alvo])
  expect(existsSync(alvo)).toBe(false)
  expect(existsSync(join(pasta, 'screenshots', 'anotacoes.txt'))).toBe(true)
  await expect(j.getByRole('img', { name: 'Print de Com Prints' })).toHaveCount(0)
  await expect(j.getByText('Nenhum print ainda')).toBeVisible()
})
