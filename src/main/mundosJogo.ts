import { shell } from 'electron'
import { randomUUID } from 'crypto'
import { existsSync } from 'fs'
import { copyFile, cp, lstat, mkdir, readFile, readdir, rename, rm } from 'fs/promises'
import { basename, join } from 'path'
import { nomeNoTar, tar } from './backup'
import { gravarPropriedades } from './config'
import { ErroApp, detalhar } from './erros'
import { instalacaoPorId } from './instalacoes'
import { jogoAbertoNa } from './jogo'
import { ladoDoJar } from './modSoCliente'
import { dentroDe } from './mundo'
import { lerNbt } from './zipSeguro'
import {
  ARQUIVOS_DA_SEMENTE,
  lerMundo,
  nomeDeMundoValido,
  nomeDoBackup,
  ordenarMundos,
  type MundoJogo
} from '../shared/mundosJogoRegras'
import type { ModDaInstalacao, MundoParaServidor } from '../shared/tipos'
import { t } from '../shared/i18n'

// Passo 77: os mundos do singleplayer de uma instalação (<pasta>/saves). O mundo original nunca
// muda: a lista, o backup e "Transformar em servidor" só leem. A tela manda o id da instalação e o
// nome da pasta do mundo; o caminho é montado e conferido aqui.

const SAVES = 'saves'
const BACKUPS = 'backups-mundos'

async function tamanhoDe(caminho: string): Promise<number> {
  // lstat: link e junction contam como arquivo (não entra num laço que volta para cima)
  const s = await lstat(caminho).catch(() => null)
  if (!s) return 0
  if (!s.isDirectory()) return s.size
  let total = 0
  for (const nome of await readdir(caminho).catch(() => [] as string[]))
    total += await tamanhoDe(join(caminho, nome))
  return total
}

const lerNbtDe = async (arquivo: string): Promise<unknown> =>
  lerNbt(await readFile(arquivo)) as unknown

export async function listarMundosJogo(id: unknown): Promise<MundoJogo[]> {
  const i = await instalacaoPorId(id)
  const saves = join(i.pasta, SAVES)
  const itens = await readdir(saves, { withFileTypes: true }).catch(() => [])
  const mundos: MundoJogo[] = []
  for (const item of itens) {
    const pasta = join(saves, item.name)
    if (!item.isDirectory() || !existsSync(join(pasta, 'level.dat'))) continue
    // level.dat estragado: o item entra como "não deu para ler" e a lista continua.
    const level = await lerNbtDe(join(pasta, 'level.dat')).catch(() => null)
    const geracao = await Promise.all(
      ARQUIVOS_DA_SEMENTE.map((a) =>
        existsSync(join(pasta, a)) ? lerNbtDe(join(pasta, a)).catch(() => null) : null
      )
    )
    mundos.push({ ...lerMundo(item.name, level, geracao), tamanho: await tamanhoDe(pasta) })
  }
  return ordenarMundos(mundos)
}

// Caminho do mundo dentro de saves/, conferido: nome sem separador, dentro da pasta e com level.dat.
async function pastaDoMundo(
  id: unknown,
  nome: unknown
): Promise<{ i: Awaited<ReturnType<typeof instalacaoPorId>>; pasta: string; nome: string }> {
  const i = await instalacaoPorId(id)
  if (!nomeDeMundoValido(nome)) throw new ErroApp(t('p.mundosJogo.esseMundoNaoExisteMais'))
  const saves = join(i.pasta, SAVES)
  const pasta = join(saves, nome)
  if (!dentroDe(saves, pasta) || pasta === saves || !existsSync(join(pasta, 'level.dat'))) {
    throw new ErroApp(t('p.mundosJogo.esseMundoNaoExisteMais'))
  }
  return { i, pasta, nome }
}

async function exigirJogoFechado(i: { id: string; pasta: string }): Promise<void> {
  if (await jogoAbertoNa(i.id, i.pasta)) throw new ErroApp(t('p.mundosJogo.fecheOJogoAntes'))
}

export async function jogoAbertoNaInstalacao(id: unknown): Promise<boolean> {
  const i = await instalacaoPorId(id)
  return jogoAbertoNa(i.id, i.pasta)
}

export async function abrirPastaDoMundo(id: unknown, nome: unknown): Promise<void> {
  const { pasta } = await pastaDoMundo(id, nome)
  const erro = await shell.openPath(pasta)
  if (erro) throw new ErroApp(t('p.mundosJogo.naoConseguiAbrirAPasta'), erro)
}

