import type { ManualPorId, TipoId } from '../shared/tipos'
import { manualPorId } from '../shared/dadosCurseForgeRegras'
import { validarFundoServidor, type FundoServidor } from '../shared/fundoRegras'
import { reconhecivel } from './downloadsRegras'
import { caminhoDoPack, downloadPermitido, type ArquivoIndice } from './modpackRegras'
import { t, idiomaAtual } from '../shared/i18n'

// Regras sem rede nem Electron do "Passar o servidor" (Fase M7): o que entra no .hubserver, o
// que fica no PC, como o server.properties sai sem segredos, como o pacote é conferido ao abrir e
// como o app decide entre servidor novo, atualizar o meu e cópia. Testadas em
// tests/passarRegras.test.ts.

// O formato 1 (manuais com nome, tamanho, hash e página) ainda é lido; o 2 leva só os ids.
export const FORMATO_HUBSERVER = 2
export const INDICE_HUBSERVER = 'hubserver.json'
// Fase V10: a imagem do fundo do servidor (quando é uma imagem) vai nesta pasta do zip.
export const PASTA_FUNDO_HUBSERVER = 'hubserver-fundo'

// O que vai dentro do hubserver.json (o resto do zip são os arquivos do servidor, na raiz).
export interface PacoteServidor {
  formato: 2
  idFixo: string // o mesmo servidor em qualquer PC
  nome: string
  tipo: TipoId
  versao: string
  versaoLoader: string | null
  ram?: number
  pvp?: boolean
  javaOtimizado?: boolean
  javaDosMods?: number
  mods: ArquivoIndice[] // mods/plugins só como link oficial + hash; os .jar nunca vão
  manuais: ManualPorId[] // baixados à mão (CurseForge): só os ids do arquivo
  semLink: string[] // .jar sem link oficial: o novo dono põe à mão
  geradoEm: string
  // Fase V10 (opcional; versões antigas ignoram): a escolha de fundo do servidor. Se for uma
  // imagem, ela vai em hubserver-fundo/<nome>; sem a imagem, quem recebe fica "Igual ao app".
  fundo?: FundoServidor
}

// A escolha de fundo do pacote, ou nada se veio estragada (não impede de receber o servidor).
export function fundoDoPacote(v: unknown): FundoServidor | undefined {
  try {
    return validarFundoServidor(v) ?? undefined
  } catch {
    // fundo inválido no pacote: o servidor fica igual ao app
    return undefined
  }
}

// Arquivos soltos da pasta do servidor que vão no pacote.
export const ARQUIVOS_DO_PACOTE = [
  'server.properties',
  'whitelist.json',
  'ops.json',
  'banned-players.json',
  'banned-ips.json',
  'server-icon.png'
]
// Pastas de configuração dos mods (o Paper guarda as dos plugins dentro de plugins/<nome>).
export const PASTAS_DE_CONFIG = ['config', 'defaultconfigs', 'plugins']

// Nunca vão, em pasta nenhuma: programas, mods e a trava do mundo.
const EXECUTAVEL = /\.(jar|exe|dll|bat|cmd|ps1|sh|vbs|msi|com|scr)$/i
export const EXCLUIR_SEMPRE = [
  '*.jar',
  '*.exe',
  '*.dll',
  '*.bat',
  '*.cmd',
  '*.ps1',
  '*.sh',
  'session.lock'
]

// Chaves do server.properties que são segredo ou só valem neste PC: saem em branco.
export const CHAVES_LIMPAS = ['rcon.password', 'management-server-secret', 'server-ip']

