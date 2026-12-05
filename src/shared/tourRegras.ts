import type { PaginaApp } from './navegacaoRegras'

// Passo 62: o tour da primeira abertura, sem tela (testado em tests/tourRegras.test.ts).
// Cada parada é um item da barra lateral, nesta ordem. No modo só de jogo não há Servidores.

export interface ParadaDoTour {
  pagina: PaginaApp
  frase:
    | 'tour.inicio'
    | 'tour.servidores'
    | 'tour.jogar'
    | 'tour.instalacoes'
    | 'tour.explorar'
    | 'tour.configuracoes'
}

const PARADAS: readonly ParadaDoTour[] = [
  { pagina: 'Início', frase: 'tour.inicio' },
  { pagina: 'Servidores', frase: 'tour.servidores' },
  { pagina: 'Jogar', frase: 'tour.jogar' },
  { pagina: 'Instalações', frase: 'tour.instalacoes' },
  { pagina: 'Explorar', frase: 'tour.explorar' },
  { pagina: 'Configurações', frase: 'tour.configuracoes' }
]

export function paradasDoTour(amigo: boolean): ParadaDoTour[] {
  return PARADAS.filter((p) => !(amigo && p.pagina === 'Servidores'))
}

// Setas e botões: nunca passa do começo nem do fim (o fim é o "Começar", que fecha).
export function outraParada(atual: number, passo: -1 | 1, total: number): number {
  return Math.min(total - 1, Math.max(0, atual + passo))
}
