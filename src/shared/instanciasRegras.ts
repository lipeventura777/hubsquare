// Passo 55: o que as listas de Servidores e de Instalações mostram e os filtros da aba Conteúdo
// (docs/ui/ESPEC-UI.md, seção 7). Só regras puras: a tela desenha e o processo principal conta.
import type { CategoriaInstalado, ItemInstalado, OrigemInstalacao } from './tipos'
import { t } from './i18n'

const DIA = 86_400_000

// O que o servidor é, em palavras de jogador: "Modpack · 120 mods", "Plugins · 8", "Minecraft puro".
// extras: "mods" ou "plugins" quando o tipo aceita, e quantos tem na pasta.
export function oQueEServidor(r: {
  modpack: string | null
  extras: 'mods' | 'plugins' | null
  quantos: number
}): string {
  if (r.modpack) return t('instancias.modpackComMods', { count: r.quantos })
  if (r.extras && r.quantos > 0) {
    return r.extras === 'plugins'
      ? t('instancias.pluginsN', { count: r.quantos })
      : t('instancias.modsN', { count: r.quantos })
  }
  return t('instancias.minecraftPuro')
}

// O que a instalação é: "Modpack · 120 mods", "12 mods · do seu servidor", "Minecraft puro, sem mods".
export function oQueEInstalacao(origem: OrigemInstalacao, mods: number): string {
  switch (origem.tipo) {
    case 'modpack':
      return t('instancias.modpackComMods', { count: mods })
    case 'servidor':
      return mods > 0
        ? t('instancias.modsDoSeuServidor', { count: mods })
        : t('instancias.doSeuServidorSemMods')
    case 'convite':
      return mods > 0
        ? t('instancias.modsConviteDe', { count: mods, servidor: origem.servidor })
        : t('instancias.conviteDe', { servidor: origem.servidor })
    default:
      return mods > 0 ? t('instancias.nMods', { count: mods }) : t('instancias.puroSemMods')
  }
}

// Mais de 7 dias sem backup (ou nenhum): a coluna fica em --aviso.
export function backupAtrasado(iso: string | null, agora: number): boolean {
  return !iso || agora - Date.parse(iso) > 7 * DIA
}

// "Hoje, 14:00", "Ontem, 22:10", "Há 12 dias". Conta os dias pelo calendário local.
export function quandoFoi(iso: string | null, agora: number): string {
  if (!iso) return t('instancias.nenhum')
  const d = new Date(iso)
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const meiaNoite = (x: Date): number =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((meiaNoite(new Date(agora)) - meiaNoite(d)) / DIA)
  if (dias <= 0) return t('instancias.hojeAs', { hora })
  if (dias === 1) return t('instancias.ontemAs', { hora })
  return t('instancias.haDias', { count: dias })
}

// Quando a instalação foi jogada, em dias inteiros desde a última vez ("Jogada há 3 dias").
export function quandoJogou(iso: string | null, agora: number): string {
  if (!iso) return t('telaInstalacoes.nuncaJogada')
  // Dias de calendário (meia-noite a meia-noite, no fuso do PC), não blocos de 24 horas.
  const meiaNoite = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0)
  const dias = Math.round((meiaNoite(agora) - meiaNoite(new Date(iso).getTime())) / DIA)
  return dias <= 0
    ? t('telaInstalacoes.jogadaHoje')
    : dias === 1
      ? t('telaInstalacoes.jogadaOntem')
      : t('telaInstalacoes.jogadaHaDias', { dias })
}

// ---------- Aba Conteúdo ----------

// Etiquetas de filtro (ESPEC-UI seção 7, Servidor › Conteúdo). O modpack fica na faixa do topo.
export type FiltroConteudo = 'tudo' | 'atualizacoes' | Exclude<CategoriaInstalado, 'modpack'>
const ORDEM: readonly Exclude<CategoriaInstalado, 'modpack'>[] = [
  'extras',
  'datapack',
  'resourcepack',
  'amigos',
  'outros'
]

type ItemFiltro = Pick<ItemInstalado, 'categoria' | 'atualizacao'>

