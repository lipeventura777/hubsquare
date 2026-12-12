// Passo 67 (B1/B2): ligar e desligar o servidor por horário, no relógio do PC.
// Cada dia marcado abre uma janela que começa na hora de ligar. Se a hora de desligar for igual ou
// menor, a janela termina no dia seguinte (atravessa a meia-noite). Testado em
// tests/horarioRegras.test.ts.

export interface Horario {
  ligado: boolean
  dias: number[] // 0 = domingo; o dia em que a janela começa
  liga: string // "HH:MM"
  desliga: string // "HH:MM"
}

export interface Janela {
  inicio: number // ms
  fim: number // ms
}

const MIN = 60_000

function naHora(base: Date, hora: string): Date {
  const [h, m] = hora.split(':').map(Number)
  const d = new Date(base)
  d.setHours(h, m, 0, 0)
  return d
}

function janelaQueComecaEm(h: Horario, dia: Date): Janela | null {
  if (!h.dias.includes(dia.getDay())) return null
  const inicio = naHora(dia, h.liga)
  const fim = naHora(dia, h.desliga)
  if (fim.getTime() <= inicio.getTime()) fim.setDate(fim.getDate() + 1)
  return { inicio: inicio.getTime(), fim: fim.getTime() }
}

// A janela em que `agora` está (começou hoje ou ontem), ou null.
export function janelaEm(h: Horario, agora: number): Janela | null {
  if (h.liga === h.desliga) return null
  for (const volta of [0, 1]) {
    const dia = new Date(agora)
    dia.setDate(dia.getDate() - volta)
    const j = janelaQueComecaEm(h, dia)
    if (j && j.inicio <= agora && agora < j.fim) return j
  }
  return null
}

// A próxima janela que começa depois de `agora`, ou null sem dias.
export function proximaJanela(h: Horario, agora: number): Janela | null {
  if (h.liga === h.desliga) return null
  for (let i = 0; i <= 7; i++) {
    const dia = new Date(agora)
    dia.setDate(dia.getDate() + i)
    const j = janelaQueComecaEm(h, dia)
    if (j && j.inicio > agora) return j
  }
  return null
}

// O que o app lembra entre uma verificação e outra (15 s).
export interface MarcaHorario {
  inicio: number | null // janela já tratada: liga só uma vez em cada uma
  fim: number | null
  avisou5: boolean
  avisou1: number | null // quando mandou o aviso de 1 minuto
  fimFeito: boolean // o desligar do fim desta janela já aconteceu (ou não precisou)
}

export const MARCA_HORARIO_VAZIA: MarcaHorario = {
  inicio: null,
  fim: null,
  avisou5: false,
  avisou1: null,
  fimFeito: true
}

export interface FatoHorario {
  agora: number
  estado: 'desligado' | 'ligado' | 'outro' // outro: ligando ou desligando
  jogadores: number
}

export type AcaoHorario = 'ligar' | 'avisar5' | 'avisar1' | 'desligar' | null

export function passoHorario(
  h: Horario,
  m: MarcaHorario,
  f: FatoHorario
): { marca: MarcaHorario; acao: AcaoHorario } {
  if (!h.ligado) return { marca: MARCA_HORARIO_VAZIA, acao: null }
  // Hora de desligar mudou com a janela em andamento: vale a nova, e os avisos recomeçam.
  const tratada =
    m.inicio !== null && h.liga !== h.desliga ? janelaQueComecaEm(h, new Date(m.inicio)) : null
  if (tratada && tratada.inicio === m.inicio && tratada.fim !== m.fim)
    m = { ...m, fim: tratada.fim, avisou5: false, avisou1: null }
  const j = janelaEm(h, f.agora)
  if (j && j.inicio !== m.inicio) {
    // Janela nova. Liga só se estiver desligado. Ligado à mão antes, só passa a contar o fim.
    if (f.estado === 'outro') return { marca: m, acao: null }
    const marca = { inicio: j.inicio, fim: j.fim, avisou5: false, avisou1: null, fimFeito: false }
    return { marca, acao: f.estado === 'desligado' ? 'ligar' : null }
  }
  if (m.fim === null || m.fimFeito) return { marca: m, acao: null }
  const falta = m.fim - f.agora
  if (f.estado !== 'ligado') {
    // Desligado (à mão ou por outra automação) quando a janela acabou: nada a fazer no fim.
    if (falta <= 0 && f.estado === 'desligado')
      return { marca: { ...m, fimFeito: true }, acao: null }
    return { marca: m, acao: null }
  }
  const aviso1 = { marca: { ...m, avisou5: true, avisou1: f.agora }, acao: 'avisar1' as const }
  if (falta > 0) {
    if (falta <= MIN && m.avisou1 === null) return aviso1
    if (falta <= 5 * MIN && !m.avisou5) return { marca: { ...m, avisou5: true }, acao: 'avisar5' }
    return { marca: m, acao: null }
  }
  // Passou da hora. Com gente online, desliga só depois de 1 minuto de aviso.
  const avisado = f.jogadores === 0 || (m.avisou1 !== null && f.agora - m.avisou1 >= MIN - 5000)
  if (avisado) return { marca: { ...m, fimFeito: true }, acao: 'desligar' }
  return m.avisou1 === null ? aviso1 : { marca: m, acao: null }
}

// Passo 70 (D): se o desligar do fim da janela falhar, o app tenta de novo na próxima verificação,
// até esta quantidade de vezes na mesma janela. Depois disso o registro de ações fica com a falha.
export const TENTATIVAS_DO_FIM = 3

export function aposFalhaDoFim(m: MarcaHorario, falhas: number): MarcaHorario {
  return falhas < TENTATIVAS_DO_FIM ? { ...m, fimFeito: false } : m
}

// Passo 67 (B2): a janela tratada fica em horario.json (pasta de dados), para "liga uma vez por
// janela" valer também depois de fechar e abrir o app. Só vale para o mesmo servidor.
export function marcaGuardada(d: unknown, id: string): MarcaHorario {
  const g = (d ?? {}) as Record<string, unknown>
  const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  if (g.id !== id || !numero(g.inicio) || !numero(g.fim)) return MARCA_HORARIO_VAZIA
  return { ...MARCA_HORARIO_VAZIA, inicio: g.inicio, fim: g.fim, fimFeito: g.fimFeito === true }
}
