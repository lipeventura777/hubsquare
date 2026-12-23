// Tipos usados pelos dois lados do app: processo principal e tela.
import type { Fonte } from './fontes'
import { t } from './i18n'
import type { EstadoConta } from './contaRegras'

export type TipoId = 'paper' | 'vanilla' | 'fabric' | 'forge' | 'neoforge'

export const NOMES_TIPOS: Record<TipoId, string> = {
  paper: 'Paper',
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge'
}

// Pasta de extras de cada loader. Plugins do Paper não rodam em loaders de mods, e vice-versa.
export const EXTRAS_TIPOS: Partial<Record<TipoId, 'plugins' | 'mods'>> = {
  paper: 'plugins',
  fabric: 'mods',
  forge: 'mods',
  neoforge: 'mods'
}

export interface InfoServidor {
  id: string // do índice de servidores (servidores.json, na pasta de dados do app)
  nome: string
  tipo: TipoId
  versao: string
  java: number
  javaDosMods?: number // Java mínimo pedido pelos mods, maior que o do Minecraft (conserto ao ligar)
  pasta: string
  ram?: number // GB; sem valor, usa a sugestão pela memória do PC
  pvp?: boolean // só usado em versões onde o PvP é regra do jogo (1.21.9+)
  versaoLoader?: string // ex.: "0.20.1" (Fabric), "66.1.5" (Forge); a partir da Fase 17
  modpack?: ModpackDoServidor // criado a partir de um modpack (Fase 17)
  javaOtimizado?: boolean // flags do Aikar (tela Desempenho); ligado em servidores novos
  automacao?: Automacao // tela Automação (Fase 19); sem valor, tudo desligado
  // PlaySquare (Fase P3): presente quando o "servidor" é uma instalação do jogador. As telas de
  // mods do ServSquare são as mesmas; isto muda para onde vai cada coisa e as explicações.
  jogador?: ContextoJogador
  // Fase M7: o mesmo servidor em qualquer PC (vai no .hubserver e no convite). Sem valor, vale o id.
  idFixo?: string
  // Fase M7: passado para um amigo hospedar. Ligar aqui pede confirmação até o mundo voltar.
  emprestado?: { com: string; desde: string }
  // Fase V10: fundo das telas deste servidor. Sem valor: igual ao app.
  fundo?: FundoServidor
  // Passo 41: false num servidor de modpack recém-criado, true depois do primeiro "Done". Só com
  // false o app põe de lado (mods-desativados) o mod de overrides que travou o servidor. Sem valor:
  // servidor antigo, nada é posto de lado.
  ligouUmaVez?: boolean
  // Servidor importado com online-mode desligado: o app gravou online-mode=true ao importar.
  onlineModeLigadoAoImportar?: boolean
  // A pessoa fechou o aviso que explica isso.
  avisoOnlineOculto?: boolean
  // Passo 65 (C3): pasta onde vai também uma cópia do backup (no máximo 1 por dia). null: desligado.
  copiaExtra?: string | null
}

// Passo 65 (C3/C4): a pasta da cópia extra e o motivo da última cópia que falhou.
export type MotivoCopia = 'sumiu' | 'permissao' | 'espaco' | 'outro'
export interface CopiaExtra {
  pasta: string | null
  falhou: MotivoCopia | null
}

// Passo 65 (D): o que "Duplicar" vai criar, antes de criar. tamanho e livre em bytes.
export interface PreviaDuplicar {
  nome: string
  porta: number
  tamanho: number
  livre: number
}

// Conta Microsoft, como a tela mostra. problema: o login não chegou ao fim (texto e link de ajuda
// ou de compra). guardaNoDisco: false quando o Windows não deixa cifrar (login só até fechar o
// app). perfil: nome, UUID e a cabeça da skin (data URL 8×8, null sem skin) com a conta conectada.
export interface ContaTela {
  estado: EstadoConta
  guardaNoDisco: boolean
  perfil?: { nome: string; uuid: string; cabeca: string | null }
  problema?: { texto: string; link: string | null }
}

// O aviso do Painel de que o app ligou o online-mode ao importar.
export interface AvisoOnline {
  mostrar: boolean // o app ligou o online-mode ao importar e a pessoa não fechou o aviso
}

// Passo 41: mod de overrides que o app pôs em mods-desativados porque travou o servidor ao ligar.
export interface ModDesativado {
  arquivo: string // nome do .jar
  de: string // onde estava, a partir da pasta do servidor (ex.: "mods/x.jar")
  motivo: 'classeDeCliente' | 'travou' // por que saiu
  linha: string // a linha do console que apontou o mod, sem segredos
  quando: string // ISO
}

// Fase V10: o fundo do servidor ativo para a tela (escolha guardada e o que vale agora).
export interface FundoDoServidor {
  escolha: FundoServidor | null
  temInstalacao: boolean // existe a instalação deste servidor no PlaySquare
  instalacao: EscolhaFundo | null // o fundo dela (null = igual ao app)
  efetivo: EscolhaFundo | null // o que vale nas telas do servidor (null = o do app)
}

export interface ContextoJogador {
  instalacaoId: string
  servidor: string | null // nome do servidor ligado à instalação (convite ou do ServSquare)
  proibidos: string[] // trechos do nome do .jar que o servidor proíbe
  doServidor: string[] // caminhos ("mods/x.jar") que vieram do servidor
  obrigatorios: string[] // os do servidor que não dá para tirar
}

export interface ModpackDoServidor {
  fonte?: Fonte // sem valor: Modrinth (Fase 17)
  nome: string
  versao: string // versão do pack (versionId do índice)
  projetoId: string | null // null: veio de um arquivo .mrpack sem origem no Modrinth
  versaoId: string | null
}

export const MODOS = ['survival', 'creative', 'adventure', 'spectator'] as const
export type ModoDeJogo = (typeof MODOS)[number]
export const NOMES_MODOS: Record<ModoDeJogo, string> = {
  survival: t('s.tipos.sobrevivencia'),
  creative: t('s.tipos.criativo'),
  adventure: t('s.tipos.aventura'),
  spectator: t('s.tipos.espectador')
}

export const DIFICULDADES = ['peaceful', 'easy', 'normal', 'hard'] as const
export type Dificuldade = (typeof DIFICULDADES)[number]
export const NOMES_DIFICULDADES: Record<Dificuldade, string> = {
  peaceful: t('s.tipos.pacifico'),
  easy: t('s.tipos.facil'),
  normal: t('s.tipos.normal'),
  hard: t('s.tipos.dificil')
}

export interface Configuracoes {
  modoDeJogo: ModoDeJogo
  dificuldade: Dificuldade
  maxJogadores: number
  motd: string
  pvp: boolean
  ramGb: number
  porta: number // Fase E3: server-port do server.properties
}

export interface LimitesRam {
  min: number
  max: number
  sugerida: number
}

export interface DadosConfiguracoes {
  configuracoes: Configuracoes
  ram: LimitesRam
}

export interface AvisoJogador {
  nome: string
  tipo: 'entrou' | 'saiu'
}

// Uso do processo do servidor; cpu em % do PC inteiro, ram em bytes.
export interface UsoServidor {
  cpu: number
  ram: number
  ramMax: number
}

export type ModoConexao = 'playit' | 'radmin' | 'lan' | 'porta'

export interface EstadoConexao {
  modo: ModoConexao
  porta: number
  playit: {
    vinculado: boolean
    vinculando: boolean
    endereco: string | null
    agenteLigado: boolean
  }
  radminIp: string | null
  lanIp: string | null
  firewallLiberado: boolean | null // null: ainda não existe servidor
}

