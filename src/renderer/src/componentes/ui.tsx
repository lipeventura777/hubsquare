import { IconeFechar, IconeOk, IconeSeta } from '../icones'
import {
  Children,
  Fragment,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { flushSync } from 'react-dom'
import { Flutuante } from './Flutuante'
import { LinhaContexto } from './contextosConfiguracoes'
import { botaoIcone, campo, classesBotao, type Variante } from './estilos'
import { t } from '../../../shared/i18n'

// Componentes base (DESIGN.md seção 5). Cores só pelos tokens por função; medidas em rem.
// Estados de todos: normal, passar o mouse, foco (anel --foco), pressionado, desabilitado e
// carregando. Um desabilitado diz o motivo pelo title (dica) ou num texto ao lado.

type PropsBotao = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante
  tamanho?: 'normal' | 'pequeno' | 'grande'
  carregando?: boolean // mostra o giro, fica sem clique e avisa o leitor de tela (aria-busy)
}

export function Botao({
  variante = 'secundario',
  tamanho = 'normal',
  className = '',
  type = 'button',
  carregando = false,
  disabled,
  children,
  ...resto
}: PropsBotao): React.JSX.Element {
  return (
    <button
      type={type}
      className={`${classesBotao(variante, tamanho)} ${className}`}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      {...resto}
    >
      {carregando && <Giro />}
      {children}
    </button>
  )
}

