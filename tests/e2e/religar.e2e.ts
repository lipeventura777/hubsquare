import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, test } from './apoio'

// Passo 63 (@lento): Paper e Java de verdade. Mede quanto tempo passa entre o Desligar e o
// Ligar voltar a funcionar, separando o Java salvando o mundo (normal) do que é do app (backup,
// tarefas depois de desligar). O resultado vai para .teste/religar-<MEDIDA>.json.

const portaLivre = (porta: number): Promise<boolean> =>
  new Promise((ok) => {
    const s = createServer()
    s.once('error', () => ok(false))
    s.listen(porta, () => s.close(() => ok(true)))
  })

test('@lento desligar até poder religar, com o Paper de verdade', async ({ abrir }) => {
  expect(await portaLivre(25565), 'a porta 25565 está em uso').toBe(true)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Religar', undefined, true)
  await pagina(j, 'Painel')
  // O console da tela some com o servidor desligado: o texto vem do processo principal.
  const texto = (): Promise<string> =>
    j.evaluate(async () => (await window.api.lerConsole()).historico.map((l) => l.texto).join('\n'))
  // O n-ésimo "Done (" no console: o servidor ligou pela n-ésima vez.
  const esperarDone = (n: number): Promise<void> =>
    expect
      .poll(async () => ((await texto()).match(/\bDone \(/g) ?? []).length, {
        timeout: 5 * 60_000
      })
      .toBeGreaterThanOrEqual(n)
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await esperarDone(1)
  // Um pouco de mundo carregado e salvo, como num servidor usado.
  await j.waitForTimeout(5000)

  const inicio = Date.now()
  await j.getByRole('button', { name: /^Desligar$/ }).click()

  const marcas: Record<string, number> = {}
  const erros = new Set<string>()
  let portaNaSaida: boolean | null = null
  // Tenta o Ligar a cada 100 ms até ele ser aceito (como alguém clicando de novo).
  while (Date.now() - inicio < 5 * 60_000) {
    const t = await texto()
    if (!marcas.java && /Servidor desligado \(c[oó]digo/.test(t)) {
      marcas.java = Date.now() - inicio
      portaNaSaida = await portaLivre(25565)
    }
    if (!marcas.backup && /Backup salvo|Sem mundo para guardar/.test(t)) {
      marcas.backup = Date.now() - inicio
    }
    if (marcas.java) {
      const r = await j.evaluate(() => window.api.ligar())
      if (r.ok) {
        marcas.ligar = Date.now() - inicio
        break
      }
      erros.add(r.erro.mensagem)
    }
    await j.waitForTimeout(100)
  }
  marcas.backup ??= -1
  const resultado = { ...marcas, portaNaSaida, erros: [...erros] }
  console.log(`religar: ${JSON.stringify(resultado)}`)
  const pasta = join(__dirname, '..', '..', '.teste')
  mkdirSync(pasta, { recursive: true })
  writeFileSync(
    join(pasta, `religar-${process.env.MEDIDA ?? 'atual'}.json`),
    JSON.stringify(resultado, null, 2)
  )
  expect(marcas.ligar, 'o Ligar nunca foi aceito').toBeGreaterThan(0)

  // Liga de novo de verdade e desliga para não deixar o Java rodando.
  await esperarDone(2)
  await j.getByRole('button', { name: /^Desligar$/ }).click()
  await expect(j.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible({
    timeout: 2 * 60_000
  })
})
