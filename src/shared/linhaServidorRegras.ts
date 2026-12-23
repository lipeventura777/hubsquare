import { t } from './i18n'
import type { EstadoServidor } from './tipos'

// Passo 75 (B3): a linha embaixo do nome em Servidores, sem DOM. Diz o estado e o tempo, como a
// referência da Bancada 95. Testado em tests/linhaServidorRegras.test.ts.

const MIN = 60_000
const HORA = 60 * MIN
const DIA = 24 * HORA

// "Preparing spawn area: 64%" do servidor (o chat dos jogadores começa com "<nome>" e não conta).
export function progressoDoMundo(texto: string): number | null {
  const m = /^(?:\[[^\]]*\] ?)+:? Preparing spawn area: (\d{1,3})%/.exec(texto)
  return m ? Math.min(100, Number(m[1])) : null
}

function tempoLigado(ms: number): string {
  if (ms < HORA) return t('linhaServidor.min', { n: Math.max(1, Math.round(ms / MIN)) })
  if (ms < DIA) return t('linhaServidor.horas', { n: Math.floor(ms / HORA) })
  return t('linhaServidor.dias', { count: Math.floor(ms / DIA) })
}

// Dias de calendário (meia-noite a meia-noite, no fuso do PC), como "Jogada há 3 dias".
function quandoUsou(iso: string, agora: number): string {
  const meiaNoite = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0)
  const dias = Math.round((meiaNoite(agora) - meiaNoite(new Date(iso).getTime())) / DIA)
  if (dias <= 0) return t('linhaServidor.usadoHoje')
  if (dias === 1) return t('linhaServidor.usadoOntem')
  if (dias < 14) return t('linhaServidor.usadoHaDias', { count: dias })
  return t('linhaServidor.usadoHaSemanas', { count: Math.floor(dias / 7) })
}

export function resumoDoServidor(p: {
  estado: EstadoServidor
  usadoEm: string | null // ISO da última vez que o servidor rodou
  ligadoDesde: number | null
  progresso: number | null // 0 a 100, enquanto gera o mundo
  endereco: string | null
  agora: number
}): string {
  if (p.estado === 'ligando') {
    return p.progresso === null
      ? t('linhaServidor.ligando')
      : t('linhaServidor.gerandoMundo', { n: p.progresso })
  }
  if (p.estado === 'desligando') return t('linhaServidor.desligando')
  if (p.estado === 'desligado') {
    return p.usadoEm
      ? t('linhaServidor.desligadoUsado', { quando: quandoUsou(p.usadoEm, p.agora) })
      : t('linhaServidor.nuncaLigado')
  }
  const ligado =
    p.ligadoDesde === null
      ? t('linhaServidor.ligado')
      : t('linhaServidor.ligadoHa', { tempo: tempoLigado(p.agora - p.ligadoDesde) })
  return p.endereco ? t('linhaServidor.comEndereco', { ligado, endereco: p.endereco }) : ligado
}