export function limparPropriedades(texto: string): string {
  return texto
    .split(/\r?\n/)
    .map((linha) => {
      const chave = linha.match(/^\s*([^#!=:\s][^=:]*?)\s*[=:]/)?.[1]
      return chave && CHAVES_LIMPAS.includes(chave) ? `${chave}=` : linha
    })
    .join('\n')
}

// Arquivos de texto que dá para conferir antes de mandar.
export const TEXTO = /\.(ya?ml|json5?|toml|properties|txt|cfg|conf|ini|snbt|js|md)$/i

// Segredo com valor preenchido (password: abc, "token": "x", api-key = y). Vazio, número,
// true/false e null não contam.
const CHAVE_SEGREDO =
  /(?:^|["'\s{,._-])(?:password|passwd|senha|secret|token|api[-_ ]?key|webhook(?:[-_]?url)?|private[-_ ]?key)["']?\s*[:=]\s*(.*)$/i

export function temSegredo(texto: string): boolean {
  return texto.split(/\r?\n/).some((linha) => {
    const valor = linha
      .match(CHAVE_SEGREDO)?.[1]
      ?.trim()
      .replace(/[,;]$/, '')
      .replace(/^["']|["']$/g, '')
      .trim()
    return !!valor && !/^(null|none|true|false|[{[]|-?\d+(\.\d+)?)$/i.test(valor)
  })
}

// Por que um arquivo de configuração fica no PC (null: pode ir). `caminhos` são os do PC do dono
// (pasta do usuário, pasta do servidor) que não podem sair.
export function motivoParaFicar(
  relativo: string,
  texto: string | null,
  caminhos: string[]
): string | null {
  if (EXECUTAVEL.test(relativo)) return t('p.passarRegras.programaOuModJarNunca')
  if (texto === null) return null
  const minusculo = texto.toLowerCase()
  for (const c of caminhos.filter((x) => x.length > 3)) {
    const variantes = [c, c.replace(/\\/g, '/'), c.replace(/\\/g, '\\\\')].map((v) =>
      v.toLowerCase()
    )
    if (variantes.some((v) => minusculo.includes(v)))
      return t('p.passarRegras.temCaminhosDePastasDeste')
  }
  if (temSegredo(texto)) return t('p.passarRegras.pareceTerSenhaTokenOu')
  return null
}

// Uma entrada do zip só é aceita se ficar dentro da pasta e não for programa nem mod.
export function entradaAceita(entrada: string): boolean {
  const e = entrada.replace(/\\/g, '/').replace(/\/$/, '')
  return e === '' || (caminhoDoPack(e) && !EXECUTAVEL.test(e))
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VERSAO = /^[\w.+-]{1,40}$/
const TIPOS: TipoId[] = ['paper', 'vanilla', 'fabric', 'forge', 'neoforge']
const hex = (v: unknown, n: number): v is string =>
  typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`, 'i').test(v)

export function validarPacote(dado: unknown): PacoteServidor {
  const p = dado as Partial<PacoteServidor> | null
  const erro = (o: string): never => {
    throw new Error(t('p.passarRegras.hubserverComProblema', { o }))
  }
  if (
    !p ||
    typeof p !== 'object' ||
    ((p.formato as number) !== 1 && (p.formato as number) !== FORMATO_HUBSERVER)
  )
    erro('formato')
  if (typeof p!.idFixo !== 'string' || !UUID.test(p!.idFixo)) erro('id')
  if (!TIPOS.includes(p!.tipo as TipoId)) erro('tipo')
  if (typeof p!.versao !== 'string' || !VERSAO.test(p!.versao)) erro(t('p.passarRegras.versao'))
  if (
    p!.versaoLoader != null &&
    !(typeof p!.versaoLoader === 'string' && VERSAO.test(p!.versaoLoader))
  )
    erro(t('p.passarRegras.versaoDoLoader'))
  if (!Array.isArray(p!.mods) || p!.mods.length > 2000) erro('mods')
  const mods = p!.mods!.map((f) => {
    if (!caminhoDoPack(f?.path) || !/^(mods|plugins)\/[^/]+\.jar$/i.test(f.path)) erro('caminho')
    if (!hex(f.hashes?.sha1, 40) || !hex(f.hashes.sha512, 128)) erro('hash')
    const downloads = Array.isArray(f.downloads) ? f.downloads.filter(downloadPermitido) : []
    if (!downloads.length) erro('link')
    return {
      path: f.path,
      hashes: { sha1: f.hashes.sha1, sha512: f.hashes.sha512 },
      downloads,
      fileSize: Number.isFinite(f.fileSize) ? Math.max(0, f.fileSize) : 0
    }
  })
  const nome =
    typeof p!.nome === 'string' ? p!.nome.slice(0, 32) : t('p.passarRegras.servidorRecebido')
  const num = (v: unknown, min: number, max: number): number | undefined =>
    Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : undefined
  return {
    formato: 2,
    idFixo: p!.idFixo!.toLowerCase(),
    nome,
    tipo: p!.tipo!,
    versao: p!.versao!,
    versaoLoader: p!.versaoLoader ?? null,
    ram: num(p!.ram, 1, 256),
    pvp: typeof p!.pvp === 'boolean' ? p!.pvp : undefined,
    javaOtimizado: p!.javaOtimizado !== false,
    javaDosMods: num(p!.javaDosMods, 8, 99),
    mods,
    manuais: Array.isArray(p!.manuais)
      ? p!.manuais.slice(0, 500).flatMap((x) => manualPorId(x, reconhecivel) ?? [])
      : [],
    semLink: Array.isArray(p!.semLink)
      ? p!.semLink
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.slice(0, 200))
          .slice(0, 500)
      : [],
    geradoEm: typeof p!.geradoEm === 'string' ? p!.geradoEm : '',
    fundo: fundoDoPacote(p!.fundo)
  }
}

// O mesmo servidor já está neste PC? Compara o id fixo de cada servidor salvo.
export function acharMesmo<T extends { idFixo: string }>(idFixo: string, locais: T[]): T | null {
  return locais.find((s) => s.idFixo.toLowerCase() === idFixo.toLowerCase()) ?? null
}

// "Atualizar o meu servidor" só com o mesmo tipo e a mesma versão (um mundo aberto numa versão
// mais nova não volta para a antiga). null: pode atualizar.
export function motivoSemAtualizar(
  local: { tipo: TipoId; versao: string },
  pacote: { tipo: TipoId; versao: string }
): string | null {
  if (local.tipo !== pacote.tipo || local.versao !== pacote.versao) {
    return t('p.passarRegras.oArquivoEDeE', {
      tipo: pacote.tipo,
      versao: pacote.versao,
      tipo2: local.tipo,
      versao2: local.versao
    })
  }
  return null
}

// "Com Bia desde 13/11/2026"
export function textoEmprestado(e: { com: string; desde: string }): string {
  const d = new Date(e.desde)
  const data = Number.isNaN(d.getTime())
    ? ''
    : t('p.passarRegras.desde', { data: d.toLocaleDateString(idiomaAtual()) })
  return t('p.passarRegras.com', { com: e.com, data })
}

export function nomeDoAmigo(valor: unknown): string {
  const nome = typeof valor === 'string' ? valor.trim() : ''
  if (!nome || [...nome].length > 32 || /\p{C}/u.test(nome)) {
    throw new Error(t('p.passarRegras.escrevaONome'))
  }
  return nome
}
