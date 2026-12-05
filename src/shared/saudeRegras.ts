// Passo 58: o cartão Saúde da Visão geral do servidor (ESPEC-UI seção 7). O jogo roda a 20 TPS
// (ticks por segundo); abaixo de 18 a pessoa já sente atraso, abaixo de 12 fica ruim.
export type Velocidade = 'normal' | 'lento' | 'muitoLento' | 'semDado'

export function velocidadeDoServidor(tps: number | null): Velocidade {
  if (tps === null || !Number.isFinite(tps)) return 'semDado'
  if (tps >= 18) return 'normal'
  if (tps >= 12) return 'lento'
  return 'muitoLento'
}
