import { useCallback, useEffect, useRef, useState } from 'react'
import { IdleAnimation, SkinViewer } from 'skinview3d'
import {
  animarPrevia,
  giroDaTecla,
  partesDaFrente,
  type ModeloSkin
} from '../../../shared/skinsRegras'
import { t } from '../../../shared/i18n'
import { useAparencia } from '../aparencia/useAparencia'
import { animacoesReduzidas } from '../componentes/movimento'

// Passo 75 (C4): prévia da skin em 3D (skinview3d), com braço normal ou fino e a capa da conta.
// Arrastar ou as setas giram. A respiração dura 6 s ao trocar de skin e só com a animação
// completa e sem "Reduzir animações"; fora disso o desenho fica parado e só redesenha quando a
// pessoa mexe, para a CPU parada ficar em zero. Sem WebGL, a frente em 2D e uma linha dizendo isso.

const RESPIRAR_MS = 6000

const temWebgl = (): boolean => {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
}

export function PreviaSkin({
  imagem,
  modelo,
  nome,
  capa = null
}: {
  imagem: string // data URL do PNG
  modelo: ModeloSkin
  nome: string
  capa?: string | null // data URL da capa ativa (só na memória)
}): React.JSX.Element {
  const [webgl, setWebgl] = useState(temWebgl)
  // Estável: um callback novo a cada render recriaria o viewer 3D (vazio) a cada render do pai.
  const semWebgl = useCallback(() => setWebgl(false), [])
  const rotulo = t('visual.previa', {
    nome,
    modelo: modelo === 'fino' ? t('visual.bracoFino') : t('visual.bracoNormal')
  })
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-2">
      {webgl ? (
        <Previa3d imagem={imagem} modelo={modelo} capa={capa} rotulo={rotulo} aoFalhar={semWebgl} />
      ) : (
        <div
          role="img"
          aria-label={rotulo}
          data-testid="previa-skin"
          data-modelo={modelo}
          className="poco flex min-h-0 w-full flex-1 items-center justify-center p-3"
        >
          <Frente2d imagem={imagem} modelo={modelo} />
        </div>
      )}
      {!webgl && (
        <p data-testid="previa-sem-webgl" className="text-meta text-texto-suave">
          {t('visual.semWebgl')}
        </p>
      )}
    </div>
  )
}

