import { AUTOMACAO_PADRAO, proximoReinicio, validarAutomacao } from '../shared/automacao'
import type { EstadoAutomacao, InfoServidor } from '../shared/tipos'
import { registrarAcao } from './acoes'
import { compactarMundo, marcarFalha } from './backup'
import { detalhar } from './erros'
import { lerJogadores } from './jogadores'
import {
  atualizarInfo,
  avisarTravado,
  desligarAteDemorar,
  enviarDoApp,
  esperarTarefas,
  eventos,
  ligar,
  lerEstado,
  servidorAtual,
  esperarLinha
} from './servidor'
import { idiomaAtual, t } from '../shared/i18n'
import { registrarErro } from './registroErros'

// Tela Automação (Fase 19): desligar quando vazio, reinício agendado e backup agendado.
// Tudo roda neste processo, então só funciona com o app aberto (a bandeja conta).

const INTERVALO = 15_000
const MIN = 60_000

let vazioDesde: number | null = null
let ultimoBackup: number | null = null
let alvoReinicio: number | null = null
let avisou5 = false
let avisou1: number | null = null
let ocupado = false
let backupRodando = false

function zerarReinicio(): void {
  alvoReinicio = null
  avisou5 = false
  avisou1 = null
}

eventos.on('estado', (estado) => {
  if (estado === 'ligado') {
    // Só conta com o servidor online: tudo começa agora.
    vazioDesde = Date.now()
    ultimoBackup = Date.now()
  } else if (estado === 'desligado') {
    vazioDesde = null
    ultimoBackup = null
    zerarReinicio()
  }
})

// Passo 64: a automação espera o Java até o Forçar aparecer (60 s). Se ele não fechou, ela para
// de esperar, registra o motivo e mostra o Forçar na tela. O Java continua salvando o mundo.
async function desligarOuDesistir(info: InfoServidor): Promise<boolean> {
  if (await desligarAteDemorar()) return true
  await registrarAcao(info, t('p.automacao.javaNaoFechou'))
  avisarTravado('automacao')
  return false
}

function config(info: InfoServidor): ReturnType<typeof validarAutomacao> {
  return validarAutomacao(info.automacao ?? AUTOMACAO_PADRAO)
}

// O app manda no chat de todos (comando "say", igual em todos os loaders).
function avisarNoChat(texto: string): void {
  try {
    enviarDoApp(`say [ServSquare] ${texto}`)
  } catch {
    // o servidor saiu do ar no meio: nada para avisar
  }
}

// Backup com o servidor ligado: pausa a gravação do mundo, força salvar tudo, compacta e volta.
// Mensagens do arquivo de idioma do jogo (commands.save.*).
async function backupComServidorLigado(info: InfoServidor): Promise<void> {
  backupRodando = true
  try {
    const desligado = esperarLinha(
      /Automatic saving is now disabled|already turned off/i,
      null,
      20_000
    )
    enviarDoApp('save-off')
    await desligado
    const salvo = esperarLinha(/Saved the game/, /Unable to save the game/, 180_000)
    enviarDoApp('save-all flush')
    await salvo
    const nome = await compactarMundo(info, undefined, 'agendado')
    await registrarAcao(
      info,
      nome
        ? t('p.automacao.backupAgendadoFeitoComO', { nome })
        : t('p.automacao.backupAgendadoAindaNaoHa')
    )
  } catch (e) {
    await registrarAcao(
      info,
      t('p.automacao.oBackupAgendadoFalhou', { v: detalhar(e).split('\n')[0] })
    )
    await marcarFalha(info, e)
  } finally {
    // Sempre volta a salvar, mesmo se algo falhou no meio.
    if (lerEstado() === 'ligado') {
      try {
        enviarDoApp('save-on')
      } catch {
        // desligou: ao ligar de novo o salvamento já volta sozinho
      }
    }
    backupRodando = false
  }
}

