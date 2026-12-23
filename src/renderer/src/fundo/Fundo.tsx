import { useEffect, useRef, useState } from 'react'
import { criarCamadaViva } from './camadaViva'
import { CENAS, cenaUsavel, marcarFalha, useFalhasDasCenas } from './cenas'
import { animando } from './pausa'
import type { Bioma } from '../../../shared/tipos'
import { useAparencia } from '../aparencia/useAparencia'
import { Aviso, Botao } from '../componentes/ui'
import { ALTURA, ARTE, LARGURA } from './biomas'
import { criarMotor, type Motor } from './motor'
import { CamadaFundo } from './CamadaFundo'
import { t } from '../../../shared/i18n'

// Fundo de bioma (Fases V1 e V2, DESIGN.md seção 7): pixel art pequena, ampliada sem suavizar.
// Vivo (motor.ts), parado quando o jogo está aberto, a janela está escondida ou sem foco, ou um
// modpack está instalando. Com uma imagem do usuário, só as partículas do bioma por cima.

// Um quadro parado: miniaturas da Aparência. Bioma com cena renderizada (Passo 76): a imagem.
export function ArteDoBioma({
  bioma,
  className = ''
}: {
  bioma: Bioma
  className?: string
}): React.JSX.Element {
  useFalhasDasCenas()
  if (cenaUsavel(bioma))
    return (
      <img
        src={CENAS[bioma].imagem}
        alt=""
        aria-hidden="true"
        decoding="async"
        data-cena-parada={bioma}
        onError={() => marcarFalha(bioma)}
        className={`object-cover ${className}`}
      />
    )
  return <DesenhoDoBioma bioma={bioma} className={className} />
}

function DesenhoDoBioma({
  bioma,
  className
}: {
  bioma: Bioma
  className: string
}): React.JSX.Element {
  const tela = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = tela.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, LARGURA, ALTURA)
    ARTE[bioma].desenhar(c)
  }, [bioma])
  return (
    <canvas
      ref={tela}
      width={LARGURA}
      height={ALTURA}
      aria-hidden="true"
      className={`object-cover [image-rendering:pixelated] ${className}`}
    />
  )
}

