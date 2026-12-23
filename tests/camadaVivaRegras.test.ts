import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import {
  alfaDaParticula,
  alfaNoMeio,
  CENAS_COM_IMAGEM,
  circuloDeConfusao,
  claridade,
  criarSimulacao,
  distanciaDoMapa,
  GIRAM,
  ligadoNaCena,
  projetar,
  temParticulas,
  TIPOS,
  valorDoMapa,
  visibilidade,
  type CameraCena,
  type TipoParticula
} from '../src/shared/camadaVivaRegras.ts'
import {
  limiteDaCena,
  PARTE_DO_MEIO_MAX,
  PARTICULAS_MAX_CENA,
  RARO_MIN_S,
  TRAVESSIA_MIN_S
} from '../src/shared/movimentoRegras.ts'
import { BIOMAS } from '../src/shared/tipos.ts'

// Passo 76: a camada viva das cenas renderizadas. As regras soltas e cada uma das treze cenas
// rodando alguns minutos de simulação (só conta, não desenha).

const PASTA = join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'fundo', 'cenas')
const camera = (cena: string): CameraCena =>
  JSON.parse(readFileSync(join(PASTA, `${cena}.json`), 'utf8')) as CameraCena

// Sem partículas de propósito: a imagem basta.
const PARADAS = ['ametista', 'noite']

// Câmera olhando para +y (como as cenas: blocos com z para cima), sem giro.
const RETA: CameraCena = {
  loc: [0, 0, 0],
  // colunas: eixo x, y e z da câmera no mundo (x para a direita, y para cima, -z para a frente)
  R: [
    [1, 0, 0],
    [0, 0, -1],
    [0, 1, 0]
  ],
  lente: 18,
  sensor: 36,
  foco: 20,
  fstop: 0.15,
  vento: [0, 0, 0],
  volumes: [],
  emissores: [],
  taxa: 0
}

test('projetar: o ponto bem na frente cai no meio, à direita vai para a direita, atrás some', () => {
  const meio = projetar(RETA, [0, 10, 0])!
  assert.ok(Math.abs(meio.u - 0.5) < 1e-9 && Math.abs(meio.v - 0.5) < 1e-9)
  assert.equal(meio.dist, 10)
  assert.ok(projetar(RETA, [2, 10, 0])!.u > 0.5)
  assert.ok(projetar(RETA, [0, 10, 2])!.v < 0.5) // mais alto no mundo, mais para cima na tela
  assert.equal(projetar(RETA, [0, -5, 0]), null)
  assert.equal(projetar(RETA, [500, 10, 0]), null) // muito fora do quadro
})

test('profundidade: o mapa guarda d = 0,5 × 2000^v; o céu (v perto de 1) fica no infinito', () => {
  assert.equal(distanciaDoMapa(0), 0.5)
  assert.ok(Math.abs(distanciaDoMapa(0.5) - 0.5 * Math.sqrt(2000)) < 1e-9)
  assert.equal(distanciaDoMapa(1), Infinity)
  // Atrás de algo mais perto: some. Na frente: aparece. Na borda: meio a meio.
  assert.equal(visibilidade(5, 20), 0)
  assert.equal(visibilidade(30, 20), 1)
  assert.ok(visibilidade(20, 20.2) > 0 && visibilidade(20, 20.2) < 1)
})

test('desfoque: zero no foco, cresce longe dele e nunca passa do teto', () => {
  assert.equal(circuloDeConfusao(RETA, 20, 960), 0)
  assert.ok(circuloDeConfusao(RETA, 3, 960) > circuloDeConfusao(RETA, 10, 960))
  assert.ok(circuloDeConfusao(RETA, 0.5, 960) <= 22)
  assert.equal(circuloDeConfusao({ ...RETA, fstop: 0 }, 3, 960), 0)
})

test('luz: no escuro escurece, no claro clareia, e o que brilha não depende da luz', () => {
  assert.ok(claridade(0, false) < claridade(1, false))
  assert.equal(claridade(0, true), 1)
  assert.equal(claridade(null, false), 1) // sem o mapa, a cor pura
})

