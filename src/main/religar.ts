import { app } from 'electron'
import { readFile, rm } from 'fs/promises'
import { join } from 'path'
import { AUTOMACAO_PADRAO, validarAutomacao } from '../shared/automacao'
import {
  passoReligar,
  proximaTentativa,
  quedaGuardada,
  type FatoReligar,
  type MarcaReligar
} from '../shared/religarRegras'
import type { InfoServidor, QuedaServidor } from '../shared/tipos'
import { t } from '../shared/i18n'
import { gravarComSeguranca } from './config'
import { listarTravamentos } from './logs'
import { registrarErro } from './registroErros'
import {
  avisarTela,
  eventos,
  lerEstado,
  ligar,
  registrarNoConsole,
  servidorAtual
} from './servidor'

// Passo 64, parte B: religar sozinho se o servidor cair. A queda vem do desligou (regra em
// src/shared/religarRegras.ts); espera 10, 30 e 60 s e para na quarta queda em 10 minutos.
// O ligar já espera o backup do desligamento (B4), então nunca liga por cima dele.

let quedas: number[] = []
let queda: QuedaServidor | null = null
let marca: MarcaReligar = { religando: false, falhou: false }
let espera: NodeJS.Timeout | undefined
let ligouPelaPessoa = 0 // muda quando a pessoa liga: uma queda ainda sendo tratada não religa

const religarLigado = (info: InfoServidor): boolean =>
  validarAutomacao(info.automacao ?? AUTOMACAO_PADRAO).religar.ligado

// Passo 65 (A5): o aviso fica gravado até o "Entendi" e volta se o app fechar antes.
const arquivoQueda = (): string => join(app.getPath('userData'), 'queda.json')
let carregada = false
let gravando: Promise<unknown> = Promise.resolve()
let versao = 0 // muda a cada aviso novo: uma leitura do arquivo que chega depois não vale

function mudar(nova: QuedaServidor | null): void {
  queda = nova
  carregada = true // o que acontecer agora vale mais que o arquivo
  versao++
  avisarTela('religar:mudou', nova)
  // Em fila: um "Entendi" logo depois de um aviso novo nunca deixa a gravação antiga por último.
  gravando = gravando
    .then(() =>
      nova
        ? gravarComSeguranca(arquivoQueda(), JSON.stringify(nova))
        : rm(arquivoQueda(), { force: true })
    )
    .catch(registrarErro('religar.ts', 'guardar o aviso de queda'))
}

// Duas leituras ao mesmo tempo esperam a mesma leitura do arquivo: a segunda não devolve o null
// de antes de o arquivo ser lido (Passo 70).
let leitura: Promise<void> | null = null

export async function lerQueda(): Promise<QuedaServidor | null> {
  if (!carregada) {
    carregada = true
    const antes = versao
    leitura = readFile(arquivoQueda(), 'utf8')
      .then((s) => JSON.parse(s) as unknown)
      .catch(() => null)
      .then((x) => {
        const lida = quedaGuardada(x)
        if (antes === versao) queda = lida
      })
  }
  await leitura
  return queda
}

// A pessoa viu o aviso na Visão geral.
export function dispensarQueda(): void {
  if (queda?.resultado !== 'esperando') mudar(null)
}

// Quem está ligando: a regra fica em src/shared/religarRegras.ts (passoReligar).
function aoFato(fato: FatoReligar): void {
  const { marca: nova, efeito } = passoReligar(marca, fato)
  marca = nova
  if (efeito === 'pessoaLigou') {
    // A pessoa ligou: a contagem de quedas recomeça e o aviso antigo sai.
    clearTimeout(espera)
    ligouPelaPessoa++
    quedas = []
    if (queda || !carregada) mudar(null) // também apaga um aviso guardado que a tela nem leu
  } else if (efeito === 'religou') {
    eventos.emit('religou')
    if (queda) mudar({ ...queda, resultado: 'religou' })
    registrarNoConsole(t('religar.console.religou'))
  } else if (efeito === 'naoReligou') {
    // Fechou enquanto religava. Se o conserto ao ligar achar o que arrumar, ele liga de novo
    // (e conta como o app); se não, mostra o problema e o aviso fica assim.
    if (queda) mudar({ ...queda, resultado: 'naoReligou' })
  }
}
eventos.on('estado', aoFato)
eventos.on('consertando', () => aoFato('consertando'))

eventos.on('desligou', ({ info, queda: caiu }) => {
  if (caiu) aoCair(info).catch(registrarErro('religar.ts', 'religar o servidor que caiu'))
})

async function aoCair(info: InfoServidor): Promise<void> {
  const vez = ligouPelaPessoa
  // A opção pode ter mudado depois de ligar: vale a do disco.
  const atual = await servidorAtual()
  if (atual?.id !== info.id || !religarLigado(atual) || vez !== ligouPelaPessoa) return
  const agora = Date.now()
  const { quedas: recentes, esperaMs } = proximaTentativa(quedas, agora)
  quedas = recentes
  // O Java escreve o relatório de travamento antes de fechar.
  const relatorio = (await listarTravamentos(atual).catch(() => [])).some(
    (r) => Date.parse(r.data) >= agora - 120_000
  )
  if (vez !== ligouPelaPessoa) return // a pessoa ligou enquanto o app lia o relatório
  if (esperaMs === null) {
    mudar({ quando: agora, resultado: 'parou', relatorio })
    registrarNoConsole(t('religar.console.parou'))
    return
  }
  mudar({ quando: agora, resultado: 'esperando', relatorio })
  registrarNoConsole(t('religar.console.vaiReligar', { s: esperaMs / 1000 }))
  clearTimeout(espera)
  espera = setTimeout(() => {
    tentar(atual.id).catch(registrarErro('religar.ts', 'religar o servidor que caiu'))
  }, esperaMs)
}

async function tentar(id: string): Promise<void> {
  const atual = await servidorAtual()
  // Nesse meio tempo a pessoa ligou, trocou de servidor ou desligou a opção: não religa.
  if (lerEstado() !== 'desligado' || atual?.id !== id || !religarLigado(atual)) {
    if (queda?.resultado === 'esperando') mudar(null)
    return
  }
  marca = { religando: true, falhou: false }
  try {
    await ligar()
  } catch (e) {
    marca = { religando: false, falhou: false }
    const motivo = e instanceof Error ? e.message : String(e)
    if (queda) mudar({ ...queda, resultado: 'naoReligou', motivo })
    registrarNoConsole(t('religar.console.naoReligou', { v: motivo }))
  }
}
