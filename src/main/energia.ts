import { app, powerMonitor, powerSaveBlocker } from 'electron'
import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { rm } from 'fs/promises'
import { join } from 'path'
import type { EnergiaEstado, EstadoServidor } from '../shared/tipos'
import { gravarComSeguranca, lerTexto } from './config'
import { criarBloqueio } from './energiaRegras'
import { registrarErro } from './registroErros'
import { avisarTela, eventos, lerEstado, registrarNoConsole } from './servidor'
import { criarTampa } from './tampa'
import { t } from '../shared/i18n'

// Passo 63, parte B: o servidor continua no ar com a tela apagada (B1) ou a tampa fechada (B2),
// e avisa quando o notebook está na bateria (B3). Só um servidor fica ligado por vez, então
// "o último servidor desligou" é o estado voltar a desligado.

const SISTEMA = process.env.SystemRoot ?? 'C:\\Windows'
const POWERCFG = join(SISTEMA, 'System32', 'powercfg.exe')
const POWERSHELL = join(SISTEMA, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')

// Programa do Windows com argumentos fixos, sem shell. Falha com código diferente de 0.
function rodar(exe: string, argumentos: string[]): Promise<string> {
  return new Promise((resolver, falhar) => {
    // 15 s: um powercfg travado não segura a fila da tampa nem a tela.
    const filho = spawn(exe, argumentos, { windowsHide: true, timeout: 15_000 })
    let saida = ''
    filho.stdout?.on('data', (d) => (saida += d))
    filho.on('error', falhar)
    filho.on('close', (codigo) =>
      codigo === 0 ? resolver(saida) : falhar(new Error(`${exe} saiu com código ${codigo}`))
    )
  })
}

const arquivoOpcoes = (): string => join(app.getPath('userData'), 'energia.json')
// Criada no primeiro uso: a pasta de dados só fica certa depois do app.setPath dos testes.
let tampaCriada: ReturnType<typeof criarTampa> | undefined
// Passo 64: tampa-original.json estava estragado. A tela avisa até a pessoa dizer que conferiu.
let tampaEstragada = false
// Passo 65 (A5): o aviso fica marcado em disco até o "Entendi" e volta se o app fechar antes.
let marcando: Promise<unknown> = Promise.resolve() // grava e apaga a marca sempre em ordem
const arquivoConferir = (): string => join(app.getPath('userData'), 'tampa-conferir.json')
const tampa = (): ReturnType<typeof criarTampa> =>
  (tampaCriada ??= criarTampa(
    (args) => rodar(POWERCFG, args),
    join(app.getPath('userData'), 'tampa-original.json'),
    (e) => {
      registrarErro('energia.ts', 'ler tampa-original.json')(e)
      registrarNoConsole(t('energia.tampaEstragada'))
      tampaEstragada = true
      avisarTela('energia:mudou', null)
      marcando = marcando
        .then(() => gravarComSeguranca(arquivoConferir(), JSON.stringify({ desde: Date.now() })))
        .catch(registrarErro('energia.ts', 'marcar o aviso da tampa'))
    }
  ))

// A pessoa conferiu a tampa no Windows: o aviso sai.
export function conferiTampa(): Promise<void> {
  tampaEstragada = false
  avisarTela('energia:mudou', null)
  const r = marcando.then(() => rm(arquivoConferir(), { force: true }))
  marcando = r.catch(() => {})
  return r
}
const bloqueio = criarBloqueio(
  () => powerSaveBlocker.start('prevent-app-suspension'),
  (id) => powerSaveBlocker.stop(id)
)

interface Opcoes {
  naoSuspender: boolean // B1, ligada por padrão
  tampaFechada: boolean // B2, desligada por padrão
}
let opcoes: Opcoes = { naoSuspender: true, tampaFechada: false }
let notebook: boolean | null = null

async function lerOpcoes(): Promise<void> {
  try {
    const d = JSON.parse((await lerTexto(arquivoOpcoes())) ?? '{}') as Partial<Opcoes>
    opcoes = { naoSuspender: d.naoSuspender !== false, tampaFechada: d.tampaFechada === true }
  } catch {
    // arquivo estragado: fica o padrão
  }
}

// Tem bateria = notebook (ou tablet). Lido uma vez; sem resposta, conta como não notebook.
async function ehNotebook(): Promise<boolean> {
  notebook ??= await rodar(POWERSHELL, [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    '(Get-CimInstance Win32_Battery | Measure-Object).Count'
  ])
    .then((s) => Number(s.trim()) > 0)
    .catch(() => false)
  return notebook
}

// Ler se é notebook abre um PowerShell (uns 350 ms). Só quem mostra a opção da tampa pede isso;
// o aviso da bateria vem do powerMonitor e não atrasa a abertura do app.
export async function estadoEnergia(comNotebook = true): Promise<EnergiaEstado> {
  return {
    ...opcoes,
    notebook: comNotebook ? await ehNotebook() : (notebook ?? false),
    naBateria: powerMonitor.isOnBatteryPower(),
    bloqueando: bloqueio.ativo(),
    tampaTrocada: tampa().trocada(),
    tampaEstragada
  }
}

let ajustando: Promise<unknown> = Promise.resolve()
// Uma coisa por vez: mudar as opções e ajustar o bloqueio e a tampa nunca se cruzam (Passo 64).
function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const r = ajustando.then(tarefa)
  ajustando = r.catch(() => {})
  return r
}