test('modos: completa liga tudo, leve um terço sem desfoque, desligada e reduzir só a imagem', () => {
  assert.deepEqual(ligadoNaCena('completa', false), { anima: true, fracao: 1, desfoque: true })
  assert.deepEqual(ligadoNaCena('leve', false), { anima: true, fracao: 1 / 3, desfoque: false })
  assert.deepEqual(ligadoNaCena('desligada', false), { anima: false, fracao: 0, desfoque: false })
  assert.deepEqual(ligadoNaCena('completa', true), { anima: false, fracao: 0, desfoque: false })
  assert.equal(limiteDaCena(1 / 3), Math.floor(PARTICULAS_MAX_CENA / 3))
})

test('meio da tela: só uma parte das partículas aparece no terço do meio, com borda suave', () => {
  assert.equal(alfaNoMeio(0.1, 0.9), 1)
  assert.equal(alfaNoMeio(0.5, 0.9), 0)
  assert.equal(alfaNoMeio(0.5, PARTE_DO_MEIO_MAX / 2), 1)
  const borda = alfaNoMeio(1 / 3 - 0.01, 0.9) // a borda suave fica do lado de fora
  assert.ok(borda > 0 && borda < 1)
})

test('alfa: nasce e morre suave, a fumaça é fraca e a poeira muito desfocada some', () => {
  const p = { tipo: 'cinza' as const, idade: 2, vida: Infinity }
  assert.equal(alfaDaParticula(p, 1, 0), 1)
  assert.equal(alfaDaParticula({ ...p, idade: 0 }, 1, 0), 0)
  assert.equal(alfaDaParticula(p, 1, 20), 0)
  assert.ok(alfaDaParticula({ tipo: 'fumaca', idade: 1, vida: 7 }, 1, 0) < 0.35)
  assert.ok(alfaDaParticula({ tipo: 'petala', idade: 2, vida: 11 }, 1, 20) > 0)
})

