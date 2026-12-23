import { IconeFavorito } from '../icones'
import { ArteHubSquare } from '../componentes/ArteHubSquare'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { EstadoServidor, ErroTela, LinhaConsole } from '../../../shared/tipos'
import { sugerir, type NoComando } from '../../../shared/comandos'
import { Flutuante } from '../componentes/Flutuante'
import { corDaLinha, useJogadores } from './comandos'
import { animacoesReduzidas } from '../componentes/movimento'
import { t } from '../../../shared/i18n'
import { useLinhasConsole } from './useLinhasConsole'

// O que o console de TV (Passo 74b) muda na tela: o topo, a letra, o que aparece e o rolar.
export interface TelaDoConsole {
  topo: React.ReactNode
  fonte: number // px
  linhas: LinhaConsole[] // as que aparecem (sem as limpas e, com Só avisos, só os avisos)
  rolarSozinho: boolean
  vazia?: React.ReactNode // o recado quando a tela fica sem linha
}

// Console ao vivo com o campo de comando ("> ..."). O histórico fica no processo principal,
// então trocar de aba não perde nada. Com "tv", vira a tela do console de TV (6.3.1).
export function Console({
  estado,
  aoErro,
  tv,
  origem
}: {
  estado: EstadoServidor
  aoErro: (erro: ErroTela | null) => void
  tv?: TelaDoConsole
  origem?: ReturnType<typeof useLinhasConsole>
}): React.JSX.Element {
  const proprias = useLinhasConsole(!origem)
  const { linhas: todas, ultimaDoHistorico, chegadas } = origem ?? proprias
  const linhas = tv ? tv.linhas : todas
  const [comando, setComando] = useState('')
  const caixa = useRef<HTMLDivElement>(null)
  const noFim = useRef(true)
  const ultimoTopo = useRef(0)
  // Fase 26: autocompletar (árvore de comandos da versão), histórico e favoritos.
  const jogadores = useJogadores()
  const [arvore, setArvore] = useState<{
    no: NoComando
    itens: string[]
    efeitos: string[]
  } | null>(null)
  const [historico, setHistorico] = useState<string[]>([])
  const [favoritos, setFavoritos] = useState<string[]>([])
  const [pos, setPos] = useState<number | null>(null) // posição no histórico (↑/↓)
  const [sugestoes, setSugestoes] = useState<{ inicio: number; opcoes: string[] }>({
    inicio: 0,
    opcoes: []
  })
  const [escolhida, setEscolhida] = useState(0)
  const [lista, setLista] = useState(false)
  const formulario = useRef<HTMLFormElement>(null)
  const campoComando = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.api.lerHistoricoConsole().then((r) => {
      if (!r.ok) return
      setHistorico(r.valor.historico)
      setFavoritos(r.valor.favoritos)
    })
    // Só se os comandos desta versão já foram preparados (tela Comandos).
    window.api.estadoDadosComandos().then(async (e) => {
      if (!e.ok || !e.valor.pronto) return
      const d = await window.api.dadosCentral()
      if (d.ok)
        setArvore({
          no: d.valor.arvore,
          itens: d.valor.itens.map((i) => i.id),
          efeitos: d.valor.efeitos.map((x) => x.id)
        })
    })
  }, [])

  function digitar(texto: string): void {
    setComando(texto)
    setPos(null)
    setEscolhida(0)
    setSugestoes(
      arvore && texto.trim()
        ? sugerir(arvore.no, texto, { jogadores, itens: arvore.itens, efeitos: arvore.efeitos })
        : { inicio: 0, opcoes: [] }
    )
  }

  function completar(opcao: string): void {
    digitar(`${comando.slice(0, sugestoes.inicio)}${opcao} `)
  }

  function teclas(e: React.KeyboardEvent<HTMLInputElement>): void {
    const abertas = sugestoes.opcoes.length > 0
    if (abertas && (e.key === 'Tab' || (e.key === 'Enter' && escolhida > 0))) {
      e.preventDefault()
      completar(sugestoes.opcoes[escolhida] ?? sugestoes.opcoes[0])
      return
    }
    if (e.key === 'Escape') setSugestoes({ inicio: 0, opcoes: [] })
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const sobe = e.key === 'ArrowUp'
    if (abertas) {
      setEscolhida((i) => (i + (sobe ? -1 : 1) + sugestoes.opcoes.length) % sugestoes.opcoes.length)
      return
    }
    // Histórico: ↑ volta para os comandos mais antigos, ↓ vem para os mais novos.
    if (!historico.length) return
    const atual = pos ?? historico.length
    const nova = Math.max(0, Math.min(historico.length, atual + (sobe ? -1 : 1)))
    setPos(nova === historico.length ? null : nova)
    setComando(nova === historico.length ? '' : historico[nova])
  }

  async function favoritar(c: string, sim: boolean): Promise<void> {
    const r = await window.api.mudarFavorito(c, sim)
    if (r.ok) setFavoritos(r.valor.favoritos)
  }

  // Rolagem automática, só se o usuário não subiu para ler linhas antigas. É suave, menos
  // quando chegam mais de 20 linhas por segundo (aí pula direto para não ficar atrasada). No
  // console de TV, "Rolar sozinho" desligado deixa a tela parada onde está.
  const rolar = tv?.rolarSozinho ?? true
  useLayoutEffect(() => {
    const el = caixa.current
    if (!el || !noFim.current || !rolar) return
    const rapido = chegadas.current.length > 20 || animacoesReduzidas()
    el.scrollTo({ top: el.scrollHeight, behavior: rapido ? 'auto' : 'smooth' })
  }, [linhas, rolar, chegadas])

  function aoRolar(): void {
    const el = caixa.current
    if (!el) return
    // Só para de acompanhar se o usuário subiu; a rolagem suave do próprio app só desce.
    if (el.scrollTop < ultimoTopo.current - 2) noFim.current = false
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 30) noFim.current = true
    ultimoTopo.current = el.scrollTop
  }

  async function enviar(evento: React.FormEvent): Promise<void> {
    evento.preventDefault()
    if (!comando.trim()) return
    aoErro(null)
    const r = await window.api.enviarComando(comando)
    if (!r.ok) return aoErro(r.erro)
    const h = await window.api.adicionarAoHistorico(comando)
    if (h.ok) setHistorico(h.valor.historico)
    setComando('')
    setPos(null)
    setSugestoes({ inicio: 0, opcoes: [] })
  }

  const aceita = estado === 'ligando' || estado === 'ligado'

  return (
    <div
      data-console-tv={tv ? '' : undefined}
      className={
        tv
          ? 'crt flex min-h-0 min-w-0 flex-1 flex-col font-mono'
          : 'flex min-h-0 flex-1 flex-col overflow-hidden rounded-(--raio-pequeno) border border-borda bg-console font-mono text-meta'
      }
      style={tv ? { fontSize: tv.fonte } : undefined}
    >
      {tv?.topo}
      <div
        ref={caixa}
        onScroll={aoRolar}
        role="log"
        aria-label={t('console.consoleDoServidor')}
        className={`min-h-0 flex-1 overflow-auto break-all whitespace-pre-wrap ${tv ? 'crt-log' : 'p-3'}`}
      >
        {!tv && <ArteHubSquare onde="console" />}
        {linhas.map((l) => (
          <div
            key={l.n}
            className={`${corDaLinha(l.texto)} ${l.n > ultimaDoHistorico ? 'anim-linha' : ''}`}
          >
            {l.texto}
          </div>
        ))}
        {tv && !linhas.length && tv.vazia}
      </div>
      <form
        ref={formulario}
        onSubmit={enviar}
        className={
          tv
            ? 'crt-prompt flex items-center gap-2'
            : 'flex h-10 items-center gap-2 border-t border-linha px-3 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-accent'
        }
      >
        {/* Sugestões e favoritos abrem na camada flutuante (acima do campo; descem se não couber). */}
        <Flutuante
          ancora={campoComando}
          aberto={sugestoes.opcoes.length > 0}
          aoFechar={() => setSugestoes({ inicio: 0, opcoes: [] })}
          lado="cima"
        >
          <ul
            id="sugestoes-console"
            role="listbox"
            aria-label={t('console.sugestoes')}
            className="max-h-64 min-w-56 rounded-(--raio-pequeno) border border-borda bg-console py-1 font-mono text-meta shadow-xl"
          >
            {sugestoes.opcoes.map((o, i) => (
              <li key={o} role="option" aria-selected={i === escolhida}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    completar(o)
                  }}
                  className={`w-full px-3 py-0.5 text-left ${i === escolhida ? 'bg-panel-2 text-on-dark' : 'text-console-muted'}`}
                >
                  {o}
                </button>
              </li>
            ))}
            <li className="px-3 pt-1 text-selo text-console-muted">
              {t('console.tabCompletaEscolheEscFecha')}
            </li>
          </ul>
        </Flutuante>
        <Flutuante
          ancora={formulario}
          aberto={lista}
          aoFechar={() => setLista(false)}
          lado="cima"
          alinhar="fim"
          role="dialog"
          rotulo={t('console.comandosFavoritosEHistorico')}
        >
          <div className="flex w-96 max-w-[calc(100vw-16px)] flex-col rounded-(--raio-pequeno) border border-borda bg-console p-2 font-mono text-selo shadow-xl">
            <p className="px-1 pb-1 font-sans text-meta font-semibold text-console-muted">
              {t('console.favoritos')}
            </p>
            {!favoritos.length && (
              <p className="px-1 pb-2 text-console-muted">
                {t('console.nenhumAindaUseNoHistorico')}
              </p>
            )}
            {favoritos.map((f) => (
              <div key={f} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => favoritar(f, false)}
                  aria-label={t('console.tirarDosFavoritos')}
                  className="text-warning"
                >
                  <IconeFavorito cheio className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    digitar(f)
                    setLista(false)
                  }}
                  className="min-w-0 flex-1 truncate px-1 py-0.5 text-left text-on-dark hover:bg-panel-2"
                >
                  {f}
                </button>
              </div>
            ))}
            <p className="px-1 pt-2 pb-1 font-sans text-meta font-semibold text-console-muted">
              {t('console.historico')}
            </p>
            {[...historico]
              .reverse()
              .slice(0, 20)
              .map((h) => (
                <div key={h} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => favoritar(h, !favoritos.includes(h))}
                    aria-label={
                      favoritos.includes(h)
                        ? t('console.tirarDosFavoritos')
                        : t('console.salvarNosFavoritos')
                    }
                    className={favoritos.includes(h) ? 'text-warning' : 'text-console-muted'}
                  >
                    <IconeFavorito cheio={favoritos.includes(h)} className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      digitar(h)
                      setLista(false)
                    }}
                    className="min-w-0 flex-1 truncate px-1 py-0.5 text-left text-console-muted hover:bg-panel-2 hover:text-on-dark"
                  >
                    {h}
                  </button>
                </div>
              ))}
          </div>
        </Flutuante>
        <span aria-hidden="true" className={tv ? 'crt-ambar' : 'text-console-muted'}>
          &gt;
        </span>
        {tv && aceita && (
          // O cursor de bloco do terminal, logo depois do texto (some com o campo em foco).
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[8px] left-[1.4em] overflow-hidden whitespace-pre"
          >
            <span className="invisible">{comando}</span>
            <span className="crt-cursor" />
          </span>
        )}
        <input
          ref={campoComando}
          aria-controls={sugestoes.opcoes.length ? 'sugestoes-console' : undefined}
          aria-expanded={sugestoes.opcoes.length > 0}
          role="combobox"
          value={comando}
          onChange={(e) => digitar(e.target.value)}
          onKeyDown={teclas}
          onBlur={() => setTimeout(() => setSugestoes({ inicio: 0, opcoes: [] }), 150)}
          autoComplete="off"
          aria-autocomplete="list"
          disabled={!aceita}
          placeholder={
            aceita ? t('console.digiteUmComandoEAperte') : t('console.ligueOServidorParaUsar')
          }
          aria-label={t('console.comandoDoServidor')}
          className={`h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-console-muted disabled:opacity-60 ${tv ? 'crt-campo' : 'text-on-dark'}`}
        />
        <button
          type="button"
          aria-expanded={lista}
          onClick={() => setLista(!lista)}
          title={t('console.comandosFavoritosEHistorico')}
          className="shrink-0 px-1 text-console-muted hover:text-on-dark"
        >
          <IconeFavorito className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />
          {t('console.favoritos2')}
        </button>
      </form>
    </div>
  )
}