// Botão só com ícone: quadrado de 40 px, o nome vai no aria-label e na dica.
export function BotaoIcone({
  rotulo,
  className = '',
  type = 'button',
  ...resto
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { rotulo: string }): React.JSX.Element {
  return (
    <button
      type={type}
      aria-label={rotulo}
      title={resto.title ?? rotulo}
      className={`${botaoIcone} ${className}`}
      {...resto}
    />
  )
}

// Giro de carregando: um anel que roda. Com "Reduzir animações" ele roda mais devagar (main.css).
export function Giro({ className = '' }: { className?: string }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`giro inline-block h-[1em] w-[1em] shrink-0 rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  )
}

// Caixa de seleção (várias escolhas): quadrada e afundada, com ✓ quando marcada. O rádio é redondo.
export function CaixaSelecao({
  marcada,
  aoMudar,
  children,
  disabled,
  motivo,
  estado
}: {
  marcada: boolean
  aoMudar: (marcada: boolean) => void
  children: React.ReactNode
  disabled?: boolean
  motivo?: string // por que está desabilitada (dica)
  estado?: string // só a vitrine: mostra um estado parado (data-estado)
}): React.JSX.Element {
  return (
    <label
      data-estado={estado}
      title={disabled ? motivo : undefined}
      // relative: o input invisível (sr-only) fica dentro do label e rola junto com a página.
      className={`group relative flex min-h-(--alvo) items-center gap-3 text-corpo ${disabled ? 'opacity-55' : 'cursor-pointer'}`}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={marcada}
        disabled={disabled}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="caixa-95 flex h-[1.2rem] w-[1.2rem] shrink-0 items-center justify-center peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco [&>svg]:invisible peer-checked:[&>svg]:visible"
      >
        <IconeOk className="h-[0.8rem] w-[0.8rem]" />
      </span>
      <span>{children}</span>
    </label>
  )
}

// Interruptor: trilho quadrado de 36 × 20 px num alvo de 40 px de altura (Bancada 95). Desligado:
// trilho neutro (--interruptor-desligado) com a alça em --texto-suave. Ligado: --play, com a alça no
// tom do poço. Vermelho nunca.
export function Interruptor({
  ligado,
  aoMudar,
  rotulo,
  disabled,
  motivo,
  estado
}: {
  ligado: boolean
  aoMudar: (ligado: boolean) => void
  rotulo: string
  disabled?: boolean
  motivo?: string // por que está desabilitado (dica)
  estado?: string // só a vitrine: mostra um estado parado (data-estado)
}): React.JSX.Element {
  const linha = useContext(LinhaContexto)
  return (
    <button
      type="button"
      data-estado={estado}
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      aria-describedby={linha?.explicacao}
      title={disabled ? motivo : undefined}
      disabled={disabled}
      onClick={() => aoMudar(!ligado)}
      className="group inline-flex h-(--alvo) shrink-0 items-center disabled:cursor-not-allowed disabled:opacity-55"
    >
      <span
        aria-hidden="true"
        className={`relative flex h-[1.3333rem] w-[2.4rem] items-center border transition-colors duration-(--dur-base) ease-(--ease-entrada) ${
          ligado
            ? 'border-play bg-play'
            : 'border-borda-campo bg-interruptor-desligado group-enabled:grupo-passar:border-texto-suave'
        }`}
      >
        <span
          className={`absolute left-[0.1333rem] h-[0.9333rem] w-[0.9333rem] transition-[transform,background-color] duration-(--dur-base) ease-(--ease-entrada) ${
            ligado ? 'translate-x-[1.0667rem] bg-(--poco)' : 'translate-x-0 bg-texto-suave'
          }`}
        />
      </span>
    </button>
  )
}

// Linha de configuração: rótulo de 16 px e explicação de 14 px à esquerda, interruptor à direita.
export function LinhaControle({
  icone,
  rotulo,
  ligado,
  aoMudar,
  disabled,
  children
}: {
  icone?: React.ReactNode
  rotulo: string
  ligado: boolean
  aoMudar: (ligado: boolean) => void
  disabled?: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-h-12 items-center gap-3 rounded-(--raio-pequeno) bg-panel-2 px-4 py-2">
      {icone && <span className="shrink-0 text-accent">{icone}</span>}
      <div className="min-w-0 flex-1">
        <div className="text-[1.0667rem] font-semibold">{rotulo}</div>
        {children && <div className="text-secundario text-muted">{children}</div>}
      </div>
      <Interruptor ligado={ligado} aoMudar={aoMudar} rotulo={rotulo} disabled={disabled} />
    </div>
  )
}

// Rádio (escolha única): redondo, com o ponto no meio quando marcado. Nunca o desenho da caixa.
export function OpcaoRadio({
  nome,
  marcada,
  aoEscolher,
  children,
  disabled,
  estado
}: {
  nome: string
  marcada: boolean
  aoEscolher: () => void
  children: React.ReactNode
  disabled?: boolean
  estado?: string // só a vitrine: mostra um estado parado (data-estado)
}): React.JSX.Element {
  return (
    <label
      data-estado={estado}
      className={`group relative flex min-h-(--alvo) items-center gap-3 text-corpo ${disabled ? 'opacity-55' : 'cursor-pointer'}`}
    >
      <input
        type="radio"
        name={nome}
        className="peer sr-only"
        checked={marcada}
        disabled={disabled}
        onChange={aoEscolher}
      />
      <span
        aria-hidden="true"
        className="radio-95 flex h-[1.2rem] w-[1.2rem] shrink-0 items-center justify-center peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco [&>span]:invisible peer-checked:[&>span]:visible"
      >
        <span className="h-[0.5333rem] w-[0.5333rem] rounded-full bg-texto" />
      </span>
      <span>{children}</span>
    </label>
  )
}

// Seletor segmentado (Fonte, Tipo de conteúdo, Tamanho da interface): fundo --superficie-2 e a
// opção ativa em --superficie. Teclado: setas entre as opções (como um grupo de rádio).
export function Segmentado<T extends string | number>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  className = ''
}: {
  rotulo: string
  // Passo 60: ícone antes do nome, algo depois dele (ex.: "em breve") e o motivo de uma opção
  // apagada (fica fora das setas e do clique; o motivo vai na dica e para o leitor de tela).
  opcoes: {
    valor: T
    nome: string
    icone?: React.ReactNode
    extra?: React.ReactNode
    motivo?: string
  }[]
  valor: T
  aoMudar: (v: T) => void
  className?: string
}): React.JSX.Element {
  const grupo = useRef<HTMLDivElement>(null)
  const linha = useContext(LinhaContexto)
  function teclas(e: React.KeyboardEvent): void {
    const passo =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0
    if (!passo) return
    e.preventDefault()
    let n = opcoes.findIndex((o) => o.valor === valor)
    for (let i = 0; i < opcoes.length; i++) {
      n = (n + passo + opcoes.length) % opcoes.length
      if (!opcoes[n].motivo) break
    }
    if (opcoes[n].motivo) return
    aoMudar(opcoes[n].valor)
    grupo.current?.querySelectorAll<HTMLButtonElement>('[role=radio]')[n]?.focus()
  }
  return (
    <div
      ref={grupo}
      role="radiogroup"
      aria-label={rotulo}
      aria-describedby={linha?.explicacao}
      onKeyDown={teclas}
      className={`inline-flex rounded-(--raio-pequeno) bg-superficie-2 p-1 ${className}`}
    >
      {opcoes.map((o) => {
        const ativa = o.valor === valor
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={ativa}
            aria-disabled={o.motivo ? true : undefined}
            aria-description={o.motivo}
            title={o.motivo}
            tabIndex={ativa ? 0 : -1}
            onClick={() => !o.motivo && aoMudar(o.valor)}
            className={`inline-flex h-[max(32px,2.1333rem)] items-center gap-2 rounded-(--raio-controle-pequeno) px-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-(--dur-fast) ${
              ativa
                ? 'bg-superficie text-texto shadow-sm'
                : o.motivo
                  ? 'cursor-not-allowed text-texto-suave'
                  : 'text-texto-suave passar:text-texto'
            }`}
          >
            {o.icone}
            <span className={o.motivo ? 'opacity-70' : undefined}>{o.nome}</span>
            {o.extra}
          </button>
        )
      })}
    </div>
  )
}

// Abas de página: linha com sublinhado de 2 px em --destaque na ativa, 44 px de altura e setas do
// teclado entre as abas (a aba ativa é a única no Tab).
// Setas numa lista de abas: escolhe e leva o foco junto. Quando a escolha monta a página de novo
// (App.tsx, Conteudo), a lista antiga some e o foco vai para o botão escolhido na lista nova.
// eslint-disable-next-line react-refresh/only-export-components -- anda junto com as abas
export function escolherComFoco(
  lista: HTMLElement | null,
  n: number,
  novo: string,
  escolher: () => void
): void {
  flushSync(escolher)
  const alvo = lista?.isConnected
    ? lista.querySelectorAll<HTMLElement>('[role=tab]')[n]
    : document.querySelector<HTMLElement>(`[role=tab][aria-selected=true]${novo}`)
  alvo?.focus()
}

export function Abas<T extends string>({
  abas,
  ativa,
  aoEscolher,
  rotulo,
  ficha = false
}: {
  abas: { id: T; nome: string; contador?: number; marca?: React.ReactNode }[]
  ativa: T
  aoEscolher: (t: T) => void
  rotulo: string
  ficha?: boolean // Passo 74b: abas em ficha da Bancada 95 (a aberta cola na folha embaixo)
}): React.JSX.Element {
  const lista = useRef<HTMLDivElement>(null)
  function teclas(e: React.KeyboardEvent): void {
    const i = abas.findIndex((a) => a.id === ativa)
    const n =
      e.key === 'ArrowRight'
        ? (i + 1) % abas.length
        : e.key === 'ArrowLeft'
          ? (i - 1 + abas.length) % abas.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? abas.length - 1
              : -1
    if (n < 0) return
    e.preventDefault()
    escolherComFoco(lista.current, n, `[data-aba="${abas[n].id}"]`, () => aoEscolher(abas[n].id))
  }
  return (
    <div
      ref={lista}
      role="tablist"
      aria-label={rotulo}
      onKeyDown={teclas}
      className={
        ficha
          ? 'fichas shrink-0 flex-wrap *:shrink-0'
          : 'flex h-[max(44px,2.9333rem)] shrink-0 items-stretch gap-6 overflow-x-auto border-b border-borda [scrollbar-width:none] *:shrink-0'
      }
    >
      {abas.map((a) => {
        const ativo = a.id === ativa
        return (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={ativo}
            tabIndex={ativo ? 0 : -1}
            data-aba={a.id}
            onClick={() => aoEscolher(a.id)}
            className={
              ficha
                ? 'flex items-center gap-2 text-corpo focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-destaque'
                : `-mb-px flex items-center gap-2 border-b-2 text-corpo transition-colors duration-(--dur-fast) ${
                    ativo
                      ? 'border-destaque font-semibold text-texto'
                      : 'border-transparent text-texto-suave passar:text-texto'
                  }`
            }
          >
            {a.nome}
            {a.contador !== undefined && <Selo>{a.contador}</Selo>}
            {a.marca}
          </button>
        )
      })}
    </div>
  )
}

// Selo: 12 px, raio 999. Tons: neutro, destaque (sucesso), play, aviso e perigo.
export function Selo({
  tom = 'neutro',
  children,
  className = ''
}: {
  tom?: 'neutro' | 'destaque' | 'play' | 'aviso' | 'perigo'
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  const cor = {
    neutro: 'bg-superficie-2 text-texto',
    destaque: 'bg-[color-mix(in_srgb,var(--destaque)_16%,var(--superficie))] text-destaque',
    play: 'bg-[color-mix(in_srgb,var(--play)_16%,var(--superficie))] text-play',
    aviso: 'bg-[color-mix(in_srgb,var(--aviso)_16%,var(--superficie))] text-aviso',
    perigo: 'bg-[color-mix(in_srgb,var(--perigo)_16%,var(--superficie))] text-perigo'
  }[tom]
  return (
    <span
      className={`inline-flex h-[1.6rem] items-center rounded-full px-2.5 text-selo font-semibold tabular-nums ${cor} ${className}`}
    >
      {children}
    </span>
  )
}

// Etiqueta de filtro: selo clicável com contagem. A ativa fica invertida (fundo --texto).
export function EtiquetaFiltro({
  ativa,
  aoClicar,
  contagem,
  children
}: {
  ativa: boolean
  aoClicar: () => void
  contagem?: number
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={ativa}
      onClick={aoClicar}
      className={`inline-flex h-[max(36px,2.4rem)] items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-(--dur-fast) apertar:scale-[0.97] ${
        ativa
          ? 'border-texto bg-texto text-superficie'
          : 'border-borda bg-superficie text-texto passar:bg-superficie-2'
      }`}
    >
      {children}
      {contagem !== undefined && <span className="tabular-nums opacity-75">{contagem}</span>}
    </button>
  )
}

// Cartão: superfície com borda e raio de 13 px. "interativo": a borda clareia ao passar o mouse.
export function Cartao({
  interativo = false,
  escolhido = false,
  className = '',
  children
}: {
  interativo?: boolean
  escolhido?: boolean
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      className={`rounded-(--raio-item) border bg-superficie p-5 transition-colors duration-(--dur-fast) ${
        escolhido ? 'border-destaque' : 'border-borda'
      } ${interativo ? 'passar:border-borda-campo' : ''} ${className}`}
    >
      {children}
    </div>
  )
}

// Linha de lista: ícone, nome com a descrição, colunas e ações à direita. A linha inteira pode
// abrir alguma coisa (aoAbrir); as ações ficam fora desse clique.
export function LinhaLista({
  icone,
  titulo,
  descricao,
  colunas,
  acoes,
  aoAbrir,
  escolhida = false
}: {
  icone?: React.ReactNode
  titulo: string
  descricao?: React.ReactNode
  colunas?: React.ReactNode
  acoes?: React.ReactNode
  aoAbrir?: () => void
  escolhida?: boolean
}): React.JSX.Element {
  return (
    <div
      className={`relative flex min-h-[4.8rem] items-center gap-4 rounded-(--raio-item) border bg-superficie px-4 py-3 transition-colors duration-(--dur-fast) ${
        escolhida ? 'border-destaque' : 'border-borda'
      } ${aoAbrir ? 'passar:bg-superficie-2' : ''}`}
    >
      {icone && <span className="shrink-0">{icone}</span>}
      <div className="min-w-0 flex-1">
        {aoAbrir ? (
          <button
            type="button"
            onClick={aoAbrir}
            title={titulo}
            className="block max-w-full truncate text-left text-cartao font-bold after:absolute after:inset-0 after:rounded-(--raio-item)"
          >
            {titulo}
          </button>
        ) : (
          <p className="truncate text-cartao font-bold" title={titulo}>
            {titulo}
          </p>
        )}
        {descricao && <div className="truncate text-secundario text-muted">{descricao}</div>}
      </div>
      {colunas && <div className="flex shrink-0 items-center gap-8">{colunas}</div>}
      {acoes && <div className="relative z-10 flex shrink-0 items-center gap-2">{acoes}</div>}
    </div>
  )
}

// Telas de ajustes (seção 6.7): alinhadas à esquerda, margem de 40px, até 1480px (Fase V8).
// Passo 58: as seções ficam numa coluna só, separadas por uma linha (sem a caixa de antes).
// "largo" é para grades de cards, que já se espalham sozinhas.
export function PaginaAjustes({
  children,
  largo = false
}: {
  children: React.ReactNode
  largo?: boolean
}): React.JSX.Element {
  return (
    <div className="@container min-h-0 flex-1 overflow-auto">
      <div className={`coluna-pagina flex flex-col gap-10 py-8 ${largo ? '' : 'grade-de-secoes'}`}>
        {children}
      </div>
    </div>
  )
}

// Estado vazio: ícone, uma frase e a ação que resolve, centralizado na área.
export function EstadoVazio({
  icone,
  titulo,
  texto,
  children
}: {
  icone: React.ReactNode
  titulo: string
  texto?: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="estado-vazio flex flex-col items-center justify-center gap-3 py-16 text-center">
      <span aria-hidden="true" className="text-muted [&>svg]:h-16 [&>svg]:w-16">
        {icone}
      </span>
      <p className="text-cartao font-bold">{titulo}</p>
      {texto && <p className="max-w-md text-secundario text-muted">{texto}</p>}
      {children}
    </div>
  )
}

// Faixa de aviso, para atenção ou sucesso: barra de 4 px à esquerda e um fundo leve da cor.
export function Aviso({
  tipo,
  children
}: {
  tipo: 'atencao' | 'sucesso'
  children: React.ReactNode
}): React.JSX.Element {
  const cor =
    tipo === 'atencao'
      ? 'border-aviso bg-[color-mix(in_srgb,var(--aviso)_12%,var(--superficie))]'
      : 'border-sucesso bg-[color-mix(in_srgb,var(--sucesso)_12%,var(--superficie))]'
  return (
    <div
      role="status"
      className={`isolate flex items-center gap-4 overflow-hidden rounded-(--raio-pequeno) border-l-4 px-4 py-3 text-secundario ${cor}`}
    >
      {children}
    </div>
  )
}

// Seção das telas de ajustes: título de seção (sem caixa alta) e o conteúdo embaixo.
export function Secao({
  titulo,
  children
}: {
  titulo: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="secao flex flex-col">
      <h2 className="mb-4 text-cartao font-bold">{titulo}</h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

// Card estilo "notícias" (seção 6.6): imagem 16:9 em cima (print ou padrão geométrico),
// etiqueta --accent no canto e informações embaixo.
export function CardImagem({
  imagem,
  etiqueta,
  titulo,
  info,
  children,
  aoAbrir
}: {
  imagem?: string
  aoAbrir?: () => void // o título abre a página do item (Passo 54)
  etiqueta: string
  titulo: string
  info?: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <article className="anim-item isolate flex w-full flex-col overflow-hidden rounded-(--raio-item) border border-borda bg-superficie transition-colors duration-(--dur-fast) passar:border-borda-campo">
      <div className="relative aspect-video overflow-hidden">
        {imagem ? (
          <img src={imagem} alt="" className="h-full w-full object-cover" />
        ) : (
          <div aria-hidden="true" className="banner-padrao h-full w-full" />
        )}
        <span className="absolute bottom-2 left-2 rounded-full bg-destaque px-2.5 py-0.5 text-selo font-semibold text-texto-no-destaque">
          {etiqueta}
        </span>
      </div>
      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="min-w-0 truncate text-corpo font-bold" title={titulo}>
            {aoAbrir ? (
              <button
                type="button"
                data-testid="abrir-item"
                onClick={aoAbrir}
                className="max-w-full truncate text-left underline-offset-4 passar:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque"
              >
                {titulo}
              </button>
            ) : (
              titulo
            )}
          </h3>
          {info && <span className="shrink-0 text-xs text-muted">{info}</span>}
        </div>
        {children}
      </div>
    </article>
  )
}

export function Campo(props: React.ComponentProps<'input'>): React.JSX.Element {
  const linha = useContext(LinhaContexto)
  // Com aria-invalid, a mensagem de erro (aria-errormessage) também descreve o campo, e o leitor de
  // tela lê a explicação e o erro juntos.
  const invalido = props['aria-invalid'] === true || props['aria-invalid'] === 'true'
  const descrito =
    [linha?.explicacao, invalido ? props['aria-errormessage'] : undefined]
      .filter(Boolean)
      .join(' ') || undefined
  return (
    <input
      aria-labelledby={props['aria-label'] || props.id ? undefined : linha?.rotulo}
      aria-describedby={descrito}
      {...props}
      className={`${campo} ${props.className ?? ''}`}
    />
  )
}

interface OpcaoLista {
  valor: string
  rotulo: React.ReactNode
  texto: string // para "digitar para buscar"
  desativada: boolean
}

const textoDe = (n: React.ReactNode): string =>
  typeof n === 'string' || typeof n === 'number'
    ? String(n)
    : Array.isArray(n)
      ? n.map(textoDe).join('')
      : isValidElement<{ children?: React.ReactNode }>(n)
        ? textoDe(n.props.children)
        : ''

// As <option> filhas (inclusive dentro de fragmentos, listas e condições).
function lerOpcoes(filhos: React.ReactNode): OpcaoLista[] {
  return Children.toArray(filhos).flatMap((f): OpcaoLista[] => {
    if (!isValidElement<{ value?: unknown; children?: React.ReactNode; disabled?: boolean }>(f))
      return []
    if (f.type === Fragment) return lerOpcoes(f.props.children)
    if (f.type !== 'option') return []
    const texto = textoDe(f.props.children)
    return [
      {
        valor: String(f.props.value ?? texto),
        rotulo: f.props.children,
        texto,
        desativada: f.props.disabled === true
      }
    ]
  })
}

const semAcento = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Lista de seleção (seção 6.7). Mesmo uso do <select> (filhos <option>, value, onChange com
// e.target.value), mas a lista abre na camada flutuante: nunca é cortada, vira para cima quando
// não cabe e não mexe na rolagem da página. Teclado: setas, Enter/Espaço, Home/End, Esc e
// digitar para buscar. Leitores de tela: combobox + listbox.
export function Selecao({
  children,
  className = '',
  value,
  defaultValue,
  onChange,
  disabled,
  title,
  id,
  'aria-label': rotulo,
  'aria-describedby': descricao,
  'aria-invalid': invalido,
  estado,
  abrirParaBaixo = false
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  estado?: string // só a vitrine: mostra um estado parado (data-estado)
  // Passo 67 (D1): sem espaço embaixo, a área rola o que falta (se der) e a lista abre para baixo.
  abrirParaBaixo?: boolean
}): React.JSX.Element {
  const opcoes = lerOpcoes(children)
  const [interno, setInterno] = useState(String(defaultValue ?? opcoes[0]?.valor ?? ''))
  const atual = value !== undefined ? String(value) : interno
  const indiceAtual = Math.max(
    0,
    opcoes.findIndex((o) => o.valor === atual)
  )
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(indiceAtual)
  const botao = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const base = useId()
  const busca = useRef({ texto: '', ate: 0 })
  const linha = useContext(LinhaContexto)

  const folga = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (aberto) return
    folga.current?.remove()
    folga.current = null
  }, [aberto])
  useEffect(() => () => folga.current?.remove(), [])

  function darEspacoEmbaixo(): void {
    const b = botao.current
    if (!b) return
    const r = b.getBoundingClientRect()
    const precisa = opcoes.length * r.height + 24 // a lista e a folga até a borda
    for (let el = b.parentElement; el && el !== document.body; el = el.parentElement) {
      const { overflowY } = getComputedStyle(el)
      if (overflowY !== 'auto' && overflowY !== 'scroll') continue
      const falta = r.bottom + precisa - Math.min(innerHeight, el.getBoundingClientRect().bottom)
      if (falta <= 0) return
      // Sem o que rolar: uma folga só enquanto a lista está aberta (a página continua sem
      // rolagem quando ela fecha).
      const sobra = el.scrollHeight - el.clientHeight - el.scrollTop
      if (sobra < falta) {
        const espaco = document.createElement('div')
        espaco.setAttribute('aria-hidden', 'true')
        espaco.style.height = `${falta}px`
        el.appendChild(espaco)
        // O conteúdo pode ser mais baixo que a área: completa o que ainda falta para rolar.
        const agora = el.scrollHeight - el.clientHeight - el.scrollTop
        if (agora < falta) espaco.style.height = `${2 * falta - agora}px`
        folga.current = espaco
      }
      el.scrollTop += falta
      return
    }
  }

  function abrir(): void {
    if (disabled) return
    if (abrirParaBaixo) darEspacoEmbaixo()
    setAtivo(indiceAtual)
    setAberto(true)
  }

  function escolher(i: number): void {
    const o = opcoes[i]
    if (!o || o.desativada) return
    setAberto(false)
    setInterno(o.valor)
    botao.current?.focus({ preventScroll: true })
    if (o.valor !== atual) {
      onChange?.({
        target: { value: o.valor },
        currentTarget: { value: o.valor }
      } as unknown as React.ChangeEvent<HTMLSelectElement>)
    }
  }

  // Próxima opção habilitada (passo +1/-1), sem dar a volta.
  function mover(de: number, passo: number): number {
    for (let i = de + passo; i >= 0 && i < opcoes.length; i += passo)
      if (!opcoes[i].desativada) return i
    return de
  }

  // Leva a opção ativa para a área visível da lista (sem rolar a página).
  useEffect(() => {
    if (!aberto) return
    const item = document.getElementById(`${base}-${ativo}`)
    const caixa = item?.closest('.flutuante') as HTMLElement | null
    if (!item || !caixa) return
    const topo = item.offsetTop
    if (topo < caixa.scrollTop) caixa.scrollTop = topo
    else if (topo + item.offsetHeight > caixa.scrollTop + caixa.clientHeight)
      caixa.scrollTop = topo + item.offsetHeight - caixa.clientHeight
  }, [aberto, ativo, base])

  function teclas(e: React.KeyboardEvent<HTMLButtonElement>): void {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault()
        if (!aberto) return abrir()
        setAtivo((i) => mover(i, e.key === 'ArrowDown' ? 1 : -1))
        return
      case 'Home':
      case 'End':
        if (!aberto) return
        e.preventDefault()
        setAtivo(e.key === 'Home' ? mover(-1, 1) : mover(opcoes.length, -1))
        return
      case 'Enter':
      case ' ':
        e.preventDefault()
        if (aberto) escolher(ativo)
        else abrir()
        return
      case 'Tab':
        setAberto(false)
        return
    }
    // Digitar para buscar (como no <select>): junta as letras digitadas em sequência.
    if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) return
    const agora = Date.now()
    busca.current.texto = (agora < busca.current.ate ? busca.current.texto : '') + semAcento(e.key)
    busca.current.ate = agora + 700
    const i = opcoes.findIndex(
      (o) => !o.desativada && semAcento(o.texto).startsWith(busca.current.texto)
    )
    if (i < 0) return
    if (aberto) setAtivo(i)
    else escolher(i)
  }

  const selecionada = opcoes[indiceAtual]
  return (
    <div className={`relative ${className}`}>
      <button
        ref={botao}
        type="button"
        id={id}
        data-estado={estado}
        role="combobox"
        aria-label={rotulo}
        aria-labelledby={rotulo || id ? undefined : linha?.rotulo}
        aria-describedby={descricao ?? linha?.explicacao}
        aria-invalid={invalido}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={`${base}-lista`}
        aria-activedescendant={aberto ? `${base}-${ativo}` : undefined}
        title={title}
        disabled={disabled}
        onClick={() => (aberto ? setAberto(false) : abrir())}
        onKeyDown={teclas}
        className={`${campo} flex cursor-pointer items-center pr-8 text-left disabled:cursor-not-allowed`}
      >
        <span
          className="truncate"
          title={typeof selecionada?.rotulo === 'string' ? selecionada.rotulo : undefined}
        >
          {selecionada?.rotulo}
        </span>
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
      >
        <IconeSeta className="h-3.5 w-3.5" />
      </span>
      <Flutuante ancora={botao} aberto={aberto} aoFechar={() => setAberto(false)} larguraDaAncora>
        <ul
          ref={lista}
          id={`${base}-lista`}
          role="listbox"
          aria-label={rotulo}
          className="rounded-(--raio-item) border border-borda bg-flutuante p-1 text-corpo text-texto shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]"
        >
          {opcoes.map((o, i) => (
            <li
              key={`${o.valor}-${i}`}
              id={`${base}-${i}`}
              role="option"
              aria-selected={o.valor === atual}
              aria-disabled={o.desativada || undefined}
              // mousedown: escolhe sem tirar o foco do campo
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(i)}
              onMouseMove={() => i !== ativo && !o.desativada && setAtivo(i)}
              className={`flex min-h-(--alvo) items-center gap-2 rounded-(--raio-controle-pequeno) px-3 ${
                o.desativada ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
              } ${i === ativo ? 'bg-superficie-2' : ''} ${o.valor === atual ? 'font-semibold' : ''}`}
            >
              <span aria-hidden="true" className="w-4 shrink-0 text-destaque">
                {o.valor === atual && <IconeOk className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1">{o.rotulo}</span>
            </li>
          ))}
        </ul>
      </Flutuante>
    </div>
  )
}

// Slider com o valor ao lado (ex.: "4 GB").
export function Slider({
  rotulo,
  valor,
  min,
  max,
  passo = 1,
  aoMudar,
  formatar = String,
  rotuloOculto = false
}: {
  rotulo: string
  valor: number
  min: number
  max: number
  passo?: number
  aoMudar: (valor: number) => void
  formatar?: (valor: number) => string
  // A linha de configuração em volta já mostra o mesmo rótulo: o campo leva o nome pelo aria-label.
  rotuloOculto?: boolean
}): React.JSX.Element {
  const id = useId()
  const preenchido = max > min ? ((valor - min) / (max - min)) * 100 : 0
  return (
    <div className="flex flex-col gap-1">
      {!rotuloOculto && (
        <label htmlFor={id} className="text-meta">
          {rotulo}
        </label>
      )}
      <div className="flex items-center gap-3">
        <input
          id={id}
          aria-label={rotuloOculto ? rotulo : undefined}
          type="range"
          className="slider flex-1"
          min={min}
          max={max}
          step={passo}
          value={valor}
          onChange={(e) => aoMudar(e.target.valueAsNumber)}
          style={{ '--preenchido': `${preenchido}%` } as React.CSSProperties}
        />
        <span className="w-14 text-right text-meta font-bold">{formatar(valor)}</span>
      </div>
    </div>
  )
}

export interface ItemMenu {
  rotulo: string
  aoClicar: () => void
  desabilitado?: boolean
}

// Menu suspenso (chevron do cartão do servidor, ⋮ da barra de ação, ⋯ das listas).
// Mostra uma lista de itens ou, com "painel", um conteúdo livre (ex.: detalhes do servidor).
// Abre na camada flutuante (nunca é cortado e vira para cima quando não cabe); fecha ao clicar
// fora, ao escolher um item ou com Esc. Teclado: setas, Home/End, Enter.
export function Menu({
  rotulo,
  itens,
  className = '',
  classeBotao = '',
  children,
  paraCima = false,
  abrirParaDireita = false,
  painel,
  desabilitado = false
}: {
  rotulo: string
  itens?: ItemMenu[]
  painel?: React.ReactNode
  desabilitado?: boolean
  className?: string
  classeBotao?: string
  children: React.ReactNode
  paraCima?: boolean // lado preferido (vira se não couber)
  abrirParaDireita?: boolean
}): React.JSX.Element {
  const [aberto, setAberto] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLUListElement>(null)

  function fechar(devolverFoco = true): void {
    setAberto(false)
    if (devolverFoco) botao.current?.focus({ preventScroll: true })
  }

  // Ao abrir pelo teclado ou mouse, o foco vai para o primeiro item (sem rolar a página).
  useEffect(() => {
    if (!aberto || !itens) return
    const quadro = requestAnimationFrame(() =>
      lista.current
        ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
        ?.focus({ preventScroll: true })
    )
    return () => cancelAnimationFrame(quadro)
  }, [aberto, itens])

  function teclas(e: React.KeyboardEvent<HTMLUListElement>): void {
    const botoes = [
      ...(lista.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
    ]
    const i = botoes.indexOf(document.activeElement as HTMLButtonElement)
    const ir = (n: number): void => {
      e.preventDefault()
      botoes[(n + botoes.length) % botoes.length]?.focus({ preventScroll: true })
    }
    if (e.key === 'ArrowDown') ir(i + 1)
    else if (e.key === 'ArrowUp') ir(i - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(botoes.length - 1)
    else if (e.key === 'Tab') fechar(false)
  }

  return (
    <div className={`relative ${className}`}>
      <button
        ref={botao}
        type="button"
        aria-label={rotulo}
        aria-haspopup={painel ? 'dialog' : 'menu'}
        aria-expanded={aberto}
        disabled={desabilitado}
        onClick={() => setAberto((a) => !a)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && itens && !aberto) {
            e.preventDefault()
            setAberto(true)
          }
        }}
        className={classeBotao}
      >
        {children}
      </button>
      <Flutuante
        ancora={botao}
        aberto={aberto && !!(painel || itens)}
        aoFechar={() => fechar()}
        lado={paraCima ? 'cima' : 'baixo'}
        alinhar={abrirParaDireita ? 'inicio' : 'fim'}
        role={painel ? 'dialog' : undefined}
        rotulo={painel ? rotulo : undefined}
      >
        {painel ? (
          <div className="rounded-(--raio-item) border border-borda bg-flutuante p-4 text-corpo text-texto shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]">
            {painel}
          </div>
        ) : (
          <ul
            ref={lista}
            role="menu"
            aria-label={rotulo}
            onKeyDown={teclas}
            className="min-w-48 rounded-(--raio-item) border border-borda bg-flutuante p-1 text-corpo text-texto shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]"
          >
            {itens?.map((item) => (
              <li key={item.rotulo} role="none">
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.desabilitado}
                  onClick={() => {
                    fechar()
                    item.aoClicar()
                  }}
                  className="flex min-h-(--alvo) w-full items-center rounded-(--raio-controle-pequeno) px-3 text-left outline-none passar:bg-superficie-2 focus-visible:bg-superficie-2 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {item.rotulo}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Flutuante>
    </div>
  )
}

// Diálogo de confirmação (seção 6.8). Usa o <dialog> do navegador: prende o foco e fecha com Esc.
export function Dialogo({
  aberto,
  titulo,
  children,
  aoCancelar,
  acao,
  extra,
  rotuloCancelar
}: {
  aberto: boolean
  titulo: string
  children: React.ReactNode
  aoCancelar: () => void
  rotuloCancelar?: string | null // padrão: Cancelar; null tira o botão (o Esc ainda chama aoCancelar)
  extra?: React.ReactNode // outro botão de ação, antes do principal (ex.: e-mail e GitHub)
  acao: {
    rotulo: string
    variante?: Variante
    aoClicar: () => void
    ocupado?: boolean
    desabilitado?: boolean // ex.: até digitar o nome para apagar
  }
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (aberto && !dialogo.open) dialogo.showModal()
    if (!aberto && dialogo.open) dialogo.close()
  }, [aberto])

  return (
    <dialog
      aria-labelledby={idTitulo}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!acao.ocupado) aoCancelar()
      }}
      className="m-auto max-h-[calc(100vh-48px)] w-[29.3333rem] max-w-[calc(100vw-32px)] flex-col p-6 open:flex"
    >
      <h2 id={idTitulo} className="texto-pixel shrink-0 text-xl font-bold">
        {titulo}
      </h2>
      {/* Rolagem interna: o diálogo cabe em 1024 × 640 mesmo com texto longo. */}
      <div className="mt-3 min-h-0 overflow-auto text-corpo">{children}</div>
      <div className="mt-6 flex shrink-0 flex-wrap justify-end gap-2">
        {rotuloCancelar !== null && (
          <Botao onClick={aoCancelar} disabled={acao.ocupado}>
            {rotuloCancelar ?? t('ui.cancelar')}
          </Botao>
        )}
        {extra}
        <Botao
          variante={acao.variante ?? 'primario'}
          onClick={acao.aoClicar}
          carregando={acao.ocupado}
          disabled={acao.desabilitado}
        >
          {acao.rotulo}
        </Botao>
      </div>
    </dialog>
  )
}

// Painel lateral: 460 px da direita, em --flutuante, com o véu atrás. Foco preso dentro dele, Esc e
// clique no véu fecham, e o foco volta para o que abriu. As ações principais ficam no rodapé fixo.
export function PainelLateral({
  rotulo,
  aoFechar,
  cabecalho,
  rodape,
  children
}: {
  rotulo: string
  aoFechar: () => void
  cabecalho: React.ReactNode
  rodape?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const painel = useRef<HTMLElement>(null)
  const fechar = useRef(aoFechar)
  useEffect(() => {
    fechar.current = aoFechar
  })
  useLayoutEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    painel.current?.focus({ preventScroll: true })
    return () => antes?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const teclas = (e: KeyboardEvent): void => {
      // Um diálogo aberto por cima cuida do próprio Esc.
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') return fechar.current()
      if (e.key !== 'Tab' || !painel.current) return
      const focaveis = [
        ...painel.current.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ].filter((el) => !el.closest('[inert]') && el.checkVisibility()) // fora o diálogo fechado
      if (!focaveis.length) return e.preventDefault()
      const [primeiro, ultimo] = [focaveis[0], focaveis[focaveis.length - 1]]
      // O foco no próprio painel (logo ao abrir) conta como fora: o Shift+Tab dali sairia.
      const dentro =
        document.activeElement !== painel.current && painel.current.contains(document.activeElement)
      if (e.shiftKey && (document.activeElement === primeiro || !dentro)) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) {
        e.preventDefault()
        primeiro.focus()
      }
    }
    window.addEventListener('keydown', teclas)
    return () => window.removeEventListener('keydown', teclas)
  }, [])
  return (
    <div className="fixed inset-0 z-(--z-painel-lateral)">
      <div aria-hidden="true" className="anim-veu absolute inset-0 bg-veu" onClick={aoFechar} />
      <aside
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-label={rotulo}
        tabIndex={-1}
        className="janela anim-painel-lateral absolute inset-y-0 right-0 w-[30.6667rem] max-w-full text-texto shadow-[-16px_0_40px_-16px_rgb(0_0_0/0.45)] outline-none"
      >
        {/* Passo 74b (Bancada 95): uma janela, com a barra de título e o Fechar nela. */}
        <div className="janela-titulo">
          <span className="min-w-0 flex-1 truncate">{rotulo}</span>
          <BotaoIcone rotulo={t('ui.fecharPainel')} onClick={aoFechar}>
            <IconeFechar />
          </BotaoIcone>
        </div>
        <header className="shrink-0 border-b border-borda p-5">{cabecalho}</header>
        <div className="min-h-0 flex-1 overflow-auto p-5">{children}</div>
        {rodape && (
          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-borda p-4">
            {rodape}
          </footer>
        )}
      </aside>
    </div>
  )
}
