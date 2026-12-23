import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { criarServidorPelaTela, expect, test, pagina } from './apoio'
import { MC } from './simulado'
import { BIOMAS } from '../../src/shared/tipos'

// Logo: esconder da barra lateral e cores oficiais em todo fundo (Passo 53). Prints em
// .teste/prints-logo-cores/: a barra lateral nos 13 biomas (claros e escuros), sobre uma imagem de
// fundo e com a logo escondida.

const PRINTS = join(__dirname, '..', '..', '.teste', 'prints-logo-cores')
const RAIZ = join(__dirname, '..', '..')

const variaveis = (j: Page): Promise<Record<string, string>> =>
  j.evaluate(() => {
    const s = document.documentElement.style
    const v: Record<string, string> = {}
    for (const nome of ['--logo-contorno', '--logo-topo', '--logo-esquerda', '--logo-direita'])
      v[nome] = s.getPropertyValue(nome)
    return v
  })

async function fotoDaBarra(j: Page, nome: string): Promise<void> {
  await j.waitForTimeout(500) // a cor da logo termina de trocar
  const caixa = await j.getByTestId('barra-lateral').boundingBox()
  await j.screenshot({
    path: join(PRINTS, `${nome}.png`),
    clip: { x: 0, y: 0, width: (caixa?.x ?? 0) + (caixa?.width ?? 180) + 10, height: 300 }
  })
}

const preparar =
  (extra: Record<string, unknown> = {}) =>
  (p: string): void => {
    const dados = join(p, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(
      join(dados, 'aparencia.json'),
      JSON.stringify({ bioma: 'nether', vidroLeve: false, ...extra })
    )
  }

test('logo: cores oficiais em todo fundo e tema, esconder da barra lateral (Sobre continua)', async ({
  abrir
}) => {
  mkdirSync(PRINTS, { recursive: true })
  const a = await abrir('app', preparar())
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Logo', MC)
  const marca = j.locator('[data-marca-barra]')
  await expect(marca).toBeVisible()

  // Passo 53: a logo usa as cores oficiais. Nenhuma variável --logo-* é posta, em nenhum fundo
  // nem tema, e a opção "Cores da logo" saiu da Aparência.
  expect((await variaveis(j))['--logo-esquerda']).toBe('')
  await pagina(j, 'Aparência', 'Fundo')
  await j.getByRole('radio', { name: 'Cerejeira' }).click()
  await expect(j.locator('html')).toHaveAttribute('data-bioma', 'cerejeira')
  expect(await variaveis(j)).toEqual({
    '--logo-contorno': '',
    '--logo-topo': '',
    '--logo-esquerda': '',
    '--logo-direita': ''
  })
  await expect(j.getByRole('radio', { name: 'Oficiais' })).toHaveCount(0)
  await expect(j.getByRole('radio', { name: 'Acompanhar o fundo' })).toHaveCount(0)
  await j.locator('[data-tema-opcao="escuro"]').click()
  await expect(j.locator('html')).toHaveAttribute('data-tema', 'escuro')
  expect((await variaveis(j))['--logo-esquerda']).toBe('')
  await j.locator('[data-tema-opcao="minecraft"]').click()
  await j.screenshot({ path: join(PRINTS, 'aparencia-secao-logo.png') })

  // Esconder: some da barra lateral, os itens da barra continuam e Sobre ainda mostra a logo.
  await j.getByRole('switch', { name: 'Mostrar logo na barra lateral' }).click()
  await expect(marca).toHaveCount(0)
  await expect(j.locator('[data-nav="Servidores"]')).toBeVisible()
  await j.locator('[data-nav="Instalações"]').click()
  await expect(j.locator('[data-nav="Instalações"]')).toHaveAttribute('aria-current', 'page')
  await j.locator('[data-nav="Servidores"]').click()
  await fotoDaBarra(j, 'escondida-cerejeira')
  await pagina(j, 'Registro de eventos', 'Ações do app')
  await j.locator('[data-grupo="Sobre"]').scrollIntoViewIfNeeded()
  // A seção Aparência (com as prévias) sai por cima por um instante; no fim, só a logo do Sobre.
  const doSobre = j.locator('main [data-logo]')
  await expect(doSobre).toHaveCount(1)
  await expect(doSobre).toBeVisible()
})

for (const bioma of BIOMAS) {
  test(`print da logo na barra lateral: ${bioma}`, async ({ abrir }) => {
    mkdirSync(PRINTS, { recursive: true })
    const a = await abrir(bioma, preparar({ bioma }))
    const j = a.janela
    await criarServidorPelaTela(j, 'Servidor Logo', MC)
    expect((await variaveis(j))['--logo-esquerda']).toBe('') // cores oficiais
    await fotoDaBarra(j, `bioma-${bioma}`)
  })
}

test('print da logo na barra lateral sobre uma imagem de fundo', async ({ abrir }) => {
  mkdirSync(PRINTS, { recursive: true })
  const imagem = join(RAIZ, 'docs', 'assets', 'en-jogar.png')
  const nome = `${createHash('sha256').update(readFileSync(imagem)).digest('hex')}.png`
  const a = await abrir('imagem', (p) => {
    preparar({
      bioma: 'dia',
      fundoApp: {
        tipo: 'imagem',
        imagem: nome,
        ajuste: {
          enquadrar: 'preencher',
          focoX: 0.5,
          focoY: 0.5,
          desfoque: 0,
          luz: 0,
          particulas: null
        }
      }
    })(p)
    const fundos = join(p, 'appData', 'HubSquare', 'fundos')
    mkdirSync(fundos, { recursive: true })
    copyFileSync(imagem, join(fundos, nome))
  })
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Imagem', MC)
  expect((await variaveis(j))['--logo-esquerda']).toBe('') // cores oficiais
  await fotoDaBarra(j, 'imagem-de-fundo')
})
