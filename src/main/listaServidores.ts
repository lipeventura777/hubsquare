import { existsSync } from 'fs'
import { readdir, rm, stat } from 'fs/promises'
import { join } from 'path'
import { EXTRAS_TIPOS, type ItemServidor, type TipoId } from '../shared/tipos'
import { compactarMundo, listarBackups } from './backup'
import { lerArquivoPropriedades } from './config'
import { lerJogadores } from './jogadores'
import { ErroApp, detalhar } from './erros'
import { dentroDe } from './mundo'
import {
  comServidorDesligado,
  desligar,
  esperarTarefas,
  lerEstado,
  ligar,
  pastaServidores
} from './servidor'
import { lerIcone } from './icone'
import { textoEmprestado } from './passarRegras'
import { apagarSobrasDoServidor } from './sobras'
import { acharItem, definirAtivo, lerIndice, lerInfo, removerItem } from './servidores'
import { t } from '../shared/i18n'

// Ações da tela Servidores. Regra: só o servidor ativo pode estar ligado, então trocar o ativo
// com um servidor ligado sempre passa por desligar (com o backup de sempre) antes.

// Passo 55: quantos .jar ativos tem na pasta de mods ou plugins (sem ler os arquivos).
async function contarExtras(pasta: string, tipo: TipoId): Promise<number> {
  const dir = EXTRAS_TIPOS[tipo]
  if (!dir) return 0
  const nomes = await readdir(join(pasta, dir)).catch(() => [])
  return nomes.filter((n) => n.toLowerCase().endsWith('.jar')).length
}

// Os jogadores do servidor ligado. Confere de novo, sem await entre a conferência e a leitura,
// que este ainda é o ativo e está ligado (a lista de jogadores é a do servidor ativo).
async function jogadoresDe(
  id: string,
  pasta: string
): Promise<{ online: number; max: number } | null> {
  const props = await lerArquivoPropriedades(pasta).catch(() => new Map<string, string>())
  const { ativo } = await lerIndice()
  if (ativo !== id || lerEstado() !== 'ligado') return null
  return { online: lerJogadores().length, max: Number(props.get('max-players')) || 20 }
}

// Passo 75: o servidor grava logs/latest.log sempre que roda; a data dele é "a última vez que foi usado".
async function usadoEm(pasta: string): Promise<string | null> {
  const info = await stat(join(pasta, 'logs', 'latest.log')).catch(() => null)
  return info ? info.mtime.toISOString() : null
}

export async function listarServidores(): Promise<ItemServidor[]> {
  const indice = await lerIndice()
  return Promise.all(
    indice.servidores.map(async (s): Promise<ItemServidor> => {
      const info = await lerInfo(s)
      const estado = s.id === indice.ativo ? lerEstado() : 'desligado'
      const backups = info ? await listarBackups(info).catch(() => []) : []
      return {
        // Fase M7: "Com Bia desde 13/11/2026", enquanto o servidor está passado para um amigo.
        emprestado: info?.emprestado ? textoEmprestado(info.emprestado) : undefined,
        id: s.id,
        nome: s.nome,
        tipo: s.tipo,
        versao: s.versao,
        ativo: s.id === indice.ativo,
        estado,
        icone: await lerIcone(s.pasta),
        modpack: info?.modpack?.nome ?? null,
        extras: await contarExtras(s.pasta, s.tipo),
        ultimoBackup: backups.reduce<string | null>((a, b) => (a && a > b.data ? a : b.data), null),
        jogadores: estado === 'ligado' ? await jogadoresDe(s.id, s.pasta) : null,
        usadoEm: await usadoEm(s.pasta)
      }
    })
  )
}

// Tamanho da pasta de cada servidor, à parte da lista: somar uma pasta grande demora, e a lista
// aparece antes. Chamado uma vez por abertura da tela.
export async function tamanhosDosServidores(): Promise<Record<string, number>> {
  const indice = await lerIndice()
  const pares = await Promise.all(
    indice.servidores.map(async (s) => [s.id, await tamanhoDaPasta(s.pasta)] as const)
  )
  return Object.fromEntries(pares)
}

async function tamanhoDaPasta(caminho: string): Promise<number> {
  const entradas = await readdir(caminho, { withFileTypes: true }).catch(() => [])
  let total = 0
  for (const e of entradas) {
    const filho = join(caminho, e.name)
    if (e.isDirectory()) total += await tamanhoDaPasta(filho)
    else if (e.isFile()) total += (await stat(filho).catch(() => null))?.size ?? 0
  }
  return total
}

export async function ativarServidor(id: unknown): Promise<void> {
  const item = await acharItem(id)
  if (!item) throw new ErroApp(t('p.listaServidores.esseServidorNaoEstaMais'))
  const indice = await lerIndice()
  if (item.id === indice.ativo) return
  if (lerEstado() !== 'desligado') {
    throw new ErroApp(t('p.listaServidores.outroServidorEstaLigadoDesligue'))
  }
  await definirAtivo(item.id)
}

// "Desligar X e ligar Y": desliga o ligado do jeito certo, espera o backup, troca e (se pedido) liga.
export async function trocarServidor(id: unknown, ligarDepois: unknown): Promise<void> {
  const item = await acharItem(id)
  if (!item) throw new ErroApp(t('p.listaServidores.esseServidorNaoEstaMais'))
  if (!(await lerInfo(item))) {
    throw new ErroApp(t('p.listaServidores.aPastaDoServidorNao', { nome: item.nome }))
  }
  await desligar()
  await esperarTarefas() // o backup feito ao desligar precisa terminar antes
  await definirAtivo(item.id)
  if (ligarDepois === true) await ligar()
}

// Apagar: só desligado, com o nome digitado igual, backup final do mundo antes,
// e só se a pasta estiver dentro de Documentos/HubSquare/servidores.
export async function apagarServidor(id: unknown, confirmacao: unknown): Promise<void> {
  const item = await acharItem(id)
  if (!item) throw new ErroApp(t('p.listaServidores.esseServidorNaoEstaMais'))
  if (confirmacao !== item.nome) {
    throw new ErroApp(t('p.listaServidores.oNomeDigitadoNaoConfere'))
  }
  const indice = await lerIndice()
  if (item.id === indice.ativo && lerEstado() !== 'desligado') {
    throw new ErroApp(t('p.listaServidores.desligueOServidorAntesDe'))
  }
  if (!dentroDe(pastaServidores(), item.pasta) || item.pasta === pastaServidores()) {
    throw new ErroApp(t('p.listaServidores.aPastaDesseServidorFica'), item.pasta)
  }

  return comServidorDesligado(async () => {
    const info = await lerInfo(item)
    if (info) {
      try {
        await compactarMundo(info, undefined, 'apagar') // backup final; ele fica em Documentos/HubSquare/backups
      } catch (e) {
        throw new ErroApp(t('p.listaServidores.naoConseguiFazerOBackup'), detalhar(e))
      }
    }
    if (existsSync(item.pasta)) {
      try {
        await rm(item.pasta, { recursive: true, force: true })
      } catch (e) {
        throw new ErroApp(t('p.listaServidores.naoConseguiApagarAPasta'), detalhar(e))
      }
    }
    await removerItem(item.id)
    await apagarSobrasDoServidor(item.id)
  })
}