export interface ResultadoTeste {
  ok: boolean
  mensagem: string
}

export interface ResultadoUpnp {
  ok: boolean
  mensagem: string
  ipPublico: string | null
}

export interface Backup {
  arquivo: string // ex.: 2026-11-09_16-46-05.zip
  data: string // ISO
  tamanho: number // bytes
  tipo: TipoBackup | null // null: feito antes da Fase 23.2, sem tipo anotado
  protegido: boolean // a rotação e o "Apagar selecionados" nunca apagam
}

// Por que o backup foi feito (Fase 23.2).
export const TIPOS_BACKUP = [
  'desligar',
  'agendado',
  'atualizar',
  'software',
  'modpack',
  'mundos',
  'restaurar',
  'jogadores',
  'apagar',
  'manual' // Passo 61: pelo "Fazer backup" do Início
] as const
export type TipoBackup = (typeof TIPOS_BACKUP)[number]

export const NOMES_LOADER: Record<LoaderCliente, string> = {
  vanilla: t('telaJogar.vanilla'),
  fabric: t('telaJogar.fabric'),
  forge: t('telaJogar.forge'),
  neoforge: 'NeoForge'
}

export const NOMES_BACKUP: Record<TipoBackup, string> = {
  manual: t('s.tipos.manual'),
  desligar: t('s.tipos.aoDesligar'),
  agendado: t('s.tipos.agendado'),
  atualizar: t('s.tipos.antesDeAtualizar'),
  software: t('s.tipos.antesDeTrocarOSoftware'),
  modpack: t('s.tipos.antesDeAtualizarOModpack'),
  mundos: t('s.tipos.antesDeMexerNosMundos'),
  restaurar: t('s.tipos.antesDeRestaurar'),
  jogadores: t('s.tipos.antesDeApagarDadosDe'),
  apagar: t('s.tipos.antesDeApagarOServidor')
}

export const TEMAS = ['sistema', 'claro', 'escuro'] as const
export type Tema = (typeof TEMAS)[number]

import type { ModoAnimacao } from './animacaoRegras'
export type SituacaoPedido = 'pendente' | 'aprovado' | 'recusado' | 'desconhecido'

// Fase M4: o que o amigo manda ao aceitar o convite, e o pedido como o dono vê.
export interface PedidoConvite {
  nick: string
  recado: string
}
export interface PedidoParaEntrar {
  nick: string
  uuid: string
  recado: string
  em: string // ISO
}

// Fundos de bioma (Fase V1; mais sete na V5). Vidro claro: só "Dia claro" e "Cerejeira".
export const BIOMAS = [
  'diaClaro',
  'dia',
  'porDoSol',
  'noite',
  'mar',
  'nether',
  'cerejeira',
  'caverna',
  'deepDark',
  'deserto',
  'aurora',
  'ametista',
  'pantano'
] as const
export type Bioma = (typeof BIOMAS)[number]
export const NOMES_BIOMAS: Record<Bioma, string> = {
  diaClaro: t('s.tipos.diaClaro'),
  dia: t('s.tipos.dia'),
  porDoSol: t('s.tipos.porDoSol'),
  noite: t('s.tipos.noite'),
  mar: t('s.tipos.mar'),
  nether: t('s.tipos.nether'),
  cerejeira: t('s.tipos.cerejeira'),
  caverna: t('s.tipos.cavernaExuberante'),
  deepDark: t('s.tipos.deepDark'),
  deserto: t('s.tipos.desertoAoPorDoSol'),
  aurora: t('s.tipos.auroraNevada'),
  ametista: t('s.tipos.geodoDeAmetista'),
  pantano: t('s.tipos.pantanoDeVagalumes')
}

import type { EscolhaFundo, FundoServidor } from './fundoRegras'
import type { TamanhoInterface, TemaApp } from './temaRegras'

export interface Aparencia {
  tema: Tema // antigo (até a Fase V1); fica no arquivo para versões antigas do app
  temaApp: TemaApp // Passo 53: Minecraft, Escuro, Claro ou seguir o Windows
  tamanhoInterface: TamanhoInterface // Passo 53: zoom da janela (0,9 a 1,3)
  oferecerMinecraft: boolean // Passo 53: instalação nova ainda não viu o aviso do tema Minecraft
  bioma: Bioma
  vidroLeve: boolean // antigo (até o Passo 53): sem desfoque; não vale mais
  animacaoFundo?: ModoAnimacao // Fase V2; sem valor: completa (leve se o Windows pede menos movimento)
  particulasSobreImagem: boolean // Fase V2: partículas do bioma por cima de uma imagem do usuário
  destaque: string | null // antigo (até o Passo 53): cor do ServSquare; ainda vale no painel do celular
  destaquePlay: string | null // antigo (até o Passo 53): cor do PlaySquare; não vale mais
  escurecimento: number // 0 a 0.9: quanto o fundo cobre a imagem
  fundo: string | null // nome do arquivo copiado para a pasta de dados do app
  fundoEmTodoApp: boolean // false: a imagem aparece só no banner do Painel
  reduzirAnimacoes: boolean // escolha do usuário; o Windows também pode pedir (prefers-reduced-motion)
  fundoApp?: EscolhaFundo // Fase V4: fundo do app inteiro (sem valor no arquivo: migrado ao abrir)
  logoNaBarra: boolean // a logo no topo da barra lateral (Sobre sempre mostra)
  coresLogo: 'oficiais' | 'fundo' // antigo (até o Passo 53): a marca agora é igual em todos os temas
}

// Fase V4: imagem guardada na pasta de fundos ("Minhas imagens").
export interface ImagemFundo {
  nome: string // <hash>.<tipo>
  url: string // hubsquare-fundo://img/<nome>
  usadaEm: string[] // "App" e/ou nomes das instalações
}

// Print do Minecraft (.minecraft/screenshots), com miniatura pequena para a tela.
export interface Screenshot {
  nome: string
  miniatura: string // data URL JPEG
}

// Mesmo formato do whitelist.json do Minecraft.
export interface Amigo {
  uuid: string
  name: string
}

export interface PedidoCriacao {
  tipo: TipoId
  versao: string
  nome: string
  aceitouEula: boolean
  // Passo 77: "Transformar em servidor". O mundo é copiado (nunca movido) e vira o ativo; os mods
  // escolhidos vão da pasta mods/ da instalação.
  mundo?: MundoParaServidor
  mods?: string[]
}

// Passo 77: um mundo do singleplayer que vai virar servidor (id da instalação e pasta em saves/).
export interface MundoParaServidor {
  instalacaoId: string
  pasta: string
}

// Passo 77: um .jar de mods/ da instalação e de que lado ele precisa estar.
export interface ModDaInstalacao {
  arquivo: string
  lado: 'servidor' | 'jogador' | 'incerto'
}

export interface ErroTela {
  mensagem: string
  detalhes: string
  falhas?: string[] // arquivos que não deram certo (a tela oferece tentar de novo só esses)
  cancelado?: boolean // o usuário cancelou: a tela não mostra como erro
  emprestado?: boolean // Fase M7: ligar um servidor passado a um amigo (a tela oferece ligar mesmo assim)
  porta?: boolean // Fase E3: porta em uso ao ligar (a tela oferece trocar a porta nas Opções)
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: ErroTela }

export type EstadoServidor = 'desligado' | 'ligando' | 'ligado' | 'desligando'

