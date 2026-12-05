// Passo 61: o Início diz o que fazer agora. Só regras puras sobre dados que o app já calcula em
// outras telas; nada novo é guardado.
import { backupAtrasado } from './instanciasRegras'
import type { EstadoServidor, Instalacao, ItemServidor } from './tipos'
import { t } from './i18n'

export const MAXIMO_DE_ATENCAO = 5

// Um estado só para o título do cartão do servidor e para o chip ao lado dele.
export function estadoNoCartao(estado: EstadoServidor): { titulo: string; chip: string } {
  const chip = {
    desligado: t('barraLateral.desligado'),
    ligando: t('barraLateral.ligando'),
    ligado: t('inicio.ligado'),
    desligando: t('barraLateral.desligando')
  }[estado]
  return { titulo: t('inicio.seuServidor', { estado: chip.toLowerCase() }), chip }
}

// A instalação usada por último; se nenhuma foi jogada, a mais nova.
export function ultimaInstalacao<T extends Pick<Instalacao, 'ultimoUso' | 'criada'>>(
  lista: readonly T[]
): T | null {
  const jogadas = lista.filter((i) => i.ultimoUso)
  const grupo = jogadas.length ? jogadas : lista
  const chave = (i: T): string => i.ultimoUso ?? i.criada
  return [...grupo].sort((a, b) => chave(b).localeCompare(chave(a)))[0] ?? null
}

export type ItemDeAtencao =
  | { tipo: 'app'; versao: string }
  | { tipo: 'backup'; servidorId: string; nome: string; ativo: boolean; ultimo: string | null }
  | { tipo: 'modsServidor'; nome: string; mods: number }
  | { tipo: 'modsInstalacao'; instalacaoId: string; nome: string; mods: number }

// Junta o que as outras telas já sabem. Ordem: versão nova do app, servidor sem backup (o ativo
// primeiro), mods do servidor e mods das instalações. No máximo MAXIMO_DE_ATENCAO.
export function itensDeAtencao(e: {
  versaoDoApp: string | null
  servidores: readonly Pick<ItemServidor, 'id' | 'nome' | 'ativo' | 'ultimoBackup' | 'emprestado'>[]
  modsDoServidor: { servidorId: string; mods: number } | null
  instalacoes: readonly { id: string; nome: string; mods: number }[]
  agora: number
}): ItemDeAtencao[] {
  const itens: ItemDeAtencao[] = []
  if (e.versaoDoApp) itens.push({ tipo: 'app', versao: e.versaoDoApp })
  const atrasados = e.servidores.filter(
    (s) => !s.emprestado && backupAtrasado(s.ultimoBackup, e.agora)
  )
  for (const s of [...atrasados].sort((a, b) => Number(b.ativo) - Number(a.ativo)))
    itens.push({
      tipo: 'backup',
      servidorId: s.id,
      nome: s.nome,
      ativo: s.ativo,
      ultimo: s.ultimoBackup
    })
  const doServidor = e.servidores.find((s) => s.id === e.modsDoServidor?.servidorId)
  if (doServidor && e.modsDoServidor && e.modsDoServidor.mods > 0)
    itens.push({ tipo: 'modsServidor', nome: doServidor.nome, mods: e.modsDoServidor.mods })
  for (const i of e.instalacoes)
    if (i.mods > 0)
      itens.push({ tipo: 'modsInstalacao', instalacaoId: i.id, nome: i.nome, mods: i.mods })
  return itens.slice(0, MAXIMO_DE_ATENCAO)
}

export type PassoDoComeco = 'servidor' | 'instalacao' | 'conta'

// "Comece aqui": o que ainda falta. null = ainda não sei (não mostra o item).
export function passosDoComeco(e: {
  amigo: boolean
  temServidor: boolean | null
  temInstalacao: boolean | null
  conectado: boolean | null
}): PassoDoComeco[] {
  const passos: PassoDoComeco[] = []
  if (!e.amigo && e.temServidor === false) passos.push('servidor')
  if (e.temInstalacao === false) passos.push('instalacao')
  if (e.conectado === false) passos.push('conta')
  return passos
}
