import type { ModoAnimacao } from './animacaoRegras'
import { intervaloRaro, limiteDaCena, PARTE_DO_MEIO_MAX, TRAVESSIA_MIN_S } from './movimentoRegras'
import type { Bioma } from './tipos'

// Camada viva das cenas renderizadas no Blender (Passo 76), sem DOM: testada em
// tests/camadaVivaRegras.test.ts. As partículas vivem no mundo da cena (em blocos) e são
// projetadas pela mesma câmera da imagem: somem atrás do que está mais perto (mapa de
// profundidade), desfocam longe do foco e pegam a luz do lugar (mapa de luz).

export type V3 = [number, number, number]
export type TipoParticula =
  | 'petala'
  | 'fumaca'
  | 'brasa'
  | 'cinza'
  | 'esporo'
  | 'polen'
  | 'poeira'
  | 'neve'
  | 'bolha'
  | 'folha'

// Caixa do mundo onde nascem partículas que ficam (dão a volta quando saem).
export interface VolumeCena {
  tipo: TipoParticula
  min: V3
  max: V3
  n: number
}

// O que o Blender exporta com cada cena (<cena>.json).
export interface CameraCena {
  loc: V3
  R: [V3, V3, V3] // linhas da matriz da câmera: as colunas são os eixos dela no mundo
  lente: number // mm
  sensor: number // mm de largura
  foco: number // blocos
  fstop: number // 0: sem desfoque
  vento: V3 // blocos por segundo
  volumes: VolumeCena[]
  emissores: [number, number, number, TipoParticula | 'respingo'][]
  taxa: number // partículas por segundo que nascem dos emissores
  cor?: string // cor média da imagem: a base enquanto ela carrega
}

export const CENAS_COM_IMAGEM = [
  'diaClaro',
  'dia',
  'porDoSol',
  'noite',
  'mar',
  'nether',
  'cerejeira',
  'caverna',
  'deepDark',
  'deserto',
  'aurora',
  'ametista',
  'pantano'
] as const
export type BiomaComCena = (typeof CENAS_COM_IMAGEM)[number]
export const temCena = (b: Bioma): b is BiomaComCena =>
  (CENAS_COM_IMAGEM as readonly string[]).includes(b)

// Tamanho em blocos, cores (rgb), vida em segundos e brilho próprio (não escurece no escuro).
export const TIPOS: Record<
  TipoParticula,
  { tam: number; cor: V3[]; vida?: number; brilha?: boolean }
> = {
  petala: {
    tam: 0.2,
    cor: [
      [246, 185, 207],
      [233, 138, 174],
      [252, 214, 226]
    ],
    vida: 11
  },
  fumaca: { tam: 0.5, cor: [[150, 140, 145]], vida: 7 },
  brasa: {
    tam: 0.09,
    cor: [
      [255, 180, 58],
      [255, 106, 26]
    ],
    vida: 3,
    brilha: true
  },
  cinza: {
    tam: 0.11,
    cor: [
      [205, 198, 212],
      [170, 165, 178]
    ]
  },
  esporo: {
    tam: 0.08,
    cor: [
      [235, 70, 60],
      [190, 30, 40]
    ],
    brilha: true
  },
  polen: { tam: 0.05, cor: [[255, 246, 205]], brilha: true },
  poeira: { tam: 0.07, cor: [[236, 200, 150]] },
  neve: { tam: 0.1, cor: [[240, 246, 255]] },
  bolha: { tam: 0.1, cor: [[190, 232, 245]] },
  folha: {
    tam: 0.2,
    cor: [
      [126, 166, 62],
      [96, 140, 48],
      [168, 176, 70]
    ],
    vida: 11
  }
}

// As que viram de lado ao cair e podem desfocar perto da lente.
export const GIRAM: ReadonlySet<TipoParticula> = new Set(['petala', 'folha'])

// Noite e Ametista não têm partículas: a camada nem precisa pedir quadros.
export const temParticulas = (cam: CameraCena): boolean =>
  cam.volumes.length > 0 || cam.emissores.length > 0

