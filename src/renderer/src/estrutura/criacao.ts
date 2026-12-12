import type { Rota } from '../../../shared/navegacaoRegras'
import type { Configuracoes, TipoId } from '../../../shared/tipos'

// Passo 71b: criar uma instalação ou um servidor a partir de um mod. A escolha acontece no Explorar
// normal (com a barra lateral); este módulo guarda para onde voltar e o que já estava preenchido.

export type AlvoDaCriacao = 'jogo' | 'servidor'

export interface PedidoDeEscolha {
  alvo: AlvoDaCriacao
  tipoInicial: 'mod' | 'modpack'
  // Onde a pessoa estava. O App preenche. daSobreposicao: a página Criar servidor estava aberta por
  // cima de tudo (sem barra lateral) e volta a abrir.
  voltar?: Rota
  daSobreposicao?: boolean
}

export interface ModEscolhido {
  id: string
  titulo: string
}

// O que a página Criar servidor já tinha. O EULA nunca entra aqui: a marca é sempre da pessoa,
// a cada vez.
export interface Rascunho {
  tipo: TipoId
  versao: string
  nome: string
  meuNome: string
  config: Configuracoes | null
  mod: ModEscolhido | null
  opcoesAbertas: boolean
  mexeu: boolean // a pessoa escreveu ou trocou alguma coisa
}

export const EVENTO_CRIACAO = 'hubsquare:criacao'

export type EventoDeCriacao =
  | { acao: 'abrir'; pedido: PedidoDeEscolha }
  | { acao: 'cancelar' }
  | { acao: 'voltarComMod'; mod: ModEscolhido; tipo: TipoId; versao: string }
  | { acao: 'pronto'; instalacaoId: string }

let rascunho: Rascunho | null = null
let escolhaAtual: PedidoDeEscolha | null = null
// O mod que a página Criar servidor recebe quando a escolha volta.
let recebido: { mod: ModEscolhido; tipo: TipoId; versao: string } | null = null

const avisar = (e: EventoDeCriacao): void => {
  window.dispatchEvent(new CustomEvent(EVENTO_CRIACAO, { detail: e }))
}

export const lerRascunho = (): Rascunho | null => rascunho
export const guardarRascunho = (r: Rascunho | null): void => {
  rascunho = r
}
export const escolhaEmAndamento = (): PedidoDeEscolha | null => escolhaAtual
export const definirEscolha = (p: PedidoDeEscolha | null): void => {
  escolhaAtual = p
}
export const lerModRecebido = (): typeof recebido => recebido
export const limparModRecebido = (): void => {
  recebido = null
}

export const abrirEscolhaDeMod = (pedido: PedidoDeEscolha): void =>
  avisar({ acao: 'abrir', pedido })
export const cancelarEscolhaDeMod = (): void => avisar({ acao: 'cancelar' })
export function devolverModEscolhido(mod: ModEscolhido, tipo: TipoId, versao: string): void {
  recebido = { mod, tipo, versao }
  avisar({ acao: 'voltarComMod', mod, tipo, versao })
}
export const avisarInstalacaoCriada = (instalacaoId: string): void =>
  avisar({ acao: 'pronto', instalacaoId })

// Aviso que sobrevive ao recarregar do app depois de criar o servidor (a configuração, a whitelist
// ou o mod falhou). Só some quando a pessoa fecha.
export const CHAVE_AVISO_CRIACAO = 'hubsquare:avisoDeCriacao'