// O bioma vivo. Trocar o bioma faz uma transição suave; "so" = só as partículas (transparente).
export function FundoAnimado({
  bioma,
  so = false,
  className = '',
  aoPesar,
  aoSair
}: {
  bioma: Bioma
  so?: boolean
  className?: string
  aoPesar?: () => void
  aoSair?: () => void
}): React.JSX.Element {
  const tela = useRef<HTMLCanvasElement>(null)
  const motor = useRef<Motor | null>(null)
  const pesou = useRef(aoPesar)
  useEffect(() => {
    pesou.current = aoPesar
  })
  useEffect(() => {
    motor.current = criarMotor(tela.current!, bioma, so, () => pesou.current?.())
    return () => motor.current?.destruir()
    // O motor nasce uma vez; bioma e "so" mudam pelos efeitos abaixo (com transição).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const primeiro = useRef(true)
  useEffect(() => {
    if (primeiro.current) {
      primeiro.current = false
      return
    }
    motor.current?.trocarBioma(bioma)
  }, [bioma])
  useEffect(() => motor.current?.soParticulas(so), [so])
  return (
    <canvas
      ref={tela}
      aria-hidden="true"
      onAnimationEnd={aoSair}
      className={`object-cover [image-rendering:pixelated] ${className}`}
    />
  )
}

// Passo 76: cena renderizada com a camada viva por cima. A cor de base aparece na hora e a
// imagem entra quando carrega (a abertura do app não espera). Arquivo que falta: o bioma volta
// para o desenho de hoje (marcarFalha), sem erro na tela.
function FundoCena({
  bioma,
  className = '',
  aoPesar,
  aoSair
}: {
  bioma: keyof typeof CENAS
  className?: string
  aoPesar?: () => void
  aoSair?: () => void
}): React.JSX.Element {
  const cena = CENAS[bioma]
  const tela = useRef<HTMLCanvasElement>(null)
  const [pronta, setPronta] = useState(false)
  const pesou = useRef(aoPesar)
  useEffect(() => {
    pesou.current = aoPesar
  })
  useEffect(() => {
    const camada = criarCamadaViva(tela.current!, cena, {
      aoFalhar: () => marcarFalha(bioma),
      aoPesar: () => pesou.current?.()
    })
    return () => camada.destruir()
  }, [bioma, cena])
  return (
    <div
      aria-hidden="true"
      data-cena={bioma}
      data-pronta={pronta || undefined}
      onAnimationEnd={aoSair}
      className={`overflow-hidden ${className}`}
      style={{ backgroundColor: cena.camera.cor }}
    >
      <img
        src={cena.imagem}
        alt=""
        decoding="async"
        onLoad={() => setPronta(true)}
        onError={() => marcarFalha(bioma)}
        className="cena-imagem absolute inset-0 h-full w-full object-cover"
        style={{ opacity: pronta ? 1 : 0 }}
      />
      <canvas ref={tela} data-camada-viva className="absolute inset-0 h-full w-full object-cover" />
    </div>
  )
}

// Um bioma vivo, com cena renderizada ou com o desenho de hoje. Entre dois desenhos, o motor faz
// a transição. Quando um dos dois é cena, o de antes some por cima do novo em 0,6 s.
export function FundoDeBioma({
  bioma,
  className = '',
  aoPesar
}: {
  bioma: Bioma
  className?: string
  aoPesar?: () => void
}): React.JSX.Element {
  useFalhasDasCenas()
  const [camadas, setCamadas] = useState([{ chave: 0, bioma, saindo: false }])
  const atual = camadas[camadas.length - 1]
  if (atual.bioma !== bioma) {
    // Troca durante o render (padrão do React para estado que depende de prop).
    const desenhos = !cenaUsavel(atual.bioma) && !cenaUsavel(bioma)
    setCamadas(
      desenhos
        ? [...camadas.slice(0, -1), { ...atual, bioma }]
        : [
            ...(animando() ? [{ ...atual, saindo: true }] : []),
            { chave: atual.chave + 1, bioma, saindo: false }
          ]
    )
  }
  const sair = (chave: number): void => setCamadas((cs) => cs.filter((c) => c.chave !== chave))
  // Sem invólucro: cada camada leva a classe (o fundo do app continua sendo um canvas.fixed).
  // A que sai fica por último, por cima da nova.
  return (
    <>
      {[...camadas]
        .sort((a, b) => Number(a.saindo) - Number(b.saindo))
        .map((c) => {
          const classe = `${className} ${c.saindo ? 'fundo-saindo' : ''}`
          const aoSair = c.saindo ? () => sair(c.chave) : undefined
          return cenaUsavel(c.bioma) ? (
            <FundoCena
              key={c.chave}
              bioma={c.bioma}
              aoPesar={aoPesar}
              aoSair={aoSair}
              className={classe}
            />
          ) : (
            <FundoAnimado
              key={c.chave}
              bioma={c.bioma}
              aoPesar={aoPesar}
              aoSair={aoSair}
              className={classe}
            />
          )
        })}
    </>
  )
}

const CHAVE_AVISO = 'hubsquare-aviso-fundo-leve'

// Atrás de todo o app (inclusive do assistente de primeira vez).
export function FundoDoApp(): React.JSX.Element | null {
  const { aparencia, fundoVigente, falhou, imagemFalhou, avisosFundo, fecharAvisosFundo, mudar } =
    useAparencia()
  const [aviso, setAviso] = useState(false)
  if (!aparencia) return null

  // Economia automática: o desenho passou de 4 ms por quadro em média.
  function aoPesar(): void {
    if (aparencia?.animacaoFundo === 'leve') return
    mudar({ animacaoFundo: 'leve' })
    try {
      if (localStorage.getItem(CHAVE_AVISO)) return
      localStorage.setItem(CHAVE_AVISO, '1')
    } catch {
      // sem armazenamento: avisa nesta sessão
    }
    setAviso(true)
  }

  // Fase V4: o fundo do app (bioma ou imagem com ajustes). A imagem que não abre volta ao bioma
  // padrão, com um aviso discreto (nunca a tela preta).
  // Fase V10: nas telas de um servidor com fundo próprio, o dele.
  const fundo = fundoVigente ?? { tipo: 'bioma' as const, bioma: aparencia.bioma }
  return (
    <>
      {fundo.tipo === 'bioma' ? (
        <FundoDeBioma
          bioma={fundo.bioma}
          aoPesar={aoPesar}
          className="fixed inset-0 -z-10 h-full w-full"
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 -z-10">
          <CamadaFundo escolha={fundo} aoFalhar={imagemFalhou} />
        </div>
      )}
      {(falhou || avisosFundo.length > 0) && (
        <div className="anim-aviso fixed bottom-4 left-4 z-(--z-avisos) flex w-[25.3333rem] max-w-[calc(100vw-32px)] flex-col gap-2">
          {falhou && (
            <Aviso tipo="atencao">
              <span className="flex-1">{t('fundo.aImagemDeFundoNao')}</span>
            </Aviso>
          )}
          {avisosFundo.map((a) => (
            <Aviso key={a} tipo="atencao">
              <span className="flex-1">{a}</span>
              <Botao tamanho="pequeno" onClick={fecharAvisosFundo}>
                {t('fundo.ok')}
              </Botao>
            </Aviso>
          ))}
        </div>
      )}
      {aviso && (
        <div className="anim-aviso fixed bottom-4 left-4 z-(--z-avisos) w-[25.3333rem] max-w-[calc(100vw-32px)]">
          <Aviso tipo="atencao">
            <span className="flex-1">{t('fundo.oFundoAnimadoEstavaPesando')}</span>
            <Botao tamanho="pequeno" onClick={() => setAviso(false)}>
              {t('fundo.ok')}
            </Botao>
          </Aviso>
        </div>
      )}
    </>
  )
}