async function verificar(): Promise<void> {
  if (ocupado || lerEstado() !== 'ligado') return
  const info = await servidorAtual()
  if (!info) return
  const a = config(info)
  const agora = Date.now()
  const jogadores = lerJogadores().length

  // Desligar quando vazio: a contagem recomeça sempre que alguém entra.
  if (jogadores > 0) vazioDesde = null
  else vazioDesde ??= agora
  if (
    a.vazio.ligado &&
    jogadores === 0 &&
    vazioDesde &&
    agora - vazioDesde >= a.vazio.minutos * MIN
  ) {
    ocupado = true
    try {
      await registrarAcao(
        info,
        t('p.automacao.desligadoPorFicarMinVazio', { minutos: a.vazio.minutos })
      )
      await desligarOuDesistir(info) // jeito normal: o backup de quando desliga acontece
    } finally {
      ocupado = false
    }
    return
  }

  // Reinício agendado, com aviso no chat 5 min e 1 min antes.
  if (a.reinicio.ligado && a.reinicio.dias.length) {
    alvoReinicio ??=
      proximoReinicio(a.reinicio.dias, a.reinicio.hora, new Date(agora))?.getTime() ?? null
    if (alvoReinicio) {
      const falta = alvoReinicio - agora
      if (falta <= 5 * MIN && falta > MIN && !avisou5) {
        avisou5 = true
        avisarNoChat(t('p.automacao.oServidorVaiReiniciarEm'))
      }
      if (falta <= MIN && avisou1 === null) {
        avisou1 = agora
        avisarNoChat(t('p.automacao.oServidorVaiReiniciarEm2'))
      }
      // Com gente online, só reinicia depois de dar ao menos 1 minuto de aviso.
      const avisado = jogadores === 0 || (avisou1 !== null && agora - avisou1 >= MIN - 5000)
      if (falta <= 0 && avisado && !backupRodando) {
        const quando = new Date(alvoReinicio)
        zerarReinicio()
        ocupado = true
        try {
          await registrarAcao(
            info,
            t('p.automacao.reiniciadoPeloHorarioAgendado', {
              v: quando.toLocaleDateString(idiomaAtual(), { weekday: 'long' }),
              hora: a.reinicio.hora
            })
          )
          // Sem o Java fechar, não religa: ligar por cima de um Java salvando o mundo não dá.
          if (await desligarOuDesistir(info)) {
            await esperarTarefas() // o backup feito ao desligar precisa terminar antes de ligar
            await ligar()
          }
        } catch (e) {
          await registrarAcao(
            info,
            t('p.automacao.oReinicioAgendadoFalhou', { v: detalhar(e).split('\n')[0] })
          )
        } finally {
          ocupado = false
        }
        return
      }
    }
  } else zerarReinicio()

  // Backup agendado, a cada X horas com o servidor ligado.
  if (a.backup.ligado && ultimoBackup && agora - ultimoBackup >= a.backup.horas * 60 * MIN) {
    ocupado = true
    try {
      await backupComServidorLigado(info)
    } finally {
      ultimoBackup = Date.now()
      ocupado = false
    }
  }
}

setInterval(() => {
  verificar().catch(
    registrarErro('automacao.ts', 'rodar a automação (desligar vazio, reinício, backup agendado)')
  )
}, INTERVALO)

export async function lerAutomacao(info: InfoServidor): Promise<EstadoAutomacao> {
  const a = config(info)
  const ligado = lerEstado() === 'ligado'
  const proximo =
    alvoReinicio ?? proximoReinicio(a.reinicio.dias, a.reinicio.hora, new Date())?.getTime() ?? null
  return {
    config: a,
    vazioDesligaEm:
      ligado && a.vazio.ligado && vazioDesde && lerJogadores().length === 0
        ? vazioDesde + a.vazio.minutos * MIN
        : null,
    proximoReinicio: a.reinicio.ligado ? proximo : null,
    proximoBackup:
      ligado && a.backup.ligado && ultimoBackup ? ultimoBackup + a.backup.horas * 60 * MIN : null,
    backupRodando
  }
}

export async function salvarAutomacao(
  info: InfoServidor,
  valor: unknown
): Promise<EstadoAutomacao> {
  const automacao = validarAutomacao(valor)
  await atualizarInfo(info, { automacao })
  zerarReinicio() // o horário pode ter mudado
  return lerAutomacao({ ...info, automacao })
}