export interface AvisoEstado {
  estado: EstadoServidor
  erro?: ErroTela
  // Passo 63: desligando há mais de 60 s depois do "stop" (a tela oferece forçar o desligamento).
  demorou?: boolean
  // Passo 64: quem parou de esperar o Java travado. A tela abre o Forçar sozinha.
  travou?: MotivoTravou
}

export type MotivoTravou = 'sair' | 'automacao'

// Passo 64, parte B: a última queda do servidor e o que o app fez. Some quando a pessoa liga.
export interface QuedaServidor {
  quando: number // hora da queda (ms)
  resultado: 'esperando' | 'religou' | 'parou' | 'naoReligou'
  relatorio: boolean // o Java escreveu um relatório de travamento nesta queda
  motivo?: string // por que não religou (ex.: o erro ao ligar)
}

// Passo 63, parte B: servidor no ar com a tela apagada ou a tampa fechada.
export interface EnergiaEstado {
  naoSuspender: boolean
  tampaFechada: boolean
  notebook: boolean
  naBateria: boolean
  bloqueando: boolean // o PC está impedido de suspender agora
  tampaTrocada: boolean // a ação da tampa está em "não fazer nada" por causa do app
  tampaEstragada: boolean // o valor antigo da tampa se perdeu: a pessoa confere no Windows
}

export interface LinhaConsole {
  n: number
  texto: string
}

export interface Progresso {
  etapa: string
  recebido: number
  total: number
}

// Um servidor da lista (tela Servidores). Só um fica ativo, e só o ativo pode estar ligado.
export interface ItemServidor {
  id: string
  nome: string
  tipo: TipoId
  versao: string
  ativo: boolean
  estado: EstadoServidor // "desligado" para todos menos o ativo
  icone: string | null // server-icon.png como data URL (Fase 21)
  emprestado?: string // Fase M7: "Com Bia desde 13/11/2026"
  // Passo 55: o que a linha da lista mostra (contado na hora, nada disso é salvo).
  modpack: string | null // nome do modpack de onde o servidor veio
  extras: number // .jar ativos em mods/ ou plugins/ (0 quando o tipo não aceita)
  ultimoBackup: string | null // ISO do backup mais novo
  jogadores: { online: number; max: number } | null // só do servidor ligado
  usadoEm: string | null // Passo 75: ISO do logs/latest.log (a última vez que rodou)
}

// Resultado da análise de um .zip para importar.
export interface AnaliseZip {
  token: string // identifica o zip escolhido; o caminho fica só no processo principal
  arquivo: string
  conteudo: 'servidor' | 'mundo'
  nomeSugerido: string
  versaoDoMundo: string | null // lida do level.dat, quando dá
  loader: { tipo: TipoId; versao: string | null } | null // server pack com mods (ex.: CurseForge)
}

export interface PedidoImportacao {
  token: string
  nome: string
  tipo: TipoId
  versao: string
  aceitouEula: boolean
}

export interface PedidoSoftware {
  tipo: TipoId
  versao: string
  confirmouVersaoAntiga: boolean
}

// ---------- Jogadores (Fase 12) ----------

// Listas que o servidor guarda em .json. Nos IPs banidos, "name" é o endereço e "uuid" fica vazio.
export const LISTAS = ['whitelist', 'ops', 'banidos', 'ipsBanidos'] as const
export type ListaId = (typeof LISTAS)[number]

export interface JogadorResumo {
  nome: string
  uuid: string
  online: boolean
  whitelist: boolean
  op: boolean
  banido: boolean
}

export interface Local {
  x: number
  y: number
  z: number
  dimensao: string // ex.: minecraft:the_nether
}

// Lido do <uuid>.dat do jogador (só leitura).
export interface DadosJogador {
  vida: number // 0 a 20 (meio coração = 1)
  fome: number // 0 a 20
  nivel: number
  progresso: number // 0 a 1 até o próximo nível
  modo: ModoDeJogo | null
  posicao: Local | null
  renascimento: Local | null
  ultimaMorte: Local | null
}

export interface DetalhesJogador extends JogadorResumo {
  dados: DadosJogador | null // null: o jogador ainda não tem arquivo salvo
}

export type AcaoJogador =
  | { tipo: 'matar' | 'curar' | 'alimentar' | 'faminto' }
  | { tipo: 'modo'; modo: ModoDeJogo }
  | { tipo: 'teleportar'; local: Local }

// ---------- Inventário, estatísticas e exclusão (Fase 13) ----------

export interface ItemJogador {
  id: string
  nome: string // traduzido (ou o id técnico, se não houver tradução)
  nomeProprio: string | null // dado na bigorna
  quantidade: number
  encantamentos: string[] // já traduzidos, ex.: "Afiação V"
  dano: number
  danoMax: number | null // null: o item não gasta
  icone: string | null // data URL; null usa o bloco "?"
}

export type SlotItem = ItemJogador | null

export interface InventarioJogador {
  online: boolean
  semDados: boolean
  armadura: SlotItem[] // cabeça, peito, pernas, pés
  segundaMao: SlotItem
  inventario: SlotItem[] // 27
  barra: SlotItem[] // 9
  ender: SlotItem[] // 27
}

export interface LinhaEstatistica {
  id: string
  nome: string
  valor: number
  icone: string | null
}

export interface EstatisticasJogador {
  tempo: number // ticks
  abates: number
  mortes: number
  distancia: LinhaEstatistica[] // em blocos
  quebrados: LinhaEstatistica[]
  usados: LinhaEstatistica[]
  mortos: LinhaEstatistica[]
}

export interface EstadoIcones {
  baixados: boolean
  tamanho: number // bytes do client.jar oficial
}

export const OPCOES_EXCLUSAO = [
  'xp',
  'inventario',
  'ender',
  'dados',
  'estatisticas',
  'avancos'
] as const
export type OpcaoExclusao = (typeof OPCOES_EXCLUSAO)[number]

// ---------- Arquivos, mundos e logs (Fase 14) ----------

// Arquivos que a tela Arquivos abre no editor de texto (até 1 MB).
export const EXTENSOES_TEXTO = [
  '.properties',
  '.yml',
  '.yaml',
  '.json',
  '.json5',
  '.txt',
  '.toml',
  '.cfg'
]
export const LIMITE_TEXTO = 1024 * 1024

export interface ItemArquivo {
  nome: string
  pasta: boolean
  tamanho: number // bytes (0 nas pastas)
  data: string // ISO
  protegido: boolean // mundo ativo com o servidor ligado: não pode apagar nem renomear
}

export interface ListaArquivos {
  caminho: string // relativo à pasta do servidor, com "/" ("" é a raiz)
  itens: ItemArquivo[]
}

export interface MundoServidor {
  nome: string // nome da pasta
  ativo: boolean // é o level-name do server.properties
  tamanho: number // bytes, contando o Nether e o End do Paper
  data: string // ISO, última mudança no level.dat
  versao: string | null
}

export interface ArquivoLog {
  nome: string
  tamanho: number
  data: string // ISO
}

export interface RelatorioTravamento {
  texto: string
  causa: string | null // explicação simples, quando dá para identificar
}

// ---------- Mods e plugins pelo Modrinth (Fase 16) ----------

export type AcaoPendente = 'instalar' | 'ativar' | 'desativar' | 'remover'

