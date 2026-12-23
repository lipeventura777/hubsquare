// Botões do console de TV (Passo 74b), sem DOM: testados em tests/consoleTelaRegras.test.ts.
// Tudo aqui mexe só na tela. O histórico do processo principal e o log em disco não mudam.

export const TAMANHOS_FONTE = [11, 12, 13, 14, 16, 18, 20] as const
export const FONTE_PADRAO = 13
export const CHAVE_FONTE = 'hubsquare:fonteConsole'

export function mudarFonte(atual: number, passo: 1 | -1): number {
  const i = TAMANHOS_FONTE.indexOf(atual as (typeof TAMANHOS_FONTE)[number])
  const j = Math.max(0, Math.min(TAMANHOS_FONTE.length - 1, (i < 0 ? 2 : i) + passo))
  return TAMANHOS_FONTE[j]
}

// O tamanho guardado só vale se for um da escala.
export function fonteGuardada(valor: string | null): number {
  const n = Number(valor)
  return valor && (TAMANHOS_FONTE as readonly number[]).includes(n) ? n : FONTE_PADRAO
}

// Aviso: o nível WARN, ERROR, SEVERE ou FATAL do log, uma exceção do Java (com ou sem mensagem) ou o "Can't keep up".
// O chat de jogador (<Nome> ...) nunca conta, mesmo com a palavra "warning".
export function ehAviso(texto: string): boolean {
  if (/^\s*(\[[^\]]*\]:?\s*)*<[^>]+>/.test(texto)) return false
  return /\b(WARN|WARNING|ERROR|SEVERE|FATAL)\b|\w+(Exception|Error)(:|\s*$)|Can't keep up/.test(
    texto
  )
}

interface Linha {
  n: number
  texto: string
}

// O que a tela mostra: tira o que foi limpo (número até limpaAte) e, com Só avisos, o que não é aviso.
export function linhasDaTela<T extends Linha>(
  linhas: T[],
  p: { limpaAte: number; soAvisos: boolean }
): T[] {
  return linhas.filter((l) => l.n > p.limpaAte && (!p.soAvisos || ehAviso(l.texto)))
}

// Por que a tela está vazia (null: não está, ou o servidor ainda não escreveu nada). Passo 75: com
// linha nova depois de limpar, e o Só avisos escondendo todas, o que falta é aviso.
export function porQueVazia(
  linhas: Linha[],
  p: { limpaAte: number; soAvisos: boolean }
): 'limpa' | 'semAvisos' | null {
  if (!linhas.length || linhasDaTela(linhas, p).length) return null
  return linhas.some((l) => l.n > p.limpaAte) ? 'semAvisos' : 'limpa'
}

export const textoParaCopiar = (linhas: Linha[]): string => linhas.map((l) => l.texto).join('\n')
