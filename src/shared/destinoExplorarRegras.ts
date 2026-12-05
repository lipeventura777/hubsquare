// Passo 60: o destino do Explorar (um servidor ou uma instalação), o que cada um aceita e as fontes
// que servem a cada tipo. "Aceita" repete a regra de instalação (destinoDe, em
// src/main/explorarRegras.ts): o teste confere que as duas concordam.
import type { TipoConteudo, TipoId } from './tipos'
import { TIPOS_POR_FONTE } from './tipos'
import { FONTES, type Fonte } from './fontes'

// Onde o conteúdo vai. O servidor é sempre o servidor ativo (é nele que o Explorar instala).
export type DestinoEscolhido = { tipo: 'servidor' } | { tipo: 'jogo'; id: string }

// O que o Explorar precisa saber do destino para decidir tipos e fontes.
export interface PerfilDestino {
  tipo: TipoId // software do servidor ou loader da instalação
  jogador: boolean // instalação do jogador
}

const DE_MODS: readonly TipoId[] = ['fabric', 'forge', 'neoforge']

// O tipo de conteúdo cabe no destino? Modpack não conta: ele cria um servidor ou uma instalação
// nova, então não entra em nenhum destino.
export function aceita(tipo: TipoConteudo, d: PerfilDestino): boolean {
  const deMods = DE_MODS.includes(d.tipo)
  switch (tipo) {
    case 'modpack':
      return false
    case 'mod':
      return deMods
    case 'plugin':
      return !d.jogador && d.tipo === 'paper'
    case 'datapack':
      return !d.jogador
    case 'resourcepack':
      return true
    case 'shader':
      return !d.jogador || deMods
  }
}

// Os tipos que o destino aceita, na ordem de sempre.
export function tiposAceitos(d: PerfilDestino, todos: readonly TipoConteudo[]): TipoConteudo[] {
  return todos.filter((t) => aceita(t, d))
}

// Fontes que servem ao destino e ao tipo. Instalação: só o Modrinth (shaders e packs do jogador vêm
// só de lá). Hangar: só plugins de servidor Paper. Sem destino, o Hangar fica de fora.
export function fontesDe(tipo: TipoConteudo, d: PerfilDestino | null): Fonte[] {
  if (d?.jogador) return ['modrinth']
  return FONTES.filter(
    (f) =>
      TIPOS_POR_FONTE[f].includes(tipo) && (f !== 'hangar' || (d !== null && d.tipo === 'paper'))
  )
}

// O destino lembrado pela barra lateral, guardado como texto ("servidor" ou "jogo:<id>").
export function lerDestino(texto: string | null): DestinoEscolhido | null {
  if (texto === 'servidor') return { tipo: 'servidor' }
  if (texto?.startsWith('jogo:') && texto.length > 5) return { tipo: 'jogo', id: texto.slice(5) }
  return null
}

export function textoDoDestino(d: DestinoEscolhido): string {
  return d.tipo === 'servidor' ? 'servidor' : `jogo:${d.id}`
}

// Destino ao abrir pela barra lateral: o lembrado, se ainda existe; senão, a única instância que
// houver. Com mais de uma e nada lembrado, nenhum (o Instalar pede a escolha).
export function destinoInicial(
  lembrado: DestinoEscolhido | null,
  servidores: number,
  instalacoes: readonly string[]
): DestinoEscolhido | null {
  if (lembrado?.tipo === 'servidor' && servidores > 0) return lembrado
  if (lembrado?.tipo === 'jogo' && instalacoes.includes(lembrado.id)) return lembrado
  if (servidores + instalacoes.length !== 1) return null
  return servidores ? { tipo: 'servidor' } : { tipo: 'jogo', id: instalacoes[0] }
}
