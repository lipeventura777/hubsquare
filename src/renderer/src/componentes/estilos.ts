// Classes do Tailwind dos componentes base (DESIGN.md seção 5). As cores vêm dos tokens por função.

export type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'

// Passo 74 (Bancada 95): o relevo de 1 px vem de .botao-95 (main.css). O primário é âmbar (--prim).
const CORES: Record<Variante, string> = {
  primario: 'primario',
  secundario: 'bg-superficie-2 text-texto',
  fantasma: 'fantasma bg-transparent text-texto',
  // Só para ação destrutiva: o texto em --perigo, nunca o botão inteiro vermelho.
  perigo: 'bg-superficie-2 text-perigo'
}

// Pressionado: afunda na hora (sem transição). Desabilitado: apagado e sem clique.
const BASE =
  'botao-95 inline-flex shrink-0 items-center justify-center gap-2 font-bold select-none whitespace-nowrap ' +
  'disabled:cursor-not-allowed disabled:opacity-45 aria-busy:cursor-progress'

const MEDIDAS = {
  // Dentro de cartões e listas: 36 px em 1366.
  pequeno: 'h-[max(36px,2.4rem)] px-3 text-meta',
  // Ações de página e diálogos: o alvo de 40 px.
  normal: 'h-(--alvo) px-4 text-secundario',
  // JOGAR e LIGAR: primário grande, em caixa alta e espaçado. Sem fonte pixel (só títulos usam).
  grande: 'botao-grande h-[3.2rem] min-w-[10rem] px-9 text-lg uppercase'
}

export function classesBotao(
  variante: Variante = 'secundario',
  tamanho: keyof typeof MEDIDAS = 'normal'
): string {
  return `${BASE} ${MEDIDAS[tamanho]} ${CORES[variante]}`
}

// Botão só com ícone: quadrado do alvo, sempre com aria-label.
export const botaoIcone =
  'icone-95 inline-flex h-(--alvo) w-(--alvo) shrink-0 items-center justify-center ' +
  'text-texto-suave enabled:passar:text-texto ' +
  'disabled:cursor-not-allowed disabled:opacity-55 [&>svg]:h-[1.2rem] [&>svg]:w-[1.2rem]'

// Campo de texto e seletor: 40 px, afundado no poço (.campo-95). Com erro (aria-invalid), o contorno
// fica em --perigo. O foco é o anel de --foco de todo o app.
export const campo =
  'campo-95 h-(--alvo) w-full px-3 text-corpo text-texto ' +
  'placeholder:text-texto-suave disabled:cursor-not-allowed disabled:opacity-55'

// Rótulo de grupo (antes era pequeno e em caixa alta; a ESPEC tira a caixa alta).
export const rotuloPequeno = 'text-sm font-semibold text-muted'

export const cartao = 'rounded-(--raio-item) border border-borda bg-superficie p-4'
