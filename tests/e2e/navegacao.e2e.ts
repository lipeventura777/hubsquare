import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Page } from '@playwright/test'
import {
  type AppDeTeste,
  criarServidorPelaTela,
  expect,
  instalacaoSalva,
  irParaRota,
  test
} from './apoio'
import { MC } from './simulado'

// Passo 54: a barra lateral com grupos (Início; ServSquare; PlaySquare; Explorar; Configurações)
// nos três tamanhos de janela da ESPEC-UI. Abre e recolhe, a escolha fica depois de reabrir, recolhe
// sozinha abaixo de 1180 px, cada item leva à página certa, os endereços antigos e o --jogar=<id>
// caem no lugar novo e o teclado alcança tudo.

const ID = 'c'.repeat(32)
const ITENS = ['Início', 'Servidores', 'Instalações', 'Explorar', 'Visual', 'Configurações']
const barra = (j: Page): ReturnType<Page['locator']> => j.getByTestId('barra-lateral')
const item = (j: Page, nome: string): ReturnType<Page['locator']> =>
  j.locator(`[data-nav="${nome}"]`)
const titulo = (j: Page): ReturnType<Page['locator']> =>
  // Passo 74: Início, Instalações e Configurações ficam numa janela, com o nome na barra de título.
  j
    .locator('[data-testid="cabecalho-pagina"], [data-testid="janela"]')
    .getByRole('heading', { level: 1 })

async function tamanho(a: AppDeTeste, w: number, h: number): Promise<void> {
  await a.app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const j = BrowserWindow.getAllWindows()[0]
      j.unmaximize()
      j.setContentSize(w, h)
    },
    [w, h]
  )
  await expect.poll(() => a.janela.evaluate(() => innerWidth)).toBe(w)
}

// Servidor criado pelo assistente e uma instalação salva: todos os itens têm o que mostrar.
async function abrirCompleto(
  abrir: (n?: string, p?: (pasta: string) => void) => Promise<AppDeTeste>
): Promise<AppDeTeste> {
  const a = await abrir('app', (p) => {
    writeFileSync(
      join(p, 'appData', 'HubSquare', 'instalacoes.json'),
      JSON.stringify({ ignorados: [], instalacoes: [instalacaoSalva(p, ID, 'Minha instalação')] })
    )
  })
  await criarServidorPelaTela(a.janela, 'Servidor Mapa', MC)
  return a
}

