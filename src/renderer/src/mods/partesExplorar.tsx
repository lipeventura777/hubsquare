import { IconeFechar, IconeRecolher } from '../icones'
import { useState } from 'react'
import { Botao, CaixaSelecao, Campo, Selecao } from '../componentes/ui'
import { IconeProjeto } from './TelaMods'
import { t } from '../../../shared/i18n'

// Peças do Explorar (Fase 23), usadas também pela aba Instalados (Fase 23.2):
// abas por tipo, barra de busca, etiquetas de filtro, painel de filtros, cards e esqueleto.

// Preferência do usuário guardada no navegador (ex.: grade ou lista).
// eslint-disable-next-line react-refresh/only-export-components
export function usePreferencia(chave: string, padrao: string): [string, (v: string) => void] {
  const [valor, setValor] = useState(() => {
    try {
      return localStorage.getItem(chave) ?? padrao
    } catch {
      return padrao
    }
  })
  return [
    valor,
    (v) => {
      setValor(v)
      try {
        localStorage.setItem(chave, v)
      } catch {
        // sem armazenamento: a escolha vale só até fechar o app
      }
    }
  ]
}

// "« Filtros", busca, ordenação e "Grade | Lista".
export function BarraDeBusca<O extends string>({
  painel,
  aoAlternarPainel,
  termo,
  aoMudarTermo,
  aoProcurar,
  rotuloBusca,
  ordens,
  ordem,
  aoOrdenar,
  vista,
  aoMudarVista
}: {
  painel: boolean
  aoAlternarPainel: () => void
  termo: string
  aoMudarTermo: (t: string) => void
  aoProcurar?: () => void // sem ele, a busca filtra enquanto digita (sem botão Procurar)
  rotuloBusca: string
  ordens: { valor: O; rotulo: string }[]
  ordem: O
  aoOrdenar: (o: O) => void
  vista?: string
  aoMudarVista?: (v: string) => void // sem ele, some o "Grade | Lista" (Conteúdo só tem linhas)
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Botao aria-expanded={painel} onClick={aoAlternarPainel}>
        {painel && <IconeRecolher className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />}
        {t('partesExplorar.filtros')}
        {!painel && (
          <IconeRecolher className="ml-1 inline h-[1em] w-[1em] align-[-0.125em] rotate-180" />
        )}
      </Botao>
      <form
        className="flex min-w-[16rem] flex-1 gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          aoProcurar?.()
        }}
      >
        <Campo
          aria-label={rotuloBusca}
          placeholder={rotuloBusca}
          value={termo}
          maxLength={100}
          onChange={(e) => aoMudarTermo(e.target.value)}
          className="flex-1"
        />
        {aoProcurar && (
          <Botao variante="primario" type="submit">
            {t('partesExplorar.procurar')}
          </Botao>
        )}
      </form>
      <Selecao
        aria-label={t('partesExplorar.ordenarPor')}
        value={ordem}
        onChange={(e) => aoOrdenar(e.target.value as O)}
        className="w-56"
      >
        {ordens.map((o) => (
          <option key={o.valor} value={o.valor}>
            {t('partesExplorar.ordenar', { rotulo: o.rotulo })}
          </option>
        ))}
      </Selecao>
      {aoMudarVista && (
        <div role="group" aria-label={t('partesExplorar.mostrarResultadosEm')} className="flex">
          {(['grade', 'lista'] as const).map((v) => (
            <Botao
              key={v}
              tamanho="pequeno"
              variante={vista === v ? 'primario' : 'secundario'}
              aria-pressed={vista === v}
              onClick={() => aoMudarVista(v)}
            >
              {v === 'grade' ? t('partesExplorar.grade') : t('partesExplorar.lista')}
            </Botao>
          ))}
        </div>
      )}
    </div>
  )
}

