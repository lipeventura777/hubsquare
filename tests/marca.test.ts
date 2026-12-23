import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import {
  CORES_DA_LOGO,
  MIN_CONTRASTE_LOGO,
  contrasteEntre,
  retangulosDaGrade,
  retangulosNoTamanho,
  svgDaLogo,
  versaoDaLogo,
  type VersaoDaLogo
} from '../src/shared/marcaRegras'

// Logo dos dois quadrados (Passo 74b): o desenho é o da referência, os SVGs de build/logo/ saem da
// regra, cada borda de fora tem 3:1 sobre a barra lateral de cada tema em todos os tamanhos, o
// .ico segue a regra e nada do app aponta para a logo antiga (o cubo).

const RAIZ = join(import.meta.dirname, '..')
const ler = (...p: string[]): Buffer => readFileSync(join(RAIZ, ...p))
const TAMANHOS = [16, 20, 24, 32, 40, 48, 64, 128, 256]

test('o desenho é o da referência (logo-dois-quadrados.svg, grade de 16)', () => {
  // A referência: <rect 0 0 11 11 #1f8a94><rect 5 5 11 11 #e2a93b><rect 5 5 6 6 #0f3138>.
  const ref = [
    { x: 0, y: 0, largura: 11, altura: 11, cor: '#1f8a94' },
    { x: 5, y: 5, largura: 11, altura: 11, cor: '#e2a93b' },
    { x: 5, y: 5, largura: 6, altura: 6, cor: '#0f3138' }
  ]
  assert.deepEqual(
    retangulosDaGrade('escura').map((r) => ({ ...r, cor: CORES_DA_LOGO[r.cor] })),
    ref
  )
})

test('os dois SVGs de build/logo/ são os da regra, e as cores deles são exatamente as da marca', () => {
  const escura = ler('build', 'logo', 'hubsquare-logo.svg').toString()
  const clara = ler('build', 'logo', 'hubsquare-logo-claro.svg').toString()
  assert.equal(escura, svgDaLogo('escura', 16))
  assert.equal(clara, svgDaLogo('clara', 16))
  const nosSvgs = new Set(
    [...(escura + clara).matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toLowerCase())
  )
  assert.deepEqual(nosSvgs, new Set(Object.values(CORES_DA_LOGO)))
})

// A barra lateral de cada tema, do tokens.css. A do Minecraft é translúcida (0,94) sobre a cena:
// vale a pior entre ela sobre o preto e sobre o branco.
function barras(): Record<string, string[]> {
  const css = readFileSync(join(RAIZ, 'src', 'renderer', 'src', 'assets', 'tokens.css'), 'utf8')
  const bloco = (tema: string): string => css.split(`[data-tema='${tema}']`)[1].split('}')[0]
  const hex = (tema: string): string => /--barra:\s*(#[0-9a-f]{6})/i.exec(bloco(tema))![1]
  const [r, g, b, a] = /--barra:\s*rgba\(([^)]+)\)/
    .exec(bloco('minecraft'))![1]
    .split(',')
    .map(Number)
  const sobre = (f: number): string =>
    '#' +
    [r, g, b]
      .map((c) =>
        Math.round(c * a + f * (1 - a))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  return { claro: [hex('claro')], escuro: [hex('escuro')], minecraft: [sobre(0), sobre(255)] }
}

// Desenha a logo pixel a pixel no tamanho e devolve as cores dos pixels que encostam no fundo.
function corDaBorda(versao: VersaoDaLogo, tamanho: number): Set<string> {
  const grade: (string | null)[][] = Array.from({ length: tamanho }, () =>
    Array<string | null>(tamanho).fill(null)
  )
  for (const r of retangulosNoTamanho(versao, tamanho))
    for (let y = r.y; y < r.y + r.altura; y++)
      for (let x = r.x; x < r.x + r.largura; x++) grade[y][x] = CORES_DA_LOGO[r.cor]
  const borda = new Set<string>()
  for (let y = 0; y < tamanho; y++)
    for (let x = 0; x < tamanho; x++) {
      const cor = grade[y][x]
      if (!cor) continue
      const vizinhos = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1]
      ]
      if (vizinhos.some(([vx, vy]) => !grade[vy]?.[vx])) borda.add(cor)
    }
  return borda
}

test('em todo tamanho, cada cor que encosta no fundo tem 3:1 sobre a barra de cada tema', () => {
  for (const [tema, fundos] of Object.entries(barras()))
    for (const fundo of fundos) {
      const versao = versaoDaLogo(fundo)
      for (const t of TAMANHOS)
        for (const cor of corDaBorda(versao, t))
          assert.ok(
            contrasteEntre(cor, fundo) >= MIN_CONTRASTE_LOGO,
            `${tema} ${t} px: ${cor} sobre ${fundo} = ${contrasteEntre(cor, fundo).toFixed(2)}`
          )
    }
})

