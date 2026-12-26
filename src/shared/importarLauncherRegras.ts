import { LOADERS_CLIENTE, type LoaderCliente, type OrigemInstalacao } from './tipos'
import { forgeSemSuporte } from './forgeAntigoRegras'
import { t } from './i18n'

// Passo 78: importar instalações de outros launchers. Aqui ficam só as regras dos formatos, sem
// disco: cada leitor devolve o mesmo resumo. Tudo que entra veio de fora do app e é conferido.
// Formatos: código aberto do Prism Launcher e do Modrinth App (que também importa do CurseForge).

export type LauncherDeFora = 'prism' | 'multimc' | 'curseforge' | 'modrinth'

export const NOMES_LAUNCHER: Record<LauncherDeFora, string> = {
  prism: 'Prism Launcher',
  multimc: 'MultiMC',
  curseforge: 'CurseForge App',
  modrinth: 'Modrinth App'
}

export type MotivoNaoDa =
  'quilt' | 'loader' | 'forgeAntigo' | 'versaoDesconhecida' | 'estragado' | 'semPasta' | 'link'

export type OrigemImportada = Extract<OrigemInstalacao, { tipo: 'zero' | 'modpack' }>

export interface InstanciaLida {
  nome: string
  versao: string
  loader: LoaderCliente
  versaoLoader: string | null
  origem: OrigemImportada
  motivo: MotivoNaoDa | null // null: dá para importar
}

// O que a tela recebe: nunca o caminho, só um id que o processo principal conhece.
export interface InstanciaDeFora {
  id: string
  nome: string
  versao: string
  loader: LoaderCliente
  mods: number
  tamanho: number
  jaImportada: boolean
  motivo: MotivoNaoDa | null
}

export interface LauncherAchado {
  launcher: LauncherDeFora
  pasta: string
  erro: 'esquema' | 'banco' | null // Modrinth App: banco de uma versão que o app não conhece
  instancias: InstanciaDeFora[]
}

export interface ListaDeFora {
  achados: LauncherAchado[]
  procuradas: { launcher: LauncherDeFora; pasta: string }[]
  livre: number
}

export interface ResultadoDaImportacao {
  importadas: { id: string; nome: string; links: string[] }[]
  falhas: { nome: string; motivo: string }[]
  cancelada: boolean
}

export function textoDoMotivo(m: MotivoNaoDa): string {
  return t(`importarDeFora.motivo.${m}`)
}

const MAXIMO_DO_NOME = 48
// A mesma regra de versaoLoaderValida (a versão entra em endereços e nomes de pasta).
const versaoSegura = (v: unknown): v is string =>
  typeof v === 'string' && /^[\w.+-]{1,40}$/.test(v) && !v.includes('..')
const ID_MODRINTH = /^[\w-]{1,64}$/

const nomeDe = (valor: unknown, pasta: string): string =>
  ((typeof valor === 'string' && valor.trim()) || pasta).slice(0, MAXIMO_DO_NOME).trim()