export function EtiquetasDeFiltro({
  itens,
  aoLimpar
}: {
  itens: { rotulo: string; aoTirar: () => void }[]
  aoLimpar: () => void
}): React.JSX.Element | null {
  if (!itens.length) return null
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label={t('partesExplorar.filtrosAtivos')}
    >
      {itens.map((e) => (
        <button
          key={e.rotulo}
          type="button"
          onClick={e.aoTirar}
          aria-label={t('partesExplorar.tirarOFiltro', { rotulo: e.rotulo })}
          className="flex h-7 items-center gap-2 border border-linha bg-panel-2 px-2 text-xs transition-colors duration-(--dur-fast) hover:border-muted"
        >
          {e.rotulo} <IconeFechar className="h-3 w-3" />
        </button>
      ))}
      <button type="button" className="text-xs text-accent underline" onClick={aoLimpar}>
        {t('partesExplorar.limparFiltros')}
      </button>
    </div>
  )
}

export function PainelDeFiltros({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <aside
      aria-label={t('partesExplorar.filtros3')}
      className="anim-item flex w-60 shrink-0 flex-col gap-5 border border-linha bg-panel p-4"
    >
      {children}
    </aside>
  )
}

export function GrupoFiltro({
  titulo,
  children
}: {
  titulo: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-2 text-meta font-semibold text-texto-suave">{titulo}</legend>
      {children}
    </fieldset>
  )
}

// Colunas pela largura da área dos resultados (container), não da janela.
const GRADE = 'grid grid-cols-1 gap-3 @min-[34rem]:grid-cols-2 @min-[52rem]:grid-cols-3'

// Colunas da lista: nome com a descrição, downloads e o que fica à direita (fonte e Instalar).
const COLUNAS_LISTA = 'minmax(0,1fr) 7rem 17rem'

export function ListaDeCards({
  vista,
  children
}: {
  vista: string
  children: React.ReactNode
}): React.JSX.Element {
  if (vista === 'grade') return <ul className={GRADE}>{children}</ul>
  return (
    <div className="poco flex flex-col">
      <div className="cab-95" style={{ gridTemplateColumns: COLUNAS_LISTA }}>
        <span>{t('partesExplorar.colunaNome')}</span>
        <span>{t('partesExplorar.colunaDownloads')}</span>
        <span aria-hidden="true" />
      </div>
      <ul>{children}</ul>
    </div>
  )
}

export function Etiqueta({
  tom = 'neutro',
  children
}: {
  tom?: 'accent' | 'aviso' | 'neutro'
  children: React.ReactNode
}): React.JSX.Element {
  const cor =
    tom === 'accent'
      ? 'bg-accent text-accent-text'
      : tom === 'aviso'
        ? 'bg-warning text-(--text-on-light)'
        : 'bg-panel-2 text-muted'
  return <span className={`px-1.5 py-0.5 text-xs ${cor}`}>{children}</span>
}

