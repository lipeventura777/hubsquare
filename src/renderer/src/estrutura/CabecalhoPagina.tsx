import { Fragment, useRef } from 'react'
import { Icone } from '../icones'
import type { NomeIcone } from '../icones/formas'
import { Abas, escolherComFoco } from '../componentes/ui'
import { tNome } from '../../../shared/i18n'

// Passo 54: cabeçalho único de página (ESPEC-UI seção 5). Caminho quando há nível acima, título
// em --fonte-titulo, ações principais à direita e, se a página tiver, a linha de abas embaixo.
// Substitui o cabeçalho fixo de 80 px.

export interface PassoDoCaminho {
  nome: string
  aoClicar: () => void
}

export function CabecalhoPagina({
  titulo,
  caminho = [],
  voltar,
  icone,
  detalhe,
  acoes,
  abas,
  aba,
  aoEscolherAba
}: {
  titulo: string
  caminho?: PassoDoCaminho[]
  voltar?: React.ReactNode // Passo 60: a faixa "Voltar para" do Explorar travado, no lugar do caminho
  icone?: React.ReactNode
  detalhe?: React.ReactNode // linha embaixo do título (estado, etiquetas)
  acoes?: React.ReactNode
  abas?: { id: string; nome: string; marca?: React.ReactNode }[]
  aba?: string
  aoEscolherAba?: (aba: string) => void
}): React.JSX.Element {
  return (
    <header data-testid="cabecalho-pagina" className="flex shrink-0 flex-col gap-4 pt-8">
      {voltar && <div className="-mt-3 -mb-2 flex min-w-0">{voltar}</div>}
      {caminho.length > 0 && (
        <nav aria-label={titulo} className="-mb-1">
          <ol className="flex min-w-0 items-center gap-2 text-sm text-texto-suave">
            {caminho.map((p) => (
              <li key={p.nome} className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={p.aoClicar}
                  className="truncate underline underline-offset-4 passar:text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque"
                >
                  {p.nome}
                </button>
                <span aria-hidden="true">/</span>
              </li>
            ))}
            <li aria-current="page" className="min-w-0 truncate text-texto">
              {titulo}
            </li>
          </ol>
        </nav>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
        {icone && <span className="shrink-0">{icone}</span>}
        <div className="min-w-0 flex-1">
          <h1
            title={titulo}
            className="truncate font-(family-name:--fonte-titulo) text-titulo leading-tight font-bold text-texto"
          >
            {titulo}
          </h1>
          {detalhe && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">{detalhe}</div>
          )}
        </div>
        {acoes && <div className="flex shrink-0 flex-wrap items-center gap-3">{acoes}</div>}
      </div>
      {abas && abas.length > 0 && aba && aoEscolherAba && (
        <Abas rotulo={titulo} abas={abas} ativa={aba} aoEscolher={aoEscolherAba} />
      )}
    </header>
  )
}

// Divisões dentro de uma aba (o que antes era a segunda fileira de abas): etiquetas, nunca outra
// linha de abas (ESPEC-UI seção 5). Continuam sendo um tablist para o teclado e o leitor de tela.
export function Divisoes({
  rotulo,
  divisoes,
  ativa,
  aoEscolher,
  marcas = {}
}: {
  rotulo: string
  divisoes: readonly string[]
  ativa: string | undefined
  aoEscolher: (d: string) => void
  marcas?: Partial<Record<string, React.ReactNode>>
}): React.JSX.Element | null {
  const lista = useRef<HTMLDivElement>(null)
  if (divisoes.length < 2) return null
  return (
    <div
      ref={lista}
      role="tablist"
      aria-label={rotulo}
      onKeyDown={(e) => setas(e, divisoes, ativa, aoEscolher, lista.current, 'horizontal')}
      className="flex shrink-0 flex-wrap gap-2"
    >
      {divisoes.map((d) => {
        const ativo = d === ativa
        return (
          <button
            key={d}
            type="button"
            role="tab"
            data-secao={d}
            aria-selected={ativo}
            tabIndex={ativo ? 0 : -1}
            onClick={() => aoEscolher(d)}
            className={`inline-flex h-[max(36px,2.4rem)] items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-(--dur-fast) apertar:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque ${
              ativo
                ? 'border-texto bg-texto text-superficie'
                : 'border-borda bg-(--superficie) text-texto passar:bg-superficie-2'
            }`}
          >
            {tNome(d)}
            {marcas[d]}
          </button>
        )
      })}
    </div>
  )
}

// Lista de seções à esquerda (Configurações): 230 px num poço, a ativa em --sel (Passo 74). Com o
// contêiner /config estreito (janela pequena), vira uma linha de abas no topo; as setas valem
// nos dois sentidos.
export function ListaDeSecoes({
  rotulo,
  secoes,
  ativa,
  aoEscolher,
  marcas = {},
  icones
}: {
  rotulo: string
  secoes: readonly string[]
  ativa: string | undefined
  aoEscolher: (s: string) => void
  marcas?: Partial<Record<string, React.ReactNode>>
  // Ícone de cada seção (Configurações do app). Com ícones, a última seção fica depois de um sulco.
  icones?: Partial<Record<string, NomeIcone>>
}): React.JSX.Element {
  const lista = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={lista}
      role="tablist"
      aria-label={rotulo}
      data-testid="lista-de-secoes"
      onKeyDown={(e) => setas(e, secoes, ativa, aoEscolher, lista.current, 'ambas')}
      className="poco flex shrink-0 flex-row flex-wrap gap-0.5 self-start p-1.5 @min-[56rem]/config:w-(--largura-secoes) @min-[56rem]/config:flex-col @min-[56rem]/config:flex-nowrap"
    >
      {secoes.map((s, n) => {
        const ativo = s === ativa
        const nome = icones?.[s]
        return (
          <Fragment key={s}>
            {icones && n > 0 && n === secoes.length - 1 && (
              <span
                aria-hidden="true"
                className="sulco-95 mx-1 my-1.5 hidden @min-[56rem]/config:block"
              />
            )}
            <button
              key={s}
              type="button"
              role="tab"
              data-secao={s}
              aria-selected={ativo}
              tabIndex={ativo ? 0 : -1}
              onClick={() => aoEscolher(s)}
              className={`flex min-h-(--alvo) items-center gap-2.5 px-2.5 text-left text-secundario font-semibold ${
                ativo ? 'bg-(--sel) text-(--sel-texto)' : 'text-texto passar:bg-superficie-2'
              }`}
            >
              {nome && <Icone nome={nome} className="h-[1.2rem] w-[1.2rem] shrink-0" />}
              <span className="min-w-0 flex-1 truncate">{tNome(s)}</span>
              {marcas[s]}
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}

// Setas do teclado entre as divisões (o foco vai junto), Home e End.
function setas(
  e: React.KeyboardEvent,
  itens: readonly string[],
  ativa: string | undefined,
  aoEscolher: (s: string) => void,
  lista: HTMLElement | null,
  direcao: 'horizontal' | 'vertical' | 'ambas'
): void {
  const i = Math.max(0, itens.indexOf(ativa ?? ''))
  const depois =
    (direcao !== 'vertical' && e.key === 'ArrowRight') ||
    (direcao !== 'horizontal' && e.key === 'ArrowDown')
  const antes =
    (direcao !== 'vertical' && e.key === 'ArrowLeft') ||
    (direcao !== 'horizontal' && e.key === 'ArrowUp')
  const n = depois
    ? (i + 1) % itens.length
    : antes
      ? (i - 1 + itens.length) % itens.length
      : e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? itens.length - 1
          : -1
  if (n < 0) return
  e.preventDefault()
  escolherComFoco(lista, n, `[data-secao="${itens[n]}"]`, () => aoEscolher(itens[n]))
}
