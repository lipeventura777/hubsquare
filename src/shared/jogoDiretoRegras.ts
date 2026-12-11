// JOGAR direto pelo HubSquare (passo 51): monta o que o jogo precisa a partir do JSON da versão
// (formato da Mojang, o mesmo que o launcher oficial e o Prism Launcher leem). Sem rede e sem
// Electron; testado em tests/jogoDiretoRegras.test.ts com JSONs reais recortados.
//
// Fontes: minecraft.wiki/w/Client.json e o Prism Launcher (MinecraftInstance.cpp, Rule.cpp,
// Library.cpp, AssetsUtils.cpp e auth/MinecraftAccount.cpp).

export interface RegraJson {
  action: 'allow' | 'disallow'
  os?: { name?: string; arch?: string; version?: string }
  features?: Record<string, boolean>
}

export interface ArquivoJson {
  path?: string
  url: string
  sha1?: string
  size?: number
}

export interface BibliotecaJson {
  name: string
  url?: string // base de um maven (Fabric, Forge antigo)
  sha1?: string
  size?: number
  downloads?: { artifact?: ArquivoJson; classifiers?: Record<string, ArquivoJson> }
  natives?: Record<string, string>
  extract?: { exclude?: string[] }
  rules?: RegraJson[]
}

export type ArgumentoJson = string | { rules?: RegraJson[]; value: string | string[] }

export interface VersaoJson {
  id: string
  inheritsFrom?: string
  jar?: string
  type?: string
  mainClass?: string
  minecraftArguments?: string
  arguments?: { game?: ArgumentoJson[]; jvm?: ArgumentoJson[] }
  libraries?: BibliotecaJson[]
  assetIndex?: { id: string; sha1: string; size?: number; url: string }
  assets?: string
  downloads?: { client?: ArquivoJson }
  javaVersion?: { majorVersion?: number }
  logging?: { client?: { argument: string; file: { id: string; sha1: string; url: string } } }
}

// O PC onde o jogo vai rodar. features: has_custom_resolution e afins; o que falta vale false.
export interface Contexto {
  os: 'windows'
  arch: 'x86_64' | 'x86' | 'arm64'
  versaoOs: string
  recursos: Record<string, boolean>
}

// Sem regras: vale. Com regras: começa recusado e a última regra que casa decide.
export function regrasPermitem(regras: RegraJson[] | undefined, ctx: Contexto): boolean {
  if (!regras?.length) return true
  let permitido = false
  for (const r of regras) if (casa(r, ctx)) permitido = r.action === 'allow'
  return permitido
}

function casa(r: RegraJson, ctx: Contexto): boolean {
  if (r.os?.name && r.os.name !== ctx.os) return false
  if (r.os?.arch && r.os.arch !== ctx.arch) return false
  if (r.os?.version) {
    try {
      if (!new RegExp(r.os.version).test(ctx.versaoOs)) return false
    } catch {
      return false // expressão estragada: a regra não casa
    }
  }
  for (const [k, v] of Object.entries(r.features ?? {}))
    if ((ctx.recursos[k] ?? false) !== v) return false
  return true
}

// ---------- Herança (inheritsFrom) ----------

// Fabric, Forge e NeoForge herdam da versão do jogo: o filho vem primeiro nas bibliotecas (o de
// mesmo grupo:artefato do pai sai), mainClass e minecraftArguments do filho valem, e os
// argumentos novos somam (os do pai antes).
export function herdar(filho: VersaoJson, pai: VersaoJson): VersaoJson {
  const chave = (l: BibliotecaJson): string => {
    const [g, a, , c] = l.name.split('@')[0].split(':')
    return `${g}:${a}:${c ?? ''}`
  }
  const doFilho = filho.libraries ?? []
  const vistas = new Set(doFilho.map(chave))
  const temArgs = filho.arguments || pai.arguments
  return {
    ...pai,
    ...filho,
    id: filho.id,
    inheritsFrom: undefined,
    jar: filho.jar ?? pai.jar ?? pai.id,
    type: filho.type ?? pai.type,
    mainClass: filho.mainClass ?? pai.mainClass,
    minecraftArguments: filho.minecraftArguments ?? pai.minecraftArguments,
    arguments: temArgs
      ? {
          game: [...(pai.arguments?.game ?? []), ...(filho.arguments?.game ?? [])],
          jvm: [...(pai.arguments?.jvm ?? []), ...(filho.arguments?.jvm ?? [])]
        }
      : undefined,
    libraries: [...doFilho, ...(pai.libraries ?? []).filter((l) => !vistas.has(chave(l)))],
    assetIndex: filho.assetIndex ?? pai.assetIndex,
    assets: filho.assets ?? pai.assets,
    downloads: filho.downloads ?? pai.downloads,
    javaVersion: filho.javaVersion ?? pai.javaVersion,
    logging: filho.logging ?? pai.logging
  }
}

// ---------- Bibliotecas e natives ----------