export interface ModInstalado {
  arquivo: string // nome do .jar, sem o ".disabled"
  ativo: boolean
  projetoId: string | null // null: não identificado no Modrinth ("Instalado manualmente")
  titulo: string
  versao: string | null
  icone: string | null
  pendente: AcaoPendente | null // mudança que espera o servidor desligar
  fonte: FonteInstalado
  tamanho: number | null // bytes
  data: string | null // ISO, quando o arquivo chegou na pasta
  dependencias: string[] // projetos do Modrinth que esta versão exige
  // Fase 25, para os problemas e as versões (vazios sem internet ou fora do Modrinth):
  versaoId: string | null
  jogos: string[] // versões do Minecraft desta versão do mod (Modrinth)
  incompativeis: string[] // projetos do Modrinth que não funcionam junto
  soDoJogador: boolean
  categorias: string[]
}

export interface ListaMods {
  itens: ModInstalado[]
  pendentes: number
  semInternet: boolean // não deu para identificar no Modrinth agora
}

export interface ItemPlano {
  titulo: string
  versao: string
  arquivo: string
  tamanho: number // bytes
  dependencia: boolean
}

// Mostrado antes de confirmar a instalação.
export interface PlanoMods {
  token: string
  itens: ItemPlano[]
  avisos: string[] // ex.: dependência só do jogador, que fica de fora
  problemas: string[] // impedem a instalação
  manuais: ArquivoManual[] // o autor não deixa outros apps baixarem: "Baixe pelo site"
}

export interface ArquivoManual {
  titulo: string
  url: string // página do arquivo no site da fonte
  // Fase D: o que o assistente de downloads usa para reconhecer o arquivo (só o CurseForge dá).
  arquivo?: string
  tamanho?: number
  sha1?: string
  md5?: string
  icone?: string | null
  projetoId?: string
  versaoId?: string
  versao?: string
  fonte?: 'curseforge' | 'modrinth' // sem valor: CurseForge; Modrinth = mod que faltou ao ligar o servidor
}

// Passo 37: o que o app guarda e manda de um arquivo manual do CurseForge: só os ids. Nome,
// tamanho, hash e página o app busca na API na hora em que precisa e mantém só na memória.
export interface ManualPorId {
  projetoId: string // pode vir vazio (manifesto antigo); a API devolve junto com o arquivo
  versaoId: string // id do arquivo no CurseForge
  // Só na memória, quando o manifesto é do formato antigo (1): serve para reconhecer o arquivo
  // sem a API e nunca é gravado.
  extras?: ArquivoManual
}

// Fase D: um arquivo que o usuário precisa baixar pela página oficial.
export type EstadoDownloadManual = 'aguardando' | 'conferindo' | 'pronto' | 'diferente'

export interface DownloadManual {
  id: string
  alvo: string // id do servidor ou "jogo:<id da instalação>"
  nomeAlvo: string
  titulo: string
  arquivo: string
  tamanho: number
  url: string
  icone: string | null
  semDetalhes?: boolean // Passo 37: a API não respondeu ainda; só os ids estão salvos
  estado: EstadoDownloadManual
  motivo?: string // em "diferente"
}

export interface AtualizacaoMod {
  arquivo: string
  titulo: string
  icone: string | null
  versaoAtual: string
  versaoNova: string
  fonte: Fonte // cada item é conferido na sua fonte (Fase 24)
  manual: string | null // o autor não deixa outros apps baixarem: página para baixar pelo site
}

// Passo 67 (A): "Atualizar tudo". `itens` já vem na ordem em que atualiza.
export interface LoteAtualizacao {
  // projetoId e precisa: a tela avisa quem fica de fora ao desmarcar uma dependência (Passo 72).
  itens: (AtualizacaoMod & { projetoId: string; precisa: string[] })[]
  fora: (AtualizacaoMod & { motivo: 'travado' | 'modpack' | 'manual' })[]
}

export interface ResultadoLote {
  // `arquivo` é o arquivo novo, que o Desfazer usa para voltar à versão guardada.
  atualizados: { arquivo: string; titulo: string; de: string; para: string }[]
  falhas: { titulo: string; motivo: string }[]
  // Passo 72 (A2): a troca ficou na fila (o .jar antigo estava travado ou o servidor ligou).
  // `arquivo` é o novo, que espera; `antigo` fica na pasta até a troca entrar.
  pendentes: { arquivo: string; antigo: string; titulo: string; de: string; para: string }[]
  quandoEntram?: string
}

// ---------- Explorar (Fase 23) ----------

export const TIPOS_CONTEUDO = [
  'mod',
  'plugin',
  'modpack',
  'resourcepack',
  'shader',
  'datapack'
] as const
export type TipoConteudo = (typeof TIPOS_CONTEUDO)[number]

export const NOMES_CONTEUDO: Record<TipoConteudo, string> = {
  mod: t('s.tipos.mods'),
  plugin: t('s.tipos.plugins'),
  modpack: t('s.tipos.modpacks'),
  resourcepack: t('s.tipos.resourcePacks'),
  shader: t('s.tipos.shaders'),
  datapack: t('s.tipos.datapacks')
}

// Loaders que o filtro oferece em cada tipo (nomes do Modrinth). Vazio: o tipo não tem loader.
export const LOADERS_CONTEUDO: Record<TipoConteudo, string[]> = {
  mod: ['fabric', 'forge', 'neoforge', 'quilt'],
  plugin: ['paper', 'spigot', 'bukkit', 'purpur', 'folia'],
  modpack: ['fabric', 'forge', 'neoforge', 'quilt'],
  resourcepack: [],
  shader: ['iris', 'optifine', 'canvas', 'vanilla'],
  datapack: []
}

// Onde o projeto roda, pelo campo "environment" do Modrinth.
export type Ambiente = 'servidor' | 'jogador' | 'ambos'
export type OrdemExplorar = 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated'

// Tipos que cada fonte oferece (Fase 24). O Hangar só tem plugins para Paper.
export const TIPOS_POR_FONTE: Record<Fonte, TipoConteudo[]> = {
  modrinth: [...TIPOS_CONTEUDO],
  curseforge: ['mod', 'plugin', 'modpack', 'datapack'],
  hangar: ['plugin']
}

export interface FiltrosExplorar {
  fonte: Fonte
  tipo: TipoConteudo
  termo: string
  versao: string | null // null: todas
  loader: string | null // "servidor": os do servidor ativo; null: todos
  categorias: string[]
  ambiente: Ambiente | null
  codigoAberto: boolean
  esconderInstalados: boolean
  ordem: string // cada fonte tem as suas (OrdemExplorar no Modrinth)
  pagina: number // Fase V9: começa em 1
  tamanho: number // itens por página (paginaRegras.ts)
}

export interface CategoriaExplorar {
  nome: string // valor do filtro: nome no Modrinth e no Hangar, id no CurseForge
  rotulo?: string // nome para mostrar, quando a fonte manda (CurseForge)
  grupo: string // "categories", "features", "resolutions"...
}

export interface OpcoesExplorar {
  versoes: string[] // versões do Minecraft (só as finais), da mais nova para a mais velha
  categorias: CategoriaExplorar[]
}

export interface ProjetoExplorar {
  fonte: Fonte
  id: string
  titulo: string
  autor: string
  descricao: string
  downloads: number
  seguidores: number
  icone: string | null
  categorias: string[]
  ambiente: Ambiente | null
  instalado: boolean // no servidor, no mundo ou no Pacote pros amigos
}

export interface ResultadoExplorar {
  itens: ProjetoExplorar[]
  total: number
}

