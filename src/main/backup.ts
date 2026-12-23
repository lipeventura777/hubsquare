import { spawn } from 'child_process'
import { dialog, type BrowserWindow } from 'electron'
import { existsSync } from 'fs'
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  statfs,
  writeFile
} from 'fs/promises'
import { basename, isAbsolute, join } from 'path'
import {
  TIPOS_BACKUP,
  type Backup,
  type CopiaExtra,
  type InfoServidor,
  type MotivoCopia,
  type TipoBackup
} from '../shared/tipos'
import { copiarHoje, limpezaDeAntigos, rotacaoNova, sobrandoNaCopia } from './backupRegras'
import { gravarComSeguranca } from './config'
import { ErroApp, detalhar } from './erros'
import { migrarPasta, raizDocumentos } from './migracao'
import { dentroDe, guardarMundoAtual, nivelDoMundo, pastasDoMundo } from './mundo'
import {
  atualizarInfo,
  avisarTela,
  comServidorDesligado,
  eventos,
  registrarNoConsole
} from './servidor'
import { t } from '../shared/i18n'
import { registrarErro } from './registroErros'
import { acharItem, lerInfo } from './servidores'
import { salvandoDurante } from './salvando'

// Backups do mundo em .zip, feitos com o tar que vem no Windows (sem biblioteca extra).
// Só apaga arquivos dentro de Documentos/HubSquare/backups.

const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')

function raizBackups(): string {
  return join(raizDocumentos(), 'backups')
}

// Usa o nome da pasta do servidor (não muda ao renomear), que é o nome dado na criação.
// Instalações do PlaySquare ficam em backups/jogo/<pasta>, para não misturar com um servidor de
// mesmo nome.
export function pastaBackups(info: InfoServidor): string {
  return info.jogador
    ? join(raizBackups(), 'jogo', basename(info.pasta))
    : join(raizBackups(), basename(info.pasta))
}

// Pasta que entra num zip novo. Um nome que começa com - ou @ seria lido como opção do tar. Só ele
// leva o ./: com ./ no zip, o Explorer do Windows mostra o arquivo vazio.
export const nomeNoTar = (pasta: string): string => (/^[-@]/.test(pasta) ? `./${pasta}` : pasta)

// Devolve o que o tar escreveu na saída (a lista, no -t).
export function tar(argumentos: string[], cwd?: string): Promise<string> {
  return new Promise((resolver, falhar) => {
    const filho = spawn(TAR, argumentos, { cwd, windowsHide: true })
    let saida = ''
    let lista = ''
    filho.stdout.on('data', (d) => (lista += d))
    filho.stderr.on('data', (d) => (saida += d))
    filho.on('error', falhar)
    filho.on('close', (codigo) =>
      codigo === 0 ? resolver(lista) : falhar(new Error(`tar saiu com código ${codigo}\n${saida}`))
    )
  })
}

