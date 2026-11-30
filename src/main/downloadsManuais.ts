import { app, dialog, shell, type BrowserWindow } from 'electron'
import { createHash, randomUUID } from 'crypto'
import { createReadStream, existsSync, watch, type FSWatcher } from 'fs'
import { copyFile, mkdir, readdir, rename, rm, stat } from 'fs/promises'
import { isAbsolute, join } from 'path'
import type { ArquivoManual, DownloadManual, InfoServidor, ManualPorId } from '../shared/tipos'
import { idDoArquivoNaUrl, pendenciaParaDisco } from '../shared/dadosCurseForgeRegras'
import { detalhesDeArquivos } from './modsFontes'
import { lerAjustesJogo } from './ajustesJogo'
import { gravarComSeguranca, lerTexto } from './config'
import { conferir, paginaOficial, reconhecivel, triar, type Esperado } from './downloadsRegras'
import { ErroApp } from './erros'
import { infoDaInstalacao } from './instalacoes'
import { instalarBaixado, jaTemArquivo } from './mods'
import { avisarTela } from './servidor'
import { acharItem, lerInfo } from './servidores'
import { t as tx } from '../shared/i18n'
import { registrarErro } from './registroErros'

// Fase D: assistente de downloads manuais (o fluxo do ATLauncher).
// Arquivos do CurseForge que o autor não deixa outros apps baixarem: o usuário baixa pela página
// oficial, e o app reconhece o arquivo na pasta Downloads PELO HASH e o instala sozinho.
// - Nada é baixado pelo app (nem de espelhos); só a página oficial é aberta no navegador.
// - Só sai da pasta Downloads o arquivo cujo hash bate com um esperado.
// - Uma cópia fica em `downloads-manuais` (pasta de dados), com o SHA-1 do arquivo como nome, para
//   outros servidores e instalações DESTE PC. Ela nunca vai para Pacote pros amigos, convites ou
//   exportações.
// - Passo 37: em disco, o CurseForge fica só com os ids (projeto e arquivo). Nome, tamanho, hashes
//   e página vêm da API quando o assistente precisa e ficam só na memória (`detalhes`).

const pastaDados = (): string => join(app.getPath('userData'), 'downloads-manuais')
const arquivoPendencias = (): string => join(app.getPath('userData'), 'downloads-pendentes.json')

interface Salvo {
  id: string
  alvo: string
  nomeAlvo: string
  projetoId: string
  versaoId: string
  fonte?: 'curseforge' | 'modrinth'
  pronto: boolean
  // Só no que veio do Modrinth (mod que faltou ao ligar o servidor). No CurseForge isto não é
  // gravado: vem da API (veja `detalhes`).
  titulo?: string
  arquivo?: string
  tamanho?: number
  sha1?: string | null
  md5?: string | null
  url?: string
  icone?: string | null
  versao?: string
}

// A pendência com tudo o que o assistente usa para reconhecer o arquivo.
interface Completo extends Salvo {
  titulo: string
  arquivo: string
  tamanho: number
  sha1: string | null
  md5: string | null
  url: string
  icone: string | null
  versao: string
}

// Detalhes do CurseForge, só na memória: id do arquivo → o que a API disse.
const detalhes = new Map<string, ArquivoManual>()
const semResposta = new Set<string>() // a API não conhece o arquivo: não pergunta de novo
let falhouEm = 0

// ---------- Leitura e gravação ----------

async function lerJson<T>(arquivo: string, padrao: T): Promise<T> {
  try {
    const t = await lerTexto(arquivo)
    return t ? (JSON.parse(t) as T) : padrao
  } catch {
    // sem arquivo ou estragado: volta ao valor padrão
    return padrao
  }
}