// Para onde vai o projeto (requisito da Fase 23: shaders e itens do jogador nunca no servidor).
export type DestinoProjeto =
  | 'servidor' // pasta mods/plugins
  | 'datapack' // pasta datapacks do mundo ativo
  | 'resourcepack' // server.properties (e, se quiser, Pacote pros amigos)
  | 'amigos' // Pacote pros amigos
  | 'modpack' // servidor novo
  | 'incompativel'

export type EstadoInstalacao = 'instalar' | 'instalado' | 'atualizar'

export interface VersaoProjeto {
  id: string
  nome: string
  numero: string
  tipo: string // release, beta, alpha
  data: string
  jogos: string[]
  loaders: string[]
  changelog: string | null
}

export interface DependenciaProjeto {
  id: string
  titulo: string
  icone: string | null
  obrigatoria: boolean
}

export interface DetalhesProjeto {
  fonte: Fonte
  id: string
  slug: string
  tipo: TipoConteudo
  titulo: string
  descricao: string
  corpo: string // markdown do Modrinth (a tela sanitiza antes de mostrar)
  icone: string | null
  galeria: { url: string; titulo: string | null; descricao: string | null }[]
  licenca: { id: string; nome: string; url: string | null }
  links: { rotulo: string; url: string }[]
  downloads: number
  seguidores: number
  ambiente: Ambiente | null
  versoes: VersaoProjeto[] // compatíveis com o servidor ativo, a mais nova primeiro
  dependencias: DependenciaProjeto[] // da versão que vai ser instalada
  destino: DestinoProjeto
  frase: string // para onde vai, numa frase
  estado: EstadoInstalacao // no destino principal
  noPacote: boolean // já está no Pacote pros amigos
  obrigatorio: boolean // resource pack do servidor: obrigatório para entrar
  arquivo: string | null // mod/plugin já instalado (o "Atualizar" troca este arquivo)
  baixarPeloSite: string | null // o autor não deixa outros apps baixarem: link da página
  compat?: Compat // PlaySquare: vai funcionar no jogo do jogador?
}

// ---------- Compatibilidade no jogo do jogador (Fase P3) ----------

// Cada tipo de aviso tem "Não mostrar de novo" (reativável em Ajustes do jogo), menos os que
// impedem a instalação (loader e versão).
export const AVISOS = [
  'soServidor',
  'precisaServidor',
  'proibido',
  'shader',
  'loader',
  'versao'
] as const
export type TipoAviso = (typeof AVISOS)[number]

export const NOMES_AVISOS: Record<TipoAviso, string> = {
  soServidor: t('s.tipos.modQueRodaSoNo'),
  precisaServidor: t('s.tipos.modQuePrecisaEstarTambem'),
  proibido: t('s.tipos.modProibidoPeloServidor'),
  shader: t('s.tipos.shadersPrecisamDoIrisOu'),
  loader: t('s.tipos.loaderDaInstalacaoNaoServe'),
  versao: t('s.tipos.semVersaoParaEstaInstalacao')
}

export interface Compat {
  vai: boolean // vai funcionar?
  frase: string // "Vai funcionar: ..." ou "Não vai funcionar: ..."
  aviso: TipoAviso | null // null: tudo certo (sem aviso)
  bloqueia: boolean // impede instalar
}

export interface AjustesJogo {
  avisosOcultos: TipoAviso[]
  // Fase P5:
  memoriaPadrao: number | null // GB das instalações novas; null: a sugestão do app
  resolucao: { largura: number; altura: number } | null // janela do jogo; null: a do launcher
  pastaInstalacoes: string | null // onde ficam as instalações novas; null: Documentos/HubSquare/jogo
  pastasDownloads: string[] // Fase D: onde mais procurar downloads manuais (além de Downloads)
  nick?: string // Fase M4: o nick do Minecraft do jogador, lembrado para os próximos convites
  sempreLauncherOficial: boolean // passo 51: o JOGAR sempre pelo launcher oficial (padrão: não)
}

// Uma captura de tela (F2) de uma instalação (Fase P5).
export interface Captura {
  instalacaoId: string
  instalacao: string
  nome: string
  data: string
  miniatura: string
}

// ---------- Instalados (Fase 23.2) ----------

export const CATEGORIAS_INSTALADO = [
  'extras', // pasta mods ou plugins
  'datapack',
  'resourcepack', // do servidor (server.properties)
  'amigos', // Pacote pros amigos
  'modpack', // de onde o servidor veio
  'outros' // arquivos que o app não reconhece
] as const
export type CategoriaInstalado = (typeof CATEGORIAS_INSTALADO)[number]

export type FonteInstalado = 'modrinth' | 'curseforge' | 'hangar' | 'manual'

export interface ItemInstalado {
  chave: string // identifica o item ao remover (ex.: "extras:fabric-api.jar")
  categoria: CategoriaInstalado
  tipo: TipoConteudo // para abrir os detalhes
  titulo: string
  versao: string | null
  icone: string | null
  fonte: FonteInstalado
  projetoId: string | null // do Modrinth, quando conhecido
  caminho: string | null // relativo à pasta do servidor
  tamanho: number | null // bytes
  data: string | null // ISO, quando foi instalado
  ativo: boolean
  atualizacao: boolean
  mundo: string | null // datapacks
  mundoAtivo: boolean
  obrigatorio: boolean // resource pack do servidor
  removerAoDesligar: boolean
  pendente: AcaoPendente | null // mods/plugins: mudança que espera o servidor desligar
  dependencias: string[] // projetos do Modrinth que este item exige
  removivel: boolean
  // Fase 25 (mods e plugins):
  idMod: string // "fonte:projeto" ou "arquivo:nome": etiqueta, perfil e versões seguem o mod
  problemas: ProblemaMod[]
  cor: CorEtiqueta | null
  nota: string
  travado: boolean // não sugerir atualização
  anterior: string | null // versão anterior guardada (para voltar)
  categorias: string[] // do projeto na fonte (Modrinth, CurseForge ou Hangar)
  // PlaySquare (Fase P3):
  doServidor?: boolean // veio do servidor (sincronização); o resto é "meu"
  doModpack?: boolean // Passo 55: o modpack pôs este arquivo (hubsquare-modpack.json)
  compat?: Compat
}

// ---------- Mods personalizáveis (Fase 25) ----------

export const CORES_ETIQUETA = [
  'vermelho',
  'laranja',
  'amarelo',
  'verde',
  'azul',
  'roxo',
  'cinza'
] as const
export type CorEtiqueta = (typeof CORES_ETIQUETA)[number]

export type CorrecaoMod =
  | { tipo: 'instalar'; rotulo: string; id: string; projeto: boolean } // id do mod (.jar) ou do projeto
  | { tipo: 'desativar' | 'remover' | 'versao'; rotulo: string; chave: string }

export interface ProblemaMod {
  tipo: 'dependencia' | 'versao' | 'loader' | 'duplicado' | 'jogador' | 'incompativel'
  texto: string
  correcao: CorrecaoMod | null
}

export type TipoCampo = 'bool' | 'numero' | 'texto' | 'lista' | 'leitura'

export interface CampoConfig {
  id: string // posição do valor no texto lido
  chave: string // caminho completo, ex.: "client.renderDistance"
  nome: string
  secao: string | null
  tipo: TipoCampo
  valor: boolean | string | string[]
  descricao: string | null // os comentários do próprio arquivo
}

export interface ConfigLida {
  caminho: string // relativo à pasta do servidor
  campos: CampoConfig[]
  hash: string // o salvar confere que o arquivo não mudou no meio
}

export interface VersaoDoMod {
  id: string
  nome: string
  data: string
  tipo: string // release, beta, alpha
  atual: boolean
}