// Nome com data e hora locais, que também deixa a lista em ordem: 2026-11-09_16-46-05.zip
function nomeDoArquivo(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.zip`
}

const EH_BACKUP = /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(-\d+)?\.zip$/

// Tipo e proteção de cada backup (Fase 23.2), na pasta de backups do servidor.
const META = 'hubsquare-backups.json'
// regra: 2 marca os backups feitos com a rotação do Passo 65; só esses saem por ela.
type Meta = Record<string, { tipo?: TipoBackup; protegido?: boolean; regra?: number }>
const REGRA = 2

async function lerMeta(info: InfoServidor): Promise<Meta> {
  try {
    migrarPasta(pastaBackups(info)) // Fase E2: hubsquare-backups.json que sobrou
    const d = JSON.parse(await readFile(join(pastaBackups(info), META), 'utf8'))
    return d && typeof d === 'object' ? d : {}
  } catch {
    // sem o arquivo de anotações (ou estragado): cada backup aparece sem tipo nem proteção
    return {}
  }
}

let filaMeta: Promise<unknown> = Promise.resolve()

function mudarMeta(info: InfoServidor, mudar: (m: Meta) => void): Promise<void> {
  const r = filaMeta.then(async () => {
    const m = await lerMeta(info)
    mudar(m)
    await mkdir(pastaBackups(info), { recursive: true })
    await gravarComSeguranca(join(pastaBackups(info), META), JSON.stringify(m, null, 2))
  })
  filaMeta = r.catch(() => {}) // a fila só não pode parar; quem esperou a tarefa recebe o erro
  return r
}

export async function listarBackups(info: InfoServidor): Promise<Backup[]> {
  const pasta = pastaBackups(info)
  let nomes: string[]
  try {
    nomes = (await readdir(pasta)).filter((n) => EH_BACKUP.test(n))
  } catch {
    // a pasta de backups ainda não existe: lista vazia
    return []
  }
  const meta = await lerMeta(info)
  const lista = await Promise.all(
    nomes.map(async (arquivo) => {
      const s = await stat(join(pasta, arquivo))
      const m = meta[arquivo] ?? {}
      return {
        arquivo,
        data: s.mtime.toISOString(),
        tamanho: s.size,
        tipo: m.tipo && TIPOS_BACKUP.includes(m.tipo) ? m.tipo : null,
        protegido: m.protegido === true
      }
    })
  )
  return lista.sort((a, b) => b.arquivo.localeCompare(a.arquivo))
}

// Apaga um backup que está mesmo dentro da pasta de backups deste servidor.
async function apagarArquivo(info: InfoServidor, arquivo: string): Promise<void> {
  const caminho = join(pastaBackups(info), arquivo)
  if (EH_BACKUP.test(arquivo) && dentroDe(pastaBackups(info), caminho)) {
    await rm(caminho, { force: true })
  }
}

// Rotação (Passo 65): os 3 mais novos e o mais novo de cada um dos últimos 7 dias. Só entram
// os backups marcados com a regra; os de antes e os protegidos nunca saem por ela. Sem o
// arquivo de anotações, nada é marcado e nada sai.
async function apagarAntigos(info: InfoServidor): Promise<void> {
  const meta = await lerMeta(info)
  const velhos = rotacaoNova(
    await listarBackups(info),
    (b) => meta[b.arquivo]?.regra === REGRA,
    new Date()
  )
  for (const velho of velhos) await apagarArquivo(info, velho.arquivo)
  if (velhos.length) await mudarMeta(info, (m) => velhos.forEach((v) => delete m[v.arquivo]))
}

// Tela Cópias de segurança: apaga os escolhidos. A tela confirma antes; apagar todos exige o
// nome do servidor. Protegidos não saem.
export async function apagarBackups(
  info: InfoServidor,
  arquivos: unknown,
  nomeDigitado: unknown
): Promise<void> {
  const lista = await listarBackups(info)
  const pedidos = Array.isArray(arquivos) ? [...new Set(arquivos)] : []
  const escolhidos = lista.filter((b) => pedidos.includes(b.arquivo))
  if (!escolhidos.length || escolhidos.length !== pedidos.length) {
    throw new ErroApp(t('p.backup.algumDessesBackupsNaoExiste'))
  }
  if (escolhidos.some((b) => b.protegido)) {
    throw new ErroApp(t('p.backup.backupsProtegidosNaoPodemSer'))
  }
  if (escolhidos.length === lista.length && nomeDigitado !== info.nome) {
    throw new ErroApp(t('p.backup.paraApagarTodosOsBackups'))
  }
  for (const b of escolhidos) await apagarArquivo(info, b.arquivo)
  await mudarMeta(info, (m) => escolhidos.forEach((b) => delete m[b.arquivo]))
  avisarTela('backups:mudou', null)
}

// Passo 67 (C2): o que o Limpar backups antigos tiraria agora, e quanto espaço libera.
export async function planejarLimpeza(
  info: InfoServidor
): Promise<{ arquivos: string[]; bytes: number }> {
  const sair = limpezaDeAntigos(await listarBackups(info), new Date())
  return { arquivos: sair.map((b) => b.arquivo), bytes: sair.reduce((t, b) => t + b.tamanho, 0) }
}

// Só depois da confirmação na tela. Apaga só o que a pessoa viu e que a regra ainda tira agora:
// um backup protegido ou feito depois de abrir o diálogo nunca sai.
export async function limparAntigos(info: InfoServidor, arquivos: unknown): Promise<number> {
  const vistos = new Set(Array.isArray(arquivos) ? arquivos : [])
  const sair = limpezaDeAntigos(await listarBackups(info), new Date()).filter(
    (b) => vistos.has(b.arquivo) && !b.protegido
  )
  for (const b of sair) await apagarArquivo(info, b.arquivo)
  if (sair.length) await mudarMeta(info, (m) => sair.forEach((b) => delete m[b.arquivo]))
  avisarTela('backups:mudou', null)
  return sair.length
}

export async function protegerBackup(
  info: InfoServidor,
  arquivo: unknown,
  protegido: unknown
): Promise<void> {
  if (
    typeof arquivo !== 'string' ||
    !(await listarBackups(info)).some((b) => b.arquivo === arquivo)
  ) {
    throw new ErroApp(t('p.backup.esseBackupNaoExisteMais'))
  }
  await mudarMeta(info, (m) => {
    m[arquivo] = { ...m[arquivo], protegido: protegido === true }
  })
  avisarTela('backups:mudou', null)
}

// Compacta o mundo atual (ou o mundo "nivel"). Precisa ser chamado com o servidor desligado e
// a trava pega, ou com o salvamento pausado (backup agendado, ver automacao.ts). Também usado
// antes de apagar um servidor, trocar a versão e mexer em mundos.
// Fase L1: backups compactando agora (a atualização do app espera terminar).
export let backupsEmAndamento = 0

// Passo 74b: o backup inteiro conta como "salvando" (só aparece com o servidor ligado). O de uma
// instalação do jogador não conta: não é o mundo do servidor.
export function compactarMundo(
  info: InfoServidor,
  nivelEscolhido: string | undefined,
  tipo: TipoBackup,
  extras: string[] = [] // Fase M7: outros mundos e arquivos que vão ser trocados
): Promise<string | null> {
  const tarefa = (): Promise<string | null> => compactar(info, nivelEscolhido, tipo, extras)
  return info.jogador ? tarefa() : salvandoDurante(tarefa)
}

async function compactar(
  info: InfoServidor,
  nivelEscolhido: string | undefined,
  tipo: TipoBackup,
  extras: string[]
): Promise<string | null> {
  const nivel = nivelEscolhido ?? (await nivelDoMundo(info.pasta))
  const pastas = [...new Set([...pastasDoMundo(nivel), ...extras])].filter((p) =>
    existsSync(join(info.pasta, p))
  )
  if (!pastas.length) return null // servidor ainda nunca ligou: não há mundo

  const pasta = pastaBackups(info)
  await mkdir(pasta, { recursive: true })
  // Outro no mesmo segundo: "-2" depois dos segundos, sem trocar nada do nome.
  const base = nomeDoArquivo()
  let nome = base
  for (let i = 2; existsSync(join(pasta, nome)); i++) nome = base.replace('.zip', `-${i}.zip`)
  // O tar decide o formato pela extensão, então o temporário também termina em .zip.
  const temporario = join(pasta, `criando-${nome}`)
  backupsEmAndamento++
  try {
    // O session.lock fica travado com o servidor ligado (backup agendado) e o jogo recria ele.
    // C1: o backup ao desligar usa compressão nível 1 (uns 11% mais rápido, tamanho quase igual).
    await tar([
      '-a',
      '-c',
      ...(tipo === 'desligar' ? ['--options', 'zip:compression-level=1'] : []),
      '-f',
      temporario,
      '--exclude',
      'session.lock',
      '-C',
      info.pasta,
      ...pastas.map(nomeNoTar)
    ])
    // Só conta como pronto depois de abrir o zip e listar; com o mundo no disco, o level.dat
    // tem que estar na lista. O tar do Windows estraga acentos na lista (Mundo São vira
    // Mundo S?o), então a comparação usa só os caracteres ASCII dos dois lados, sem o ?
    // (que nunca está num nome de pasta do Windows).
    const ascii = (x: string): string => x.replace(/^\.\/|[^\x20-\x7e]|\?/g, '')
    const lista = (await tar(['-t', '-f', temporario])).split(/\r?\n/).map(ascii)
    if (
      existsSync(join(info.pasta, nivel, 'level.dat')) &&
      !lista.includes(ascii(`${nivel}/level.dat`))
    ) {
      throw new ErroApp(t('p.backup.backupSemLevelDat', { nivel }))
    }
    await rename(temporario, join(pasta, nome))
  } catch (e) {
    await rm(temporario, { force: true })
    throw e
  } finally {
    backupsEmAndamento--
  }
  // Sem o tipo anotado, o backup ainda vale.
  await mudarMeta(info, (m) => {
    m[nome] = { tipo, regra: REGRA }
  }).catch(registrarErro('backup.ts', 'anotar o tipo do backup'))
  await apagarAntigos(info)
  await rm(join(pasta, FALHOU), { force: true })
  avisarTela('backups:mudou', null)
  // C3: a cópia extra corre por fora; o Ligar não espera e uma falha não derruba este backup.
  if (!info.jogador) copiarParaPastaExtra(info.id, nome)
  return nome
}

// ---------- C3 e C4: cópia extra numa pasta que a pessoa escolheu ----------

// Fica na pasta de backups do servidor: o motivo da última cópia extra que falhou.
const COPIA_FALHOU = 'copia-extra-falhou.json'
const TEXTO_COPIA = {
  sumiu: 'p.backup.copiaFalhouSumiu',
  permissao: 'p.backup.copiaFalhouPermissao',
  espaco: 'p.backup.copiaFalhouEspaco',
  outro: 'p.backup.copiaFalhouOutro'
} as const

function motivoDaFalha(e: unknown): MotivoCopia {
  const codigo = (e as NodeJS.ErrnoException)?.code
  if (codigo === 'ENOENT' || codigo === 'ENOTDIR') return 'sumiu'
  if (codigo === 'EACCES' || codigo === 'EPERM' || codigo === 'EROFS') return 'permissao'
  if (codigo === 'ENOSPC') return 'espaco'
  return 'outro'
}

// A subpasta do servidor dentro da pasta escolhida.
export const pastaDaCopia = (info: InfoServidor, raiz: string): string =>
  join(raiz, `HubSquare - ${basename(info.pasta)}`)

let filaCopia: Promise<unknown> = Promise.resolve()

// Uma cópia por vez. Lê o servidor de novo: a pasta pode ter mudado desde o backup.
function copiarParaPastaExtra(id: string, nome: string): void {
  filaCopia = filaCopia
    .then(() => copiarAgora(id, nome))
    .catch(registrarErro('backup.ts', 'cópia extra'))
}

async function copiarAgora(id: string, nome: string): Promise<void> {
  const item = await acharItem(id)
  const info = item ? await lerInfo(item) : null
  const raiz = info?.copiaExtra
  if (!info || !raiz) return
  const destino = pastaDaCopia(info, raiz)
  const temporario = join(destino, `criando-${nome}`)
  try {
    // A pasta escolhida tem que existir (pen drive tirado, rede fora): sem ela, não recria.
    if (!(await stat(raiz)).isDirectory()) throw Object.assign(new Error(raiz), { code: 'ENOTDIR' })
    await mkdir(destino, { recursive: true })
    const nomes = await readdir(destino)
    // Sobra de uma cópia que o app fechou no meio.
    for (const n of nomes) {
      if (n.startsWith('criando-') && EH_BACKUP.test(n.slice(8))) {
        await rm(join(destino, n), { force: true })
      }
    }
    const la = nomes.filter((n) => EH_BACKUP.test(n))
    if (copiarHoje(nome, la)) {
      const origem = join(pastaBackups(info), nome)
      const { size } = await stat(origem)
      const livre = await statfs(destino)
      if (livre.bavail * livre.bsize < size) {
        throw Object.assign(new Error(destino), { code: 'ENOSPC' })
      }
      await copyFile(origem, temporario)
      await rename(temporario, join(destino, nome))
      for (const velho of sobrandoNaCopia([...la, nome])) {
        if (dentroDe(destino, join(destino, velho))) await rm(join(destino, velho), { force: true })
      }
    }
    await rm(join(pastaBackups(info), COPIA_FALHOU), { force: true })
  } catch (e) {
    await rm(temporario, { force: true }).catch(() => {})
    const motivo = motivoDaFalha(e)
    registrarNoConsole(t('p.backup.copiaExtraFalhou', { pasta: raiz }))
    await writeFile(
      join(pastaBackups(info), COPIA_FALHOU),
      JSON.stringify({ quando: new Date().toISOString(), motivo, pasta: raiz })
    ).catch(registrarErro('backup.ts', 'anotar que a cópia extra falhou'))
  }
  avisarTela('backups:mudou', null)
}

// Para a tela: a pasta escolhida e o motivo da última falha (ou null).
export async function estadoCopiaExtra(info: InfoServidor): Promise<CopiaExtra> {
  let falhou: MotivoCopia | null = null
  try {
    const d = JSON.parse(await readFile(join(pastaBackups(info), COPIA_FALHOU), 'utf8'))
    // Só vale a falha da pasta escolhida agora (uma cópia antiga pode terminar depois da troca).
    const valido = ['sumiu', 'permissao', 'espaco', 'outro'].includes(d?.motivo)
    if (valido && info.copiaExtra && d.pasta === info.copiaExtra) falhou = d.motivo
  } catch {
    // sem o arquivo: a última cópia deu certo (ou nunca houve)
  }
  return { pasta: info.copiaExtra ?? null, falhou }
}

// Tela Mundos e backups: ligar abre o seletor de pastas do Windows (cancelar deixa como está);
// desligar esquece a pasta. As cópias que já estão lá ficam.
export async function escolherCopiaExtra(
  info: InfoServidor,
  janela: BrowserWindow | null,
  ligar: unknown
): Promise<CopiaExtra> {
  if (ligar !== true) {
    await definirCopiaExtra(info, null)
    return { pasta: null, falhou: null }
  }
  const opcoes = {
    title: t('p.backup.escolhaAPastaDaCopia'),
    properties: ['openDirectory' as const, 'createDirectory' as const]
  }
  const escolha = janela
    ? await dialog.showOpenDialog(janela, opcoes)
    : await dialog.showOpenDialog(opcoes)
  const pasta = escolha.filePaths[0]
  if (escolha.canceled || !pasta) return estadoCopiaExtra(info)
  await definirCopiaExtra(info, pasta)
  return { pasta, falhou: null }
}

// Escolher (pelo seletor do Windows) ou desligar a pasta da cópia extra.
// Recusa a pasta do próprio servidor e a dos backups: a cópia tem que ficar fora delas.
export async function definirCopiaExtra(info: InfoServidor, pasta: string | null): Promise<void> {
  if (pasta !== null) {
    if (!isAbsolute(pasta) || dentroDe(info.pasta, pasta) || dentroDe(raizBackups(), pasta)) {
      throw new ErroApp(t('p.backup.pastaDaCopiaRecusada'))
    }
  }
  await atualizarInfo(info, { copiaExtra: pasta })
  await rm(join(pastaBackups(info), COPIA_FALHOU), { force: true })
  avisarTela('backups:mudou', null)
}

// Marca na pasta de backups que o último backup automático falhou (some no próximo que der certo).
const FALHOU = 'ultimo-backup-falhou.txt'

// Motivo do selo ⚠ em Cópias de segurança (DESIGN.md, 6.1), ou null se está tudo bem.
export async function alertaBackups(info: InfoServidor): Promise<string | null> {
  if (existsSync(join(pastaBackups(info), FALHOU))) return t('p.backup.oUltimoBackupFalhou')
  const copia = (await estadoCopiaExtra(info)).falhou
  if (copia) return t(TEXTO_COPIA[copia])
  if (!(await listarBackups(info)).length) return t('p.backup.aindaNaoHaNenhumaCopia')
  return null
}

// Backup automático sempre que o servidor desliga normalmente (não quando ele cai sozinho).
eventos.on('desligou', ({ normal, info }) => {
  if (!normal) return
  registrarNoConsole(t('p.backup.servsquareFazendoBackupDoMundo'))
  comServidorDesligado(() => compactarMundo(info, undefined, 'desligar'))
    .then((nome) =>
      registrarNoConsole(
        nome ? `[ServSquare] Backup salvo: ${nome}` : t('p.backup.servsquareSemMundoParaGuardar')
      )
    )
    .catch((e) => marcarFalha(info, e))
})

// Mostra o selo ⚠ em Cópias de segurança até o próximo backup que der certo.
export async function marcarFalha(info: InfoServidor, e: unknown): Promise<void> {
  const motivo = e instanceof Error ? e.message : String(e)
  registrarNoConsole(`[ServSquare] O backup falhou: ${motivo}`)
  await mkdir(pastaBackups(info), { recursive: true })
    .then(() =>
      writeFile(join(pastaBackups(info), FALHOU), `${new Date().toISOString()}\n${motivo}\n`)
    )
    .catch(registrarErro('backup.ts', 'anotar que o backup falhou'))
  avisarTela('backups:mudou', null)
}

// Restaura um backup: primeiro abre o zip numa pasta temporária, depois guarda o mundo atual
// (como backup e em "mundos-antigos") e só então coloca o mundo do backup no lugar.
export async function restaurarBackup(info: InfoServidor, valor: unknown): Promise<void> {
  const arquivo = typeof valor === 'string' ? valor : ''
  if (!(await listarBackups(info)).some((b) => b.arquivo === arquivo)) {
    throw new ErroApp(t('p.backup.esseBackupNaoExisteMais2'))
  }
  return comServidorDesligado(async () => {
    const nivel = await nivelDoMundo(info.pasta)
    // Fica dentro da pasta de backups, o único lugar onde o app pode apagar coisas.
    const temporario = join(pastaBackups(info), '.restaurando')
    try {
      await rm(temporario, { recursive: true, force: true }) // sobra de uma tentativa anterior
      await mkdir(temporario)
      await tar(['-x', '-f', join(pastaBackups(info), arquivo), '-C', temporario])
    } catch (e) {
      throw new ErroApp(t('p.backup.naoConseguiAbrirEsseBackup'), detalhar(e))
    }
    if (!existsSync(join(temporario, nivel, 'level.dat'))) {
      throw new ErroApp(t('p.backup.esseBackupNaoTemO', { nivel }))
    }

    try {
      await compactarMundo(info, undefined, 'restaurar')
      await guardarMundoAtual(info.pasta, nivel)
      for (const nome of pastasDoMundo(nivel)) {
        if (existsSync(join(temporario, nome))) {
          await rename(join(temporario, nome), join(info.pasta, nome))
        }
      }
    } catch (e) {
      throw new ErroApp(t('p.backup.naoConseguiTrocarOMundo'), detalhar(e))
    }
    await rm(temporario, { recursive: true, force: true })
  })
}