// Pendência lida do disco. Arquivo de antes do passo 37 ainda traz nome, tamanho e hash: eles são
// usados na memória (poupam a API) e nunca mais gravados.
const lerPendencias = async (): Promise<Salvo[]> => {
  const d = await lerJson<{ itens?: Salvo[] }>(arquivoPendencias(), {})
  const itens = Array.isArray(d.itens) ? d.itens : []
  for (const p of itens) {
    if (p.fonte === 'modrinth') continue
    p.versaoId = p.versaoId || idDoArquivoNaUrl(p.url) || ''
    if (p.versaoId && !detalhes.has(p.versaoId) && p.arquivo && p.tamanho && p.url) {
      detalhes.set(p.versaoId, {
        titulo: p.titulo ?? p.arquivo,
        url: p.url,
        arquivo: p.arquivo,
        tamanho: p.tamanho,
        sha1: p.sha1 ?? undefined,
        md5: p.md5 ?? undefined,
        icone: p.icone ?? null,
        projetoId: p.projetoId,
        versaoId: p.versaoId,
        versao: p.versao
      })
    }
  }
  return itens
}
const gravarPendencias = (itens: Salvo[]): Promise<void> =>
  gravarComSeguranca(
    arquivoPendencias(),
    JSON.stringify({ itens: itens.map(pendenciaParaDisco) }, null, 2)
  )

// Os detalhes do CurseForge que faltam na memória, de uma vez só. Sem internet (ou sem a chave),
// a pendência fica como está, marcada "sem detalhes", e a próxima tentativa espera 15 s.
async function carregarDetalhes(itens: Salvo[]): Promise<void> {
  const faltam = [
    ...new Set(
      itens
        .filter(
          (p) =>
            p.fonte !== 'modrinth' &&
            !p.pronto &&
            p.versaoId &&
            !detalhes.has(p.versaoId) &&
            !semResposta.has(p.versaoId)
        )
        .map((p) => p.versaoId)
    )
  ]
  if (!faltam.length || Date.now() - falhouEm < 15_000) return
  try {
    for (const [id, d] of await detalhesDeArquivos(faltam)) detalhes.set(id, d)
    for (const id of faltam) if (!detalhes.has(id)) semResposta.add(id)
    falhouEm = 0
  } catch (e) {
    if (!falhouEm)
      registrarErro('downloadsManuais.ts', 'buscar os detalhes dos downloads manuais')(e)
    falhouEm = Date.now()
  }
}

// A pendência com os detalhes (do disco, se é do Modrinth; da memória, se é do CurseForge).
// null: ainda sem os detalhes do CurseForge.
function completo(p: Salvo): Completo | null {
  if (p.fonte === 'modrinth') return p as Completo
  const d = detalhes.get(p.versaoId)
  if (!d?.arquivo || !d.tamanho) return null
  return {
    ...p,
    projetoId: p.projetoId || d.projetoId || '',
    titulo: d.titulo,
    arquivo: d.arquivo,
    tamanho: d.tamanho,
    sha1: d.sha1 ?? null,
    md5: d.md5 ?? null,
    url: d.url,
    icone: d.icone ?? null,
    versao: d.versao ?? d.arquivo
  }
}

export const temCopiaDeDownloadManual = (sha1: string): boolean =>
  /^[0-9a-f]{40}$/.test(sha1) && existsSync(join(pastaDados(), sha1))

// Uma mudança de cada vez (vigia, botões e instalações mexem no mesmo arquivo).
let cadeia: Promise<unknown> = Promise.resolve()
function enfileirar<T>(tarefa: () => Promise<T>): Promise<T> {
  const r = cadeia.then(tarefa)
  cadeia = r.catch(() => {}) // a fila só não pode parar; quem esperou a tarefa recebe o erro
  return r
}

// Estados que não se gravam: "conferindo" e "arquivo diferente" valem só enquanto o app está aberto.
const conferindo = new Set<string>()
const diferentes = new Map<string, string>() // id → motivo (achado na pasta; refeito a cada procura)
const escolhidosErrados = new Map<string, string>() // id → motivo (arquivo escolhido ou arrastado)

