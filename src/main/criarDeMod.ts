import {
  combinacaoValida,
  combinacoesPublicadas,
  escolherParaCriar,
  type Combinacao,
  type EscolhaDaCriacao,
  type OpcoesDaCriacao,
  type PedidoDeCriarInstalacao,
  type ResultadoDaCriacao
} from '../shared/criarDeModRegras'
import { compararVersoes } from '../shared/versoes'
import { t } from '../shared/i18n'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { InfoServidor, Progresso } from '../shared/tipos'
import { ErroApp } from './erros'
import { limitesRam } from './config'
import { criarDoZero, infoDaInstalacao, memoriaInicial } from './instalacoes'
import * as modrinth from './modrinth'
import { instalarPlano, planejarInstalacao } from './mods'

// Passo 71: criar uma instalação ou um servidor a partir de um mod do Modrinth. A busca não
// depende de destino; a escolha do Minecraft e do loader é a regra de src/shared/criarDeModRegras.ts.

// Passo 71: o Explorar escolhe o mod antes de existir instalação ou servidor. Este "alvo" não tem
// pasta de verdade: as leituras de estado caem no vazio e nada é gravado.
export const alvoDaEscolha = (): InfoServidor => ({
  id: 'criar',
  nome: '',
  tipo: 'vanilla',
  versao: '',
  java: 21,
  pasta: join(tmpdir(), 'hubsquare-sem-alvo')
})

const IDMR = /^[\w-]{1,64}$/

async function escolha(
  id: unknown,
  alvo: 'jogo' | 'servidor'
): Promise<{
  titulo: string
  escolha: Extract<EscolhaDaCriacao, { ok: true }>
  combinacoes: Combinacao[]
}> {
  if (typeof id !== 'string' || !IDMR.test(id)) throw new ErroApp(t('p.criarDeMod.projetoInvalido'))
  const [projeto, versoes] = await Promise.all([modrinth.projeto(id), modrinth.versoes(id, [])])
  const publicadas = versoes.map((v) => ({
    tipo: v.version_type,
    data: v.date_published,
    jogos: v.game_versions ?? [],
    loaders: v.loaders ?? []
  }))
  const r = escolherParaCriar(publicadas, alvo, {
    cliente: projeto.client_side ?? null,
    servidor: projeto.server_side ?? null
  })
  if (!r.ok) throw new ErroApp(t(`p.criarDeMod.${r.motivo}`))
  return { titulo: projeto.title, escolha: r, combinacoes: combinacoesPublicadas(publicadas, alvo) }
}

// Só letras e números comuns no nome da pasta; o título do projeto pode ter qualquer coisa.
const nomeDaInstalacao = (titulo: string): string =>
  titulo
    // eslint-disable-next-line no-control-regex -- tira caracteres de controle
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48) || 'Instalação'

// Passo 71b: o que o painel "Conferir e criar" mostra antes de criar. Modpack: só ler (o pack manda).
export async function opcoesDaCriacao(id: unknown, tipo: unknown): Promise<OpcoesDaCriacao> {
  if (typeof id !== 'string' || !IDMR.test(id)) throw new ErroApp(t('p.criarDeMod.projetoInvalido'))
  const [projeto, versoes] = await Promise.all([modrinth.projeto(id), modrinth.versoes(id, [])])
  const { min, max } = limitesRam()
  const ram = { min, max, inicial: await memoriaInicial(4) }
  const publicadas = versoes.map((v) => ({
    tipo: v.version_type,
    data: v.date_published,
    jogos: v.game_versions ?? [],
    loaders: v.loaders ?? []
  }))
  if (tipo === 'modpack') {
    // O pack decide: mostra a versão e o loader da versão mais nova dele.
    const nova = [...publicadas].sort((a, b) => Date.parse(b.data) - Date.parse(a.data))[0]
    const mc = nova?.jogos
      .filter((x) => /^(1|2\d)\.\d+(\.\d+)?$/.test(x))
      .sort((a, b) => compararVersoes(b, a))[0]
    const loader = nova?.loaders.find((x) => ['fabric', 'forge', 'neoforge', 'quilt'].includes(x))
    return {
      titulo: projeto.title,
      combinacoes: [],
      sugerida: null,
      ram,
      pack: mc && loader ? { mc, loader } : null
    }
  }
  const ambiente = { cliente: projeto.client_side ?? null, servidor: projeto.server_side ?? null }
  const sugerida = escolherParaCriar(publicadas, 'jogo', ambiente)
  if (!sugerida.ok) throw new ErroApp(t(`p.criarDeMod.${sugerida.motivo}`))
  return {
    titulo: projeto.title,
    combinacoes: combinacoesPublicadas(publicadas, 'jogo'),
    sugerida: { mc: sugerida.mc, loader: sugerida.loader },
    ram,
    pack: null
  }
}

// Cria a instalação com o que a pessoa conferiu e instala o mod (e o que ele pede) nela. Tudo é
// conferido de novo aqui: o projeto publicou esse par, o nome é limpo e a RAM fica nos limites.
export async function criarInstalacaoDeMod(
  pedido: unknown,
  aoProgredir: (p: Progresso) => void
): Promise<ResultadoDaCriacao> {
  const p = (pedido ?? {}) as Partial<Record<keyof PedidoDeCriarInstalacao, unknown>>
  const { combinacoes } = await escolha(p.id, 'jogo')
  if (!combinacaoValida(combinacoes, p.versao, p.loader)) {
    throw new ErroApp(t('p.criarDeMod.combinacaoInvalida'))
  }
  const nome = nomeDaInstalacao(typeof p.nome === 'string' ? p.nome : '')
  const nova = await criarDoZero({ nome, loader: p.loader, versao: p.versao, ram: p.ram })
  return { instalacaoId: nova, falhaDoMod: await instalarModEm(nova, p.id, aoProgredir) }
}

async function instalarModEm(
  instalacaoId: string,
  projetoId: unknown,
  aoProgredir: (p: Progresso) => void
): Promise<ResultadoDaCriacao['falhaDoMod']> {
  try {
    const info = await infoDaInstalacao(instalacaoId)
    const plano = await planejarInstalacao(info, projetoId, 'modrinth')
    if (plano.problemas.length > 0) return { mensagem: plano.problemas.join(' '), detalhes: '' }
    await instalarPlano(info, plano.token, aoProgredir)
    return null
  } catch (e) {
    if (e instanceof ErroApp) return { mensagem: e.message, detalhes: e.detalhes }
    return { mensagem: (e as Error).message, detalhes: '' }
  }
}

// "Tentar de novo" depois que o mod falhou: instala na instalação que já existe.
export async function instalarModNaInstalacao(
  instalacaoId: unknown,
  projetoId: unknown,
  aoProgredir: (p: Progresso) => void
): Promise<ResultadoDaCriacao['falhaDoMod']> {
  if (typeof instalacaoId !== 'string' || typeof projetoId !== 'string' || !IDMR.test(projetoId)) {
    throw new ErroApp(t('p.criarDeMod.projetoInvalido'))
  }
  return instalarModEm(instalacaoId, projetoId, aoProgredir)
}

// Para a página de criar servidor: só diz o tipo, a versão e o nome. Quem cria é a página.
export async function escolhaParaServidor(
  id: unknown
): Promise<{ titulo: string; tipo: string; versao: string }> {
  const { titulo, escolha: e } = await escolha(id, 'servidor')
  return { titulo, tipo: e.loader, versao: e.mc }
}
