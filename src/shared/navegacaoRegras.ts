// Passo 54: o mapa de navegação novo (docs/ui/ESPEC-UI.md, seção 2) e a tradução das telas
// antigas para ele. Os nomes das telas antigas continuam valendo em abrirTela, irPara, no atalho
// --jogar=<id> e nos convites: tudo passa por deAntigo. Passo 74: a página Jogar saiu; o que ela
// fazia está em Instalação › Visão geral, e "Jogar" antigo abre lá.

const PAGINAS = [
  'Início',
  'Servidores',
  'Servidor',
  'Instalações',
  'Instalação',
  'Explorar',
  'Visual',
  'Configurações'
] as const
export type PaginaApp = (typeof PAGINAS)[number]

// pagina › aba (linha de abas da página) › secao (etiquetas ou lista de seções) › sub.
// Explorar usa a aba para o destino: 'servidor' ou 'jogo'. Passo 71b: secao 'criar' é a escolha de
// um mod ou modpack para criar uma instalação ou um servidor. Passo 60: secao 'travado' quando veio do
// "Adicionar conteúdo" de uma instância (sem seletor de destino, com o Voltar para ela).
export interface Rota {
  pagina: PaginaApp
  aba?: string
  secao?: string
  sub?: string
}

export type AreaDaRota = 'serv' | 'play'
export type DestinoExplorar = 'servidor' | 'jogo'

// Cada aba: as seções dela e, em cada seção, as divisões de dentro (as abas das telas antigas).
type Divisoes = Readonly<Record<string, readonly string[]>>

const COMANDOS = [
  'Mundo',
  'Regras do jogo',
  'Jogadores',
  'Itens',
  'Efeitos',
  'Mensagens',
  'Atalhos'
]
const CONEXAO = ['playit.gg', 'Radmin VPN', 'Rede local', 'Avançado', 'Convites']

export const ABAS_SERVIDOR: Readonly<Record<string, Divisoes>> = {
  'Visão geral': {},
  Conteúdo: {}, // Passo 55: Instalados e Atualizações viraram uma lista só, com etiquetas
  Console: { 'Ao vivo': [], Comandos: COMANDOS, Logs: [], 'Relatórios de travamento': [] },
  Jogadores: {
    Todos: [],
    Online: [],
    Whitelist: [],
    Operadores: [],
    Banidos: [],
    'IPs banidos': []
  },
  'Mundos e backups': { Mundos: [], 'Cópias de segurança': [] },
  Arquivos: {},
  Desempenho: { 'Visão geral': [], 'Pré-gerar mundo': [], Diagnóstico: [], Mapa: [] },
  // Passo 57: Geral e Automação viraram listas de opções (sem divisões). Conexão e Integrações
  // são fluxos e mantêm as divisões.
  Configurações: {
    Geral: [],
    'Versão e loader': [],
    Conexão: CONEXAO,
    Automação: [],
    Integrações: ['Celular', 'CurseForge'],
    'Proibidos para jogadores': []
  }
}

export const ABAS_INSTALACAO: Readonly<Record<string, Divisoes>> = {
  'Visão geral': {},
  Conteúdo: {},
  Mundos: {},
  Capturas: {},
  Configurações: { Geral: [] }
}

// Passo 75: área Visual. Skins é a primeira divisão (Capas fica dentro dela, na conta).
export const ABAS_VISUAL: Readonly<Record<string, Divisoes>> = { Skins: {} }

// Configurações do app: seções na lista da esquerda e, em cada uma, os grupos que um endereço
// antigo pode pedir (Aparência › Idioma rola até o grupo Idioma). Desde o Passo 57 não são abas.
export const SECOES_CONFIGURACOES: Divisoes = {
  // Passo 61: o Modo do app saiu de Avançado e ficou no fim de Aparência.
  Aparência: ['Tema', 'Fundo', 'Animações', 'Idioma / Language', 'Modo do app'],
  Jogo: [],
  'Pastas e downloads': [],
  'Conta Microsoft': [],
  Atualizações: [],
  'Ajuda e problemas': ['Ajuda', 'Ações do app', 'Sobre']
}

// A seção que abre primeiro quando a aba não diz qual (o resto abre na primeira).
const SECAO_INICIAL: Readonly<Record<string, string>> = { Jogadores: 'Online' }