test('barra lateral nos três tamanhos: recolhe sozinha, abre, recolhe e leva a cada página', async ({
  abrir
}) => {
  test.setTimeout(6 * 60_000)
  const a = await abrirCompleto(abrir)
  const j = a.janela

  for (const [w, h] of [
    [1024, 640],
    [1366, 768],
    [1920, 1080]
  ] as const) {
    await tamanho(a, w, h)
    // Sem escolha salva, abaixo de 1180 px a barra fica recolhida.
    const recolhida = w < 1180
    if (recolhida) await expect(barra(j)).toHaveAttribute('data-recolhida', 'true')
    else await expect(barra(j)).not.toHaveAttribute('data-recolhida')

    // Recolhida: só os ícones, no centro, com alvo de pelo menos 40 px e o nome para o leitor.
    if (recolhida) {
      const caixas = await barra(j)
        .locator('[data-nav]')
        .evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect()
            const svg = e.querySelector('svg')!.getBoundingClientRect()
            return {
              w: r.width,
              h: r.height,
              centro: Math.abs(svg.left + svg.width / 2 - (r.left + r.width / 2)),
              texto: e.querySelector('span.truncate')?.textContent ?? '',
              rotulo: e.getAttribute('aria-label')
            }
          })
        )
      for (const c of caixas) {
        expect(c.w).toBeGreaterThanOrEqual(40)
        expect(c.h).toBeGreaterThanOrEqual(40)
        expect(c.centro).toBeLessThan(1.5)
        expect(c.texto).toBe('')
        expect(c.rotulo).toBeTruthy()
      }
    }

    // Cada item leva à página dele (aria-current e o título da página).
    for (const nome of ITENS) {
      await item(j, nome).click()
      await expect(item(j, nome)).toHaveAttribute('aria-current', 'page')
      await expect(j.locator('[aria-current="page"][data-nav]')).toHaveCount(1)
      await expect(titulo(j)).toHaveText(nome)
      // Sem faixa estreita: a coluna da página ocupa o painel menos as margens, até o máximo.
      const uso = await j.evaluate(() => {
        const main = document.querySelector('main')!.getBoundingClientRect().width
        const col = document.querySelector('main .coluna-pagina')?.getBoundingClientRect().width
        return { main, col: col ?? main }
      })
      expect(uso.col / uso.main).toBeGreaterThan(w >= 1920 ? 0.75 : 0.85)
    }

    // O servidor (Servidores › linha do servidor) abre a página do servidor, com a barra no grupo.
    await item(j, 'Servidores').click()
    await j.locator('[data-testid="abrir-servidor"][data-ativo]').click()
    await expect(titulo(j)).toHaveText('Servidor Mapa')
    await expect(item(j, 'Servidores')).toHaveAttribute('aria-current', 'page')

    // Abre e recolhe pelo botão (e volta como estava).
    await j.getByTestId('recolher-barra').click()
    if (recolhida) await expect(barra(j)).not.toHaveAttribute('data-recolhida')
    else await expect(barra(j)).toHaveAttribute('data-recolhida', 'true')
    await j.getByTestId('recolher-barra').click()
    if (recolhida) await expect(barra(j)).toHaveAttribute('data-recolhida', 'true')
    else await expect(barra(j)).not.toHaveAttribute('data-recolhida')
    // A escolha da pessoa vale nas próximas janelas: limpa para o próximo tamanho decidir sozinho.
    await j.evaluate(() => localStorage.removeItem('servsquare:barraRecolhida'))
    await j.reload()
    await expect(barra(j)).toBeVisible()
  }
})

test('barra lateral: a escolha fica salva, vale na janela pequena e Ctrl+B alterna', async ({
  abrir
}) => {
  const a = await abrirCompleto(abrir)
  const j = a.janela
  await tamanho(a, 1366, 768)
  await expect(barra(j)).not.toHaveAttribute('data-recolhida')

  // Ctrl+B recolhe e abre, menos quando a pessoa digita num campo.
  await j.keyboard.press('Control+b')
  await expect(barra(j)).toHaveAttribute('data-recolhida', 'true')
  await j.keyboard.press('Control+b')
  await expect(barra(j)).not.toHaveAttribute('data-recolhida')
  await item(j, 'Explorar').click()
  const campo = j
    .locator('main')
    .getByRole('searchbox')
    .or(j.locator('main').getByRole('textbox'))
    .first()
  await campo.click()
  await expect(campo).toBeFocused()
  await j.keyboard.press('Control+b')
  await expect(barra(j)).not.toHaveAttribute('data-recolhida')
  await item(j, 'Configurações').click()

  // Recolher pelo botão e reabrir o app com os mesmos dados: continua recolhida.
  await j.getByTestId('recolher-barra').click()
  await expect(barra(j)).toHaveAttribute('data-recolhida', 'true')
  await expect
    .poll(() => j.evaluate(() => localStorage.getItem('servsquare:barraRecolhida')))
    .toBe('1')
  await a.app.close()
  const b = await abrir('reaberto', (p) =>
    cpSync(join(a.pasta, 'appData'), join(p, 'appData'), { recursive: true })
  )
  await tamanho(b, 1366, 768)
  await expect(barra(b.janela)).toHaveAttribute('data-recolhida', 'true')

  // Aberta por escolha, fica aberta mesmo na janela pequena.
  await b.janela.getByTestId('recolher-barra').click()
  await tamanho(b, 1024, 640)
  await expect(barra(b.janela)).not.toHaveAttribute('data-recolhida')
  await expect(b.janela.getByTestId('recolher-barra')).toHaveAttribute('aria-expanded', 'true')
})