function paraTela(s: Salvo): DownloadManual {
  const c = completo(s)
  return {
    id: s.id,
    alvo: s.alvo,
    nomeAlvo: s.nomeAlvo,
    titulo: c?.titulo ?? '',
    arquivo: c?.arquivo ?? '',
    tamanho: c?.tamanho ?? 0,
    url: c?.url ?? '',
    icone: c?.icone ?? null,
    ...(!c && { semDetalhes: true }),
    estado: s.pronto
      ? 'pronto'
      : conferindo.has(s.id)
        ? 'conferindo'
        : diferentes.has(s.id) || escolhidosErrados.has(s.id)
          ? 'diferente'
          : 'aguardando',
    motivo: s.pronto ? undefined : (escolhidosErrados.get(s.id) ?? diferentes.get(s.id))
  }
}

export async function listarPendencias(): Promise<DownloadManual[]> {
  const itens = await lerPendencias()
  await carregarDetalhes(itens)
  return itens.map(paraTela)
}

async function avisar(): Promise<void> {
  const itens = await lerPendencias()
  await carregarDetalhes(itens)
  avisarTela('downloads:mudou', itens.map(paraTela))
  atualizarVigia(itens)
}

// ---------- Páginas oficiais ----------

export async function abrirPagina(id: unknown): Promise<void> {
  const p = (await lerPendencias()).find((x) => x.id === id)
  if (!p) throw new ErroApp(tx('p.downloadsManuais.esseDownloadNaoEstaMais'))
  await carregarDetalhes([p])
  const c = completo(p)
  if (!c) throw new ErroApp(tx('p.downloadsManuais.semConexaoParaOsDetalhes'))
  if (!paginaOficial(c.url)) throw new ErroApp(tx('p.downloadsManuais.esseDownloadNaoEstaMais'))
  await shell.openExternal(c.url)
}

// ---------- Hash e cache ----------

function hashes(caminho: string): Promise<{ sha1: string; md5: string }> {
  return new Promise((resolver, falhar) => {
    const s = createHash('sha1')
    const m = createHash('md5')
    createReadStream(caminho)
      .on('error', falhar)
      .on('data', (d) => {
        s.update(d)
        m.update(d)
      })
      .on('end', () => resolver({ sha1: s.digest('hex'), md5: m.digest('hex') }))
  })
}

const bate = (p: Completo, h: { sha1: string; md5: string }): boolean =>
  p.sha1 ? p.sha1 === h.sha1 : p.md5 === h.md5

async function mover(origem: string, destino: string): Promise<void> {
  try {
    await rename(origem, destino)
  } catch {
    // Outro disco (ex.: Downloads em D:): copia e só então apaga o original.
    await copyFile(origem, destino)
    await rm(origem, { force: true })
  }
}

async function infoDo(alvo: string): Promise<InfoServidor | null> {
  try {
    if (alvo.startsWith('jogo:')) return await infoDaInstalacao(alvo.slice(5))
    const item = await acharItem(alvo)
    return item ? await lerInfo(item) : null
  } catch {
    // servidor ou instalação que não existe mais: sem destino
    return null
  }
}

// Põe a cópia do cache na pasta de destino, pela fila de instalação da tela Mods.
async function instalarDoCache(p: Completo, sha1: string): Promise<boolean> {
  const info = await infoDo(p.alvo)
  if (!info) return false
  const doModrinth = p.fonte === 'modrinth'
  await instalarBaixado(info, join(pastaDados(), sha1), {
    projetoId: p.projetoId,
    versaoId: p.versaoId,
    arquivo: p.arquivo,
    sha1,
    titulo: p.titulo,
    versao: p.versao,
    icone: p.icone,
    fonte: doModrinth ? undefined : 'curseforge', // sem fonte = Modrinth
    ...(!doModrinth && { manual: true as const })
  })
  return true
}

// Arquivo conferido: vai para o cache (movido, se veio da pasta vigiada) e para cada pendência.
async function aceitar(
  origem: string,
  moverOrigem: boolean,
  h: { sha1: string; md5: string }
): Promise<void> {
  const itens = await lerPendencias()
  const alvos = itens.flatMap((p) => {
    const c = completo(p)
    return c && !p.pronto && bate(c, h) ? [{ p, c }] : []
  })
  if (!alvos.length) return
  await mkdir(pastaDados(), { recursive: true })
  const noCache = join(pastaDados(), h.sha1)
  if (existsSync(noCache) && (await hashes(noCache)).sha1 === h.sha1) {
    if (moverOrigem) await rm(origem, { force: true }) // cópia repetida do mesmo arquivo
  } else if (moverOrigem) await mover(origem, noCache)
  else await copyFile(origem, noCache)
  for (const { p, c } of alvos) {
    diferentes.delete(p.id)
    escolhidosErrados.delete(p.id)
    p.pronto = await instalarDoCache(c, h.sha1).catch(() => false)
  }
  await gravarPendencias(itens)
}