// Por segundo, nas cenas exportadas com emissores e sem taxa (Dia claro e Caverna).
const TAXA_PADRAO = 4

const ASPECTO = 16 / 9 // as imagens e o canvas são 16:9
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))

// Ponto do mundo para a tela: u e v de 0 a 1 (da esquerda e de cima), fz = distância à frente.
// null: atrás da câmera, perto demais ou bem fora do quadro.
export function projetar(
  cam: CameraCena,
  p: V3
): { u: number; v: number; fz: number; dist: number } | null {
  const R = cam.R
  const d0 = p[0] - cam.loc[0]
  const d1 = p[1] - cam.loc[1]
  const d2 = p[2] - cam.loc[2]
  const cx = R[0][0] * d0 + R[1][0] * d1 + R[2][0] * d2
  const cy = R[0][1] * d0 + R[1][1] * d1 + R[2][1] * d2
  const fz = -(R[0][2] * d0 + R[1][2] * d1 + R[2][2] * d2)
  if (fz < 0.3) return null
  const k = cam.lente / cam.sensor
  const u = 0.5 + (k * cx) / fz
  const v = 0.5 - ((k * cy) / fz) * ASPECTO
  if (u < -0.05 || u > 1.05 || v < -0.05 || v > 1.05) return null
  return { u, v, fz, dist: Math.hypot(d0, d1, d2) }
}

// Valor de 0 a 1 de um pixel dos mapas. O pos.py grava o cinza também no alfa, e o Blender
// multiplica um pelo outro ao salvar: o arquivo tem o quadrado do valor.
export const valorDoMapa = (byte: number): number => Math.sqrt(byte / 255)

// O mapa de profundidade guarda d = 0,5 × 2000^v (cinza de 0 a 1); o céu fica no branco.
export const distanciaDoMapa = (v: number): number => (v > 0.995 ? Infinity : 0.5 * 2000 ** v)

// 0 atrás do cenário, 1 na frente, com uma borda curta para não piscar no contorno.
export const visibilidade = (atras: number, dist: number): number =>
  clamp((atras + 0.6 - dist) / 0.8)

// Desfoque da lente: raio do círculo de confusão em pixels de um canvas com essa largura.
export function circuloDeConfusao(cam: CameraCena, dist: number, largura: number): number {
  if (!cam.fstop) return 0
  const f = cam.lente / 1000
  const s = cam.foco || 20
  const coc =
    (((f / cam.fstop) * f * Math.abs(dist - s)) / (dist * (s - f)) / (cam.sensor / 1000)) * largura
  return Math.min(22, coc)
}

// Quanto a cor clareia ou escurece com a luz do lugar (0 a 1 no mapa). null: sem o mapa.
export const claridade = (luz: number | null, brilha: boolean): number =>
  brilha || luz === null ? 1 : 0.35 + 0.85 * luz

// O que cada modo liga. Completa: tudo. Leve: um terço, sem desfoque. Desligada ou "reduzir
// movimento": só a imagem parada.
export function ligadoNaCena(
  modo: ModoAnimacao,
  reduzir: boolean
): { anima: boolean; fracao: number; desfoque: boolean } {
  if (modo === 'desligada' || reduzir) return { anima: false, fracao: 0, desfoque: false }
  if (modo === 'leve') return { anima: true, fracao: 1 / 3, desfoque: false }
  return { anima: true, fracao: 1, desfoque: true }
}

// Meio da tela calmo: só quem tirou sorteio abaixo da cota aparece no terço do meio. As outras
// somem antes de entrar, com uma borda suave do lado de fora.
const BORDA_MEIO = 0.03
export function alfaNoMeio(v: number, sorteio: number): number {
  if (sorteio < PARTE_DO_MEIO_MAX) return 1
  if (v >= 1 / 3 && v < 2 / 3) return 0
  const fora = Math.min(Math.abs(v - 1 / 3), Math.abs(v - 2 / 3))
  return clamp(fora / BORDA_MEIO)
}

