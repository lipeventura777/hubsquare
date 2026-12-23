import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { MC } from './simulado'

// Passo 39: Mundos. Importa uma pasta de mundo de exemplo (copiada para o servidor) e torna o
// mundo ativo: o level-name do server.properties muda.

test('mundos: importa um mundo e troca o mundo ativo', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Mundos', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Mundos')

  // Um mundo "de fora": pasta com level.dat e um pedaço de região, longe da pasta do servidor.
  const origem = join(a.pasta, 'externo', 'mundo-exemplo')
  mkdirSync(join(origem, 'region'), { recursive: true })
  writeFileSync(join(origem, 'level.dat'), 'level.dat de exemplo')
  writeFileSync(join(origem, 'region', 'r.0.0.mca'), 'região de exemplo')
  await a.escolherArquivo(origem)

  await pagina(j, 'Mundos')
  await j.getByRole('button', { name: 'Importar pasta…' }).click()
  await expect(
    j.getByText('Mundo "mundo-exemplo" importado. Use "Tornar ativo" para jogar nele.')
  ).toBeVisible()
  // Copiado de verdade para a pasta do servidor, sem mexer no original.
  expect(readFileSync(join(servidor, 'mundo-exemplo', 'level.dat'), 'utf8')).toBe(
    'level.dat de exemplo'
  )
  expect(existsSync(join(servidor, 'mundo-exemplo', 'region', 'r.0.0.mca'))).toBe(true)
  expect(existsSync(join(origem, 'level.dat'))).toBe(true)

  // O mundo ativo ainda é o de antes; "Tornar ativo" troca o level-name.
  const propriedades = join(servidor, 'server.properties')
  expect(readFileSync(propriedades, 'utf8')).not.toMatch(/^level-name=mundo-exemplo$/m)
  await j.getByRole('button', { name: 'Tornar ativo' }).click()
  await expect(j.getByText('"mundo-exemplo" agora é o mundo ativo.')).toBeVisible()
  await expect
    .poll(() => /^level-name=mundo-exemplo\s*$/m.test(readFileSync(propriedades, 'utf8')))
    .toBe(true)
})

// Um mundo com nome de opção do tar ("--version") sai no zip como qualquer outro. Os nomes comuns vão
// sem "./": com ele, o Explorer do Windows mostra o zip vazio.
test('mundos: exportar em .zip, também com nome de opção do tar', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Exportar', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Exportar')
  mkdirSync(join(a.pasta, 'saida'), { recursive: true })
  for (const [mundo, noZip] of [
    ['mundo-comum', 'mundo-comum/level.dat'],
    ['--version', './--version/level.dat']
  ]) {
    mkdirSync(join(servidor, mundo), { recursive: true })
    writeFileSync(join(servidor, mundo, 'level.dat'), 'level.dat de exemplo')
    const destino = join(a.pasta, 'saida', `${mundo}.zip`)
    await a.salvarEm(destino)
    // O mesmo pedido do botão Exportar .zip.
    const r = await j.evaluate((m) => window.api.exportarMundo(m), mundo)
    expect.soft(r, mundo).toMatchObject({ ok: true, valor: true })
    expect.soft(existsSync(destino), mundo).toBe(true)
    if (!existsSync(destino)) continue
    const lista = execFileSync(
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'),
      ['-tf', destino],
      { encoding: 'utf8' }
    ).split(/\r?\n/)
    expect.soft(lista, mundo).toContain(noZip)
  }
})