export interface VersoesDoMod {
  idMod: string
  versoes: VersaoDoMod[] // compatíveis com o servidor, a mais nova primeiro
  travado: boolean
  anterior: string | null
}

export interface PerfilMods {
  nome: string
  ativos: number
  criado: string
}

export interface TravamentoMods {
  nome: string // arquivo do relatório
  data: string
  causa: string | null
  suspeitos: { chave: string; titulo: string; motivo: string }[]
}

export interface ResultadoImportacao {
  plano: PlanoMods | null // o que falta instalar
  notas: number // etiquetas e notas aplicadas
  faltam: string[] // mods sem fonte (instalados à mão no outro servidor)
}

export interface ListaInstalados {
  itens: ItemInstalado[]
  semInternet: boolean
}

export interface ItemRemovido {
  id: string
  titulo: string
  categoria: CategoriaInstalado
  quando: string // ISO; some 7 dias depois
}

export interface ResultadoRemocao {
  lote: string // para o "Desfazer"
  removidos: number
  agendados: number // saem quando o servidor desligar
}

// ---------- Modpacks e Pacote pros amigos (Fase 17) ----------

export interface ModpackBusca {
  id: string
  titulo: string
  autor: string
  descricao: string
  downloads: number
  icone: string | null
  versaoJogo: string | null // a mais nova que o pack aceita
  loaders: TipoId[]
}

export interface ResultadoBuscaModpacks {
  itens: ModpackBusca[]
  total: number
}

// Mostrada antes de criar o servidor.
export interface AnaliseModpack {
  token: string
  nome: string
  versaoPack: string
  resumo: string | null
  icone: string | null
  versaoJogo: string
  tipo: TipoId
  versaoLoader: string
  mods: number
  manuais: ArquivoManual[] // CurseForge: arquivos que o autor não deixa outros apps baixarem
  arquivos: number // baixados no servidor
  tamanho: number // bytes a baixar
  ram: { gb: number; explicacao: string }
  nomeSugerido: string
}

export interface PedidoModpack {
  token: string
  nome: string
  aceitouEula: boolean
  mundo?: MundoParaServidor // Passo 77: o mundo copiado entra como ativo
}

export interface AtualizacaoModpack {
  nome: string
  versaoAtual: string
  versaoNova: string
}

export interface ConflitoModpack {
  caminho: string
  motivo: string
}

export interface PlanoAtualizacaoModpack {
  token: string
  versaoNova: string
  escrever: number
  apagar: number
  conflitos: ConflitoModpack[]
  trocaLoader: string | null // nova versão do loader, se mudar
}

// "meu": mantém o arquivo do usuário; "pack": usa (ou apaga, se o pack tirou) o do pack.
export type EscolhaConflito = 'meu' | 'pack'

export interface PacoteAmigos {
  arquivo: string
  mods: number
  semModrinth: string[] // incluídos no pacote (licença aberta)
  manuais: string[] // o amigo precisa baixar sozinho
  extras: number // shaders, resource packs e mods só do jogador vindos do Explorar
}

// ---------- Desempenho (Fase 18) ----------

export interface AmostraDesempenho {
  t: number // ms (Date.now)
  cpu: number // %
  ram: number // bytes
  ramMax: number // bytes
  jogadores: number
  tps: number | null
}

export interface VisaoDesempenho {
  amostras: AmostraDesempenho[] // últimos 10 minutos, uma a cada 10 s
  tps: number | null
  tpsDisponivel: boolean // o software informa o TPS
  dicas: string[]
  javaOtimizado: boolean
  flags: string[] // as que entram com o interruptor ligado
}

// "embutido": já vem com o software (spark no Paper 1.21+).
export type EstadoFerramenta =
  'indisponivel' | 'ausente' | 'pendente' | 'instalado' | 'desativado' | 'embutido'

export interface Ferramenta {
  projetoId: string | null
  nome: string
  estado: EstadoFerramenta
  motivo: string | null // por que está indisponível
}

export interface TarefaChunky {
  estado: 'parado' | 'iniciando' | 'rodando' | 'pausado' | 'concluido' | 'pergunta'
  porcentagem: number
  chunks: number
  eta: string | null
  velocidade: number | null // chunks por segundo
  pergunta: { motivo: 'tarefa-antiga' | 'pouco-espaco'; texto: string } | null
}

export interface EstadoPregeracao {
  ferramenta: Ferramenta
  tarefa: TarefaChunky
}

export interface ResultadoDiagnostico {
  link: string
  culpados: { nome: string; porcentagem: number }[]
  resumo: string
}

export interface EstadoDiagnostico {
  ferramenta: Ferramenta
  rodandoDesde: number | null // ms; o perfil leva 60 s
}

export interface EstadoMapa {
  ferramenta: Ferramenta
  precisaAceitar: boolean // BlueMap: accept-download ainda está false
  configCriada: boolean // o plugin já ligou uma vez e criou a configuração
  porta: number | null
  rede: string | null // http://192.168.x.x:8100
  radmin: string | null
  render: { porcentagem: number | null; ocioso: boolean } | null
}

// ---------- Automação (Fase 19) ----------

export interface Automacao {
  vazio: { ligado: boolean; minutos: number } // 5 a 120
  reinicio: { ligado: boolean; dias: number[]; hora: string } // dias: 0 = domingo; hora "HH:MM"
  backup: { ligado: boolean; horas: number } // Passo 67: o "manter" saiu (a rotação dos backups é fixa)
  religar: { ligado: boolean } // Passo 64: religar sozinho se o servidor cair (padrão: ligado)
  // Passo 67 (B1): ligar e desligar por horário (regra em src/shared/horarioRegras.ts)
  horario: { ligado: boolean; dias: number[]; liga: string; desliga: string }
}

export interface EstadoAutomacao {
  config: Automacao
  vazioDesligaEm: number | null // ms (Date.now) em que desliga, se ninguém entrar
  proximoReinicio: number | null
  proximoBackup: number | null
  backupRodando: boolean
  // Passo 67: o próximo passo do horário (ligar ou desligar), para a tela.
  proximoHorario: { acao: 'liga' | 'desliga'; quando: number } | null
}

// Uma linha do registro de ações do app (Registro de eventos › Ações do app).
export interface AcaoApp {
  data: string // ISO
  texto: string
}

// ---------- Painel pelo celular (Fase 20) ----------

export interface EstadoCelular {
  ativo: boolean
  porta: number
  temPin: boolean
  enderecos: { rotulo: string; url: string | null; escutando: boolean }[]
  erro: string | null // ex.: porta em uso
  aparelhos: { id: string; aparelho: string; criada: number; usada: number }[]
}

// ---------- Avisos de atualização (Fase 21) ----------

export interface AtualizacoesDisponiveis {
  servidorId: string
  build: { atual: string | null; nova: string } | null // mesma versão do Minecraft
  minecraft: string | null // versão nova do Minecraft que o loader já aceita
  mods: number // mods/plugins do Modrinth com versão nova
  modpack: AtualizacaoModpack | null
  verificadoEm: number
}

export interface AjustesApp {
  verificarAtualizacoes: boolean
}

// Versão nova do HubSquare publicada no GitHub (Fase M2).
export interface ReleaseApp {
  versao: string // sem o "v" ("1.2.0")
  url: string // página do release no GitHub
  notas: string // markdown escrito no release
}
// Fase L1: o aviso na tela. pronta = já baixada; esperando = por que ainda não instalou.
export type MotivoEspera = 'servidor' | 'backup' | 'modpack' | 'jogar'
export interface AvisoVersao extends ReleaseApp {
  pronta: boolean
  esperando: MotivoEspera | null
}

