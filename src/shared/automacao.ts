import type { Automacao } from './tipos'

// Usado pela tela e pelo processo principal (testado em tests/automacao.test.ts).

export const AUTOMACAO_PADRAO: Automacao = {
  vazio: { ligado: false, minutos: 15 },
  reinicio: { ligado: false, dias: [], hora: '05:00' },
  backup: { ligado: false, horas: 6 },
  religar: { ligado: true },
  horario: { ligado: false, dias: [], liga: '18:00', desliga: '23:00' }
}

const limitar = (v: unknown, min: number, max: number, padrao: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : padrao

// Confere o que veio da tela ou do arquivo; o que estiver errado volta para o padrão.
export function validarAutomacao(valor: unknown): Automacao {
  const v = (valor ?? {}) as Partial<Record<keyof Automacao, Record<string, unknown>>>
  const p = AUTOMACAO_PADRAO
  const hora = (x: unknown, padrao: string): string =>
    typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : padrao
  const dias = (x: unknown): number[] =>
    Array.isArray(x)
      ? [...new Set(x.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
      : []
  return {
    vazio: {
      ligado: v.vazio?.ligado === true,
      minutos: limitar(v.vazio?.minutos, 5, 120, p.vazio.minutos)
    },
    reinicio: {
      ligado: v.reinicio?.ligado === true,
      dias: dias(v.reinicio?.dias),
      hora: hora(v.reinicio?.hora, p.reinicio.hora)
    },
    backup: {
      ligado: v.backup?.ligado === true,
      // Arquivos antigos ainda trazem "manter": o campo é ignorado (Passo 67).
      horas: limitar(v.backup?.horas, 1, 48, p.backup.horas)
    },
    // Ligado por padrão: arquivos de antes, sem o campo, religam.
    religar: { ligado: v.religar?.ligado !== false },
    // Passo 67: desligado por padrão; arquivos de antes, sem o campo, ficam assim.
    horario: {
      ligado: v.horario?.ligado === true,
      dias: dias(v.horario?.dias),
      liga: hora(v.horario?.liga, p.horario.liga),
      desliga: hora(v.horario?.desliga, p.horario.desliga)
    }
  }
}

// Próximo horário de reinício estritamente depois de `depoisDe` (no fuso do PC), ou null sem dias.
export function proximoReinicio(dias: number[], hora: string, depoisDe: Date): Date | null {
  if (!dias.length) return null
  const [h, m] = hora.split(':').map(Number)
  for (let i = 0; i <= 7; i++) {
    const d = new Date(depoisDe)
    d.setDate(d.getDate() + i)
    d.setHours(h, m, 0, 0)
    if (dias.includes(d.getDay()) && d.getTime() > depoisDe.getTime()) return d
  }
  return null
}