// ---------- Registrar o que falta ----------

// Um manual vindo de uma instalação (dados completos), de um manifesto ou de um .hubserver (só os
// ids, ou os dados completos do formato antigo em `extras`) vira uma pendência só com ids. Os
// dados, se houver, vão para a memória.
function pendenciaDe(
  info: InfoServidor,
  m: ArquivoManual | ManualPorId
): { p: Salvo; dados?: ArquivoManual } | null {
  const base = { id: randomUUID(), alvo: info.id, nomeAlvo: info.nome, pronto: false }
  if ('titulo' in m) {
    if (!reconhecivel(m)) return null
    if (m.fonte === 'modrinth') {
      return {
        p: {
          ...base,
          titulo: m.titulo.slice(0, 120),
          arquivo: m.arquivo!,
          tamanho: m.tamanho!,
          sha1: m.sha1 ?? null,
          md5: m.md5 ?? null,
          url: m.url,
          icone: m.icone ?? null,
          projetoId: m.projetoId ?? '',
          versaoId: m.versaoId ?? '',
          versao: m.versao ?? m.arquivo!,
          fonte: 'modrinth'
        }
      }
    }
    const versaoId = m.versaoId || idDoArquivoNaUrl(m.url)
    if (!versaoId) return null
    return {
      p: { ...base, projetoId: m.projetoId ?? '', versaoId, fonte: 'curseforge' },
      dados: { ...m, versaoId }
    }
  }
  return {
    p: { ...base, projetoId: m.projetoId, versaoId: m.versaoId, fonte: 'curseforge' },
    dados: m.extras && { ...m.extras, versaoId: m.versaoId }
  }
}

// Chamado ao instalar um mod/modpack, ao criar o servidor e ao instalar uma instalação.
// Abre a janela sozinho quando algo novo ficou faltando.
export function registrarPendencias(
  info: InfoServidor,
  manuais: (ArquivoManual | ManualPorId)[]
): Promise<void> {
  return enfileirar(async () => {
    const itens = await lerPendencias()
    const novos = manuais.flatMap((m) => pendenciaDe(info, m) ?? [])
    for (const { p, dados } of novos) {
      if (dados && p.fonte !== 'modrinth') detalhes.set(p.versaoId, dados)
    }
    await carregarDetalhes(novos.map((n) => n.p))
    let faltam = false
    for (const { p } of novos) {
      const c = completo(p)
      const repetido = itens.some(
        (x) =>
          x.alvo === info.id &&
          !x.pronto &&
          (p.fonte === 'modrinth' ? x.arquivo === p.arquivo : x.versaoId === p.versaoId)
      )
      if (repetido) continue
      if (c?.sha1 && (await jaTemArquivo(info, c.arquivo, c.sha1).catch(() => false))) continue
      // Já baixado antes neste PC: usa a cópia do cache, sem pedir de novo.
      if (c?.sha1 && temCopiaDeDownloadManual(c.sha1)) {
        p.pronto = await instalarDoCache(c, c.sha1).catch(() => false)
      }
      if (!p.pronto) faltam = true
      itens.push(p)
    }
    await gravarPendencias(itens)
    await avisar()
    if (faltam) avisarTela('downloads:abrir', info.id)
    if (faltam) agendar()
  })
}

// Tira da lista o que já ficou pronto (ao fechar a janela).
export function limparProntos(): Promise<void> {
  return enfileirar(async () => {
    const itens = await lerPendencias()
    for (const p of itens.filter((x) => x.pronto)) detalhes.delete(p.versaoId)
    await gravarPendencias(itens.filter((p) => !p.pronto))
    await avisar()
  })
}