function Previa3d({
  imagem,
  modelo,
  capa,
  rotulo,
  aoFalhar
}: {
  imagem: string
  modelo: ModeloSkin
  capa: string | null
  rotulo: string
  aoFalhar: () => void
}): React.JSX.Element {
  const caixa = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<SkinViewer | null>(null)
  const [giro, setGiro] = useState(0)
  const [animando, setAnimando] = useState(false)
  const animacao = useAparencia().aparencia?.animacaoFundo ?? 'completa'

  // Cria uma vez; o desenho começa pausado e só redesenha quando algo muda.
  useEffect(() => {
    const c = tela.current
    const div = caixa.current
    if (!c || !div) return
    let v: SkinViewer
    try {
      v = new SkinViewer({
        canvas: c,
        width: div.clientWidth || 300,
        height: div.clientHeight || 300,
        renderPaused: true,
        zoom: 0.85
      })
    } catch {
      aoFalhar()
      return
    }
    v.controls.enableZoom = false
    v.controls.enablePan = false
    // Arrastar gira e redesenha só enquanto mexe (sem laço de desenho parado).
    const desenhar = (): void => {
      if (v.renderPaused) v.render()
    }
    v.controls.addEventListener('change', desenhar)
    viewer.current = v
    const medir = new ResizeObserver(() => {
      v.setSize(div.clientWidth || 300, div.clientHeight || 300)
      desenhar()
    })
    medir.observe(div)
    // App minimizado ou janela escondida: nada desenha.
    const visibilidade = (): void => {
      if (document.hidden) v.renderPaused = true
    }
    document.addEventListener('visibilitychange', visibilidade)
    return () => {
      document.removeEventListener('visibilitychange', visibilidade)
      medir.disconnect()
      v.dispose()
      viewer.current = null
    }
  }, [aoFalhar])

  // Skin, braço e capa: carrega, desenha e, se pode, respira por 6 s.
  useEffect(() => {
    const v = viewer.current
    if (!v) return
    let vivo = true
    let fim: ReturnType<typeof setTimeout> | undefined
    // Decodifica antes e só põe no viewer se esta ainda é a skin escolhida: uma imagem que
    // terminou de carregar depois da troca não toma o lugar da nova.
    void Promise.all([decodificar(imagem), capa ? decodificar(capa) : null])
      .then(([pele, manto]) => {
        if (!vivo) return
        v.loadSkin(pele, { model: modelo === 'fino' ? 'slim' : 'default' })
        if (manto) v.loadCape(manto)
        else v.loadCape(null)
        if (animarPrevia({ reduzir: animacoesReduzidas(), animacao }) && !document.hidden) {
          v.animation = new IdleAnimation()
          v.renderPaused = false
          setAnimando(true)
          fim = setTimeout(() => {
            v.renderPaused = true
            v.animation = null
            setAnimando(false)
            v.render()
          }, RESPIRAR_MS)
        } else {
          v.animation = null
          v.renderPaused = true
          setAnimando(false)
          v.render()
        }
      })
      .catch(() => {})
    return () => {
      vivo = false
      if (fim) clearTimeout(fim)
      v.renderPaused = true
      v.animation = null
    }
  }, [imagem, modelo, capa, animacao])

  function teclar(e: React.KeyboardEvent): void {
    const novo = giroDaTecla(giro, e.key)
    const v = viewer.current
    if (novo === null || !v) return
    e.preventDefault()
    v.playerWrapper.rotation.y = (novo * Math.PI) / 180
    // Home: a câmera também volta (arrastar gira a câmera, não o boneco).
    if (e.key === 'Home') {
      v.resetCameraPose()
      v.controls.update()
    }
    setGiro(novo)
    if (v.renderPaused) v.render()
  }

  return (
    <div
      ref={caixa}
      role="img"
      aria-label={rotulo}
      aria-describedby="previa-teclas"
      tabIndex={0}
      onKeyDown={teclar}
      data-testid="previa-skin"
      data-modelo={modelo}
      data-3d=""
      data-giro={giro}
      data-animando={animando || undefined}
      className="poco relative min-h-0 w-full flex-1 cursor-grab overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco active:cursor-grabbing"
    >
      <canvas ref={tela} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <span id="previa-teclas" className="sr-only">
        {t('visual.previaTeclas')}
      </span>
    </div>
  )
}

// Desenha a frente parte por parte num canvas de 16 × 32; o CSS amplia em pixels inteiros.
function Frente2d({ imagem, modelo }: { imagem: string; modelo: ModeloSkin }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = new Image()
    let vivo = true
    img.onload = () => {
      const c = canvas.current?.getContext('2d')
      if (!vivo || !c) return
      c.clearRect(0, 0, 16, 32)
      c.imageSmoothingEnabled = false
      const altura = img.naturalHeight === 32 ? 32 : 64
      for (const p of partesDaFrente(modelo, altura)) {
        const [x, y, w, h] = p.de
        const [px, py] = p.para
        c.save()
        if (p.espelhar) {
          c.translate(px + w, py)
          c.scale(-1, 1)
          c.drawImage(img, x, y, w, h, 0, 0, w, h)
        } else c.drawImage(img, x, y, w, h, px, py, w, h)
        c.restore()
      }
    }
    img.src = imagem
    return () => {
      vivo = false
    }
  }, [imagem, modelo])
  return (
    <canvas
      ref={canvas}
      width={16}
      height={32}
      aria-hidden="true"
      className="h-full max-h-[16rem] w-auto [image-rendering:pixelated]"
    />
  )
}

const decodificar = (url: string): Promise<HTMLImageElement> => {
  const img = new Image()
  img.src = url
  return img.decode().then(() => img)
}