// Nasce e morre suave. Fumaça é fraca, poeira mais ainda. A poeira fina muito fora de foco some
// em vez de virar borrão (pétala, folha e fumaça podem desfocar).
export function alfaDaParticula(
  q: { tipo: TipoParticula; idade: number; vida: number },
  vis: number,
  coc: number
): number {
  let a = vis * Math.min(1, q.idade * 2, (q.vida - q.idade) / 1.2)
  if (q.tipo === 'fumaca') a *= 0.35 * (1 - q.idade / q.vida)
  if (q.tipo === 'poeira') a *= 0.45
  if (!GIRAM.has(q.tipo) && q.tipo !== 'fumaca') a *= clamp((9 - coc) / 5)
  return Math.max(0, a)
}

export interface ParticulaViva {
  tipo: TipoParticula
  p: V3
  f: number // fase do balanço
  cor: V3
  tam: number // blocos (a fumaça cresce com a idade)
  vida: number
  idade: number
  sorteio: number // decide se aparece no meio da tela
  vo?: VolumeCena
  v?: V3 // velocidade própria (respingo)
  raro?: boolean // respingo de lava: evento raro, pode ser rápido
}

function velocidade(q: ParticulaViva, V: V3, t: number, dt: number): V3 {
  const s = Math.sin(t * 1.7 + q.f)
  const c = Math.cos(t * 1.3 + q.f * 2)
  switch (q.tipo) {
    case 'petala':
    case 'folha':
      return [V[0] * 0.9 + s * 0.5, V[1] * 0.9 + c * 0.4, -0.75 + c * 0.25]
    case 'fumaca':
      return [(V[0] * 0.5 * q.idade) / 3, (V[1] * 0.5 * q.idade) / 3, 1.1]
    case 'brasa':
      if (q.v) {
        q.v[2] -= 9 * dt // respingo: sobe e cai
        return q.v
      }
      return [s * 0.4 + V[0] * 0.3, c * 0.4, 1.6 + s * 0.5]
    case 'cinza':
      return [V[0] * 0.6 + s * 0.25, V[1] * 0.6 + c * 0.2, -0.18 + s * 0.12]
    case 'esporo':
      return [s * 0.3, c * 0.3, 0.12 + s * 0.1]
    case 'polen':
      return [s * 0.18 + V[0] * 0.2, c * 0.18, Math.sin(t * 0.8 + q.f) * 0.12]
    case 'poeira':
      return [V[0] * 1.6 + 2.2, V[1] + 0.4, s * 0.15]
    case 'neve':
      return [V[0] * 0.5 + s * 0.2, V[1] * 0.5 + c * 0.2, -0.5 + s * 0.12]
    case 'bolha':
      return [V[0] + s * 0.3, V[1] + c * 0.3, V[2] + 0.35 + s * 0.12]
  }
}

// Perto da lente um bloco por segundo cruza a tela rápido: reduz a velocidade para que nada
// atravesse a tela em menos de 8 s (com folga de 5%).
export function limitarVelocidade(cam: CameraCena, p: V3, v: V3): V3 {
  // Mede num passo curto: um segundo inteiro à frente pode já estar fora da tela.
  const h = 0.02
  const a = projetar(cam, p)
  const b = projetar(cam, [p[0] + v[0] * h, p[1] + v[1] * h, p[2] + v[2] * h])
  if (!a || !b) return v
  const max = (0.95 / TRAVESSIA_MIN_S) * h
  const k = Math.min(1, max / (Math.abs(b.u - a.u) || 1e-9), max / (Math.abs(b.v - a.v) || 1e-9))
  return [v[0] * k, v[1] * k, v[2] * k]
}