// ---------- Procurar nas pastas ----------

async function pastasVigiadas(): Promise<string[]> {
  const extras = (await lerAjustesJogo().catch(() => null))?.pastasDownloads ?? []
  return [...new Set([app.getPath('downloads'), ...extras])].filter((p) => existsSync(p))
}

// O que já está no cache (baixado antes, ou movido e a instalação falhou): instala sem pedir.
async function usarCache(): Promise<void> {
  const itens = await lerPendencias()
  let mudou = false
  for (const p of itens.filter((x) => !x.pronto)) {
    const c = completo(p)
    // A cópia tem o SHA-1 como nome; sem SHA-1 (só MD5) não há como achá-la sem um índice.
    if (!c?.sha1 || !temCopiaDeDownloadManual(c.sha1)) continue
    p.pronto = await instalarDoCache(c, c.sha1).catch(() => false)
    mudou ||= p.pronto
  }
  if (mudou) await gravarPendencias(itens)
}

// Olha cada arquivo da pasta (sem subpastas). Só é aberto o que tem o tamanho de um esperado;
// só é movido o que tem o hash de um esperado. O resto nem é tocado.
async function procurarAgora(): Promise<void> {
  const pendentes = await lerPendencias()
  await carregarDetalhes(pendentes)
  await usarCache()
  const esperados: Esperado[] = (await lerPendencias()).flatMap((p) => {
    const c = completo(p)
    return c && !p.pronto
      ? [{ id: p.id, arquivo: c.arquivo, tamanho: c.tamanho, sha1: c.sha1, md5: c.md5 }]
      : []
  })
  if (!esperados.length) return
  diferentes.clear()
  for (const pasta of await pastasVigiadas()) {
    for (const nome of await readdir(pasta).catch(() => [] as string[])) {
      const caminho = join(pasta, nome)
      const t = await stat(caminho).catch(() => null)
      if (!t?.isFile()) continue
      const tri = triar(nome, t.size, esperados)
      if (tri.tipo === 'diferente') diferentes.set(tri.id, tri.motivo)
      if (tri.tipo !== 'conferir') continue
      for (const id of tri.ids) conferindo.add(id)
      await avisar()
      try {
        const h = await hashes(caminho)
        const r = conferir(nome, h, esperados)
        if (r.tipo === 'ok') {
          await aceitar(caminho, true, h)
          for (const id of r.ids) {
            const i = esperados.findIndex((e) => e.id === id)
            if (i >= 0) esperados.splice(i, 1)
          }
        } else if (r.tipo === 'diferente') diferentes.set(r.id, r.motivo)
      } catch {
        // Arquivo sumiu ou está preso pelo navegador: a próxima mudança na pasta tenta de novo.
      } finally {
        for (const id of tri.ids) conferindo.delete(id)
      }
    }
  }
  await avisar()
}

let espera: ReturnType<typeof setTimeout> | null = null
let deNovo = false
let rodando = false

// Junta várias mudanças da pasta numa procura só (o navegador renomeia o arquivo várias vezes).
function agendar(): void {
  if (espera) clearTimeout(espera)
  espera = setTimeout(() => {
    espera = null
    if (rodando) {
      deNovo = true
      return
    }
    rodando = true
    enfileirar(procurarAgora)
      .catch(registrarErro('downloadsManuais.ts', 'procurar os downloads manuais nas pastas'))
      .finally(() => {
        rodando = false
        if (deNovo) {
          deNovo = false
          agendar()
        }
      })
  }, 800)
}

export function procurar(): Promise<void> {
  return enfileirar(procurarAgora)
}

// ---------- Vigia ----------

let vigias: FSWatcher[] = []
let vigiando = ''