// Itens da barra lateral, na ordem do mockup. "grupo" vira o título do grupo (ou a divisória
// com a barra recolhida).
export interface ItemDaBarra {
  pagina: PaginaApp
  grupo: 'geral' | 'serv' | 'play' | 'visual' | 'rodape'
}
export const ITENS_DA_BARRA: readonly ItemDaBarra[] = [
  { pagina: 'Início', grupo: 'geral' },
  { pagina: 'Servidores', grupo: 'serv' },
  { pagina: 'Instalações', grupo: 'play' },
  { pagina: 'Explorar', grupo: 'geral' },
  { pagina: 'Visual', grupo: 'visual' },
  { pagina: 'Configurações', grupo: 'rodape' }
]

// Modo amigo: só o PlaySquare. O grupo ServSquare some.
export function itensDaBarra(amigo: boolean): readonly ItemDaBarra[] {
  return amigo ? ITENS_DA_BARRA.filter((i) => i.grupo !== 'serv') : ITENS_DA_BARRA
}

// Item da barra que fica marcado em cada página (Servidor fica em Servidores, Instalação em
// Instalações).
export function itemAtivo(r: Rota): PaginaApp {
  if (r.pagina === 'Servidor') return 'Servidores'
  if (r.pagina === 'Instalação') return 'Instalações'
  return r.pagina
}

function abasDa(pagina: PaginaApp): Readonly<Record<string, Divisoes>> | null {
  if (pagina === 'Servidor') return ABAS_SERVIDOR
  if (pagina === 'Instalação') return ABAS_INSTALACAO
  if (pagina === 'Visual') return ABAS_VISUAL
  return null
}

const primeira = (lista: readonly string[]): string | undefined => lista[0]
const vale = (nome: string | undefined, lista: readonly string[]): string | undefined =>
  nome !== undefined && lista.includes(nome) ? nome : primeira(lista)

// Completa a rota com a primeira aba, seção e divisão de cada nível e tira o que não existe.
export function completarRota(r: Rota): Rota {
  if (r.pagina === 'Explorar') {
    return {
      pagina: 'Explorar',
      aba: r.aba === 'servidor' ? 'servidor' : 'jogo',
      ...((r.secao === 'travado' || r.secao === 'criar') && { secao: r.secao })
    }
  }
  if (r.pagina === 'Configurações') {
    const secao = vale(r.secao, Object.keys(SECOES_CONFIGURACOES))!
    // O grupo só vale quando pedido: sem ele, a seção abre no topo.
    const sub =
      r.sub !== undefined && SECOES_CONFIGURACOES[secao].includes(r.sub) ? r.sub : undefined
    return { pagina: r.pagina, secao, ...(sub && { sub }) }
  }
  const abas = abasDa(r.pagina)
  if (!abas) return { pagina: r.pagina }
  const aba = vale(r.aba, Object.keys(abas))!
  const secoes = Object.keys(abas[aba])
  const secao =
    r.secao !== undefined && secoes.includes(r.secao)
      ? r.secao
      : (SECAO_INICIAL[aba] ?? primeira(secoes))
  const sub = secao ? vale(r.sub, abas[aba][secao]) : undefined
  return { pagina: r.pagina, aba, ...(secao && { secao }), ...(sub && { sub }) }
}

// Seções e divisões da rota (para desenhar as etiquetas ou a lista de seções).
export function secoesDa(r: Rota): readonly string[] {
  if (r.pagina === 'Configurações') return Object.keys(SECOES_CONFIGURACOES)
  const abas = abasDa(r.pagina)
  return abas && r.aba ? Object.keys(abas[r.aba] ?? {}) : []
}
export function subsDa(r: Rota): readonly string[] {
  if (r.pagina === 'Configurações') return r.secao ? (SECOES_CONFIGURACOES[r.secao] ?? []) : []
  const abas = abasDa(r.pagina)
  return abas && r.aba && r.secao ? (abas[r.aba]?.[r.secao] ?? []) : []
}
export function abasDaPagina(pagina: PaginaApp): readonly string[] {
  return Object.keys(abasDa(pagina) ?? {})
}

// ---------- Telas antigas ----------