test('no Claro vai a versão com contorno: o âmbar nunca encosta no fundo e o contorno tem 3:1', () => {
  const [claro] = barras().claro
  assert.ok(contrasteEntre(CORES_DA_LOGO.ambar, claro) < MIN_CONTRASTE_LOGO) // por isso o contorno
  assert.equal(versaoDaLogo(claro), 'clara')
  assert.ok(contrasteEntre(CORES_DA_LOGO.contorno, claro) >= MIN_CONTRASTE_LOGO)
  for (const t of TAMANHOS) {
    assert.ok(!corDaBorda('clara', t).has(CORES_DA_LOGO.ambar), `${t} px`)
    // O contorno nunca some: pelo menos 1 px de cada lado do âmbar.
    const [, contorno, ambar] = retangulosNoTamanho('clara', t)
    assert.ok(ambar.x - contorno.x >= 1 && ambar.y - contorno.y >= 1, `${t} px`)
    assert.ok(contorno.x + contorno.largura - (ambar.x + ambar.largura) >= 1, `${t} px`)
    assert.ok(contorno.y + contorno.altura - (ambar.y + ambar.altura) >= 1, `${t} px`)
  }
  // No Escuro e no Minecraft, a versão sem contorno.
  assert.equal(versaoDaLogo(barras().escuro[0]), 'escura')
  for (const f of barras().minecraft) assert.equal(versaoDaLogo(f), 'escura')
})

test('a regra de tamanho: toda borda cai num pixel inteiro, dentro do quadro', () => {
  for (const v of ['escura', 'clara'] as const)
    for (const t of TAMANHOS)
      for (const r of retangulosNoTamanho(v, t)) {
        for (const n of [r.x, r.y, r.largura, r.altura]) assert.ok(Number.isInteger(n))
        assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.largura <= t && r.y + r.altura <= t)
        assert.ok(r.largura > 0 && r.altura > 0, `${v} ${t} px`)
      }
})

test('build/icon.ico: 16 a 256 px, cada um o PNG gerado pela regra', () => {
  const ico = ler('build', 'icon.ico')
  const quantos = ico.readUInt16LE(4)
  const imagens = new Map<number, Buffer>()
  for (let i = 0; i < quantos; i++) {
    const e = 6 + 16 * i
    const tamanho = ico.readUInt8(e) || 256
    imagens.set(
      tamanho,
      ico.subarray(ico.readUInt32LE(e + 12), ico.readUInt32LE(e + 12) + ico.readUInt32LE(e + 8))
    )
  }
  assert.deepEqual(
    [...imagens.keys()].sort((a, b) => a - b),
    TAMANHOS
  )
  // Cada tamanho é o PNG gerado da versão certa (o mesmo de build/logo/png/).
  for (const [t, png] of imagens)
    assert.ok(png.equals(ler('build', 'logo', 'png', `hubsquare-${t}.png`)), `${t}`)
  // A cópia em resources/ (janela e bandeja) é o mesmo .ico.
  assert.ok(ico.equals(ler('resources', 'hubsquare.ico')))
})

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const p = join(pasta, n)
    return statSync(p).isDirectory() ? arquivos(p) : [p]
  })
}

test('nada aponta para a logo antiga', () => {
  for (const antigo of [
    join('build', 'icon.png'),
    join('resources', 'icon.png'),
    join('build', 'logo', 'hubsquare-logo-pequena.svg')
  ]) {
    assert.ok(!existsSync(join(RAIZ, antigo)), `${antigo} ainda existe`)
  }
  const onde = [
    ...arquivos(join(RAIZ, 'src')),
    ...arquivos(join(RAIZ, 'scripts')),
    ...arquivos(join(RAIZ, 'tests')),
    ...['electron-builder.yml', 'package.json', 'README.md', 'README.pt-BR.md'].map((n) =>
      join(RAIZ, n)
    )
  ].filter((p) => /\.(tsx?|mjs|ya?ml|json|md|html|nsh)$/.test(p) && !p.endsWith('marca.test.ts'))
  const achados = onde.filter((p) =>
    // server-icon.png e world/icon.png são do jogo (servidor e mundo), não a logo do app.
    /(?<![-\w])icon\.png|hubsquare-logo-pequena/.test(
      readFileSync(p, 'utf8')
        .replaceAll('server-icon.png', '')
        .replaceAll("'world', 'icon.png'", '')
    )
  )
  assert.deepEqual(
    achados.map((p) => relative(RAIZ, p)),
    []
  )
})