// Liga a vigia só enquanto houver algo faltando; desliga quando tudo fica pronto.
function atualizarVigia(itens: Salvo[]): void {
  const precisa = itens.some((p) => !p.pronto)
  pastasVigiadas()
    .then((pastas) => {
      const chave = precisa ? pastas.join('|') : ''
      if (chave === vigiando) return
      for (const v of vigias) v.close()
      vigias = []
      vigiando = chave
      if (!precisa) return
      for (const p of pastas) {
        try {
          const v = watch(p, { persistent: false }, () => agendar())
          v.on('error', () => {})
          vigias.push(v)
        } catch {
          // Pasta sem permissão: fica só o "Já baixei, escolher arquivo".
        }
      }
    })
    .catch(registrarErro('downloadsManuais.ts', 'vigiar as pastas dos downloads manuais'))
}

// Ao abrir o app: tira pendências de servidores/instalações que não existem mais e procura.
export async function iniciarDownloadsManuais(): Promise<void> {
  await enfileirar(async () => {
    const itens = await lerPendencias()
    const vivos: Salvo[] = []
    for (const p of itens) if (p.pronto || (await infoDo(p.alvo))) vivos.push(p)
    await gravarPendencias(vivos.filter((p) => !p.pronto))
  })
  await avisar()
  agendar()
}

// Pastas mudaram em Ajustes do jogo.
export async function pastasMudaram(): Promise<void> {
  vigiando = '-'
  await avisar()
  agendar()
}

// ---------- Escolher ou arrastar o arquivo ----------

export async function conferirArquivo(id: unknown, caminho: unknown): Promise<void> {
  if (typeof caminho !== 'string' || !isAbsolute(caminho))
    throw new ErroApp(tx('p.downloadsManuais.arquivoInvalido'))
  const t = await stat(caminho).catch(() => null)
  if (!t?.isFile()) throw new ErroApp(tx('p.downloadsManuais.naoAcheiEsseArquivoEscolha'))
  await enfileirar(async () => {
    const itens = await lerPendencias()
    const p = itens.find((x) => x.id === id)
    if (!p) throw new ErroApp(tx('p.downloadsManuais.esseDownloadNaoEstaMais'))
    if (p.pronto) return
    await carregarDetalhes([p])
    const alvo = completo(p)
    if (!alvo) throw new ErroApp(tx('p.downloadsManuais.semConexaoParaOsDetalhes'))
    conferindo.add(p.id)
    await avisar()
    try {
      const h = await hashes(caminho)
      const esperados = itens.flatMap((x) => {
        const c = completo(x)
        return c && !x.pronto
          ? [{ id: x.id, arquivo: c.arquivo, tamanho: c.tamanho, sha1: c.sha1, md5: c.md5 }]
          : []
      })
      const r = conferir(alvo.arquivo, h, esperados)
      // O arquivo escolhido é do usuário: o app copia, não move.
      if (r.tipo === 'ok') await aceitar(caminho, false, h)
      else
        escolhidosErrados.set(
          p.id,
          t.size !== alvo.tamanho
            ? tx('p.downloadsManuais.esseNaoEOArquivo', { arquivo: alvo.arquivo })
            : tx('p.downloadsManuais.esseNaoEOArquivo2')
        )
    } finally {
      conferindo.delete(p.id)
    }
  })
  await avisar()
}

export async function escolherArquivo(id: unknown, janela: BrowserWindow | null): Promise<void> {
  const pendente = (await lerPendencias()).find((x) => x.id === id)
  if (!pendente) throw new ErroApp(tx('p.downloadsManuais.esseDownloadNaoEstaMais'))
  await carregarDetalhes([pendente])
  const p = completo(pendente)
  if (!p) throw new ErroApp(tx('p.downloadsManuais.semConexaoParaOsDetalhes'))
  const opcoes = {
    title: tx('p.downloadsManuais.escolhaOArquivo', { arquivo: p.arquivo }),
    defaultPath: app.getPath('downloads'),
    properties: ['openFile' as const],
    filters: [{ name: tx('p.downloadsManuais.mod'), extensions: ['jar', 'zip'] }]
  }
  const escolha = janela
    ? await dialog.showOpenDialog(janela, opcoes)
    : await dialog.showOpenDialog(opcoes)
  if (escolha.canceled || !escolha.filePaths[0]) return
  await conferirArquivo(id, escolha.filePaths[0])
}
