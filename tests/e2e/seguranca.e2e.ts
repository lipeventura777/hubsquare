import { area, criarServidorPelaTela, expect, pagina, pularTour, test } from './apoio'
import { MC } from './simulado'

// Passo 35: a janela só mostra a página do app, links de domínio desconhecido pedem confirmação
// e soltar um arquivo fora das áreas de soltar não faz nada. Nada abre de verdade: as aberturas
// só ficam anotadas.

test('a janela não navega para fora do app', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  const inicial = j.url()
  expect(inicial).toMatch(/^file:\/\/.*index\.html/)

  await j.evaluate(() => {
    location.href = 'file:///C:/Windows/win.ini'
  })
  await j.evaluate(() => {
    location.href = 'http://localhost:9/outra-porta'
  })
  await j.evaluate(() => {
    window.open('file:///C:/Windows/win.ini')
  })
  await j.waitForTimeout(1500)

  expect(j.url()).toBe(inicial)
  // A tela e o preload continuam vivos.
  expect(await j.evaluate(() => typeof window.api.aoRelatar)).toBe('function')
  expect(
    await j.evaluate(() => document.getElementById('root')!.childElementCount)
  ).toBeGreaterThan(0)
  expect(await a.aberturas()).toEqual([])
})

test('link de domínio desconhecido pede confirmação; conhecido abre direto', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await pularTour(j) // o balão do tour também é um diálogo
  const clicarLink = async (url: string): Promise<void> => {
    await j.evaluate((href) => {
      document.getElementById('link-teste')?.remove()
      const l = document.createElement('a')
      Object.assign(l, { id: 'link-teste', href, target: '_blank', textContent: 'link de teste' })
      l.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;background:#fff;color:#000'
      document.body.append(l)
    }, url)
    await j.locator('#link-teste').click()
  }
  const dialogo = j.getByRole('dialog')
  const abertos = async (): Promise<string[]> =>
    (await a.aberturas()).filter((x) => x.startsWith('openExternal '))

  // Desconhecido: confirmação com o domínio; Cancelar não abre nada.
  await clicarLink('https://exemplo-desconhecido.test/pagina?x=1')
  await expect(dialogo.getByRole('heading', { name: 'Abrir link no navegador?' })).toBeVisible()
  await expect(dialogo.getByText('exemplo-desconhecido.test')).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialogo).toBeHidden()
  await j.waitForTimeout(500)
  expect(await abertos()).toEqual([])

  // Desconhecido de novo: Abrir manda o endereço inteiro para o navegador.
  await clicarLink('https://exemplo-desconhecido.test/pagina?x=1')
  await dialogo.getByRole('button', { name: 'Abrir', exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect.poll(abertos).toEqual(['openExternal https://exemplo-desconhecido.test/pagina?x=1'])

  // Conhecido: abre direto, sem confirmação.
  await clicarLink('https://modrinth.com/mod/sodium')
  await expect.poll(abertos).toContain('openExternal https://modrinth.com/mod/sodium')
  await expect(dialogo).toBeHidden()

  // Só https: http e outros esquemas nunca abrem, nem pedem confirmação.
  const antes = (await abertos()).length
  await clicarLink('http://modrinth.com/')
  await clicarLink('file:///C:/Windows/win.ini')
  await j.waitForTimeout(500)
  await expect(dialogo).toBeHidden()
  expect((await abertos()).length).toBe(antes)
})

test('soltar um arquivo fora das áreas de soltar não faz nada, e as áreas seguem funcionando', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Solta', MC)
  const inicial = j.url()

  // Um ouvinte no #root roda depois dos das áreas (React) e antes do da janela: ele diz se a área
  // já tratou o evento. No fim, a janela sempre impede o padrão (abrir o arquivo).
  const soltar = (
    seletor: string
  ): Promise<{ areaTratou: boolean; dragover: boolean; drop: boolean }> =>
    j.evaluate((sel) => {
      const alvo = document.querySelector(sel) ?? document.body
      const raiz = document.getElementById('root')!
      const vistos: Record<string, boolean> = {}
      const ver = (e: Event): void => void (vistos[e.type] = e.defaultPrevented)
      raiz.addEventListener('dragover', ver)
      raiz.addEventListener('drop', ver)
      const dt = new DataTransfer()
      dt.items.add(new File(['<h1>oi</h1>'], 'pagina.html', { type: 'text/html' }))
      const opcoes = { dataTransfer: dt, bubbles: true, cancelable: true }
      const over = new DragEvent('dragover', opcoes)
      alvo.dispatchEvent(over)
      const solto = new DragEvent('drop', opcoes)
      alvo.dispatchEvent(solto)
      raiz.removeEventListener('dragover', ver)
      raiz.removeEventListener('drop', ver)
      return {
        areaTratou: !!vistos.dragover && !!vistos.drop,
        dragover: over.defaultPrevented,
        drop: solto.defaultPrevented
      }
    }, seletor)

  // Fora de qualquer área: ninguém tratou, e a janela impede (nada de abrir o arquivo nela).
  expect(await soltar('body')).toEqual({ areaTratou: false, dragover: true, drop: true })
  // O destaque do Jogar é uma área de soltar (imagem de fundo): continua tratando o evento.
  // (Até o Passo 57 era o banner do Painel, que saiu da Visão geral.)
  await area(j, 'PlaySquare')
  await pagina(j, 'Jogar')
  await expect(j.getByTestId('destaque-jogar')).toBeVisible()
  expect(await soltar('[data-testid="destaque-jogar"]')).toEqual({
    areaTratou: true,
    dragover: true,
    drop: true
  })
  expect(j.url()).toBe(inicial)
})
