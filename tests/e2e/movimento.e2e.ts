import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import { area, criarServidorPelaTela, expect, pagina, test } from './apoio'
import { MC, type Simulado } from './simulado'

// Fase P8 e Passo 59: movimento limpo. A tela nova monta na hora do clique no lugar da antiga e
// só clareia (até 150 ms), navegar rápido não deixa telas sobrando, o esqueleto do Explorar
// aparece na hora no formato dos cards, e com "Reduzir animações" a troca não tem transição e nada
// se mexe por transform. Prints em .teste/prints-p8/.

const PRINTS = join(__dirname, '..', '..', '.teste', 'prints-p8')

// Busca do Modrinth que demora: dá tempo de ver o esqueleto.
function buscaLenta(s: Simulado): void {
  const g = JSON.parse(readFileSync(join(__dirname, 'gravadas', 'modrinth-busca.json'), 'utf8'))
  s.responder('api.modrinth.com/v2/search', () => ({
    json: { hits: g.hits, offset: 0, limit: 24, total_hits: g.hits.length },
    atraso: 1500
  }))
}

// As telas montadas e a animação de entrada da que está no ar.
const telas = (j: Page): Promise<{ total: number; animacao: string; ms: number }> =>
  j.evaluate(() => {
    const filhos = [...document.querySelectorAll('main.vidro-painel > div')]
    const estilo = getComputedStyle(filhos[0])
    return {
      total: filhos.length,
      animacao: estilo.animationName,
      ms: parseFloat(estilo.animationDuration) * 1000
    }
  })

test('movimento: tela nova na hora, navegação rápida, esqueleto do Explorar e modal', async ({
  abrir,
  simulado
}) => {
  mkdirSync(PRINTS, { recursive: true })
  buscaLenta(simulado!)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Movimento', MC)

  // Logo depois do clique só a tela nova está montada, entrando com um fade de até 150 ms.
  await pagina(j, 'Opções')
  await expect(j.getByTestId('opcoes-do-servidor')).toBeVisible()
  await pagina(j, 'Jogadores')
  const logo = await telas(j)
  expect(logo.total).toBe(1)
  expect(logo.animacao).toBe('aparecer')
  expect(logo.ms).toBeLessThanOrEqual(150)

  // Cinco telas bem rápido: no fim sobra só a última.
  for (const p of ['Console', 'Mundos', 'Cópias de segurança', 'Jogadores', 'Mods']) {
    await pagina(j, p)
  }
  expect((await telas(j)).total).toBe(1)

  // Explorar carregando: esqueleto no formato dos cards, na hora.
  await pagina(j, 'Mods', 'Explorar')
  const esqueleto = j.locator('[data-esqueleto]').first()
  await expect(esqueleto).toBeVisible()
  expect(await esqueleto.evaluate((e) => getComputedStyle(e).animationName)).toBe('none')
  await j.waitForTimeout(400)
  await j.screenshot({ path: join(PRINTS, 'explorar-carregando.png') })
  await expect(esqueleto).toHaveCount(0, { timeout: 5000 })
  await j.screenshot({ path: join(PRINTS, 'explorar-carregado.png') })

  // Troca de grupo na barra (Passo 54: troca de página comum): no meio (60 ms) e no fim.
  await area(j, 'PlaySquare')
  await j.waitForTimeout(60)
  await j.screenshot({ path: join(PRINTS, 'troca-area-meio.png') })
  await j.waitForTimeout(400)
  await j.screenshot({ path: join(PRINTS, 'troca-area-fim.png') })
  await area(j, 'ServSquare')

  // Modal: no meio da entrada (80 ms) e aberto.
  await pagina(j, 'Registro de eventos', 'Ações do app')
  await j.getByRole('button', { name: 'Gerar relatório de erro' }).click()
  await j.waitForTimeout(80)
  await j.screenshot({ path: join(PRINTS, 'modal-entrando.png') })
  await expect(j.getByRole('dialog')).toBeVisible()
  await j.waitForTimeout(400)
  await j.screenshot({ path: join(PRINTS, 'modal-aberto.png') })
})

test('Reduzir animações: troca de tela sem transição e nada anima transform', async ({ abrir }) => {
  const a = await abrir('reduzido', (p) => {
    const dados = join(p, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(
      join(dados, 'aparencia.json'),
      JSON.stringify({ bioma: 'dia', reduzirAnimacoes: true })
    )
  })
  const j = a.janela
  await expect(j.locator('html')).toHaveAttribute('data-reduzir-animacoes', /.*/)
  await criarServidorPelaTela(j, 'Servidor Parado', MC)

  // Logo depois de cada troca, nenhuma animação ou transição rodando mexe em transform.
  const comTransform = (): Promise<string[]> =>
    j.evaluate(() =>
      document.getAnimations().flatMap((an) => {
        if ('transitionProperty' in an) {
          const p = (an as CSSTransition).transitionProperty
          return /transform|translate|scale|rotate/.test(p) ? [`transição de ${p}`] : []
        }
        const quadros = (an.effect as KeyframeEffect | null)?.getKeyframes() ?? []
        return quadros.some((q) => 'transform' in q || 'translate' in q || 'scale' in q)
          ? [`animação ${(an as CSSAnimation).animationName}`]
          : []
      })
    )
  const vistos: string[] = []
  for (const p of ['Opções', 'Jogadores', 'Mundos', 'Mods']) {
    await pagina(j, p)
    vistos.push(...(await comTransform()))
    expect((await telas(j)).animacao).toBe('none')
  }
  await area(j, 'PlaySquare')
  vistos.push(...(await comTransform()))
  await area(j, 'ServSquare')
  vistos.push(...(await comTransform()))
  await pagina(j, 'Registro de eventos', 'Ações do app')
  await j.getByRole('button', { name: 'Gerar relatório de erro' }).click()
  vistos.push(...(await comTransform()))
  expect(vistos).toEqual([])
})