const PARTE = /^[\w.+-]{1,120}$/

// "grupo:artefato:versão[:classificador][@extensão]" → caminho no maven. Nada de ".." ou barras.
export function caminhoMaven(nome: string): string {
  const [semExt, ext = 'jar'] = nome.split('@')
  const p = semExt.split(':')
  if (
    p.length < 3 ||
    p.length > 4 ||
    !p.every((x) => PARTE.test(x) && !x.includes('..')) ||
    !PARTE.test(ext)
  ) {
    throw new Error(`biblioteca com nome estranho: ${nome}`)
  }
  const [grupo, artefato, versao, classificador] = p
  return `${grupo.replace(/\./g, '/')}/${artefato}/${versao}/${artefato}-${versao}${classificador ? `-${classificador}` : ''}.${ext}`
}

// Caminho relativo seguro (de um JSON que veio da rede): sem "..", sem raiz, sem unidade.
export function caminhoSeguro(c: string): boolean {
  return (
    c.length > 0 &&
    c.length < 400 &&
    !/^([a-zA-Z]:|[\\/])/.test(c) &&
    c.split(/[\\/]/).every((p) => p !== '..' && p !== '' && !p.includes(':'))
  )
}

export interface ArquivoDoJogo {
  caminho: string // dentro de libraries
  url: string | null // null: o instalador do loader gera (não se baixa)
  sha1: string | null
  tamanho: number | null
  nativo: boolean // jar com .dll para extrair (natives antigos)
  excluir: string[] // o que não sai do jar ao extrair
}

const BASE_MOJANG = 'https://libraries.minecraft.net/'

function doArquivo(
  a: ArquivoJson,
  nome: string,
  nativo: boolean,
  excluir: string[]
): ArquivoDoJogo {
  const caminho = a.path ?? caminhoMaven(nome)
  if (!caminhoSeguro(caminho)) throw new Error(`caminho estranho na biblioteca ${nome}`)
  return {
    caminho,
    url: a.url ? a.url : null,
    sha1: a.sha1 && /^[0-9a-f]{40}$/i.test(a.sha1) ? a.sha1.toLowerCase() : null,
    tamanho: typeof a.size === 'number' ? a.size : null,
    nativo,
    excluir
  }
}

export function bibliotecasDoJogo(v: VersaoJson, ctx: Contexto): ArquivoDoJogo[] {
  const lista: ArquivoDoJogo[] = []
  for (const l of v.libraries ?? []) {
    if (!regrasPermitem(l.rules, ctx)) continue
    // Natives do jeito antigo (até 1.18): o mapa "natives" diz o classificador deste sistema.
    if (l.natives) {
      const classificador = l.natives[ctx.os]?.replace('${arch}', ctx.arch === 'x86' ? '32' : '64')
      if (classificador) {
        const excluir = l.extract?.exclude ?? []
        const doJson = l.downloads?.classifiers?.[classificador]
        if (doJson) lista.push(doArquivo(doJson, `${l.name}:${classificador}`, true, excluir))
        else {
          const caminho = caminhoMaven(`${l.name}:${classificador}`)
          lista.push(
            doArquivo(
              { url: (l.url ?? BASE_MOJANG) + caminho, path: caminho },
              l.name,
              true,
              excluir
            )
          )
        }
      }
      if (!l.downloads?.artifact) continue
    }
    if (l.downloads?.artifact) {
      lista.push(doArquivo(l.downloads.artifact, l.name, false, []))
    } else if (!l.downloads) {
      // Fabric e Forge antigo: só o nome e a base do maven (o hash vem do .sha1 do site).
      const caminho = caminhoMaven(l.name)
      lista.push(
        doArquivo(
          { url: (l.url ?? BASE_MOJANG) + caminho, path: caminho, sha1: l.sha1, size: l.size },
          l.name,
          false,
          []
        )
      )
    }
  }
  // A mesma biblioteca duas vezes (pai e filho com versões iguais): fica a primeira.
  const vistos = new Set<string>()
  return lista.filter((a) => (vistos.has(a.caminho) ? false : (vistos.add(a.caminho), true)))
}

// ---------- Argumentos ----------

function expandir(lista: ArgumentoJson[], ctx: Contexto): string[] {
  return lista.flatMap((a) => {
    if (typeof a === 'string') return [a]
    if (!regrasPermitem(a.rules, ctx)) return []
    return Array.isArray(a.value) ? a.value : [a.value]
  })
}

// Como o Prism: ${chave} vira o valor; chave que o app não conhece vira texto vazio.
export const substituir = (s: string, vars: Record<string, string>): string =>
  s.replace(/\$\{([^}]+)\}/g, (_, k: string) => vars[k] ?? '')

export interface Linha {
  jvm: string[]
  principal: string
  jogo: string[]
}