const config = (secao: string, sub?: string): Rota =>
  completarRota({ pagina: 'Configurações', secao, ...(sub && { sub }) })
const servidor = (aba: string, secao?: string, sub?: string): Rota =>
  completarRota({ pagina: 'Servidor', aba, ...(secao && { secao }), ...(sub && { sub }) })
const instalacao = (aba: string): Rota => completarRota({ pagina: 'Instalação', aba })

function aparencia(aba?: string): Rota {
  return aba === 'Sobre' ? config('Ajuda e problemas', 'Sobre') : config('Aparência', aba)
}

// Tela antiga do ServSquare (Pagina) com a aba dela.
function deAntigoServ(pagina: string, aba?: string): Rota | null {
  switch (pagina) {
    case 'Servidores':
      return { pagina: 'Servidores' }
    case 'Painel':
      return servidor('Visão geral')
    case 'Opções':
      if (aba === 'Integrações') return servidor('Configurações', 'Integrações', 'CurseForge')
      // Opções › Avançado era só a Conta Microsoft, que ficou nas Configurações do app.
      if (aba === 'Avançado') return config('Conta Microsoft')
      return servidor('Configurações', 'Geral')
    case 'Console':
      return servidor('Console', 'Ao vivo')
    case 'Comandos':
      return servidor('Console', 'Comandos', aba)
    case 'Registro de eventos':
      if (aba === 'Ações do app') return config('Ajuda e problemas', 'Ações do app')
      return servidor('Console', aba === 'Relatórios de travamento' ? aba : 'Logs')
    case 'Jogadores':
      return servidor('Jogadores', aba)
    case 'Software':
      return servidor('Configurações', 'Versão e loader')
    case 'Mods':
      if (aba === 'Explorar') return { pagina: 'Explorar', aba: 'servidor' }
      if (aba === 'Proibidos para jogadores') return servidor('Configurações', aba)
      return servidor('Conteúdo')
    case 'Arquivos':
      return servidor('Arquivos')
    case 'Mundos':
      return servidor('Mundos e backups', 'Mundos')
    case 'Cópias de segurança':
      return servidor('Mundos e backups', 'Cópias de segurança')
    case 'Desempenho':
      return servidor('Desempenho', aba)
    case 'Automação':
      return servidor('Configurações', 'Automação')
    case 'Integrações':
      return servidor('Configurações', 'Integrações', 'Celular')
    case 'Conexão':
      return servidor('Configurações', 'Conexão', aba)
    case 'Aparência':
      return aparencia(aba)
  }
  return null
}

// Tela antiga do PlaySquare (PaginaPlay).
function deAntigoPlay(pagina: string, aba?: string): Rota | null {
  switch (pagina) {
    case 'Jogar':
      return instalacao('Visão geral')
    case 'Instalações':
      return { pagina: 'Instalações' }
    case 'Explorar':
      return { pagina: 'Explorar', aba: 'jogo' }
    case 'Conteúdo':
      return instalacao('Conteúdo')
    case 'Servidores':
      return instalacao('Visão geral')
    case 'Capturas de tela':
      return instalacao('Capturas')
    case 'Ajustes do jogo':
      return config('Jogo')
    // Passo 56: o "Trocar" da linha Conta do Jogar.
    case 'Conta Microsoft':
      return config('Conta Microsoft')
    case 'Aparência':
      return aparencia(aba)
  }
  return null
}

// Tela antiga (área, nome e aba) para a rota nova. Nome desconhecido vai para o Início.
export function deAntigo(area: AreaDaRota, pagina: string, aba?: string): Rota {
  return (
    (area === 'play' ? deAntigoPlay(pagina, aba) : deAntigoServ(pagina, aba)) ?? {
      pagina: 'Início'
    }
  )
}

// A área (cores, fundo, transição) segue a página. Início e Configurações mantêm a anterior.
export function areaDaRota(r: Rota, anterior: AreaDaRota): AreaDaRota {
  switch (r.pagina) {
    case 'Servidores':
    case 'Servidor':
      return 'serv'
    case 'Instalações':
    case 'Instalação':
      return 'play'
    case 'Explorar':
      return r.aba === 'servidor' ? 'serv' : 'play'
    default:
      return anterior
  }
}