test('as treze cenas estão no app e com o que a camada viva precisa', () => {
  // Todo bioma tem cena.
  assert.equal(CENAS_COM_IMAGEM.length, 13)
  assert.deepEqual([...CENAS_COM_IMAGEM].sort(), [...BIOMAS].sort())
  for (const cena of CENAS_COM_IMAGEM) {
    for (const fim of ['.jpg', '.json', '_prof.png', '_luz.png'])
      assert.ok(existsSync(join(PASTA, cena + fim)), `${cena}${fim}`)
    const c = camera(cena)
    assert.equal(c.R.length, 3)
    assert.equal(c.volumes.length > 0 || c.emissores.length > 0, !PARADAS.includes(cena), cena)
    assert.equal(temParticulas(c), !PARADAS.includes(cena), cena)
    for (const tipo of [...c.volumes.map((v) => v.tipo), ...c.emissores.map((e) => e[3])])
      assert.ok(tipo === 'respingo' || TIPOS[tipo], `${cena}: ${tipo}`)
    assert.match(String((c as { cor?: string }).cor), /^#[0-9a-f]{6}$/)
  }
})

// Cada cena por 3 minutos a 30 quadros: limites de quantidade, meio calmo, velocidade na tela e
// os respingos de lava só como evento raro.
for (const cena of CENAS_COM_IMAGEM) {
  for (const [modo, fracao] of [
    ['completa', 1],
    ['leve', 1 / 3]
  ] as const) {
    test(`cena ${cena} (${modo}): dentro dos limites de movimento`, () => {
      const cam = camera(cena)
      let s = 1
      const rnd = (): number => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
      const sim = criarSimulacao(cam, fracao, rnd)
      const limite = limiteDaCena(fracao)
      const dt = 1 / 30
      let noMeio = 0
      let vivas = 0
      let rapidas = 0
      const respingos: number[] = []
      for (let i = 0; i < 30 * 180; i++) {
        const t = i * dt
        const antes = new Map(sim.particulas.map((q) => [q, [...q.p]]))
        const raro = sim.passo(dt, t)
        if (raro) respingos.push(t)
        assert.ok(sim.particulas.length <= limite, `${sim.particulas.length} > ${limite}`)
        vivas += sim.particulas.length
        for (const q of sim.particulas) {
          const a = projetar(cam, q.p)
          if (!a) continue
          // No terço do meio, só conta o que aparece (alfa acima de zero).
          if (a.v >= 1 / 3 && a.v < 2 / 3 && alfaNoMeio(a.v, q.sorteio) > 0) noMeio++
          const p0 = antes.get(q)
          const b = p0 && projetar(cam, p0)
          // Contínuo: nada atravessa a tela em menos de 8 s (o respingo é o evento raro). Quem
          // acabou de nascer ou deu a volta no volume nasce apagado e não conta.
          if (b && !q.raro && q.idade > 2 * dt && Math.abs(a.u - b.u) / dt > 1 / TRAVESSIA_MIN_S)
            rapidas++
          if (b && !q.raro && q.idade > 2 * dt && Math.abs(a.v - b.v) / dt > 1 / TRAVESSIA_MIN_S)
            rapidas++
        }
      }
      assert.equal(rapidas, 0)
      if (PARADAS.includes(cena)) assert.equal(vivas, 0)
      else {
        assert.ok(vivas > 0)
        assert.ok(noMeio / vivas <= PARTE_DO_MEIO_MAX, `${noMeio}/${vivas}`)
      }
      for (let k = 1; k < respingos.length; k++)
        assert.ok(respingos[k] - respingos[k - 1] >= RARO_MIN_S - 1e-6)
    })
  }
}

test('modo leve: no máximo um terço das partículas da completa, mesmo abaixo do limite', () => {
  for (const cena of CENAS_COM_IMAGEM) {
    const cam = camera(cena)
    const rnd = (): number => 0.5
    // Dez minutos simulados: os emissores também chegam ao ritmo de sempre.
    const media = (fracao: number): number => {
      const sim = criarSimulacao(cam, fracao, rnd)
      let soma = 0
      for (let i = 0; i < 30 * 600; i++) {
        sim.passo(1 / 30, i / 30)
        soma += sim.particulas.length
      }
      return soma / (30 * 600)
    }
    const inteira = media(1)
    assert.ok(media(1 / 3) <= inteira / 3 + 1, `${cena}: leve ${media(1 / 3)} de ${inteira}`)
  }
})

// Passo 78b: neve, bolha e folha. Uma partícula sozinha, longe da lente, por 10 segundos.
function caminho(tipo: TipoParticula, vento: [number, number, number]): [number, number, number][] {
  const sim = criarSimulacao(
    {
      ...RETA,
      vento,
      volumes: [{ tipo, min: [-500, 400, -500], max: [500, 600, 500], n: 1 }]
    },
    1,
    () => 0.5
  )
  const pontos: [number, number, number][] = [[...sim.particulas[0].p]]
  for (let i = 0; i < 300; i++) {
    sim.passo(1 / 30, i / 30)
    pontos.push([...sim.particulas[0].p])
  }
  return pontos
}
const queda = (p: [number, number, number][]): number => (p[0][2] - p[p.length - 1][2]) / 10

test('neve: cai devagar, mais lenta que a pétala, e o vento a leva', () => {
  const p = caminho('neve', [1.2, 0, 0])
  assert.ok(
    p.every((q, i) => i === 0 || q[2] < p[i - 1][2]),
    'nunca sobe'
  )
  assert.ok(queda(p) > 0.2 && queda(p) < queda(caminho('petala', [1.2, 0, 0])))
  assert.ok(p[300][0] - p[0][0] > caminho('neve', [0, 0, 0])[300][0] - p[0][0] + 1)
})

test('bolha: sobe o tempo todo balançando para os dois lados', () => {
  const p = caminho('bolha', [0, 0, 0.35])
  assert.ok(
    p.every((q, i) => i === 0 || q[2] > p[i - 1][2]),
    'nunca desce'
  )
  const lados = p.slice(1).map((q, i) => Math.sign(q[0] - p[i][0]))
  assert.ok(lados.includes(1) && lados.includes(-1))
})

test('folha: cai como a pétala, com cor de folha, e também gira', () => {
  assert.deepEqual(caminho('folha', [1, 0.3, 0]), caminho('petala', [1, 0.3, 0]))
  for (const [r, g, b] of TIPOS.folha.cor) assert.ok(g > b && r > b, 'verde ou amarelada')
  assert.ok(GIRAM.has('folha') && GIRAM.has('petala') && !GIRAM.has('neve'))
  // Perto da lente ela desfoca, como a pétala, em vez de sumir.
  assert.ok(alfaDaParticula({ tipo: 'folha', idade: 2, vida: 11 }, 1, 20) > 0)
})

test('emissores de uma cena sem taxa soltam partículas mesmo assim', () => {
  for (const [cena, tipo] of [
    ['diaClaro', 'folha'],
    ['caverna', 'brasa']
  ] as const) {
    const cam = camera(cena)
    assert.equal(cam.taxa, 0)
    const sim = criarSimulacao(cam, 1, () => 0.5)
    for (let i = 0; i < 300; i++) sim.passo(1 / 30, i / 30)
    assert.ok(
      sim.particulas.some((q) => q.tipo === tipo),
      `${cena}: ${tipo}`
    )
  }
})

// Lê um PNG de 8 bits RGB (o que o Blender grava) e devolve o vermelho de um ponto da tela.
function lerPng(arquivo: string): (u: number, v: number) => number {
  const b = readFileSync(arquivo)
  const w = b.readUInt32BE(16)
  const h = b.readUInt32BE(20)
  assert.deepEqual([b[24], b[25]], [8, 2])
  const partes: Buffer[] = []
  for (let o = 8; o < b.length; o += 12 + b.readUInt32BE(o))
    if (b.toString('latin1', o + 4, o + 8) === 'IDAT')
      partes.push(b.subarray(o + 8, o + 8 + b.readUInt32BE(o)))
  const cru = inflateSync(Buffer.concat(partes))
  const linha = w * 3
  const d = Buffer.alloc(linha * h)
  for (let y = 0; y < h; y++) {
    const filtro = cru[y * (linha + 1)]
    for (let x = 0; x < linha; x++) {
      const i = y * linha + x
      const esq = x >= 3 ? d[i - 3] : 0
      const cima = y ? d[i - linha] : 0
      const canto = x >= 3 && y ? d[i - linha - 3] : 0
      const [de, dc, dk] = [esq, cima, canto].map((n) => Math.abs(esq + cima - canto - n))
      const paeth = de <= dc && de <= dk ? esq : dc <= dk ? cima : canto
      d[i] = cru[y * (linha + 1) + 1 + x] + [0, esq, cima, (esq + cima) >> 1, paeth][filtro]
    }
  }
  return (u, v) => d[Math.floor(v * h) * linha + Math.floor(u * w) * 3]
}

test('mapa de profundidade: bate com a distância de verdade dos pontos de lava', () => {
  for (const cena of ['nether', 'caverna']) {
    const cam = camera(cena)
    const mapa = lerPng(join(PASTA, `${cena}_prof.png`))
    const erros = cam.emissores
      .map((e) => projetar(cam, [e[0], e[1], e[2]]))
      .filter((p) => !!p && p.u >= 0 && p.u < 1 && p.v >= 0 && p.v < 1)
      .map((p) => Math.abs(distanciaDoMapa(valorDoMapa(mapa(p!.u, p!.v))) / p!.dist - 1))
      .sort((a, b) => a - b)
    assert.ok(erros.length > 0)
    const mediana = erros[Math.floor(erros.length / 2)]
    assert.ok(mediana < 0.1, `${cena}: erro de ${(mediana * 100).toFixed(0)}%`)
  }
})