// Põe o bloqueio e a tampa de acordo com o estado do servidor e as opções.
function ajustar(estado: EstadoServidor): Promise<void> {
  const noAr = estado !== 'desligado'
  return naFila(async () => {
    bloqueio.ajustar(noAr && opcoes.naoSuspender)
    if (noAr && opcoes.tampaFechada && (await ehNotebook())) {
      await tampa()
        .trocar()
        .catch((e) => {
          registrarNoConsole(t('energia.tampaNaoTrocou'))
          registrarErro('energia.ts', 'trocar a ação da tampa')(e)
        })
    } else if (tampa().trocada()) {
      await tampa().devolver().catch(registrarErro('energia.ts', 'devolver a ação da tampa'))
    }
    avisarTela('energia:mudou', null)
  })
}

export async function mudarEnergia(valor: unknown): Promise<EnergiaEstado> {
  const v = (valor ?? {}) as Partial<Opcoes>
  // Na fila: o "antes" de uma mudança é sempre o resultado da anterior, mesmo com duas juntas.
  await naFila(async () => {
    const antes = opcoes
    opcoes = {
      naoSuspender: typeof v.naoSuspender === 'boolean' ? v.naoSuspender : opcoes.naoSuspender,
      tampaFechada: typeof v.tampaFechada === 'boolean' ? v.tampaFechada : opcoes.tampaFechada
    }
    try {
      await gravarComSeguranca(arquivoOpcoes(), JSON.stringify(opcoes, null, 2))
    } catch (e) {
      opcoes = antes // a tela diz que não deu certo: o app continua com o que estava salvo
      throw e
    }
  })
  await ajustar(lerEstado())
  return estadoEnergia()
}

// Ao sair do app: devolve a tampa (o servidor já desligou antes).
export function devolverAoSair(): Promise<void> {
  bloqueio.ajustar(false)
  // Na fila: um ajuste que ainda espera (ex.: trocar a tampa ao desligar) nunca roda depois.
  return naFila(() => tampa().devolver()).catch(
    registrarErro('energia.ts', 'devolver a tampa ao sair')
  )
}

// Ao abrir: lê as opções e devolve a tampa se o app fechou de repente com ela trocada.
export async function iniciarEnergia(): Promise<void> {
  await lerOpcoes()
  tampaEstragada = existsSync(arquivoConferir())
  // Sem esperar: a abertura não depende do powercfg. A fila da tampa põe esta devolução antes de
  // qualquer troca.
  void tampa().devolver().catch(registrarErro('energia.ts', 'devolver a tampa ao abrir'))
  eventos.on('estado', (estado) => void ajustar(estado))
  // Passo 67 (C1): o Windows pode trocar de plano com o servidor no ar (ex.: ao tirar da tomada).
  // A cada 20 s o app confere o plano ativo; um plano novo também ganha o "não fazer nada".
  setInterval(() => {
    if (lerEstado() === 'desligado' || !opcoes.tampaFechada || !tampa().trocada()) return
    naFila(() => tampa().acompanhar()).catch(
      registrarErro('energia.ts', 'trocar a tampa no plano de energia novo')
    )
  }, 20_000)
  powerMonitor.on('on-battery', () => avisarTela('energia:mudou', null))
  powerMonitor.on('on-ac', () => avisarTela('energia:mudou', null))
}