// ---------- O caminho de volta: qual tela de hoje desenha a rota ----------
// Os lugares que ainda usam uma tela antiga. As Configurações (do app, do servidor › Geral e
// Automação, e da instalação) têm tela própria desde o Passo 57.
// null: lugar sem tela antiga (a página desenha a própria).
export type TelaAntiga = { area: AreaDaRota; pagina: string; aba?: string } | null

const antiga = (area: AreaDaRota, pagina: string, aba?: string): TelaAntiga => ({
  area,
  pagina,
  ...(aba !== undefined && { aba })
})

function telaDoServidor(aba: string | undefined, secao?: string, sub?: string): TelaAntiga {
  switch (aba) {
    case 'Visão geral':
      return antiga('serv', 'Painel')
    case 'Conteúdo':
      return antiga('serv', 'Mods', secao)
    case 'Console':
      if (secao === 'Ao vivo') return antiga('serv', 'Console')
      if (secao === 'Comandos') return antiga('serv', 'Comandos', sub)
      return antiga('serv', 'Registro de eventos', secao)
    case 'Jogadores':
      return antiga('serv', 'Jogadores', secao)
    case 'Mundos e backups':
      return antiga('serv', secao === 'Mundos' ? 'Mundos' : 'Cópias de segurança')
    case 'Arquivos':
      return antiga('serv', 'Arquivos')
    case 'Desempenho':
      return antiga('serv', 'Desempenho', secao)
    case 'Configurações':
      switch (secao) {
        case 'Geral':
        case 'Automação':
          return null // listas de opções (Passo 57)
        case 'Versão e loader':
          return antiga('serv', 'Software')
        case 'Integrações':
          return sub === 'CurseForge'
            ? antiga('serv', 'Opções', 'Integrações')
            : antiga('serv', 'Integrações', 'Celular')
        case 'Proibidos para jogadores':
          return antiga('serv', 'Mods', secao)
        default:
          return antiga('serv', secao ?? 'Opções', sub)
      }
  }
  return null
}

export function telaAntiga(rota: Rota): TelaAntiga {
  const r = completarRota(rota)
  switch (r.pagina) {
    case 'Servidores':
      return antiga('serv', 'Servidores')
    case 'Servidor':
      return telaDoServidor(r.aba, r.secao, r.sub)
    case 'Instalações':
      return antiga('play', r.pagina)
    case 'Explorar':
      return r.aba === 'servidor' ? antiga('serv', 'Mods', 'Explorar') : antiga('play', 'Explorar')
    case 'Instalação':
      if (r.aba === 'Visão geral') return antiga('play', 'Servidores')
      if (r.aba === 'Conteúdo') return antiga('play', 'Conteúdo')
      if (r.aba === 'Capturas') return antiga('play', 'Capturas de tela')
      return null
  }
  return null
}

// ---------- Barra recolhida ----------

// Abaixo desta largura (px CSS da janela, já com o zoom do "Tamanho da interface") a barra
// recolhe sozinha.
export const LARGURA_RECOLHER = 1180

// A escolha da pessoa (true recolhida, false aberta) vence a automática. null: nunca escolheu.
export function barraRecolhida(escolha: boolean | null, largura: number): boolean {
  return escolha ?? largura < LARGURA_RECOLHER
}

// Lê a escolha guardada ('1' recolhida, '0' aberta; o mesmo formato de antes do Passo 54).
export function lerEscolhaDaBarra(valor: string | null): boolean | null {
  return valor === '1' ? true : valor === '0' ? false : null
}

// A rota guardada para o recarregar (sessionStorage). Uma de antes do Passo 74 pode ainda ser a
// página Jogar: vira a Visão geral da instalação. Qualquer outra coisa que não seja uma rota volta
// ao Início.
export function rotaGuardada(valor: unknown): Rota {
  if (typeof valor !== 'object' || valor === null) return { pagina: 'Início' }
  const r = valor as Rota
  if ((r.pagina as string) === 'Jogar') return instalacao('Visão geral')
  return PAGINAS.includes(r.pagina) ? r : { pagina: 'Início' }
}

// Mesma rota (para aria-current e para não remontar a tela à toa).
export function mesmaRota(a: Rota, b: Rota): boolean {
  return a.pagina === b.pagina && a.aba === b.aba && a.secao === b.secao && a.sub === b.sub
}