export async function abrirBackupsDeMundos(id: unknown): Promise<void> {
  const i = await instalacaoPorId(id)
  const pasta = join(i.pasta, BACKUPS)
  await mkdir(pasta, { recursive: true })
  const erro = await shell.openPath(pasta)
  if (erro) throw new ErroApp(t('p.mundosJogo.naoConseguiAbrirAPasta'), erro)
}

// .zip do mundo em <instalação>/backups-mundos/. Feito com nome provisório e renomeado no fim:
// falhou, não sobra .zip pela metade. Sem o session.lock (fica travado com o jogo aberto).
export async function backupDoMundo(id: unknown, nome: unknown): Promise<string> {
  const { i, nome: mundo } = await pastaDoMundo(id, nome)
  await exigirJogoFechado(i)
  const destino = join(i.pasta, BACKUPS)
  await mkdir(destino, { recursive: true })
  let arquivo = nomeDoBackup(mundo, new Date())
  for (let n = 2; existsSync(join(destino, arquivo)); n++)
    arquivo = arquivo.replace(/( \(\d+\))?\.zip$/, ` (${n}).zip`)
  const parcial = join(destino, `.parcial-${randomUUID()}.zip`)
  try {
    await tar([
      '-a',
      '-c',
      '-f',
      parcial,
      '--exclude',
      'session.lock',
      '-C',
      join(i.pasta, SAVES),
      nomeNoTar(mundo)
    ])
    await rename(parcial, join(destino, arquivo))
  } catch (e) {
    throw new ErroApp(t('p.mundosJogo.naoConseguiFazerOBackup'), detalhar(e))
  } finally {
    await rm(parcial, { force: true }).catch(() => {}) // provisório; o Windows limpa o que sobrar
  }
  return arquivo
}

// Os .jar ativos de mods/ e de que lado cada um precisa estar. Só lê.
export async function modsDaInstalacao(id: unknown): Promise<ModDaInstalacao[]> {
  const i = await instalacaoPorId(id)
  const pasta = join(i.pasta, 'mods')
  const nomes = (await readdir(pasta).catch(() => []))
    .filter((n) => /\.jar$/i.test(n))
    .sort((a, b) => a.localeCompare(b))
  const lista: ModDaInstalacao[] = []
  for (const arquivo of nomes) lista.push({ arquivo, lado: await ladoDoJar(join(pasta, arquivo)) })
  return lista
}

// ---------- Transformar em servidor ----------

// Primeiro passo da criação: confere o jogo fechado e copia o mundo (sem o session.lock) para uma
// pasta provisória dentro de `base` (a pasta dos servidores, no mesmo disco: o rename do fim não
// atravessa discos). Daqui em diante o original não é mais lido. Quem chama apaga a provisória.
export async function copiarMundoParaPreparo(
  pedido: MundoParaServidor,
  base: string
): Promise<string> {
  const { i, pasta } = await pastaDoMundo(pedido?.instalacaoId, pedido?.pasta)
  await exigirJogoFechado(i)
  await mkdir(base, { recursive: true })
  const provisoria = join(base, `.mundo-${randomUUID()}`)
  try {
    await cp(pasta, provisoria, {
      recursive: true,
      filter: (c) => basename(c) !== 'session.lock'
    })
  } catch (e) {
    await rm(provisoria, { recursive: true, force: true }).catch(() => {}) // cópia incompleta
    throw new ErroApp(t('p.mundosJogo.naoConseguiCopiarOMundo'), detalhar(e))
  }
  return provisoria
}

// Último passo: a cópia vira o mundo ativo do servidor (primeiro nome livre entre world, world 2...).
export async function colocarMundoNoServidor(provisoria: string, servidor: string): Promise<void> {
  let nome = 'world'
  for (let n = 2; existsSync(join(servidor, nome)); n++) nome = `world ${n}`
  await rename(provisoria, join(servidor, nome))
  await gravarPropriedades(servidor, { 'level-name': nome })
}

// Os mods escolhidos na lista vão da pasta mods/ da instalação para a do servidor (cópia local,
// nada é baixado). Só nomes que estão lá.
export async function copiarModsDaInstalacao(
  instalacaoId: unknown,
  mods: unknown,
  servidor: string
): Promise<void> {
  if (!Array.isArray(mods) || mods.length === 0) return
  const i = await instalacaoPorId(instalacaoId)
  const origem = join(i.pasta, 'mods')
  const existentes = new Set(await readdir(origem).catch(() => []))
  await mkdir(join(servidor, 'mods'), { recursive: true })
  for (const m of mods) {
    if (typeof m !== 'string' || !/\.jar$/i.test(m) || !nomeDeMundoValido(m) || !existentes.has(m))
      throw new ErroApp(t('p.mundosJogo.esseModNaoEstaMais', { nome: String(m) }))
    await copyFile(join(origem, m), join(servidor, 'mods', m))
  }
}