export function noFiltro(i: ItemFiltro, f: FiltroConteudo): boolean {
  if (i.categoria === 'modpack') return false
  if (f === 'tudo') return true
  if (f === 'atualizacoes') return i.atualizacao
  return i.categoria === f
}

// As etiquetas que aparecem, com a contagem: Tudo sempre; cada tipo só quando tem item;
// Atualizações só quando tem alguma.
export function filtrosDoConteudo(itens: readonly ItemFiltro[]): {
  id: FiltroConteudo
  n: number
}[] {
  const contar = (f: FiltroConteudo): number => itens.filter((i) => noFiltro(i, f)).length
  return [
    { id: 'tudo' as const, n: contar('tudo') },
    ...ORDEM.map((id) => ({ id, n: contar(id) })).filter((f) => f.n > 0),
    { id: 'atualizacoes' as const, n: contar('atualizacoes') }
  ].filter((f) => f.id === 'tudo' || f.n > 0)
}

// Situação da linha: Problema vence Nova versão, que vence Em dia.
export function situacaoDoItem(
  i: Pick<ItemInstalado, 'problemas' | 'atualizacao'>
): 'problema' | 'nova' | 'emDia' {
  if (i.problemas.length > 0) return 'problema'
  if (i.atualizacao) return 'nova'
  return 'emDia'
}

// ---------- Tela Jogar (Passo 56) ----------

// Como o JOGAR vai abrir, para a frase embaixo dele. As mesmas entradas do jogar() do processo
// principal (instalacoes.ts): a conta conectada e "Abrir o jogo pelo launcher oficial". É uma
// previsão: a posse do jogo só é conferida no clique, e se ela falhar o jogo abre pelo launcher.
export function comoOJogoAbre(
  conta: 'semConta' | 'conectado' | null,
  sempreLauncherOficial: boolean
): 'direto' | 'launcher' {
  return conta === 'conectado' && !sempreLauncherOficial ? 'direto' : 'launcher'
}

// A fileira "Suas instalações": as jogadas por último primeiro (nunca jogadas no fim, na ordem da
// lista) e a escolhida sempre junto, mesmo quando não está entre as mais recentes.
export function instalacoesRecentes<T extends { id: string; ultimoUso: string | null }>(
  lista: readonly T[],
  escolhida: string,
  max: number
): T[] {
  const ordem = [...lista].sort((a, b) => (b.ultimoUso ?? '').localeCompare(a.ultimoUso ?? ''))
  const primeiras = ordem.slice(0, max)
  if (primeiras.some((i) => i.id === escolhida)) return primeiras
  const e = lista.find((i) => i.id === escolhida)
  return e ? [...primeiras.slice(0, max - 1), e] : primeiras
}

// A frase do destaque: de onde a instalação veio e a última vez jogada.
// "Mesmos mods do seu servidor Aventura. Jogada há 2 dias."
export function fraseDaInstalacao(
  i: { origem: OrigemInstalacao; ultimoUso: string | null },
  nomeServidor: string | null,
  agora: number
): string {
  const o = i.origem
  const origem =
    o.tipo === 'servidor'
      ? nomeServidor
        ? t('jogar.origemServidor', { nome: nomeServidor })
        : t('jogar.origemServidorSemNome')
      : o.tipo === 'modpack'
        ? t('jogar.origemModpack', { nome: o.nomePack })
        : o.tipo === 'convite'
          ? t('jogar.origemConvite', { servidor: o.servidor })
          : t('jogar.origemZero')
  if (!i.ultimoUso) return `${origem} ${t('jogar.nuncaJogada')}`
  const meiaNoite = (x: Date): number =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((meiaNoite(new Date(agora)) - meiaNoite(new Date(i.ultimoUso))) / DIA)
  const quando =
    dias <= 0
      ? t('jogar.jogadaHoje')
      : dias === 1
        ? t('jogar.jogadaOntem')
        : t('jogar.jogadaHa', { count: dias })
  return `${origem} ${quando}`
}