export function nomeLivre(nome: string, usados: string[]): string {
  const tem = new Set(usados.map((u) => u.toLowerCase()))
  let livre = nome
  for (let n = 2; tem.has(livre.toLowerCase()); n++) {
    const fim = ` (${n})`
    livre = nome.slice(0, MAXIMO_DO_NOME - fim.length) + fim
  }
  return livre
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r' }

// INI do Qt (Prism) e o antigo do MultiMC. Só a seção geral: o resto é da janela do launcher.
export function lerIni(texto: string): Record<string, string> {
  const r = Object.create(null) as Record<string, string>
  let geral = true
  for (const bruta of texto.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const linha = bruta.trim()
    if (/^\[.*\]$/.test(linha)) {
      geral = linha.toLowerCase() === '[general]'
      continue
    }
    const igual = linha.indexOf('=')
    if (!geral || igual < 1 || /^[;#]/.test(linha)) continue
    let valor = linha.slice(igual + 1).trim()
    if (valor.length > 1 && valor.startsWith('"') && valor.endsWith('"')) valor = valor.slice(1, -1)
    r[linha.slice(0, igual).trim()] = valor.replace(
      /\\(?:x([0-9a-f]{1,4})|(.))/gi,
      (_t, hex: string | undefined, letra: string) =>
        hex ? String.fromCharCode(parseInt(hex, 16)) : (ESCAPES[letra] ?? letra)
    )
  }
  return r
}

type Objeto = Record<string, unknown>
const objeto = (v: unknown): Objeto | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Objeto) : null

function lerJson(texto: string): Objeto | null {
  try {
    return objeto(JSON.parse(texto.replace(/^\uFEFF/, '')))
  } catch {
    return null
  }
}

const estragada = (nome: string): InstanciaLida => ({
  nome,
  versao: '',
  loader: 'vanilla',
  versaoLoader: null,
  origem: { tipo: 'zero' },
  motivo: 'estragado'
})

// As conferências que valem para os quatro launchers.
function montar(
  nome: string,
  versao: unknown,
  loader: string,
  versaoLoader: unknown,
  origem: OrigemImportada
): InstanciaLida {
  if (!versaoSegura(versao)) return estragada(nome)
  const base = { ...estragada(nome), versao, origem }
  if (loader === 'quilt') return { ...base, motivo: 'quilt' }
  if (!LOADERS_CLIENTE.includes(loader as LoaderCliente)) return { ...base, motivo: 'loader' }
  const conhecido = { ...base, loader: loader as LoaderCliente }
  if (forgeSemSuporte(loader, versao)) return { ...conhecido, motivo: 'forgeAntigo' }
  if (loader === 'vanilla') return { ...conhecido, motivo: null }
  if (!versaoSegura(versaoLoader)) return conhecido
  return { ...conhecido, versaoLoader, motivo: null }
}

function origemDoPack(projeto: unknown, versao: unknown, nomePack: string): OrigemImportada {
  return typeof projeto === 'string' &&
    typeof versao === 'string' &&
    ID_MODRINTH.test(projeto) &&
    ID_MODRINTH.test(versao)
    ? { tipo: 'modpack', projetoId: projeto, versaoId: versao, nomePack }
    : { tipo: 'zero' }
}

const LOADERS_MMC: Record<string, string> = {
  'net.fabricmc.fabric-loader': 'fabric',
  'net.minecraftforge': 'forge',
  'net.neoforged': 'neoforge',
  'org.quiltmc.quilt-loader': 'quilt',
  'com.mumfrey.liteloader': 'liteloader'
}

// Prism e MultiMC: instance.cfg + mmc-pack.json.
export function lerInstanciaMmc(cfg: string, pack: string, pasta: string): InstanciaLida {
  const ini = lerIni(cfg)
  const nome = nomeDe(ini.name, pasta)
  const lista = lerJson(pack)?.components
  if (!Array.isArray(lista)) return estragada(nome)
  const ativos = lista.map(objeto).filter((c): c is Objeto => !!c && c.disabled !== true)
  const loader = ativos.find((c) => typeof c.uid === 'string' && Object.hasOwn(LOADERS_MMC, c.uid))
  return montar(
    nome,
    ativos.find((c) => c.uid === 'net.minecraft')?.version,
    loader ? LOADERS_MMC[loader.uid as string] : 'vanilla',
    loader?.version,
    ini.ManagedPack === 'true' && ini.ManagedPackType === 'modrinth'
      ? origemDoPack(ini.ManagedPackID, ini.ManagedPackVersionID, ini.ManagedPackName || nome)
      : { tipo: 'zero' }
  )
}

// CurseForge App: minecraftinstance.json. "forge-47.2.0", "fabric-0.15.7-1.20.1" ou
// "neoforge-1.20.1-47.1.100": a versão do Minecraft pode vir antes ou depois.
export function lerInstanciaCurseForge(texto: string, pasta: string): InstanciaLida {
  const j = lerJson(texto)
  const nome = nomeDe(j?.name, pasta)
  if (!j) return estragada(nome)
  if (j.baseModLoader == null) return montar(nome, j.gameVersion, 'vanilla', null, { tipo: 'zero' })
  const completo = objeto(j.baseModLoader)?.name
  if (typeof completo !== 'string') return estragada(nome)
  const [, loader, resto] = /^([^-]*)-?(.*)$/.exec(completo) ?? ['', '', '']
  const mc = String(j.gameVersion)
  let versao = resto.startsWith(`${mc}-`) ? resto.slice(mc.length + 1) : resto
  if (versao.endsWith(`-${mc}`)) versao = versao.slice(0, -mc.length - 1)
  return montar(nome, j.gameVersion, loader, versao, { tipo: 'zero' })
}

// Modrinth App: uma linha do banco (os dois esquemas chegam com estes mesmos nomes).
export interface LinhaModrinth {
  path: unknown
  name: unknown
  versao: unknown
  loader: unknown
  versaoLoader: unknown
  projeto: unknown
  versaoPack: unknown
}

export function lerLinhaModrinth(l: LinhaModrinth): InstanciaLida {
  const nome = nomeDe(l.name, String(l.path))
  return montar(
    nome,
    l.versao,
    String(l.loader),
    l.versaoLoader,
    origemDoPack(l.projeto, l.versaoPack, nome)
  )
}

// Caminho dentro da pasta do jogo, com "/". Registros e travas não vêm; os arquivos hubsquare-* de
// uma cópia antiga também não, porque o app acreditaria neles.
export const ficaDeFora = (caminho: string): boolean =>
  /^(logs|crash-reports|minecraftinstance\.json|hubsquare-[^/]*)$/i.test(caminho) ||
  /(^|\/)session\.lock$/i.test(caminho)