// O formato novo (1.13+) traz os argumentos da JVM; o antigo (minecraftArguments) não, e o
// launcher põe a pasta dos natives e o classpath.
export function montarArgumentos(
  v: VersaoJson,
  vars: Record<string, string>,
  ctx: Contexto
): Linha {
  if (!v.mainClass) throw new Error('versão sem mainClass')
  const jvm = v.arguments?.jvm?.length
    ? expandir(v.arguments.jvm, ctx)
    : ['-Djava.library.path=${natives_directory}', '-cp', '${classpath}']
  const jogo = v.arguments?.game
    ? expandir(v.arguments.game, ctx)
    : (v.minecraftArguments ?? '').split(' ').filter(Boolean)
  return {
    jvm: jvm.map((a) => substituir(a, vars)),
    principal: v.mainClass,
    jogo: jogo.map((a) => substituir(a, vars))
  }
}

// Versões muito antigas não dizem o Java; todas rodam no 8.
export const javaDoJogo = (v: VersaoJson): number => v.javaVersion?.majorVersion ?? 8

// O Windows aceita até 32.767 caracteres na linha de comando (com as aspas). Passando disso,
// com Java 9+ o classpath vai num arquivo @ (só o classpath: o token nunca vai para arquivo).
export const LIMITE_LINHA = 32_000
export function tamanhoDaLinha(partes: string[]): number {
  return partes.reduce((t, p) => t + p.length + (/[\s"]/.test(p) ? 3 : 1), 0)
}

// ---------- Segredos ----------

// Tira da linha de comando ou da saída do jogo o token e a sessão antes de gravar ou mostrar.
export function limparAutenticacao(texto: string, segredos: string[] = []): string {
  let s = texto
  for (const seg of segredos.filter((x) => x && x.length >= 6).sort((a, b) => b.length - a.length))
    s = s.split(seg).join('[removido]')
  return s
    .replace(/(--accessToken[\s=]+)("[^"]*"|\S+)/gi, '$1[removido]')
    .replace(/(--session[\s=]+)("[^"]*"|\S+)/gi, '$1[removido]')
    .replace(/token:[^:\s"]+:[0-9a-f-]{32,36}/gi, 'token:[removido]')
}

// ---------- Entrar direto num servidor (Passo 65, parte B) ----------

export interface EnderecoJogo {
  host: string
  porta: number
}

// B4: só vira argumento do jogo um endereço "host" ou "host:porta" (porta padrão 25565). O host é
// nome, IPv4 ou IPv6 entre colchetes; nunca começa com "-" (viraria outra opção do jogo) nem com
// ".", e não tem espaço, aspas nem caractere de shell.
export function validarEnderecoJogo(texto: unknown): EnderecoJogo | null {
  if (typeof texto !== 'string') return null
  const s = texto.trim()
  if (!s || s.length > 261) return null
  const m = /^(\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?)(?::(\d{1,5}))?$/i.exec(s)
  if (!m || m[1].includes('..')) return null
  const porta = m[2] === undefined ? 25565 : Number(m[2])
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return null
  return { host: m[1], porta }
}

// B1: como esta versão aceita abrir já conectada, lido do próprio JSON da versão.
// - quickPlay: 1.20 em diante (a regra is_quick_play_multiplayer com ${quickPlayMultiplayer});
// - serverPorta: 1.6 a 1.19 (--server e --port, que a 1.20 tirou);
// - nenhum: antes da 1.6 (argumentos sem nome): o jogo abre normal.
export type JeitoDeEntrar = 'quickPlay' | 'serverPorta' | 'nenhum'

export function jeitoDeEntrar(v: VersaoJson): JeitoDeEntrar {
  const jogo = v.arguments?.game ?? []
  const quickPlay = jogo.some(
    (a) =>
      typeof a === 'object' &&
      a.rules?.some((r) => r.features?.is_quick_play_multiplayer === true) &&
      [a.value].flat().includes('${quickPlayMultiplayer}')
  )
  if (quickPlay) return 'quickPlay'
  if (v.arguments?.game) return 'serverPorta' // formato novo (1.13 a 1.19)
  if (/(^|\s)--username\s/.test(v.minecraftArguments ?? '')) return 'serverPorta' // 1.6 a 1.12
  return 'nenhum'
}

// O que muda na linha do jogo para entrar no servidor: recursos das regras, variáveis e os
// argumentos que vão no fim. null: esta versão não aceita (o app copia o endereço e avisa).
export function entradaNoServidor(
  v: VersaoJson,
  e: EnderecoJogo
): { recursos: Record<string, boolean>; vars: Record<string, string>; extras: string[] } | null {
  const jeito = jeitoDeEntrar(v)
  if (jeito === 'quickPlay')
    return {
      recursos: { is_quick_play_multiplayer: true },
      vars: { quickPlayMultiplayer: `${e.host}:${e.porta}` },
      extras: []
    }
  if (jeito === 'serverPorta')
    return { recursos: {}, vars: {}, extras: ['--server', e.host, '--port', String(e.porta)] }
  return null
}
