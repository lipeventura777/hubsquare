import type { EstadoServidor } from './tipos'

// Painel do console de TV (Passo 74b; DESIGN.md 6.3.1), sem DOM: testado em
// tests/painelServidorRegras.test.ts. O "salvando" só existe aqui: o estado do servidor continua
// "ligado" para todo o resto do app (barra lateral, Início, Servidores, bandeja, celular, Discord).

export type EstadoPainel = EstadoServidor | 'salvando'

// Quantas coisas estão salvando agora (backups e save-all). Contador, nunca sim ou não: um backup
// e um save-all podem se cruzar, e o fim de um não pode apagar o outro.
export const contarSalvando = (atual: number, passo: 'comecou' | 'terminou'): number =>
  Math.max(0, atual + (passo === 'comecou' ? 1 : -1))

// Com o servidor fora do ar (backup ao desligar, backup manual) o painel mostra o estado de verdade.
export const estadoDoPainel = (estado: EstadoServidor, salvando: number): EstadoPainel =>
  estado === 'ligado' && salvando > 0 ? 'salvando' : estado

export type Luz = 'apagada' | 'acesa' | 'piscando' | 'salvando'

// Três luzes lado a lado: desligado (vermelha), abrindo ou fechando (laranja piscando) e ligado
// (verde fixa; azul-claro piscando enquanto salva).
export function luzesDoPainel(e: EstadoPainel): {
  desligado: Luz
  transicao: Luz
  ligado: Luz
} {
  return {
    desligado: e === 'desligado' ? 'acesa' : 'apagada',
    transicao: e === 'ligando' || e === 'desligando' ? 'piscando' : 'apagada',
    ligado: e === 'ligado' ? 'acesa' : e === 'salvando' ? 'salvando' : 'apagada'
  }
}

// Tempo no ar no visor: hh:mm:ss, com as horas passando de 24 (servidor ligado há dias).
export function tempoNoAr(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const dois = (n: number): string => String(n).padStart(2, '0')
  return `${dois(Math.floor(s / 3600))}:${dois(Math.floor(s / 60) % 60)}:${dois(s % 60)}`
}
