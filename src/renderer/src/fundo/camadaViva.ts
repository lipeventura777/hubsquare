import {
  alfaDaParticula,
  alfaNoMeio,
  circuloDeConfusao,
  claridade,
  criarSimulacao,
  distanciaDoMapa,
  GIRAM,
  ligadoNaCena,
  projetar,
  tamanhoAgora,
  temParticulas,
  TIPOS,
  valorDoMapa,
  visibilidade
} from '../../../shared/camadaVivaRegras'
import {
  acimaDoOrcamento,
  AMOSTRAS,
  deveDesenhar,
  passo,
  ritmo
} from '../../../shared/animacaoRegras'
import type { ArquivosDaCena } from './cenas'
import { animando, modoAtual, ouvirPausa } from './pausa'

// Passo 76: as partículas vivas por cima de uma cena renderizada (Canvas 2D, sem WebGL). Um canvas
// de 960 × 540 com object-fit: cover, como a imagem: os dois cortam igual. Mesmo laço do motor dos
// biomas desenhados: pausa junto, ritmo do modo e orçamento de 4 ms por quadro.

export const LARGURA_VIVA = 960
export const ALTURA_VIVA = 540

// Para os testes de ponta a ponta: o estado fica numa propriedade do canvas (nada no DOM).
export interface EstadoCamada {
  particulas: number
  desenhadas: number
  desfoque: boolean
  quadros: number
  msMedio: number
}

interface Mapa {
  w: number
  h: number
  d: Uint8ClampedArray
}

function lerMapa(src: string): Promise<Mapa> {
  return new Promise((ok, falha) => {
    const i = new Image()
    i.onload = () => {
      // Ler os pixels pode falhar mesmo com a imagem aberta: aí vale como arquivo que falta.
      try {
        const c = document.createElement('canvas')
        c.width = i.width
        c.height = i.height
        const x = c.getContext('2d', { willReadFrequently: true })!
        x.drawImage(i, 0, 0)
        ok({ w: i.width, h: i.height, d: x.getImageData(0, 0, i.width, i.height).data })
      } catch (e) {
        falha(e)
      }
    }
    i.onerror = falha
    i.src = src
  })
}

const amostra = (m: Mapa, u: number, v: number): number => {
  const x = Math.min(m.w - 1, Math.max(0, (u * m.w) | 0))
  const y = Math.min(m.h - 1, Math.max(0, (v * m.h) | 0))
  return valorDoMapa(m.d[(y * m.w + x) * 4])
}

