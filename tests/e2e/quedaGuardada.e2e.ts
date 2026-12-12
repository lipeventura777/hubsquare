import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from './apoio'

// Passo 70 (D): duas leituras do aviso de queda ao mesmo tempo devolvem o mesmo aviso guardado.
// Antes, a segunda leitura voltava null enquanto a primeira ainda lia o arquivo.

test('o aviso de queda guardado vem em todas as leituras feitas ao mesmo tempo', async ({
  abrir
}) => {
  const quando = Date.now() - 60_000
  const a = await abrir('app', (pasta) => {
    const dados = join(pasta, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(
      join(dados, 'queda.json'),
      JSON.stringify({ quando, resultado: 'parou', relatorio: false })
    )
  })
  const lidas = await a.janela.evaluate(() =>
    Promise.all([1, 2, 3, 4, 5].map(() => window.api.lerQueda()))
  )
  for (const l of lidas) expect(l.ok && l.valor?.quando).toBe(quando)
})
