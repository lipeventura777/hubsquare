import { criarServidorPelaTela, expect, ligarServidorFalso, test, type AppDeTeste } from './apoio'
import { MC } from './simulado'

// Passo 40: o menu da bandeja. O teste não clica no ícone (o Windows não deixa), então chama o
// mesmo menu pelo processo principal: lista os itens do menu de verdade e clica em cada um pelo
// texto (src/main/bandeja.ts expõe isso só quando HUBSQUARE_DADOS vale, ou seja, nunca no app
// instalado). As regras do que cada item mostra têm teste unitário (bandejaRegras.test.ts).

interface ItemMenu {
  rotulo: string
  habilitado: boolean
  tipo: string
}
type Bandeja = {
  dica: () => string
  itens: () => ItemMenu[]
  clicar: (rotulo: string) => boolean
}

const itens = (a: AppDeTeste): Promise<ItemMenu[]> =>
  a.app.evaluate(() =>
    (globalThis as unknown as { __bandejaTeste: Bandeja }).__bandejaTeste.itens()
  )
const dica = (a: AppDeTeste): Promise<string> =>
  a.app.evaluate(() => (globalThis as unknown as { __bandejaTeste: Bandeja }).__bandejaTeste.dica())
const clicar = (a: AppDeTeste, rotulo: string): Promise<boolean> =>
  a.app.evaluate(
    (_, r) => (globalThis as unknown as { __bandejaTeste: Bandeja }).__bandejaTeste.clicar(r),
    rotulo
  )
const rotulos = async (a: AppDeTeste): Promise<string[]> =>
  (await itens(a)).filter((i) => i.tipo !== 'separator').map((i) => i.rotulo)
const janelaVisivel = (a: AppDeTeste): Promise<boolean> =>
  a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())

test('bandeja: abrir, ligar e desligar o servidor, relatar problema e sair', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Bandeja', MC)
  const servidor = await ligarServidorFalso(a)

  // O menu de agora: abrir, ligar o servidor (desligado), separador, relatar e sair.
  expect(await rotulos(a)).toEqual(['Abrir', 'Ligar servidor', 'Relatar problema...', 'Sair'])
  expect(await dica(a)).toBe('HubSquare - servidor desligado')

  // Abrir: com a janela escondida (como depois de fechar para a bandeja), ela volta.
  await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
  expect(await janelaVisivel(a)).toBe(false)
  expect(await clicar(a, 'Abrir')).toBe(true)
  await expect.poll(() => janelaVisivel(a)).toBe(true)

  // Ligar servidor: o app liga pelo mesmo caminho do botão; o menu passa a oferecer desligar.
  expect(await clicar(a, 'Ligar servidor')).toBe(true)
  await expect
    .poll(async () => (await rotulos(a))[1], { timeout: 60_000 })
    .toBe('Desligar servidor')
  expect(await dica(a)).toBe('HubSquare - servidor ligado')
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible()

  // Desligar servidor: manda "stop" e volta a oferecer ligar.
  expect(await clicar(a, 'Desligar servidor')).toBe(true)
  await expect.poll(async () => (await rotulos(a))[1], { timeout: 60_000 }).toBe('Ligar servidor')
  expect(await servidor.comandos()).toContain('stop')

  // Relatar problema: abre a janela (escondida de novo) com o diálogo.
  await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
  expect(await clicar(a, 'Relatar problema...')).toBe(true)
  await expect.poll(() => janelaVisivel(a)).toBe(true)
  await expect(
    j.getByRole('dialog').getByRole('heading', { name: 'Relatar problema' })
  ).toBeVisible()
  await j.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()

  // Sair: o app fecha de verdade (servidor desligado, nada a esperar).
  const saiu = a.app.waitForEvent('close')
  expect(await clicar(a, 'Sair')).toBe(true)
  await saiu
})
