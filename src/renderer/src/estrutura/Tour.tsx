import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { outraParada, type ParadaDoTour } from '../../../shared/tourRegras'
import type { PaginaApp } from '../../../shared/navegacaoRegras'
import { Flutuante } from '../componentes/Flutuante'
import { Botao } from '../componentes/ui'
import { t, tNome } from '../../../shared/i18n'

// Passo 62: o tour da primeira abertura (e o "Rever o tour" de Ajuda e problemas). Em cada parada a
// tela daquele item aparece atrás, o item da barra lateral ganha o anel e o resto escurece. A
// janela fica inerte (quem chama põe o inert); só o balão aceita clique e teclado.

const item = (pagina: PaginaApp): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-nav="${pagina}"]`)

export function Tour({
  paradas,
  indice,
  aoMudar,
  aoIr,
  aoFechar
}: {
  paradas: ParadaDoTour[]
  indice: number
  aoMudar: (indice: number) => void
  aoIr: (pagina: PaginaApp) => void // a tela da parada, como o clique na barra lateral
  aoFechar: () => void
}): React.JSX.Element | null {
  const parada = paradas[indice]
  const total = paradas.length
  const ultima = indice === total - 1
  const [alvo, setAlvo] = useState<HTMLElement | null>(null)
  const [caixa, setCaixa] = useState<DOMRect | null>(null)
  const ancora = useMemo(() => ({ current: alvo }), [alvo])
  const balao = useRef<HTMLDivElement>(null)
  const id = useId()
  const ir = useRef(aoIr)
  useEffect(() => {
    ir.current = aoIr
  })

  useEffect(() => ir.current(parada.pagina), [parada.pagina])

  // O item aparece depois da troca de tela e da barra abrir: procura por alguns quadros.
  useEffect(() => {
    let quadro = 0
    let vezes = 0
    const procurar = (): void => {
      const el = item(parada.pagina)
      if (el || ++vezes > 30) return setAlvo(el)
      quadro = requestAnimationFrame(procurar)
    }
    procurar()
    return () => cancelAnimationFrame(quadro)
  }, [parada.pagina])

  // O anel acompanha o item (a barra abrindo muda a largura dele) e a janela.
  useEffect(() => {
    if (!alvo) return
    const medir = (): void => setCaixa(alvo.getBoundingClientRect())
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(alvo)
    window.addEventListener('resize', medir)
    return () => {
      obs.disconnect()
      window.removeEventListener('resize', medir)
    }
  }, [alvo])

  // O foco vai para o balão a cada parada (o leitor de tela lê o passo, o título e a frase). Ele só
  // aceita foco depois de posicionado, então tenta por alguns quadros.
  useEffect(() => {
    if (!alvo) return
    let quadro = 0
    let vezes = 0
    const focar = (): void => {
      const el = balao.current
      if (el && document.activeElement !== el) el.focus()
      if ((el && document.activeElement === el) || ++vezes > 30) return
      quadro = requestAnimationFrame(focar)
    }
    focar()
    return () => cancelAnimationFrame(quadro)
  }, [alvo, indice])

  // Setas trocam de parada. Ficam no documento: o balão de cada parada entra de novo, e uma seta
  // apertada antes de ele receber o foco não se perde.
  const seta = useRef((passo: -1 | 1) => aoMudar(outraParada(indice, passo, total)))
  useEffect(() => {
    seta.current = (passo) => aoMudar(outraParada(indice, passo, total))
  })
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
      e.preventDefault()
      seta.current(e.key === 'ArrowRight' ? 1 : -1)
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [])

  function teclas(e: React.KeyboardEvent): void {
    // Foco preso no balão: Tab dá a volta entre os botões.
    if (e.key !== 'Tab') return
    const botoes = [
      ...(balao.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])
    ]
    if (!botoes.length) return
    const i = botoes.indexOf(document.activeElement as HTMLElement)
    const proximo = e.shiftKey ? (i <= 0 ? botoes.length - 1 : i - 1) : (i + 1) % botoes.length
    e.preventDefault()
    botoes[proximo].focus()
  }

  return (
    <>
      {caixa &&
        createPortal(
          <div
            aria-hidden="true"
            data-testid="tour-destaque"
            className="tour-destaque"
            style={{
              width: caixa.width,
              height: caixa.height,
              transform: `translate(${caixa.left}px, ${caixa.top}px)`
            }}
          />,
          document.body
        )}
      {alvo && (
        <Flutuante
          // Cada parada entra de novo, vinda do item novo.
          key={indice}
          ancora={ancora}
          aberto
          aoFechar={aoFechar}
          lado="direita"
          fecharAoClicarFora={false}
          // O fundo fica no div de dentro: o .flutuante zera o fundo da camada (como nos menus).
          className="w-[min(22rem,calc(100vw-2rem))]"
        >
          <div
            ref={balao}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-passo ${id}-titulo`}
            aria-describedby={`${id}-frase`}
            tabIndex={-1}
            onKeyDown={teclas}
            data-testid="tour"
            className="flex flex-col gap-3 rounded-(--raio-item) border border-borda bg-flutuante p-5 text-texto shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)] tour-balao"
          >
            <p className="text-meta text-texto-suave">
              <span aria-hidden="true">{t('tour.contador', { n: indice + 1, total })}</span>
              <span id={`${id}-passo`} className="sr-only">
                {t('tour.passo', { n: indice + 1, total })}
              </span>
            </p>
            <h2 id={`${id}-titulo`} className="text-cartao font-bold">
              {tNome(parada.pagina)}
            </h2>
            <p id={`${id}-frase`} className="text-corpo">
              {t(parada.frase)}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Botao variante="fantasma" onClick={aoFechar}>
                {t('tour.pular')}
              </Botao>
              <span className="flex-1" />
              <Botao disabled={indice === 0} onClick={() => aoMudar(indice - 1)}>
                {t('tour.voltar')}
              </Botao>
              <Botao
                variante="primario"
                onClick={() => (ultima ? aoFechar() : aoMudar(indice + 1))}
              >
                {ultima ? t('tour.comecar') : t('tour.proximo')}
              </Botao>
            </div>
          </div>
        </Flutuante>
      )}
    </>
  )
}