// ---------- Central de comandos (Fase 26) ----------

export interface EstadoDadosComandos {
  pronto: boolean // os comandos desta versão já foram lidos do servidor oficial
  tamanho: number // bytes a baixar (o server.jar oficial), quando ainda não
}

export interface ItemCentral {
  id: string // ex.: minecraft:diamond ou create:wrench
  nome: string // em português quando a versão (ou o mod) tem tradução
  mod: boolean
}

export interface DadosCentral {
  capacidades: import('./comandos').Capacidades
  arvore: import('./comandos').NoComando
  itens: ItemCentral[]
  efeitos: ItemCentral[]
  iconesBaixados: boolean // ícones de itens da Fase 13
}

export interface RespostaComando {
  comando: string
  ok: boolean | null // null: o servidor não respondeu nada que o app reconheça
  texto: string // em português quando a versão tem a tradução
}

export const ICONES_ATALHO = [
  'mundo',
  'jogadores',
  'coracao',
  'comida',
  'console',
  'automacao',
  'desempenho',
  'mods'
] as const
export type IconeAtalho = (typeof ICONES_ATALHO)[number]

export interface Atalho {
  id: string
  nome: string
  icone: IconeAtalho
  cor: CorEtiqueta
  comandos: string[] // pode ter {jogador}
  intervalo: number // segundos entre um comando e outro
  estrela: boolean // aparece no Painel
}

export interface HistoricoConsole {
  historico: string[] // o mais recente por último
  favoritos: string[]
}

// ---------- PlaySquare: instalações (Fase P1) ----------

export const LOADERS_CLIENTE = ['vanilla', 'fabric', 'forge', 'neoforge'] as const
export type LoaderCliente = (typeof LOADERS_CLIENTE)[number]

// De onde a instalação veio. As de servidor são criadas e mantidas pelo app.
export type OrigemInstalacao =
  | { tipo: 'servidor'; servidorId: string }
  | { tipo: 'modpack'; projetoId: string; versaoId: string; nomePack: string }
  | { tipo: 'zero' }
  // Convite de um amigo (Fase P2): o servidor dele manda o que instalar.
  | { tipo: 'convite'; conviteId: string; enderecos: string[]; token: string; servidor: string }

export interface Instalacao {
  id: string
  nome: string
  versao: string // Minecraft
  loader: LoaderCliente
  versaoLoader: string | null // null: a mais nova estável na hora de jogar
  ram: number // GB
  pasta: string // Documentos/HubSquare/jogo/<instalação>
  origem: OrigemInstalacao
  criada: string // ISO
  ultimoUso: string | null // ISO
  imagem: string | null // data URL (ícone do servidor, capa do modpack ou imagem escolhida)
  convite?: EstadoConviteInstalacao // só nas instalações de convite
  fundo: EscolhaFundo | null // Fase V4: fundo da instalação; null = igual ao app
  instalada: boolean // a pasta já foi montada pelo INSTALAR (Correção P1)
  atualizar: boolean // instalada, mas o servidor ou a instalação mudou desde então
  mods: number // Passo 55: .jar ativos em mods/ (contado na hora, não é salvo)
  // Passo 65: o JOGAR abre já conectado no servidor da linha "Servidor" (convite: ligado por padrão)
  entrarDireto: boolean
}

// Passo 61: o que o Início sabe das atualizações das instalações. falhou: alguma não deu para
// conferir (sem internet, por exemplo).
export interface AtualizacoesDeInstalacoes {
  itens: { id: string; nome: string; mods: number }[]
  falhou: boolean
}

export interface PedidoInstalacao {
  nome: string
  versao: string
  loader: LoaderCliente
  ram: number
}

// O que a tela pode mudar numa instalação (as de servidor seguem o servidor em versão e loader).
export interface EdicaoInstalacao {
  nome: string
  ram: number
  versao?: string
  loader?: LoaderCliente
}

// Resultado de "Jogar": o launcher oficial faz o login e abre o jogo; o app só prepara.
export type ResultadoJogar =
  | { situacao: 'semLauncher' }
  | { situacao: 'launcherAberto' }
  | { situacao: 'pronto'; frase: string; avisos: string[]; motivo?: string }
  // Passo 51: o JOGAR direto falhou antes de o jogo abrir (o erro já vem sem o token).
  | { situacao: 'diretoFalhou'; erro: ErroTela }
  // Convite com versão nova: só joga depois de atualizar (a tela mostra o que entra e o que sai).
  | { situacao: 'desatualizada'; convite: EstadoConviteInstalacao }
  // Mods do jogador que o servidor não aceita.
  | { situacao: 'proibidos'; arquivos: string[] }
  // Primeira vez: copiar teclas, vídeo e som da pasta .minecraft normal? (Fase P3)
  | { situacao: 'copiarOpcoes' }

// ---------- Convites (Fase P2) ----------

// Um arquivo que o jogador precisa: só a referência (link oficial + hash), nunca o arquivo.
export interface ArquivoManifesto {
  path: string // ex.: "mods/sodium.jar", "resourcepacks/x.zip"
  sha1: string
  sha512: string
  tamanho: number
  downloads: string[]
  obrigatorio: boolean // false: recomendado (o amigo pode recusar)
}

// O que o servidor publica para os amigos. "versao" sobe a cada mudança do conteúdo.
export interface Manifesto {
  formato: 2 // o 1 (manuais completos) ainda é lido; só o 2 é escrito
  conviteId: string // o mesmo enquanto o dono não apagar o convite (revogar troca só o token)
  versao: number
  servidor: string // nome
  minecraft: string
  loader: LoaderCliente
  versaoLoader: string | null
  arquivos: ArquivoManifesto[]
  proibidos: string[] // trechos do nome do .jar que o servidor não aceita (ex.: "xray")
  semLink: string[] // mods que o app não pode mandar (sem fonte oficial): o amigo baixa à mão
  manuais?: ManualPorId[] // Fase D: do CurseForge sem permissão; o amigo baixa pela página oficial (só os ids)
  enderecos: string[] // para entrar no jogo, em ordem de preferência
  packs?: string[] // resource packs do servidor, na ordem (o primeiro fica por cima) (Fase P3)
  mensagem?: string // recado do dono para os amigos (Fase P4); não sobe a versão
  servidorId?: string // Fase M7: id fixo do servidor (o mesmo com outro dono); não sobe a versão
  geradoEm: string
}

// Tela do dono (ServSquare › Conexão › Convites).
export interface ConviteServidor {
  ativo: boolean
  codigo: string | null
  link: string | null
  versao: number
  proibidos: string[]
  enderecosManifesto: string[] // onde o manifesto responde agora
  enderecoPlayitManifesto: string | null // túnel do playit criado pelo dono (opcional)
  porta: number
  erroEscuta: string | null
  aprovarAutomatico: boolean // Fase M4: quem usar este convite entra na whitelist sem pedir
}

// Situação do convite numa instalação do amigo.
export interface EstadoConviteInstalacao {
  versaoAplicada: number // 0: ainda não instalou nada
  versaoDisponivel: number
  online: boolean | null // null: ainda não verificou
  entra: string[] // nomes dos arquivos que entram na próxima atualização
  sai: string[]
  semLink: string[]
  opcionais: { path: string; recusado: boolean }[]
}

// ---------- Tela Jogar (Fase P4) ----------

