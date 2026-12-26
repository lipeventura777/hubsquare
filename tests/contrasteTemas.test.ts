import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { contraste, hex, luminancia, misturar, type Rgb } from '../src/shared/contrasteRegras.ts'
import {
  ALVO_NAO_TEXTO,
  ALVO_TEXTO,
  CAMADAS,
  NAO_TEXTO,
  TEXTOS,
  type TemaEfetivo
} from '../src/shared/temaRegras.ts'

// Contraste dos três temas (Passo 53). Lê o tokens.css de verdade, monta cada superfície com as
// camadas de cima e falha abaixo de 4,5:1 para texto e 3:1 para ícones e bordas de campo.
// No Minecraft as superfícies são translúcidas: o fundo atrás pode ser qualquer coisa, então a
// conta usa branco, preto, cinza e a cor de base de cada bioma.

const CSS = readFileSync(
  join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'assets', 'tokens.css'),
  'utf8'
)

interface Cor {
  rgb: Rgb
  alfa: number
}

function cor(valor: string): Cor {
  const v = valor.trim()
  if (v === 'transparent') return { rgb: [0, 0, 0], alfa: 0 }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(v)
  if (rgba) {
    const [r, g, b, a = '1'] = rgba[1].split(',').map((p) => p.trim())
    return { rgb: [Number(r), Number(g), Number(b)], alfa: Number(a) }
  }
  assert.match(v, /^#[0-9a-f]{3,6}$/i, `cor que o teste entende: ${v}`)
  return { rgb: hex(v), alfa: 1 }
}

function tokens(tema: TemaEfetivo): Record<string, string> {
  const m = new RegExp(`\\[data-tema='${tema}'\\] \\{([\\s\\S]*?)\\n\\}`).exec(CSS)
  assert.ok(m, `tema ${tema} no tokens.css`)
  const v: Record<string, string> = {}
  for (const d of m[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)) v[d[1]] = d[2].trim()
  return v
}

const FUNDOS_MINECRAFT: Rgb[] = [
  [255, 255, 255],
  [0, 0, 0],
  [128, 128, 128],
  ...[...CSS.matchAll(/--fundo-base: (#[0-9a-f]{6});/gi)].map((m) => hex(m[1]))
]

// Cada superfície do tema, já misturada com as camadas de baixo (uma por fundo possível).
function superficies(t: Record<string, string>, tema: TemaEfetivo): Record<string, Rgb[]> {
  const base = cor(t['--fundo'])
  const fundos = base.alfa === 1 ? [base.rgb] : FUNDOS_MINECRAFT
  const r: Record<string, Rgb[]> = {}
  for (const [nome, camadas] of Object.entries(CAMADAS)) {
    // No Minecraft nada fica direto sobre o céu: o fundo sozinho não é superfície de texto.
    if (nome === 'fundo' && tema === 'minecraft') continue
    r[nome] = fundos.map((f) =>
      camadas.reduce<Rgb>((sob, c) => {
        const k = cor(t[c])
        return misturar(k.rgb, k.alfa, sob)
      }, f)
    )
  }
  return r
}

const pior = (a: Rgb, sobre: Rgb[]): number => Math.min(...sobre.map((s) => contraste(a, s)))
const solida = (t: Record<string, string>, nome: string): Rgb => {
  const c = cor(t[nome])
  assert.equal(c.alfa, 1, `${nome} precisa ser sólida para ir por cima de outra cor`)
  return c.rgb
}

const TEMAS: TemaEfetivo[] = ['escuro', 'claro', 'minecraft']
const resultado: Record<string, { texto: number; outros: number }> = {}

for (const tema of TEMAS) {
  test(`contraste do tema ${tema}`, () => {
    const t = tokens(tema)
    const sup = superficies(t, tema)
    const falhas: string[] = []
    const menor = { texto: Infinity, outros: Infinity }
    const conferir = (par: string, valor: number, alvo: number): void => {
      const tipo = alvo === ALVO_TEXTO ? 'texto' : 'outros'
      menor[tipo] = Math.min(menor[tipo], valor)
      if (valor < alvo) falhas.push(`${par}: ${valor.toFixed(2)} (mínimo ${alvo})`)
    }
    for (const [nome, sobre] of Object.entries(sup)) {
      for (const tx of TEXTOS)
        conferir(`${tx} sobre ${nome}`, pior(solida(t, tx), sobre), ALVO_TEXTO)
      for (const nt of NAO_TEXTO) {
        conferir(`${nt} sobre ${nome}`, pior(solida(t, nt), sobre), ALVO_NAO_TEXTO)
      }
    }
    // Texto do botão primário, parado e com o mouse em cima (--destaque-hover: 88% + 12% do texto).
    const destaque = solida(t, '--destaque')
    const noDestaque = solida(t, '--texto-no-destaque')
    const hover = misturar(destaque, 0.88, solida(t, '--texto'))
    conferir('--texto-no-destaque sobre --destaque', contraste(noDestaque, destaque), ALVO_TEXTO)
    conferir('--texto-no-destaque sobre o hover', contraste(noDestaque, hover), ALVO_TEXTO)
    // Interruptor: a alça (--texto-suave desligado, --texto-no-destaque ligado) contra o trilho.
    const trilho = sup.superficie.map((s) => {
      const k = cor(t['--interruptor-desligado'])
      return misturar(k.rgb, k.alfa, s)
    })
    conferir('alça sobre --interruptor-desligado', pior(solida(t, '--texto-suave'), trilho), 3)
    conferir('alça sobre --destaque', contraste(noDestaque, destaque), ALVO_NAO_TEXTO)
    // Etiqueta de filtro ativa: texto invertido (--superficie sobre --texto), nos três temas.
    {
      const k = cor(t['--superficie'])
      const chip = solida(t, '--texto')
      conferir(
        '--superficie sobre --texto',
        contraste(misturar(k.rgb, k.alfa, chip), chip),
        ALVO_TEXTO
      )
    }
    // Passo 74 (Bancada 95): item aberto e barra de título (--sel-texto sobre --sel), o botão
    // âmbar (--sobre-prim sobre --prim) e o texto dentro do poço (campos e listas afundados).
    conferir(
      '--sel-texto sobre --sel',
      contraste(solida(t, '--sel-texto'), solida(t, '--sel')),
      ALVO_TEXTO
    )
    conferir(
      '--sobre-prim sobre --prim',
      contraste(solida(t, '--sobre-prim'), solida(t, '--prim')),
      ALVO_TEXTO
    )
    {
      const k = cor(t['--poco'])
      const pocos = sup.superficie.map((s) => misturar(k.rgb, k.alfa, s))
      for (const tx of ['--texto', '--texto-suave', '--play', '--sucesso', '--perigo'])
        conferir(`${tx} sobre --poco`, pior(solida(t, tx), pocos), ALVO_TEXTO)
      conferir(
        '--borda-campo sobre --poco',
        pior(solida(t, '--borda-campo'), pocos),
        ALVO_NAO_TEXTO
      )
      // Interruptor ligado (Passo 74): a alça no tom do poço sobre o trilho em --play.
      conferir('alça (--poco) sobre --play', pior(solida(t, '--play'), pocos), ALVO_NAO_TEXTO)
    }
    // Console e editores (sempre escuros): o texto branco e o INFO.
    const consoles = sup.superficie.map((s) => {
      const k = cor(t['--console'])
      return misturar(k.rgb, k.alfa, s)
    })
    for (const tx of ['#ffffff', '#b4bcc8']) {
      conferir(`${tx} sobre --console`, pior(hex(tx), consoles), ALVO_TEXTO)
    }
    resultado[tema] = menor
    assert.deepEqual(falhas, [], `pares abaixo do mínimo no tema ${tema}`)
  })
}

// As 13 imagens de fundo (Passos 74 a 78) têm qualquer cor. A mistura de cada camada cresce com a
// cor de trás, canal a canal: todo pixel fica entre o preto e o branco já conferidos acima. Só falta
// garantir que o texto não cai no meio do caminho, onde o contraste some sem as pontas falharem.
test('Minecraft: o contraste vale para qualquer pixel das imagens de fundo', () => {
  const t = tokens('minecraft')
  const falhas: string[] = []
  for (const [nome, sobre] of Object.entries(superficies(t, 'minecraft'))) {
    const claro = Math.max(...sobre.map(luminancia))
    const escuro = Math.min(...sobre.map(luminancia))
    for (const c of [...TEXTOS, ...NAO_TEXTO]) {
      const l = luminancia(solida(t, c))
      if (l <= claro && l >= escuro) falhas.push(`${c} sobre ${nome}`)
    }
  }
  assert.deepEqual(falhas, [])
})

test('resumo do contraste (menor par de cada tema)', () => {
  for (const tema of TEMAS) {
    const r = resultado[tema]
    assert.ok(r.texto >= ALVO_TEXTO && r.outros >= ALVO_NAO_TEXTO, tema)
    console.log(
      `contraste ${tema}: menor texto ${r.texto.toFixed(2)}:1, menor ícone ou borda ${r.outros.toFixed(2)}:1`
    )
  }
})
