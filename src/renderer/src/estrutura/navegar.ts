import type { Fonte } from '../../../shared/fontes'

// Abre outra tela a partir de qualquer lugar (ex.: o card de atualizações do Painel abre Software).
// O App escuta este evento. Os nomes são os das telas antigas do ServSquare; o App leva cada um ao
// lugar novo (deAntigo, em shared/navegacaoRegras.ts).
export const EVENTO_ABRIR = 'servsquare:abrir'

export function abrirTela(pagina: string, aba?: string): void {
  window.dispatchEvent(new CustomEvent(EVENTO_ABRIR, { detail: { pagina, aba } }))
}

// Avisa as telas que o ícone do servidor mudou (cartão da barra lateral, tela Servidores).
export const EVENTO_ICONE = 'servsquare:icone'

// Passo 75: a skin da conta mudou (Visual › Skins). A barra lateral lê a conta de novo para a
// cabeça acompanhar sem trocar de página.
export const EVENTO_CONTA = 'hubsquare:conta'
export const avisarConta = (): void => void window.dispatchEvent(new Event(EVENTO_CONTA))

export function avisarIconeMudou(): void {
  window.dispatchEvent(new Event(EVENTO_ICONE))
}

// Explorar › Modpacks: abre o "Criar a partir de um modpack" (Fase 17) já com o pack escolhido.
export const EVENTO_CRIAR_MODPACK = 'servsquare:criar-modpack'

export function criarComModpack(projetoId: string, fonte: Fonte = 'modrinth'): void {
  window.dispatchEvent(new CustomEvent(EVENTO_CRIAR_MODPACK, { detail: { id: projetoId, fonte } }))
}

// Fase P5: vai para a outra área (com a mesma animação da troca Serv/Play), numa tela e, no
// PlaySquare, com uma instalação escolhida. Ex.: "Testar no meu jogo" e "Gerenciar no ServSquare".
export const EVENTO_AREA = 'hubsquare:area'
export const CHAVE_INSTALACAO = 'hubsquare:instalacaoEscolhida'

export interface PedidoDeArea {
  area: 'serv' | 'play'
  pagina: string
  instalacaoId?: string
}

export function irPara(pedido: PedidoDeArea): void {
  if (pedido.instalacaoId) {
    try {
      localStorage.setItem(CHAVE_INSTALACAO, pedido.instalacaoId)
    } catch {
      // sem armazenamento: a tela abre na primeira instalação
    }
  }
  window.dispatchEvent(new CustomEvent(EVENTO_AREA, { detail: pedido }))
}

// Modo do app (Fase M6): a tela que troca de modo (Ajustes do jogo) avisa o App.
export const EVENTO_MODO = 'hubsquare:modo'

export function avisarModo(estado: import('../../../shared/tipos').EstadoModo): void {
  window.dispatchEvent(new CustomEvent(EVENTO_MODO, { detail: estado }))
}

// Convite que abriu o app (link ou arquivo): Instalações abre o "Entrar com convite" já colado.
let conviteParaColar: string | null = null

export function guardarConviteParaColar(texto: string | null): void {
  conviteParaColar = texto
}

export function pegarConviteParaColar(): string | null {
  const t = conviteParaColar
  conviteParaColar = null
  if (t) void window.api.conviteUsado()
  return t
}

// Passo 56: o cartão "Nova instalação" do Jogar abre Instalações com o diálogo de criar já aberto.
let novaPedida = false

export function pedirNovaInstalacao(): void {
  novaPedida = true
  irPara({ area: 'play', pagina: 'Instalações' })
}

export function pegarNovaPedida(): boolean {
  const pedida = novaPedida
  novaPedida = false
  return pedida
}

// Fase V10: o fundo do servidor ativo mudou (Painel › Fundo): a janela relê o fundo das telas dele.
export const EVENTO_FUNDO_SERVIDOR = 'hubsquare:fundo-servidor'

// Passo 54: recarrega o app abrindo a página do servidor (depois de criar, importar ou trocar de
// servidor). Sem esta marca, recarregar volta à mesma tela.
export const CHAVE_ABRIR_SERVIDOR = 'hubsquare:abrirServidor'
export const CHAVE_ROTA = 'hubsquare:rota'

export function recarregarNoServidor(): void {
  try {
    sessionStorage.setItem(CHAVE_ABRIR_SERVIDOR, '1')
  } catch {
    // sem armazenamento: abre no Início
  }
  location.reload()
}

// Passo 60: vai direto para uma rota nova (ex.: o Explorar travado do "Adicionar conteúdo").
export const EVENTO_ROTA = 'hubsquare:rota'

export function irParaRota(rota: import('../../../shared/navegacaoRegras').Rota): void {
  window.dispatchEvent(new CustomEvent(EVENTO_ROTA, { detail: rota }))
}

// Recarrega o app abrindo uma rota (ex.: depois de trocar o servidor ativo pelo Explorar).
export function recarregarEm(rota: import('../../../shared/navegacaoRegras').Rota): void {
  try {
    sessionStorage.setItem(CHAVE_ROTA, JSON.stringify(rota))
  } catch {
    // sem armazenamento: recarrega na tela de antes
  }
  location.reload()
}

// Passo 60: o último destino escolhido no Explorar pela barra lateral ("servidor" ou "jogo:<id>").
export const CHAVE_DESTINO = 'hubsquare:destinoExplorar'

// Passo 62: Configurações › Ajuda e problemas › Rever o tour.
export const EVENTO_TOUR = 'hubsquare:tour'
export function reverOTour(): void {
  window.dispatchEvent(new Event(EVENTO_TOUR))
}
