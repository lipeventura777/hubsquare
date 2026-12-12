import { forgeSemSuporte } from './forgeAntigoRegras'
import { compararVersoes } from './versoes'

// Passo 71: criar uma instalação ou um servidor a partir de um mod. Dado o que o projeto publica
// (versões com Minecraft e loader), escolhe o Minecraft e o loader da criação. Sem arquivos e sem
// rede (testada em tests/criarDeModRegras.test.ts).

export interface VersaoPublicada {
  tipo: string // release, beta, alpha (o do Modrinth)
  data: string // ISO
  jogos: string[]
  loaders: string[]
}

export type LoaderDaCriacao = 'fabric' | 'neoforge' | 'forge' | 'paper'

export type EscolhaDaCriacao =
  | { ok: true; mc: string; loader: LoaderDaCriacao }
  | { ok: false; motivo: 'soDoJogador' | 'soDoServidor' | 'semVersao' }

// Quando mais de um loader serve, a ordem de sempre: Fabric, NeoForge, Forge e, para plugin, Paper.
const ORDEM: LoaderDaCriacao[] = ['fabric', 'neoforge', 'forge', 'paper']
// Plugins do Modrinth e do Hangar: todos rodam no Paper.
const DE_PLUGIN = ['paper', 'spigot', 'bukkit', 'purpur', 'folia']
// Só estes plugins rodam num servidor Paper; os de Purpur e Folia pedem a API do próprio servidor.
const RODA_NO_PAPER = ['paper', 'spigot', 'bukkit']
const RANK_TIPO: Record<string, number> = { release: 0, beta: 1, alpha: 2 }

// Só versão final do Minecraft (1.21, 1.20.4, 26.1): nunca snapshot, pre-release ou 24w14a.
const ehFinal = (v: string): boolean => /^(1|2\d)\.\d+(\.\d+)?$/.test(v)

function loadersDaVersao(v: VersaoPublicada, alvo: 'jogo' | 'servidor'): LoaderDaCriacao[] {
  const l = new Set<LoaderDaCriacao>()
  for (const x of v.loaders) {
    if (x === 'fabric' || x === 'forge' || x === 'neoforge') l.add(x)
    else if (alvo === 'servidor' && RODA_NO_PAPER.includes(x)) l.add('paper')
  }
  return ORDEM.filter((x) => l.has(x))
}

// `ambiente`: o que o projeto diz de cliente e servidor (Modrinth: required, optional, unsupported).
export function escolherParaCriar(
  versoes: VersaoPublicada[],
  alvo: 'jogo' | 'servidor',
  ambiente: { cliente: string | null; servidor: string | null } = { cliente: null, servidor: null }
): EscolhaDaCriacao {
  if (alvo === 'servidor' && ambiente.servidor === 'unsupported') {
    return { ok: false, motivo: 'soDoJogador' }
  }
  // Mod que o autor marca como só de servidor não vira instalação.
  if (alvo === 'jogo' && ambiente.cliente === 'unsupported') {
    return { ok: false, motivo: 'soDoServidor' }
  }
  // Release antes de beta e alpha; dentro de cada tipo, a versão mais nova do mod primeiro.
  const ordenadas = [...versoes].sort(
    (a, b) =>
      (RANK_TIPO[a.tipo] ?? 3) - (RANK_TIPO[b.tipo] ?? 3) || Date.parse(b.data) - Date.parse(a.data)
  )
  for (const v of ordenadas) {
    const mcs = v.jogos.filter(ehFinal).sort((a, b) => compararVersoes(b, a))
    for (const loader of loadersDaVersao(v, alvo)) {
      const mc = mcs.find((x) => !forgeSemSuporte(loader, x))
      if (mc) return { ok: true, mc, loader }
    }
  }
  const soPlugin =
    alvo === 'jogo' &&
    ordenadas.length > 0 &&
    ordenadas.every((v) => v.loaders.every((x) => DE_PLUGIN.includes(x)))
  return { ok: false, motivo: soPlugin ? 'soDoServidor' : 'semVersao' }
}

export interface Combinacao {
  mc: string
  loader: LoaderDaCriacao
}

// Passo 71b: toda combinação de Minecraft e loader que o projeto publicou e que o app sabe criar,
// da versão do jogo mais nova para a mais antiga. É a lista do painel "Conferir e criar" e a que o
// processo principal confere de novo antes de criar.
export function combinacoesPublicadas(
  versoes: VersaoPublicada[],
  alvo: 'jogo' | 'servidor'
): Combinacao[] {
  const vistas = new Set<string>()
  const lista: Combinacao[] = []
  for (const v of versoes) {
    for (const loader of loadersDaVersao(v, alvo)) {
      for (const mc of v.jogos.filter(ehFinal)) {
        if (forgeSemSuporte(loader, mc) || vistas.has(`${mc}|${loader}`)) continue
        vistas.add(`${mc}|${loader}`)
        lista.push({ mc, loader })
      }
    }
  }
  return lista.sort(
    (a, b) => compararVersoes(b.mc, a.mc) || ORDEM.indexOf(a.loader) - ORDEM.indexOf(b.loader)
  )
}

// Ao trocar a versão do Minecraft, o loader fica se existir nela; senão, o primeiro que existe.
export function loaderParaVersao(
  lista: Combinacao[],
  mc: string,
  atual: LoaderDaCriacao
): LoaderDaCriacao | null {
  const dela = lista.filter((c) => c.mc === mc)
  return dela.some((c) => c.loader === atual) ? atual : (dela[0]?.loader ?? null)
}

// Ao trocar o loader, a versão fica se existir nele; senão, a mais nova que ele publicou.
export function versaoParaLoader(
  lista: Combinacao[],
  loader: LoaderDaCriacao,
  mc: string
): string | null {
  const dele = lista.filter((c) => c.loader === loader)
  return dele.some((c) => c.mc === mc) ? mc : (dele[0]?.mc ?? null)
}

export const combinacaoValida = (lista: Combinacao[], mc: unknown, loader: unknown): boolean =>
  lista.some((c) => c.mc === mc && c.loader === loader)

// Por que um projeto não serve ao alvo, quando a busca já traz o ambiente dele.
export function motivoDeNaoServir(
  ambiente: 'servidor' | 'jogador' | 'ambos' | null,
  alvo: 'jogo' | 'servidor'
): 'soDoJogador' | 'soDoServidor' | null {
  if (alvo === 'servidor' && ambiente === 'jogador') return 'soDoJogador'
  if (alvo === 'jogo' && ambiente === 'servidor') return 'soDoServidor'
  return null
}

// Passo 71b: o que o painel "Conferir e criar" mostra antes de criar. Modpack: só leitura (o pack manda).
export interface OpcoesDaCriacao {
  titulo: string
  combinacoes: Combinacao[]
  sugerida: Combinacao | null
  ram: { min: number; max: number; inicial: number }
  pack: { mc: string; loader: string } | null
}

export interface PedidoDeCriarInstalacao {
  id: string
  nome: string
  versao: string
  loader: string
  ram: number
}

export interface ResultadoDaCriacao {
  instalacaoId: string
  // A instalação nasceu e o mod falhou: a pessoa tenta de novo sem criar uma segunda.
  falhaDoMod: { mensagem: string; detalhes: string } | null
}
