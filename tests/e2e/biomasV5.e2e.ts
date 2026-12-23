import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { area, criarServidorPelaTela, expect, pagina, test } from './apoio'
import { MC } from './simulado'

// Fase V5: os sete biomas novos. Prints da tela Jogar e do Painel em cada um, a folha com as treze
// miniaturas (as mesmas da escolha de fundo) e o Vidro leve, em .teste/prints-v5/.

const PRINTS = join(__dirname, '..', '..', '.teste', 'prints-v5')
const NOVOS = [
  'cerejeira',
  'caverna',
  'deepDark',
  'deserto',
  'aurora',
  'ametista',
  'pantano'
] as const

for (const bioma of NOVOS) {
  test(`bioma novo ${bioma}: Painel e Jogar`, async ({ abrir }) => {
    mkdirSync(PRINTS, { recursive: true })
    const a = await abrir(bioma, (p) => {
      const dados = join(p, 'appData', 'HubSquare')
      mkdirSync(dados, { recursive: true })
      writeFileSync(join(dados, 'aparencia.json'), JSON.stringify({ bioma, vidroLeve: false }))
    })
    const j = a.janela
    await expect(j.locator('html')).toHaveAttribute('data-bioma', bioma)
    await criarServidorPelaTela(j, 'Servidor Bioma', MC)
    await j.waitForTimeout(400) // animação de entrada da tela
    await j.screenshot({ path: join(PRINTS, `${bioma}-painel.png`) })
    await area(j, 'PlaySquare')
    await pagina(j, 'Jogar')
    await j.waitForTimeout(400)
    await j.screenshot({ path: join(PRINTS, `${bioma}-jogar.png`) })
  })
}

test('treze biomas na escolha de fundo do app e da instalação, sem desfoque nos novos', async ({
  abrir
}) => {
  mkdirSync(PRINTS, { recursive: true })
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Treze', MC)
  const html = j.locator('html')

  await pagina(j, 'Aparência', 'Fundo')
  const claros = j.getByRole('radiogroup', { name: 'Biomas claros' })
  const escuros = j.getByRole('radiogroup', { name: 'Biomas escuros' })
  await expect(claros.getByRole('radio')).toHaveCount(5)
  await expect(escuros.getByRole('radio')).toHaveCount(8)
  await expect(claros.getByRole('radio', { name: 'Cerejeira' })).toBeVisible()
  await expect(claros.getByRole('radio', { name: 'Pôr do sol na planície' })).toBeVisible()

  // A folha: as treze miniaturas da própria tela, lado a lado (5 × 3).
  // Passo 76: os biomas com cena mostram a imagem parada no lugar do canvas.
  const folha = await j.evaluate(async () => {
    const telas = [
      ...document.querySelectorAll<HTMLCanvasElement | HTMLImageElement>(
        '[aria-label^="Biomas"] canvas, [aria-label^="Biomas"] img[data-cena-parada]'
      )
    ]
    await Promise.all(telas.map((t) => (t instanceof HTMLImageElement ? t.decode() : null)))
    const [w, h, vao] = [320, 180, 8]
    const tela = document.createElement('canvas')
    tela.width = 5 * w + 6 * vao
    tela.height = 3 * h + 4 * vao
    const c = tela.getContext('2d')!
    c.fillRect(0, 0, tela.width, tela.height)
    telas.forEach((t, i) =>
      c.drawImage(t, vao + (i % 5) * (w + vao), vao + Math.floor(i / 5) * (h + vao), w, h)
    )
    return { n: telas.length, png: tela.toDataURL().split(',')[1] }
  })
  expect(folha.n).toBe(13)
  writeFileSync(join(PRINTS, 'treze-miniaturas.png'), Buffer.from(folha.png, 'base64'))

  // Fundo do app: um bioma novo vale na hora.
  await escuros.getByRole('radio', { name: 'Geodo de Ametista' }).click()
  await expect(html).toHaveAttribute('data-bioma', 'ametista')
  await j.waitForTimeout(400)
  await j.screenshot({ path: join(PRINTS, 'escolha-de-fundo.png') })

  // Vidro leve: sem desfoque nos sete (inclusive nos que trocam a saturação e o brilho).
  const desfoques = await j.evaluate((biomas) => {
    const raiz = document.documentElement
    const antes = raiz.dataset.bioma
    const ler = (): string =>
      getComputedStyle(document.querySelector('.vidro-painel')!).backdropFilter
    const r = biomas.map((b) => {
      raiz.dataset.bioma = b
      raiz.removeAttribute('data-vidro-leve')
      const normal = ler()
      raiz.setAttribute('data-vidro-leve', '')
      return { b, normal, leve: ler() }
    })
    raiz.removeAttribute('data-vidro-leve')
    raiz.dataset.bioma = antes
    return r
  }, NOVOS)
  // Passo 53: nada de vidro desfocado, em nenhum bioma (a opção Vidro leve saiu).
  for (const d of desfoques) {
    expect(d.normal, d.b).toBe('none')
    expect(d.leve, d.b).toBe('none')
  }

  // Fundo da instalação: um bioma novo no painel Fundo da tela Jogar.
  await area(j, 'PlaySquare')
  await pagina(j, 'Jogar')
  await j.getByRole('button', { name: 'Trocar o fundo' }).click()
  const painel = j.getByRole('dialog', { name: 'Trocar o fundo' })
  await painel.getByRole('radio', { name: 'Bioma' }).click()
  await expect(painel.getByRole('radiogroup', { name: 'Bioma' }).getByRole('radio')).toHaveCount(13)
  await painel.getByRole('radio', { name: 'Aurora Nevada' }).click()
  const indice = join(a.pasta, 'appData', 'HubSquare', 'instalacoes.json')
  await expect
    .poll(() => JSON.parse(readFileSync(indice, 'utf8')).instalacoes[0].fundo)
    .toEqual({ tipo: 'bioma', bioma: 'aurora' })
  await j.waitForTimeout(700) // transição do bioma
  await j.screenshot({ path: join(PRINTS, 'painel-fundo-da-instalacao.png') })
})
