// Passo 57: as Configurações em lista. A tabela de antes e depois de cada opção (onde ficava, onde
// fica, o que grava e como salva). O e2e confere que cada uma existe no lugar novo e grava no
// mesmo arquivo de antes. Nada aqui é texto de tela.

import type { Rota } from './navegacaoRegras'

export type ComoSalva =
  | 'na hora' // interruptor, seletor, rádio
  | 'Salvar' // grupo com campos: botão Salvar no fim e aviso ao sair com mudanças
  | 'confirma' // pede confirmação antes (como antes do Passo 57)
  | 'seletor do Windows' // a escolha da pasta é a confirmação
  | 'ação' // botão que faz algo (relatório, entrar, abrir pasta)

export interface OpcaoConfig {
  id: string // data-testid="opcao-<id>"
  antes: string // tela antiga
  depois: Rota // lugar novo
  grava: string // arquivo › chave (ou "nada")
  salva: ComoSalva
}

const app = (secao: string): Rota => ({ pagina: 'Configurações', secao })
const servidor = (secao: string): Rota => ({ pagina: 'Servidor', aba: 'Configurações', secao })
const instalacao: Rota = { pagina: 'Instalação', aba: 'Configurações', secao: 'Geral' }

export const OPCOES_CONFIG: readonly OpcaoConfig[] = [
  // Configurações do app › Aparência (antes: engrenagem › Aparência, 5 abas)
  {
    id: 'tema',
    antes: 'Aparência › Tema',
    depois: app('Aparência'),
    grava: 'aparencia.json › temaApp',
    salva: 'na hora'
  },
  {
    id: 'tamanho',
    antes: 'Aparência › Tema',
    depois: app('Aparência'),
    grava: 'aparencia.json › tamanhoInterface',
    salva: 'na hora'
  },
  {
    id: 'logo',
    antes: 'Aparência › Tema',
    depois: app('Aparência'),
    grava: 'aparencia.json › logoNaBarra',
    salva: 'na hora'
  },
  {
    id: 'fundo',
    antes: 'Aparência › Fundo',
    depois: app('Aparência'),
    grava: 'aparencia.json › fundoApp, bioma',
    salva: 'na hora'
  },
  {
    id: 'apagar-imagem',
    antes: 'Aparência › Fundo',
    depois: app('Aparência'),
    grava: 'fundos/ (apaga a imagem)',
    salva: 'confirma'
  },
  {
    id: 'animacao-fundo',
    antes: 'Aparência › Tema',
    depois: app('Aparência'),
    grava: 'aparencia.json › animacaoFundo',
    salva: 'na hora'
  },
  {
    id: 'reduzir-animacoes',
    antes: 'Aparência › Animações',
    depois: app('Aparência'),
    grava: 'aparencia.json › reduzirAnimacoes',
    salva: 'na hora'
  },
  {
    id: 'idioma',
    antes: 'Aparência › Idioma / Language',
    depois: app('Aparência'),
    grava: 'idioma.json › idioma',
    salva: 'na hora'
  },
  // › Jogo (antes: PlaySquare › Ajustes do jogo)
  {
    id: 'memoria-padrao',
    antes: 'Ajustes do jogo',
    depois: app('Jogo'),
    grava: 'ajustes-jogo.json › memoriaPadrao',
    salva: 'Salvar'
  },
  {
    id: 'janela-do-jogo',
    antes: 'Ajustes do jogo',
    depois: app('Jogo'),
    grava: 'ajustes-jogo.json › resolucao',
    salva: 'Salvar'
  },
  {
    id: 'launcher-oficial',
    antes: 'Ajustes do jogo',
    depois: app('Jogo'),
    grava: 'ajustes-jogo.json › sempreLauncherOficial',
    salva: 'na hora'
  },
  {
    id: 'avisos-ocultos',
    antes: 'Ajustes do jogo',
    depois: app('Jogo'),
    grava: 'ajustes-jogo.json › avisosOcultos',
    salva: 'na hora'
  },
  // › Pastas e downloads
  {
    id: 'pasta-instalacoes',
    antes: 'Ajustes do jogo',
    depois: app('Pastas e downloads'),
    grava: 'ajustes-jogo.json › pastaInstalacoes',
    salva: 'seletor do Windows'
  },
  {
    id: 'downloads-manuais',
    antes: 'Ajustes do jogo',
    depois: app('Pastas e downloads'),
    grava: 'ajustes-jogo.json › pastasDownloads',
    salva: 'seletor do Windows'
  },
  // › Conta Microsoft (antes: Ajustes do jogo e Opções › Avançado)
  {
    id: 'conta',
    antes: 'Opções › Avançado',
    depois: app('Conta Microsoft'),
    grava: 'conta (cifrada)',
    salva: 'ação'
  },
  // › Atualizações (antes: Ajustes do jogo e Opções › Gerais)
  {
    id: 'atualizar-app',
    antes: 'Ajustes do jogo',
    depois: app('Atualizações'),
    grava: 'atualizacao-app.json › ligado',
    salva: 'na hora'
  },
  {
    id: 'verificar-atualizacoes',
    antes: 'Opções › Gerais',
    depois: app('Atualizações'),
    grava: 'ajustes.json › verificarAtualizacoes',
    salva: 'na hora'
  },
  // › Ajuda e problemas
  {
    id: 'relatorio',
    antes: 'Ajustes do jogo e Opções › Gerais',
    depois: app('Ajuda e problemas'),
    grava: 'nada',
    salva: 'ação'
  },
  {
    id: 'relatar',
    antes: 'Aparência › Sobre',
    depois: app('Ajuda e problemas'),
    grava: 'nada',
    salva: 'ação'
  },
  {
    id: 'acoes-do-app',
    antes: 'Registro de eventos › Ações do app',
    depois: app('Ajuda e problemas'),
    grava: 'nada',
    salva: 'ação'
  },
  {
    id: 'sobre',
    antes: 'Aparência › Sobre',
    depois: app('Ajuda e problemas'),
    grava: 'nada',
    salva: 'ação'
  },
  // › Aparência, no fim (Passo 61: antes em Configurações › Avançado)
  {
    id: 'modo-do-app',
    antes: 'Ajustes do jogo',
    depois: app('Aparência'),
    grava: 'modo-app.json › modo',
    salva: 'na hora'
  },
  // Servidor › Configurações › Geral (antes: Opções › Gerais)
  {
    id: 'icone',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server-icon.png',
    salva: 'na hora'
  },
  {
    id: 'modo-de-jogo',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server.properties › gamemode',
    salva: 'Salvar'
  },
  {
    id: 'dificuldade',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server.properties › difficulty',
    salva: 'Salvar'
  },
  {
    id: 'max-jogadores',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server.properties › max-players',
    salva: 'Salvar'
  },
  {
    id: 'porta',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server.properties › server-port',
    salva: 'Salvar'
  },
  {
    id: 'motd',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server.properties › motd',
    salva: 'Salvar'
  },
  {
    id: 'pvp',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'server.properties › pvp (regra pvp da 1.21.9 em diante)',
    salva: 'Salvar'
  },
  {
    id: 'ram-servidor',
    antes: 'Opções › Gerais',
    depois: servidor('Geral'),
    grava: 'hubsquare.json › ram',
    salva: 'Salvar'
  },
  // Servidor › Configurações › Automação (antes: 3 abas, cada uma com o seu Salvar)
  {
    id: 'desligar-vazio',
    antes: 'Automação › Desligar quando vazio',
    depois: servidor('Automação'),
    grava: 'hubsquare.json › automacao.vazio',
    salva: 'Salvar'
  },
  {
    id: 'reinicio',
    antes: 'Automação › Reinício',
    depois: servidor('Automação'),
    grava: 'hubsquare.json › automacao.reinicio',
    salva: 'Salvar'
  },
  {
    id: 'backup-agendado',
    antes: 'Automação › Backup agendado',
    depois: servidor('Automação'),
    grava: 'hubsquare.json › automacao.backup',
    salva: 'Salvar'
  },
  // Instalação › Configurações (antes: "Em breve"; os campos vêm do diálogo Editar, que continua)
  {
    id: 'nome-instalacao',
    antes: 'Instalações › Editar',
    depois: instalacao,
    grava: 'instalacoes.json › nome',
    salva: 'Salvar'
  },
  {
    id: 'versao-instalacao',
    antes: 'Instalações › Editar',
    depois: instalacao,
    grava: 'instalacoes.json › versao, loader',
    salva: 'Salvar'
  },
  {
    id: 'ram-instalacao',
    antes: 'Instalações › Editar',
    depois: instalacao,
    grava: 'instalacoes.json › ram',
    salva: 'Salvar'
  }
]

// Um grupo com campos tem mudanças não salvas quando o rascunho difere do que foi salvo.
export function rascunhoMudou<T>(salvo: T, rascunho: T): boolean {
  return JSON.stringify(salvo) !== JSON.stringify(rascunho)
}

// Sair de um lugar com mudanças não salvas pede confirmação (ESPEC-UI seção 7, Configurações).
// Trocar só o grupo da mesma seção não é sair.
export function precisaConfirmarSaida(temMudancas: boolean, de: Rota, para: Rota): boolean {
  if (!temMudancas) return false
  return !(de.pagina === para.pagina && de.aba === para.aba && de.secao === para.secao)
}
