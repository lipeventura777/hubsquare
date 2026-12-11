// Classes do Tailwind dos componentes base (DESIGN.md seção 5). As cores vêm dos tokens por função.

export type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'

const CORES: Record<Variante, string> = {
  primario:
    'border-transparent bg-destaque text-texto-no-destaque enabled:passar:bg-destaque-hover',
  secundario: 'border-borda bg-superficie text-texto enabled:passar:bg-superficie-2',
  fantasma: 'border-transparent bg-transparent text-texto enabled:passar:bg-superficie-2',
  // Só para ação destrutiva: o texto em --perigo, nunca o botão inteiro vermelho.
  perigo:
    'border-borda bg-superficie text-perigo enabled:passar:bg-[color-mix(in_srgb,var(--perigo)_12%,var(--superficie))]'
}

// Pressionado: encolhe 3% (só transform, sem mexer no layout). Desabilitado: apagado e sem clique.
const BASE =
  'inline-flex shrink-0 items-center justify-center gap-2 border font-semibold select-none whitespace-nowrap ' +
  'transition-[transform,background-color,border-color,color] duration-(--dur-fast) ease-(--ease-entrada) ' +
  'enabled:apertar:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 aria-busy:cursor-progress'

const MEDIDAS = {
  // Dentro de cartões e listas: 36 px em 1366.
  pequeno: 'h-[max(36px,2.4rem)] rounded-(--raio-controle-pequeno) px-3 text-sm',
  // Ações de página e diálogos: o alvo de 40 px.
  normal: 'h-(--alvo) rounded-(--raio-pequeno) px-4.5 text-corpo',
  // JOGAR e LIGAR: primário grande, fonte de título em caixa alta, com o relevo de bloco.
  grande:
    'botao-grande h-[3.4667rem] w-[15.4667rem] rounded-(--raio-pequeno) font-titulo text-2xl uppercase'
}

export function classesBotao(
  variante: Variante = 'secundario',
  tamanho: keyof typeof MEDIDAS = 'normal'
): string {
  return `${BASE} ${MEDIDAS[tamanho]} ${CORES[variante]}`
}

// Botão só com ícone: quadrado do alvo, sempre com aria-label.
export const botaoIcone =
  'inline-flex h-(--alvo) w-(--alvo) shrink-0 items-center justify-center rounded-(--raio-pequeno) ' +
  'text-texto-suave transition-colors duration-(--dur-fast) enabled:passar:bg-superficie-2 enabled:passar:text-texto ' +
  'disabled:cursor-not-allowed disabled:opacity-55 [&>svg]:h-[1.2rem] [&>svg]:w-[1.2rem]'

// Campo de texto e seletor: 40 px, fundo --superficie, borda --borda-campo (3:1).
export const campo =
  'h-(--alvo) w-full rounded-(--raio-pequeno) border border-borda-campo bg-superficie px-3 text-corpo text-texto ' +
  'placeholder:text-texto-suave outline-none transition-colors duration-(--dur-fast) ' +
  'enabled:passar:border-texto-suave focus-visible:border-foco disabled:cursor-not-allowed disabled:opacity-55 ' +
  // Campo com erro (aria-invalid): borda de perigo, também com o mouse em cima.
  'aria-invalid:border-perigo aria-invalid:enabled:passar:border-perigo'

// Rótulo de grupo (antes era pequeno e em caixa alta; a ESPEC tira a caixa alta).
export const rotuloPequeno = 'text-sm font-semibold text-muted'

export const cartao = 'rounded-(--raio-item) border border-borda bg-superficie p-4'