// Disco suave (desfocado) e halo (brilho) desenhados uma vez por cor: no quadro só drawImage.
const discos = new Map<string, HTMLCanvasElement>()
function disco(r: number, g: number, b: number, halo: boolean): HTMLCanvasElement {
  const chave = `${r},${g},${b},${halo}`
  let s = discos.get(chave)
  if (s) return s
  s = document.createElement('canvas')
  s.width = s.height = 32
  const x = s.getContext('2d')!
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16)
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`)
  if (!halo) gr.addColorStop(0.6, `rgba(${r},${g},${b},.75)`)
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
  x.fillStyle = gr
  x.fillRect(0, 0, 32, 32)
  discos.set(chave, s)
  return s
}

const reduzir = (): boolean => document.documentElement.hasAttribute('data-reduzir-animacoes')

export function criarCamadaViva(
  tela: HTMLCanvasElement,
  cena: ArquivosDaCena,
  o: { aoFalhar: () => void; aoPesar?: () => void }
): { destruir: () => void } {
  tela.width = LARGURA_VIVA
  tela.height = ALTURA_VIVA
  const c = tela.getContext('2d')!
  const cam = cena.camera
  const k = cam.lente / cam.sensor
  const estado: EstadoCamada = {
    particulas: 0,
    desenhadas: 0,
    desfoque: false,
    quadros: 0,
    msMedio: 0
  }
  ;(tela as HTMLCanvasElement & { estado?: EstadoCamada }).estado = estado
  let prof: Mapa | null = null
  let luz: Mapa | null = null
  let fracao = -1
  let sim: ReturnType<typeof criarSimulacao> | null = null
  let t = 0
  let ultimo = performance.now()
  let id: number | null = null
  let vivo = true
  const amostras: number[] = []
  let avisou = false

  function desenhar(dt: number): void {
    const lig = ligadoNaCena(modoAtual(), reduzir())
    c.clearRect(0, 0, LARGURA_VIVA, ALTURA_VIVA)
    if (!lig.anima || !prof) {
      estado.particulas = estado.desenhadas = 0
      return
    }
    if (lig.fracao !== fracao) {
      fracao = lig.fracao
      sim = criarSimulacao(cam, fracao)
    }
    sim!.passo(dt, t)
    const ps = sim!.particulas
    // De trás para a frente: as de perto cobrem as de longe.
    ps.sort(
      (a, b) =>
        (b.p[0] - cam.loc[0]) ** 2 +
        (b.p[1] - cam.loc[1]) ** 2 -
        (a.p[0] - cam.loc[0]) ** 2 -
        (a.p[1] - cam.loc[1]) ** 2
    )
    let desenhadas = 0
    for (const q of ps) {
      const pr = projetar(cam, q.p)
      if (!pr) continue
      const meio = alfaNoMeio(pr.v, q.sorteio)
      if (meio <= 0) continue
      const vis = visibilidade(distanciaDoMapa(amostra(prof, pr.u, pr.v)), pr.dist)
      if (vis <= 0) continue
      const coc = lig.desfoque ? circuloDeConfusao(cam, pr.dist, LARGURA_VIVA) : 0
      const a = alfaDaParticula(q, vis, coc) * meio
      if (a <= 0.01) continue
      const T = TIPOS[q.tipo]
      // Luz em 8 degraus: poucas cores diferentes, poucos discos guardados.
      const cl = Math.round(claridade(luz ? amostra(luz, pr.u, pr.v) : null, !!T.brilha) * 8) / 8
      const r = Math.min(255, (q.cor[0] * cl) | 0)
      const g = Math.min(255, (q.cor[1] * cl) | 0)
      const b = Math.min(255, (q.cor[2] * cl) | 0)
      const px = (tamanhoAgora(q) * LARGURA_VIVA * k) / pr.fz
      const x = pr.u * LARGURA_VIVA
      const y = pr.v * ALTURA_VIVA
      c.globalCompositeOperation = T.brilha ? 'lighter' : 'source-over'
      if (coc < 1.2 && q.tipo !== 'fumaca') {
        // Nítida: quadradinho; a pétala e a folha viram de lado ao cair.
        const lw = GIRAM.has(q.tipo)
          ? Math.max(0.6, Math.abs(Math.cos(q.idade * 2.4 + q.f)) * px)
          : Math.max(1, px)
        c.globalAlpha = a
        c.fillStyle = `rgb(${r},${g},${b})`
        c.fillRect(x - lw / 2, y - px / 2, lw, Math.max(1, px))
        if (T.brilha) {
          const h = px * 3 + 2
          c.globalAlpha = a * 0.35
          c.drawImage(disco(r, g, b, true), x - h, y - h, h * 2, h * 2)
        }
      } else {
        // Desfocada: a mesma luz espalhada num disco maior e mais fraco.
        const raio = px / 2 + coc
        c.globalAlpha = a * Math.max(0.18, Math.min(1, (px / (px + 2 * coc)) ** 2 * 2.2))
        c.drawImage(disco(r, g, b, false), x - raio, y - raio, raio * 2, raio * 2)
      }
      desenhadas++
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
    estado.particulas = ps.length
    estado.desenhadas = desenhadas
    estado.desfoque = lig.desfoque
  }

  // Anda só com o app ativo, o modo pedindo movimento ("reduzir" pode ligar com a cena aberta) e
  // algo para mexer.
  const anda = (): boolean =>
    temParticulas(cam) && animando() && ligadoNaCena(modoAtual(), reduzir()).anima

  function laco(agora: number): void {
    if (!anda()) {
      id = null // pausado ou parado: para de pedir quadros e fica no último
      return
    }
    id = requestAnimationFrame(laco)
    if (!deveDesenhar(ultimo, agora, ritmo(modoAtual()).fps)) return
    const dt = passo(ultimo, agora)
    ultimo = agora
    t += dt
    const inicio = performance.now()
    desenhar(dt)
    amostras.push(performance.now() - inicio)
    if (amostras.length > AMOSTRAS * 2) amostras.splice(0, AMOSTRAS)
    estado.quadros++
    estado.msMedio = amostras.reduce((s, v) => s + v, 0) / amostras.length
    if (!avisou && modoAtual() === 'completa' && acimaDoOrcamento(amostras)) {
      avisou = true
      o.aoPesar?.()
    }
  }

  function seguir(): void {
    if (!vivo) return
    // Desligada ou "reduzir movimento": só a imagem parada.
    if (!ligadoNaCena(modoAtual(), reduzir()).anima) desenhar(0)
    if (anda() && id === null) {
      ultimo = performance.now()
      id = requestAnimationFrame(laco)
    }
  }

  const pararDeOuvir = ouvirPausa(seguir)
  const observador = new MutationObserver(seguir)
  observador.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-reduzir-animacoes']
  })
  Promise.all([lerMapa(cena.prof), lerMapa(cena.luz)]).then(
    ([p, l]) => {
      prof = p
      luz = l
      seguir()
    },
    () => vivo && o.aoFalhar()
  )

  return {
    destruir() {
      vivo = false
      if (id !== null) cancelAnimationFrame(id)
      id = null
      pararDeOuvir()
      observador.disconnect()
    }
  }
}