// Card de projeto (seção 6.22.1). O card abre os detalhes; seleção e ações são opcionais
// (aba Instalados) e ficam fora do botão principal.
export function CardProjeto({
  icone,
  titulo,
  linha,
  descricao,
  etiquetas,
  vista,
  aoAbrir,
  selecao,
  acoes,
  pe,
  coluna,
  marcado = false
}: {
  icone: string | null
  titulo: string
  linha: string
  descricao?: string
  etiquetas?: React.ReactNode
  vista: string
  aoAbrir: () => void
  selecao?: { marcada: boolean; aoMudar: (v: boolean) => void }
  acoes?: React.ReactNode
  marcado?: boolean // Passo 71b: o card escolhido para criar (borda e texto, não só cor)
  pe?: React.ReactNode // Passo 56: onde roda e Instalar (embaixo na grade, à direita na lista)
  coluna?: React.ReactNode // Passo 74b: na lista, o valor da coluna do meio (os downloads)
}): React.JSX.Element {
  const grade = vista === 'grade'
  // Passo 74b (Bancada 95): na lista, uma linha da tabela com cabeçalho (CabecalhoDaLista).
  if (!grade) {
    return (
      <li
        className={`linha-95 anim-item ${marcado ? 'font-semibold' : ''}`}
        data-escolhida={marcado || undefined}
        style={{ gridTemplateColumns: COLUNAS_LISTA }}
      >
        <div className="flex min-w-0 items-center gap-3 py-1.5">
          {selecao && (
            <CaixaSelecao marcada={selecao.marcada} aoMudar={selecao.aoMudar}>
              <span className="sr-only">{t('partesExplorar.selecionar', { titulo })}</span>
            </CaixaSelecao>
          )}
          <button
            type="button"
            onClick={aoAbrir}
            className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque"
          >
            <IconeProjeto url={icone} titulo={titulo} tam={36} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-corpo font-bold" title={titulo}>
                {titulo}
              </span>
              {/* A linha (autor, downloads, seguidores) segue no nome do botão. */}
              {descricao !== undefined && <span className="sr-only"> {linha}</span>}
              <span className="truncate text-meta opacity-85" title={descricao ?? linha}>
                {descricao ?? linha}
              </span>
            </span>
          </button>
        </div>
        <span className="truncate text-corpo tabular-nums" title={linha}>
          {coluna}
        </span>
        <div className="flex min-w-0 items-center justify-end gap-2">
          {etiquetas}
          {acoes}
          {pe}
        </div>
      </li>
    )
  }
  return (
    <li className="anim-item">
      <div
        className={`flex h-full gap-3 transition-colors duration-(--dur-fast) ${
          grade
            ? `flex-col rounded-(--raio-item) border bg-superficie p-4 ${marcado ? 'border-2 border-accent' : 'border-borda passar:border-texto-suave'}`
            : `items-center px-3 py-2 hover:bg-panel-2 ${marcado ? 'border-l-4 border-accent bg-panel-2' : ''}`
        }`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {selecao && (
            <span className={grade ? 'pt-0.5' : 'self-center'}>
              <CaixaSelecao marcada={selecao.marcada} aoMudar={selecao.aoMudar}>
                <span className="sr-only">{t('partesExplorar.selecionar', { titulo })}</span>
              </CaixaSelecao>
            </span>
          )}
          <button
            type="button"
            onClick={aoAbrir}
            className={`flex min-w-0 flex-1 gap-3 text-left ${grade ? '' : 'items-center'}`}
          >
            <IconeProjeto url={icone} titulo={titulo} tam={grade ? 56 : 40} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="truncate text-sm font-bold" title={titulo}>
                {titulo}
              </p>
              <p className="truncate text-xs text-muted" title={linha}>
                {linha}
              </p>
              {descricao && (
                <p className={`text-meta ${grade ? 'line-clamp-2' : 'truncate'}`}>{descricao}</p>
              )}
              {grade && etiquetas && (
                <div className="mt-1 flex flex-wrap items-center gap-1">{etiquetas}</div>
              )}
            </div>
          </button>
        </div>
        {(acoes || pe || (!grade && etiquetas)) && (
          <div
            className={`flex shrink-0 items-center gap-2 ${grade ? (pe ? 'justify-between' : 'justify-end') : ''}`}
          >
            {!grade && etiquetas}
            {acoes}
            {pe}
          </div>
        )}
      </div>
    </li>
  )
}

export function EsqueletoDeCards({
  vista,
  quantos = 6
}: {
  vista: string
  quantos?: number
}): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label={t('partesExplorar.carregando')}
      data-esqueleto
      className={vista === 'grade' ? GRADE : 'flex flex-col gap-2'}
    >
      {Array.from({ length: quantos }, (_, i) => (
        <div
          key={i}
          className={`anim-esqueleto bg-panel-2 ${vista === 'grade' ? 'h-[7.4667rem]' : 'h-14'}`}
        />
      ))}
    </div>
  )
}