// A simulação inteira (sem desenhar): nasce nos volumes e nos emissores, move, dá a volta nos
// volumes e morre no fim da vida. passo() devolve true quando acontece um evento raro.
export function criarSimulacao(
  cam: CameraCena,
  fracao: number,
  rnd: () => number = Math.random
): { particulas: ParticulaViva[]; passo: (dt: number, t: number) => boolean } {
  const limite = limiteDaCena(fracao)
  const comuns = cam.emissores.filter((e) => e[3] !== 'respingo')
  const respingos = cam.emissores.filter((e) => e[3] === 'respingo')
  // Os volumes ficam com até 2/3 das vagas quando há emissores; cada um na proporção do seu n.
  const vagas = comuns.length ? Math.floor((limite * 2) / 3) : limite
  const total = cam.volumes.reduce((s, v) => s + v.n, 0)
  const escala = Math.min(fracao, vagas / Math.max(1, total))
  const entre = (a: number, b: number): number => a + rnd() * (b - a)

  function nova(tipo: TipoParticula, p: V3): ParticulaViva {
    const T = TIPOS[tipo]
    return {
      tipo,
      p,
      f: entre(0, 6.3),
      cor: T.cor[Math.floor(rnd() * T.cor.length)],
      tam: T.tam * entre(0.7, 1.3),
      vida: T.vida ?? Infinity,
      idade: 0,
      sorteio: rnd()
    }
  }
  const noVolume = (vo: VolumeCena): ParticulaViva => ({
    ...nova(vo.tipo, [
      entre(vo.min[0], vo.max[0]),
      entre(vo.min[1], vo.max[1]),
      entre(vo.min[2], vo.max[2])
    ]),
    vo
  })

  const particulas: ParticulaViva[] = []
  for (const vo of cam.volumes)
    for (let i = 0; i < Math.floor(vo.n * escala); i++) {
      const q = noVolume(vo)
      q.idade = entre(0, 1) // já espalhadas, aparecendo aos poucos
      particulas.push(q)
    }

  let acumulado = 0
  let proximoRaro = intervaloRaro(rnd())

  function passo(dt: number, t: number): boolean {
    let raro = false
    if (comuns.length) {
      acumulado += dt * (cam.taxa || TAXA_PADRAO) * fracao
      while (acumulado >= 1 && particulas.length < limite) {
        const [x, y, z, tipo] = comuns[Math.floor(rnd() * comuns.length)]
        const q = nova(tipo as TipoParticula, [x + entre(-0.5, 0.5), y + entre(-0.5, 0.5), z])
        if (tipo === 'brasa') q.vida = entre(2, 4)
        particulas.push(q)
        acumulado--
      }
      acumulado = Math.min(acumulado, 1)
    }
    if (respingos.length) {
      proximoRaro -= dt
      if (proximoRaro <= 0) {
        proximoRaro = intervaloRaro(rnd())
        raro = true
        const [x, y, z] = respingos[Math.floor(rnd() * respingos.length)]
        for (let i = 0; i < 5 && particulas.length < limite; i++) {
          const q = nova('brasa', [x, y, z])
          q.v = [entre(-1, 1), entre(-1, 1), entre(3, 6)]
          q.vida = entre(0.8, 1.4)
          q.raro = true
          particulas.push(q)
        }
      }
    }
    for (const q of particulas) {
      q.idade += dt
      let v = velocidade(q, cam.vento, t, dt)
      if (!q.raro) v = limitarVelocidade(cam, q.p, v)
      for (let i = 0; i < 3; i++) q.p[i] += v[i] * dt
      const vo = q.vo
      if (!vo) continue
      let voltou = false
      for (let i = 0; i < 3; i++) {
        const w = vo.max[i] - vo.min[i]
        const volta = q.p[i] < vo.min[i] ? w : q.p[i] > vo.max[i] ? -w : 0
        q.p[i] += volta
        if (volta) voltou = true
      }
      if (voltou) q.idade = 0 // do outro lado ela nasce apagada, sem pular na tela
    }
    for (let i = particulas.length - 1; i >= 0; i--)
      if (!particulas[i].vo && particulas[i].idade >= particulas[i].vida) particulas.splice(i, 1)
    return raro
  }

  return { particulas, passo }
}

// A fumaça abre conforme sobe.
export const tamanhoAgora = (q: ParticulaViva): number =>
  q.tipo === 'fumaca' ? q.tam * (1 + q.idade * 0.5) : q.tam
