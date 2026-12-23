import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { expect, irParaRota, pagina, test, virarAmigo, type AppDeTeste } from './apoio'
import { CENAS_COM_IMAGEM } from '../../src/shared/camadaVivaRegras'
import { limiteDaCena } from '../../src/shared/movimentoRegras'

// Passos 76 e 78b: os treze biomas com cena renderizada e a camada viva por cima. O canvas da camada
// guarda o que desenhou em "estado" (partículas vivas, desenhadas, desfoque, quadros e ms médio).

interface Estado {
  particulas: number
  desenhadas: number
  desfoque: boolean
  quadros: number
  msMedio: number
}
// Sem partículas de propósito: só a imagem, e a camada nem pede quadros.
const PARADAS = ['noite', 'ametista']
const CAMADA = '[data-cena].fixed canvas[data-camada-viva]'

function preparar(prefs: object, idioma?: string) {
  return (p: string): void => {
    const dados = join(p, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(join(dados, 'aparencia.json'), JSON.stringify(prefs))
    if (idioma) writeFileSync(join(dados, 'idioma.json'), JSON.stringify({ idioma }))
  }
}

const estado = (j: Page): Promise<Estado> =>
  j.evaluate(
    (sel) => (document.querySelector(sel) as HTMLCanvasElement & { estado: Estado }).estado,
    CAMADA
  )

async function cenaPronta(j: Page, bioma: string): Promise<void> {
  await expect(j.locator(`[data-cena="${bioma}"].fixed`)).toHaveAttribute('data-pronta', 'true')
  await expect(j.locator(`[data-cena="${bioma}"] img.cena-imagem`)).toHaveCSS('opacity', '1')
}

for (const bioma of CENAS_COM_IMAGEM.filter((b) => PARADAS.includes(b))) {
  test(`cena ${bioma}: a imagem aparece e nada se mexe por cima`, async ({ abrir }) => {
    const a = await abrir(bioma, preparar({ bioma, animacaoFundo: 'completa' }))
    const j = a.janela
    await cenaPronta(j, bioma)
    await expect(j.locator('canvas.fixed')).toHaveCount(0)
    await j.waitForTimeout(1000)
    const e = await estado(j)
    expect(e.particulas).toBe(0)
    expect(e.quadros).toBe(0)
  })
}

for (const bioma of CENAS_COM_IMAGEM.filter((b) => !PARADAS.includes(b))) {
  test(`cena ${bioma}: imagem e camada viva inteira no modo completo, dentro dos 4 ms`, async ({
    abrir
  }) => {
    const a = await abrir(bioma, preparar({ bioma, animacaoFundo: 'completa' }))
    const j = a.janela
    await cenaPronta(j, bioma)
    // O desenho de hoje não aparece por baixo.
    await expect(j.locator('canvas.fixed')).toHaveCount(0)
    await expect.poll(async () => (await estado(j)).desenhadas).toBeGreaterThan(0)
    const antes = await estado(j)
    await j.waitForTimeout(2000)
    const e = await estado(j)
    expect(e.quadros, 'a camada viva anda').toBeGreaterThan(antes.quadros + 20)
    expect(e.particulas).toBeGreaterThan(0)
    expect(e.particulas).toBeLessThanOrEqual(limiteDaCena(1))
    expect(e.desfoque).toBe(true)
    expect(e.msMedio, 'orçamento de 4 ms por quadro').toBeLessThanOrEqual(4)
    console.log(
      `cena ${bioma}: ${e.particulas} vivas, ${e.desenhadas} desenhadas, ${e.msMedio.toFixed(2)} ms`
    )
  })
}

test('cena no modo leve: no máximo um terço das partículas, sem desfoque', async ({ abrir }) => {
  const a = await abrir('leve', preparar({ bioma: 'nether', animacaoFundo: 'leve' }))
  const j = a.janela
  await cenaPronta(j, 'nether')
  await expect.poll(async () => (await estado(j)).particulas).toBeGreaterThan(0)
  await j.waitForTimeout(3000)
  const e = await estado(j)
  expect(e.particulas).toBeLessThanOrEqual(limiteDaCena(1 / 3))
  expect(e.desfoque).toBe(false)
  // Passo 77: a opção diz "menos partículas" (metade nos desenhos, um terço nas cenas).
  await virarAmigo(j)
  await irParaRota(j, { pagina: 'Configurações', secao: 'Aparência' })
  await expect(
    j.getByRole('radio', { name: 'Leve (menos partículas, mais devagar)' })
  ).toBeChecked()
})

test('cena com o fundo desligado ou com menos movimento: só a imagem parada', async ({ abrir }) => {
  const parada = async (a: AppDeTeste, bioma: string): Promise<void> => {
    const j = a.janela
    await cenaPronta(j, bioma)
    await j.waitForTimeout(500)
    const antes = await estado(j)
    const quadro = await j.evaluate(
      (sel) => document.querySelector<HTMLCanvasElement>(sel)!.toDataURL(),
      CAMADA
    )
    await j.waitForTimeout(1500)
    const e = await estado(j)
    expect(e.particulas).toBe(0)
    expect(e.quadros, 'nenhum quadro novo').toBe(antes.quadros)
    expect(
      await j.evaluate((sel) => document.querySelector<HTMLCanvasElement>(sel)!.toDataURL(), CAMADA)
    ).toBe(quadro)
  }
  await parada(
    await abrir('desligada', preparar({ bioma: 'cerejeira', animacaoFundo: 'desligada' })),
    'cerejeira'
  )
  await parada(await abrir('reduzir', preparar({ bioma: 'dia', reduzirAnimacoes: true })), 'dia')
})

test('cena para de desenhar com a janela minimizada', async ({ abrir }) => {
  const a = await abrir('min', preparar({ bioma: 'dia', animacaoFundo: 'completa' }))
  const j = a.janela
  await cenaPronta(j, 'dia')
  await expect.poll(async () => (await estado(j)).quadros).toBeGreaterThan(10)
  await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
  await j.waitForTimeout(300)
  const parado = (await estado(j)).quadros
  await j.waitForTimeout(1000)
  expect((await estado(j)).quadros).toBe(parado)
})

test('arquivo da cena que falta: o bioma volta ao desenho de hoje, sem erro na tela', async ({
  abrir
}) => {
  const a = await abrir('falta', preparar({ bioma: 'deserto', animacaoFundo: 'completa' }))
  const j = a.janela
  await cenaPronta(j, 'deserto')
  for (const arquivo of ['deserto.*\\.jpg', 'deserto_prof.*\\.png']) {
    // Recusa só esse arquivo e recarrega a tela.
    await a.app.evaluate(({ session }, padrao) => {
      session.defaultSession.webRequest.onBeforeRequest((d, responder) =>
        responder({ cancel: new RegExp(padrao).test(d.url) })
      )
    }, arquivo)
    await j.reload()
    await expect(j.locator('canvas.fixed'), arquivo).toHaveCount(1)
    await expect(j.locator('[data-cena]')).toHaveCount(0)
    await expect(j.getByText('A imagem de fundo não')).toHaveCount(0)
    await expect(j.getByRole('alert')).toHaveCount(0)
  }
})

test('troca entre bioma com cena e bioma desenhado: o de antes some em 0,6 s', async ({
  abrir
}) => {
  const a = await abrir('troca', preparar({ bioma: 'cerejeira', animacaoFundo: 'completa' }))
  const j = a.janela
  await virarAmigo(j)
  await pagina(j, 'Aparência', 'Fundo')
  await cenaPronta(j, 'cerejeira')
  // Miniaturas: os treze biomas mostram a imagem parada.
  const paradas = j.locator('[aria-label^="Biomas"] img[data-cena-parada]')
  await expect(paradas).toHaveCount(13)

  // Entre duas cenas.
  await j.getByRole('radio', { name: 'Pôr do sol na planície' }).click()
  await expect(j.locator('.fundo-saindo[data-cena="cerejeira"]')).toHaveCount(1)
  await cenaPronta(j, 'porDoSol')
  await expect(j.locator('.fundo-saindo')).toHaveCount(0, { timeout: 1500 })
  await j.getByRole('radio', { name: 'Cerejeira' }).click()
  await cenaPronta(j, 'cerejeira')
  await expect(j.locator('.fundo-saindo')).toHaveCount(0, { timeout: 1500 })

  // Sem o arquivo da Aurora, ela volta ao desenho e a troca é entre cena e desenho.
  await a.app.evaluate(({ session }) => {
    session.defaultSession.webRequest.onBeforeRequest((d, responder) =>
      responder({ cancel: /aurora.*\.jpg/.test(d.url) })
    )
  })
  await j.reload()
  await pagina(j, 'Aparência', 'Fundo')
  await cenaPronta(j, 'cerejeira')
  await expect(paradas).toHaveCount(12)

  await j.getByRole('radio', { name: 'Aurora Nevada' }).click()
  await expect(j.locator('.fundo-saindo[data-cena="cerejeira"]')).toHaveCount(1)
  await expect(j.locator('canvas.fixed:not(.fundo-saindo)')).toHaveCount(1)
  await expect(j.locator('.fundo-saindo')).toHaveCount(0, { timeout: 1500 })

  await j.getByRole('radio', { name: 'Nether' }).click()
  await expect(j.locator('canvas.fixed.fundo-saindo')).toHaveCount(1)
  await cenaPronta(j, 'nether')
  await expect(j.locator('.fundo-saindo')).toHaveCount(0, { timeout: 1500 })
})

for (const [idioma, frase] of [
  ['pt-BR', 'Os fundos usam texturas do Pixel Perfection Legacy'],
  ['en-US', 'The backgrounds use textures from Pixel Perfection Legacy']
]) {
  test(`crédito das texturas no Sobre (${idioma})`, async ({ abrir }) => {
    const a = await abrir('sobre', preparar({ bioma: 'dia' }, idioma))
    const j = a.janela
    await virarAmigo(j)
    await irParaRota(j, { pagina: 'Configurações', secao: 'Ajuda e problemas', sub: 'Sobre' })
    await expect(j.getByText(frase)).toBeVisible()
    await expect(j.getByText(/Nova Wostra.*XSSheep.*CC BY-SA 4\.0/)).toBeVisible()
    await expect(
      j.getByText('https://modrinth.com/resourcepack/pixel-perfection-legacy')
    ).toBeVisible()
  })
}