// O que o jogo da instalação está fazendo (o launcher oficial abre o jogo; o app só observa).
export type EstadoJogo =
  | { fase: 'abrindo'; desde: string } // launcher aberto, esperando o jogador clicar em JOGAR lá
  | { fase: 'jogando'; desde: string }
  // video: o relatório de travamento fala de vídeo (Passo 72, B5: oferece Tentar com OpenGL).
  | { fase: 'fechou'; duracaoMs: number; travou: boolean; quando: string; video?: boolean }

// Passo 72: o grupo PC fraco da aba Configurações da instalação.
export interface EstadoPcFraco {
  tabela: boolean // a versão tem a tabela completa (senão só as duas distâncias)
  mudancas: { chave: string; antes: string | null; depois: string }[] // null: a linha não existe
  aplicado: boolean // há o que voltar
  jogoAberto: boolean
  perguntarOpcoes: boolean // falta responder se copia o options.txt da .minecraft
  modpack: boolean
  sodium:
    | { situacao: 'instalar'; itens: { titulo: string; versao: string }[] }
    | { situacao: 'jaTem'; titulo: string }
    | { situacao: 'naoDa'; motivo: string }
  openGL: { disponivel: boolean; ligado: boolean }
}

export interface ResultadoPcFraco {
  opcoes: number // quantas opções mudaram
  sodium: 'instalado' | 'pulado' | 'falhou'
  erroSodium?: string
}

// Passo 73: um Java baixado pelo app. novaVersao só vem quando há uma mais nova.
export interface EstadoJava {
  familia: number
  versao: string | null
  novaVersao: string | null
  situacao: 'parado' | 'baixando' | 'esperando'
}

export interface StatusServidorJogo {
  dono: boolean // o servidor é deste PC (instalação do ServSquare)
  nome: string
  online: boolean | null // null: não deu para saber
  ligando: boolean
  jogadores: { nome: string; uuid: string | null }[]
  contagem: { online: number; max: number } | null
  endereco: string | null
  mensagem: string | null // recado do dono (ServSquare › Servidores)
  podeLigar: boolean // dono, desligado e nenhum outro servidor ligado
  faltando?: { quando: string; mods: ModFaltando[] } | null // dono: mods que faltaram ao ligar
  // Amigo (Fase M4): o pedido para entrar na whitelist. "naoEnviado": o dono estava desligado.
  pedido?: { nick: string; situacao: SituacaoPedido | 'naoEnviado' } | null
}

// Mod que faltou quando o servidor não ligou (tela Jogar). Achado no Modrinth: tem título e arquivo,
// e espera no assistente de downloads (alvo = id do servidor, mesmo arquivo).
export interface ModFaltando {
  id: string
  pedidoPor: string
  exige: string | null
  titulo: string | null
  arquivo: string | null
}

export interface MemoriaJogo {
  atual: number
  sugerida: number
  min: number
  max: number
  servidor: number | null // GB do servidor, quando ele roda neste PC
  disponivel: number // o que sobra para o jogo
  cabe: boolean
  mods: number
}

// Modo do app (Fase M6): o que a tela precisa saber ao abrir.
export interface EstadoModo {
  modo: import('./modoRegras').ModoApp | null // null: primeira abertura (boas-vindas)
  sugerirAmigo: boolean // aberto por um convite, sem servidores
  convite: string | null // o convite que abriu o app (já colado no "Entrar com convite")
}

// ---------- Passar o servidor (Fase M7) ----------

// O que vai e o que fica, mostrado antes de gerar o .hubserver.
export interface PreviaPassar {
  tamanho: number // bytes, antes de compactar
  vai: string[]
  fica: string[]
  mods: number // com link oficial
  manuais: number // o novo dono baixa pela página oficial
  semLink: string[] // .jar sem link: o novo dono põe à mão
}

export interface AnaliseHubserver {
  token: string
  arquivo: string
  nome: string
  tipo: TipoId
  versao: string
  mods: number
  manuais: number
  semLink: string[]
  // O mesmo servidor já está neste PC (mesmo id fixo).
  mesmo: { id: string; nome: string; motivoSemAtualizar: string | null } | null
}

export interface PedidoReceber {
  token: string
  modo: 'novo' | 'copia' | 'atualizar'
  nome?: string // novo e cópia
  aceitouEula?: boolean // novo e cópia
}

// ---------- Relatório de erro (Fase M8) ----------

export interface OpcoesRelatorio {
  servidores: { id: string; nome: string }[]
  instalacoes: { id: string; nome: string }[]
  servidorPadrao: string | null
  instalacaoPadrao: string | null
  itens: { id: string; nome: string; descricao: string }[]
}

export interface PedidoRelatorio {
  servidorId: string | null
  instalacaoId: string | null
  tirar: string[] // itens que o usuário desmarcou
}

// Relatar problema (Fase R1).
export type TipoRelato = 'bug' | 'problema' | 'sugestao' | 'outro'
export interface PedidoRelato {
  tipo: TipoRelato
  descricao: string
  incluirRelatorio: boolean
  via: 'email' | 'github'
}
// Doações (Engrenagem › Sobre › Apoiar o projeto): o que a tela precisa para mostrar o Pix e o Sponsors.
export interface DadosApoio {
  pix: string // copia e cola
  titular: string
  cidade: string
  chave: string
  sponsorsAtivo: boolean
}

export interface RelatoEnviado {
  url: string // o mailto: ou a issue nova, já preenchidos
  abriu: boolean // false: o Windows não tem programa de e-mail para o mailto:
  email: string
  arquivo: string | null // nome do .zip do relatório
  caminho: string | null // onde ele está
}

export interface RelatorioGerado {
  arquivo: string // nome do .zip na Área de Trabalho
  itens: string[] // arquivos dentro dele
}

// ---------- Avisos no Discord (Passo 67) ----------

// O que a tela vê. O link do webhook nunca volta para a tela: só se existe um guardado.
export interface EstadoDiscord {
  ligado: boolean
  temLink: boolean
  eventos: { ligou: boolean; desligou: boolean; caiu: boolean; religou: boolean }
  incluirEndereco: boolean
  falha: string | null // o último envio que não deu certo
  podeCifrar: boolean // sem cifra do Windows, o link vale só até fechar o app
}

// O que a tela manda ao salvar. link null: mantém o guardado; '' apaga.
export interface SalvarDiscord {
  ligado: boolean
  link: string | null
  eventos: EstadoDiscord['eventos']
  incluirEndereco: boolean
}

// Passo 75: área Visual › Skins. A biblioteca com a imagem de cada skin (data URL), a skin em uso
// na conta conectada e a conta (sem token: ele nunca sai do processo principal).
export interface VisualTela {
  skins: (import('./skinsRegras').Skin & { imagem: string })[]
  emUso: string | null
  conta: { nome: string; uuid: string } | null
  // Passo 75b: a skin que a conta usa quando não é uma da biblioteca (imagem só na memória).
  // padrao: a conta não tem skin própria (o app não leva Steve nem Alex). null: sem conta, ou
  // não deu para saber (perfil antigo sem releitura, imagem que não baixou).
  daConta: { imagem: string | null; modelo: 'normal' | 'fino'; padrao: boolean } | null
}
export interface CapaTela {
  id: string
  nome: string
  ativa: boolean
  imagem: string | null // data URL, só na memória; null quando não deu para baixar
}
// Chamada à Mojang: deu certo, ou a Mojang pediu para esperar (segundos, quando disse).
export type ResultadoMojang<T> = { ok: true; valor: T } | { ok: false; limite: number | null }