test('endereços antigos e --jogar=<id> caem na página nova certa', async ({ abrir }) => {
  test.setTimeout(4 * 60_000)
  const a = await abrirCompleto(abrir)
  const j = a.janela
  const pedir = (pagina: string, aba?: string): Promise<void> =>
    j.evaluate(
      ([pagina, aba]) =>
        void window.dispatchEvent(new CustomEvent('servsquare:abrir', { detail: { pagina, aba } })),
      [pagina, aba] as const
    )
  const irPara = (area: 'serv' | 'play', pagina: string): Promise<void> =>
    j.evaluate(
      ([area, pagina]) =>
        void window.dispatchEvent(new CustomEvent('hubsquare:area', { detail: { area, pagina } })),
      [area, pagina] as const
    )
  // A página que sai ainda anima por um instante: confere a aba pelo nome, não pela contagem.
  const abaAtiva = (nome: string): ReturnType<Page['locator']> =>
    j.locator(`[data-testid="cabecalho-pagina"] [data-aba="${nome}"][aria-selected="true"]`)

  // Telas antigas do ServSquare (o card de atualizações, a bandeja, links internos).
  await pedir('Software')
  await expect(item(j, 'Servidores')).toHaveAttribute('aria-current', 'page')
  await expect(abaAtiva('Configurações')).toBeVisible()
  await expect(j.locator('[data-secao="Versão e loader"][aria-selected="true"]')).toBeVisible()

  // Passo 55: as abas antigas de Mods (Instalados, Atualizações) abrem o Conteúdo, sem divisões.
  for (const aba of ['Instalados', 'Atualizações']) {
    await pedir('Mods', aba)
    await expect(abaAtiva('Conteúdo')).toBeVisible()
    await expect(j.locator('[data-secao]')).toHaveCount(0)
    await expect(j.getByRole('group', { name: 'O que está instalado' })).toBeVisible()
  }

  await pedir('Cópias de segurança')
  await expect(abaAtiva('Mundos e backups')).toBeVisible()
  await expect(j.locator('[data-secao="Cópias de segurança"][aria-selected="true"]')).toBeVisible()

  await pedir('Jogadores')
  await expect(abaAtiva('Jogadores')).toBeVisible()

  await pedir('Aparência')
  await expect(item(j, 'Configurações')).toHaveAttribute('aria-current', 'page')
  await expect(j.locator('[data-secao="Aparência"][aria-selected="true"]')).toBeVisible()

  // Atalhos entre as áreas ("Testar no meu jogo", "Gerenciar no ServSquare").
  await irPara('play', 'Instalações')
  await expect(item(j, 'Instalações')).toHaveAttribute('aria-current', 'page')
  await irPara('play', 'Explorar')
  await expect(item(j, 'Explorar')).toHaveAttribute('aria-current', 'page')
  // Passo 55: sem instalação escolhida (aqui há mais de uma), o Explorar pede o destino.
  await expect(j.getByTestId('cartao-destino')).toContainText('Escolha onde instalar')
  await irPara('serv', 'Painel')
  await expect(titulo(j)).toHaveText('Servidor Mapa')

  // Nome que não existe mais: Início, sem tela em branco.
  await pedir('TelaQueNaoExiste')
  await expect(item(j, 'Início')).toHaveAttribute('aria-current', 'page')

  // Recarregar volta à mesma página.
  await item(j, 'Instalações').click()
  await j.reload()
  await expect(item(j, 'Instalações')).toHaveAttribute('aria-current', 'page')

  // --jogar=<id>: o app aberto pelo atalho cai na Visão geral da instalação (Passo 74).
  await a.app.close()
  const b = await abrir(
    'atalho',
    (p) => cpSync(join(a.pasta, 'appData'), join(p, 'appData'), { recursive: true }),
    [`--jogar=${ID}`]
  )
  await expect(item(b.janela, 'Instalações')).toHaveAttribute('aria-current', 'page')
  await expect(b.janela.getByRole('heading', { name: 'Minha instalação' }).first()).toBeVisible()
})

test('teclado: Tab passa por todos os itens da barra em ordem e Esc fecha o diálogo', async ({
  abrir
}) => {
  const a = await abrirCompleto(abrir)
  const j = a.janela
  await tamanho(a, 1366, 768)
  await item(j, 'Início').click()
  await j.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  for (const recolher of [false, true]) {
    if (recolher) await j.getByTestId('recolher-barra').click()
    // Clicar na marca (sem foco) põe o ponto de partida do Tab no topo da barra.
    await j.locator('[data-marca-barra]').click()
    const vistos: string[] = []
    for (let i = 0; i < 40 && vistos.length < ITENS.length + 2; i++) {
      await j.keyboard.press('Tab')
      const foco = await j.evaluate(() => {
        const e = document.activeElement as HTMLElement | null
        if (!e?.closest('[data-testid="barra-lateral"]')) return null
        const visivel = getComputedStyle(e).outlineStyle !== 'none'
        const dica = e.querySelector('.dica-barra')
        return {
          nome: e.dataset.nav ?? e.dataset.testid ?? '',
          visivel,
          dica: dica ? getComputedStyle(dica).opacity : null
        }
      })
      if (!foco) continue
      if (!vistos.includes(foco.nome)) vistos.push(foco.nome)
      // Foco visível; recolhida, a dica com o nome aparece no foco pelo teclado.
      expect(foco.visivel, `foco sem contorno em ${foco.nome}`).toBe(true)
      if (recolher && foco.dica !== null)
        await expect
          .poll(() =>
            j.evaluate(() => {
              const d = document.activeElement?.querySelector('.dica-barra')
              return d ? getComputedStyle(d).opacity : null
            })
          )
          .toBe('1')
    }
    expect(vistos).toEqual([...ITENS, 'barra-conta', 'recolher-barra'])
  }

  // Esc fecha o diálogo aberto e o foco volta para a página.
  await item(j, 'Instalações').click()
  await j.getByRole('button', { name: '+ Nova instalação', exact: true }).click()
  await expect(j.getByRole('dialog')).toBeVisible()
  await j.keyboard.press('Escape')
  await expect(j.getByRole('dialog')).toHaveCount(0)
  await expect(item(j, 'Instalações')).toHaveAttribute('aria-current', 'page')
})

// Passo 59: trocar de aba ou divisão monta a página de novo. Pelo teclado, o foco vai junto.
test('teclado: setas nas abas e divisões deixam o foco na que ficou escolhida', async ({
  abrir
}) => {
  const a = await abrirCompleto(abrir)
  const j = a.janela
  const seta = async (de: string, para: string): Promise<void> => {
    await j.locator(de).focus()
    await j.keyboard.press('ArrowRight')
    await expect(j.locator(para)).toHaveAttribute('aria-selected', 'true')
    await expect(j.locator(para)).toBeFocused()
  }

  // Passo 75: em Ao vivo a TV ocupa o lugar dos chips; as divisões com chips são as outras.
  await irParaRota(j, { pagina: 'Servidor', aba: 'Console', secao: 'Comandos' })
  await seta('[data-secao="Comandos"]', '[data-secao="Logs"]')
  await seta('[data-aba="Console"]', '[data-aba="Jogadores"]')
  await irParaRota(j, { pagina: 'Servidor', aba: 'Configurações', secao: 'Conexão' })
  await seta('[data-secao="playit.gg"]', '[data-secao="Radmin VPN"]')
  await irParaRota(j, { pagina: 'Instalação', aba: 'Visão geral' })
  await seta('[data-aba="Visão geral"]', '[data-aba="Conteúdo"]')
})
