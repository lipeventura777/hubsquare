import { app, clipboard, shell, BrowserWindow, ipcMain } from 'electron'
import { atualizarTudo, desfazerAtualizarTudo, planejarAtualizarTudo } from './atualizarTudo'
import iconeJanela from '../../resources/hubsquare.ico?asset'
import { join } from 'path'
import { mkdirSync } from 'fs'
import type { InfoServidor, Resultado } from '../shared/tipos'
import type { TemaApp } from '../shared/temaRegras'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import {
  aplicarTema,
  aplicarZoom,
  corDaJanelaAtual,
  lerAparencia,
  lerFundo,
  listarScreenshots,
  salvarAparencia,
  usarScreenshotComoFundo,
  lembrarUsoAnterior
} from './aparencia'
import {
  escolherImagem,
  guardarImagemArrastada,
  listarImagens,
  pegarAvisosDeFundo,
  registrarEsquemaFundo,
  servirFundos
} from './fundos'
import { lerConfiguracoes, limitesRam, salvarConfiguracoes } from './config'
import {
  escolherModo,
  estadoConexao,
  lerIpPublico,
  liberarFirewall,
  salvarEnderecoPlayit,
  testarConexao,
  tentarUpnp,
  vincularPlayit
} from './conexao'
import { ErroApp, detalhar, paraTela, tentar } from './erros'
import { appendFile, mkdir } from 'fs/promises'
import {
  acaoJogador,
  cabecaJogador,
  detalhesJogador,
  estatisticasJogador,
  excluirDadosJogador,
  inventarioJogador,
  lerJogadores,
  listarTodos
} from './jogadores'
import { baixarIcones, estadoIcones } from './itensDoJogo'
import {
  apagarArquivo,
  baixarArquivo,
  criarPasta,
  enviarArquivos,
  lerArquivoTexto,
  listarArquivos,
  renomearArquivo,
  salvarArquivoTexto
} from './arquivos'
import { baixarLog, lerLog, lerTravamento, listarLogs, listarTravamentos } from './logs'
import {
  alternarMod,
  aplicarPendentes,
  atualizarMods,
  instalarPlano,
  listarAtualizacoes,
  listarInstalados,
  apagarPerfil,
  aplicarPerfil,
  listarPerfis,
  planejarInstalacao,
  planejarPorModId,
  salvarPerfil,
  trocarParaCompativel,
  trocarVersao,
  versoesDoMod,
  voltarVersao
} from './mods'
import {
  adicionarAosAmigos,
  buscarExplorar,
  detalhesProjeto,
  instalarDatapack,
  opcoesExplorar,
  pararResourcePack,
  removerDatapack,
  removerDosAmigos,
  usarResourcePack
} from './explorar'
import { proxyAtivo } from './proxyCurseForge'
import {
  adicionarAoHistorico,
  apagarAtalho,
  dadosCentral,
  executarAcao,
  executarAtalho,
  iconesDosItens,
  lerGamerules,
  lerHistoricoConsole,
  listarAtalhos,
  mudarFavorito,
  salvarAtalho
} from './central'
import { estadoDadosComandos, prepararDadosComandos } from './dadosComandos'
import { configsDoMod, lerConfigMod, restaurarConfigPadrao, salvarConfigMod } from './configMods'
import {
  desativarETentar,
  dispensarTravamento,
  exportarLista,
  importarLista,
  travamentoRecente
} from './listaMods'
import { mudarEtiqueta, travarVersao } from './organizacao'
import {
  desfazerRemocao,
  listarRemovidos,
  listarTudo,
  removerInstalados,
  restaurarRemovido
} from './instalados'
import {
  analisarDeArquivo,
  cancelarModpack,
  descartarAnalise,
  analisarDoModrinth,
  analisarModpackDaInstalacao,
  analisarDoCurseForge,
  atualizarModpack,
  buscarModpacks,
  criarDeModpack,
  gerarPacoteAmigos,
  planejarAtualizacaoModpack,
  verificarAtualizacaoModpack
} from './modpacks'
import {
  abrirMapa,
  aceitarTermosDoMapa,
  controlarPregeracao,
  definirJavaOtimizado,
  diagnosticar,
  estadoDiagnostico,
  estadoMapa,
  estadoPregeracao,
  iniciarPregeracao,
  visaoGeral
} from './desempenho'
import { lerAutomacao, salvarAutomacao } from './automacao'
import { lerDiscord, salvarDiscord, testarDiscord } from './discord'
import { dispensarQueda, lerQueda } from './religar'
import { lerAcoes } from './acoes'
import {
  ativarCelular,
  definirPin,
  definirPortaCelular,
  desconectarTodos,
  estadoCelular,
  iniciarCelular,
  suspenderCelular
} from './celular'
import { lerIcone, removerIcone, salvarIcone } from './icone'
import {
  atualizarBuild,
  iniciarVerificacao,
  lerAjustes,
  lerAtualizacoes,
  salvarAjustes,
  verificar
} from './atualizacoes'
import {
  apagarMundo,
  ativarMundo,
  exportarMundo,
  gerarMundo,
  importarMundoDePasta,
  importarMundoDeZip,
  listarMundos
} from './mundos'
import {
  aoAvisar,
  atualizarInfo,
  criarServidor,
  desligar,
  enviarComando,
  exigirServidor,
  forcarDesligamento,
  lerConsole,
  lerEstado,
  ligar,
  ligarMesmoEmprestado,
  listarVersoes,
  esperarTarefas,
  avisarTravado,
  desligarAteDemorar,
  impedirLigar,
  reiniciar,
  servidorAtual
} from './servidor'
import { comServidorDesligado } from './servidor'
import { lerSalvando } from './salvando'
import {
  conferiTampa,
  devolverAoSair,
  estadoEnergia,
  iniciarEnergia,
  mudarEnergia
} from './energia'
import {
  alertaBackups,
  escolherCopiaExtra,
  estadoCopiaExtra,
  apagarBackups,
  limparAntigos,
  listarBackups,
  planejarLimpeza,
  protegerBackup,
  restaurarBackup,
  backupsEmAndamento
} from './backup'
import { compactarMundo } from './backup'
import {
  abrirBackupsDeMundos,
  abrirPastaDoMundo,
  backupDoMundo,
  jogoAbertoNaInstalacao,
  listarMundosJogo,
  modsDaInstalacao
} from './mundosJogo'
import { atualizarBandeja, criarBandeja } from './bandeja'
import { devolverMod, modsDesativados } from './quarentenaMods'
import { esconderAvisoOnline, estadoOnlineMode } from './avisoOnline'
import { entrar, estadoDaConta, sair } from './conta'
import {
  adicionarDeArquivo,
  apagarSkin,
  aplicarSkin,
  capasDaConta,
  copiarDeJogador,
  escolherCapa,
  guardarDaConta,
  listarVisual,
  mudarModelo,
  renomearSkin,
  voltarParaPadrao
} from './skins'
import { aoMudarIdioma, escolherIdioma, estadoIdioma, iniciarIdioma } from './idioma'
import { abrirPastaDoServidor, renomearServidor } from './renomear'
import { duplicarServidor, previaDuplicar } from './duplicar'
import { analisarZip, criarDeZip } from './importarZip'
import {
  analisarHubserver,
  infoPorId,
  passarServidor,
  previaPassar,
  receberHubserver
} from './passarServidor'
import {
  apagarServidor,
  ativarServidor,
  listarServidores,
  tamanhosDosServidores,
  trocarServidor
} from './listaServidores'
import { trocarSoftware } from './software'
import {
  adicionar,
  adicionarQuemJaEntrou,
  ligarWhitelist,
  listar,
  quemJaEntrou,
  remover,
  whitelistLigada
} from './whitelist'
import {
  alvoJogador,
  escolherPastaInstalacoes,
  lerAjustesJogo,
  mudarPastaDownloads,
  ocultarAviso,
  salvarAjustesJogo,
  definirLauncherOficial
} from './ajustesJogo'
import {
  abrirPagina,
  conferirArquivo,
  escolherArquivo,
  iniciarDownloadsManuais,
  limparProntos,
  listarPendencias,
  pastasMudaram,
  procurar
} from './downloadsManuais'
import { buscarModFaltando } from './modsQueFaltam'
import {
  apagarCaptura,
  capturaGrande,
  copiarCaptura,
  listarCapturas,
  mostrarCapturaNaPasta
} from './capturas'
import {
  retomarConvites,
  suspenderConvites,
  configurarConvites,
  estadoConvite,
  exportarConvite,
  novoConvite,
  revogarConvite,
  listarPedidos,
  decidirPedido,
  definirAprovarAutomatico,
  lerMensagem,
  salvarMensagem,
  salvarProibidos
} from './convites'
import {
  aoMudarJavas,
  atualizarJava,
  conferirJavas,
  estadoDosJavas,
  iniciarJavas
} from './javaAtualizacao'
import { aoMudarJogo, dispensarSessao, estadosDoJogo } from './jogo'
import {
  aplicarPcFraco,
  estadoPcFraco,
  openGLLigado,
  usarOpenGLPcFraco,
  voltarPcFraco
} from './pcFraco'
import { ABRIR_LAUNCHER_LIGADO, corrigirPerfisMigrados } from './launcherOficial'
import { avisoDaMigracao, migrarSePrecisar } from './migracao'
import {
  conviteDosArgumentos,
  convitePegou,
  decidirAoAbrir,
  escolherModo as escolherModoDoApp,
  estadoModo,
  guardarConvite,
  modoAtual
} from './modo'
import { fecharDeVerdade } from '../shared/modoRegras'
import { consertarDono, diagnosticarDono } from './diagnostico'
import {
  abrirPastaDoRelatorio,
  gerarRelatorio,
  lembrarDiagnostico,
  opcoesRelatorio
} from './relatorio'
import { arrastarUltimoRelatorio, enviarRelato, mostrarUltimoRelatorio } from './relatar'
import {
  abrirPaginaVersaoApp,
  avisoVersaoApp,
  avisoVersaoLigado,
  iniciarAvisoVersaoApp,
  lembrarVersaoDepois,
  ligarAvisoVersao,
  pularVersaoApp,
  instalarVersaoApp
} from './atualizacaoApp'
import {
  abrirPastaInstalacao,
  apagarInstalacao,
  criarDeModpack as criarInstalacaoDeModpack,
  criarDoZero,
  duplicarInstalacao,
  criarAtalho,
  exportarMrpack,
  instalar,
  definirMemoria,
  instalacaoDoAtalho,
  pastaDePrints,
  pastaJogo,
  pastasDePrints,
  prepararTeste,
  usarCapturaComoFundo,
  definirRecomendados,
  apagarImagemFundo,
  definirFundoInstalacao,
  definirFundoServidor,
  fundoDoServidorAtual,
  migrarFundosDasInstalacoes,
  usarFundoEmTodas,
  usosDosFundos,
  ligarServidorEJogar,
  memoriaDoJogo,
  diagnosticarInstalacao,
  statusDoServidor,
  editarInstalacao,
  infoDaInstalacao,
  responderOpcoesPcFraco,
  entrarComArquivoDeConvite,
  entrarComConvite,
  verificarConvites,
  escolherImagemInstalacao,
  jogar,
  listarInstalacoes,
  escolherEntrarDireto,
  atualizacoesDasInstalacoes,
  versoesDoLoader
} from './instalacoes'
import './uso' // começa a medir CPU e RAM sempre que o servidor liga
import { t } from '../shared/i18n'
import { abrirSponsors, dadosDeApoio } from './apoio'
import { registrarErro } from './registroErros'
import { limparDadosDoCurseForge } from './migracaoCurseForge'
import { limparSobras } from './sobras'
import {
  alvoDaEscolha,
  criarInstalacaoDeMod,
  escolhaParaServidor,
  instalarModNaInstalacao,
  opcoesDaCriacao
} from './criarDeMod'
import { importarDeFora, listarDeFora } from './importarLauncher'
import { origemConfiavel, protegerJanelas, recusarOrigem } from './segurancaJanela'
import { variavelDeTeste } from './ambienteDeTeste'

// Fase E2: a pasta de dados é %APPDATA%\HubSquare. Na primeira abertura depois da atualização,
// migrarSePrecisar() move %APPDATA%\ServSquare e Documentos\ServSquare para os nomes novos (com
// preferências, PIN do celular, cache e a chave do safeStorage no "Local State"); se não der, esta
// sessão usa as pastas antigas. Precisa vir antes de qualquer uso da pasta de dados, inclusive a
// trava de instância única.
// Testes (Fase M3): HUBSQUARE_DADOS troca TODAS as pastas do usuário (dados, Documentos,
// Downloads, Área de Trabalho e a pasta da .minecraft) por subpastas de uma pasta de teste.
const pastaDeTeste = variavelDeTeste('HUBSQUARE_DADOS')
if (pastaDeTeste) {
  for (const nome of ['appData', 'documents', 'downloads', 'desktop', 'home'] as const) {
    mkdirSync(join(pastaDeTeste, nome), { recursive: true })
    app.setPath(nome, join(pastaDeTeste, nome))
  }
  process.env.APPDATA = app.getPath('appData')
  // Fase L1: o electron-updater guarda a versão baixada em %LOCALAPPDATA%\<app>-updater.
  process.env.LOCALAPPDATA = join(pastaDeTeste, 'localAppData')
}
// Passo 35: antes de qualquer janela ou ipcMain.handle.
protegerJanelas()
app.setPath('userData', migrarSePrecisar())
// Fase I1: o idioma vem antes de qualquer texto do processo principal.
iniciarIdioma()
lembrarUsoAnterior() // Passo 53: o mesmo sinal decide o tema da instalação nova
// Fase V4: o protocolo das imagens de fundo precisa ser registrado antes de o app ficar pronto.
registrarEsquemaFundo()

// Instalações de modpack em andamento (Fase V2): o fundo animado para enquanto houver alguma.
let modpacksInstalando = 0
async function instalandoModpack<T>(tarefa: () => Promise<T>): Promise<T> {
  modpacksInstalando++
  avisarJanelas('fundo:modpackInstalando', true)
  try {
    return await tarefa()
  } finally {
    modpacksInstalando--
    avisarJanelas('fundo:modpackInstalando', modpacksInstalando > 0)
  }
}

// JOGAR preparando (Fase L1): a atualização do app não instala no meio.
let preparandoJogo = 0
async function preparando<T>(tarefa: () => Promise<T>): Promise<T> {
  preparandoJogo++
  try {
    return await tarefa()
  } finally {
    preparandoJogo--
  }
}

// Nenhum erro derruba o app: o que escapar vai para o log (pasta de dados › logs › erros.log) e
// aparece na tela no padrão de erro, em vez de fechar a janela ou deixá-la travada.
function erroSemTratamento(e: unknown): void {
  const linha = `[${new Date().toISOString()}] ${detalhar(e)}
`
  void mkdir(join(app.getPath('userData'), 'logs'), { recursive: true })
    .then(() => appendFile(join(app.getPath('userData'), 'logs', 'erros.log'), linha))
    .catch(() => {}) // é o próprio registro: sem ele não há onde anotar
  for (const j of BrowserWindow.getAllWindows()) j.webContents.send('app:erro', paraTela(e))
}
process.on('uncaughtException', erroSemTratamento)
process.on('unhandledRejection', erroSemTratamento)

// Só um HubSquare por vez: abrir de novo mostra a janela que já existe.
if (!app.requestSingleInstanceLock()) app.exit(0)

// Atalho da área de trabalho (Fase P5): "--jogar=<id>" abre o HubSquare no Jogar da instalação.
let jogarPendente: string | null = instalacaoDoAtalho(process.argv)
app.on('second-instance', (_e, argv) => {
  abrirJanela()
  // Convite aberto com o app já aberto (Fase M6): vai para a janela, já colado.
  void conviteDosArgumentos(argv).then((texto) => {
    if (!texto) return
    guardarConvite(texto)
    avisarJanelas('app:convite', texto)
  })
  const id = instalacaoDoAtalho(argv)
  if (id) {
    jogarPendente = id
    avisarJanelas('app:abrirJogar', id)
  }
})

let janela: BrowserWindow | null = null
let saindo = false

// Modo do app (Fase M6): decidido antes da janela pedir (escolha salva, servidores e convite).
const modoPronto = app.whenReady().then(() => decidirAoAbrir(process.argv))

let verificacaoIniciada = false
async function ligarServicosDoServ(): Promise<void> {
  // Painel pelo celular: só liga se o usuário ativou em Integrações › Celular.
  iniciarCelular().catch(registrarErro('index.ts', 'iniciar o painel do celular'))
  // Avisos de atualização: só verifica (ao abrir e a cada 6 h), se o usuário deixou ligado.
  if (!verificacaoIniciada) iniciarVerificacao()
  verificacaoIniciada = true
  // Só de leitura: liga se algum servidor tiver convite ativo.
  retomarConvites().catch(registrarErro('index.ts', 'retomar os convites'))
}

async function suspenderServicosDoServ(): Promise<void> {
  await Promise.all([suspenderCelular(), suspenderConvites()])
}

function abrirJanela(): void {
  if (!janela || janela.isDestroyed()) return createWindow()
  if (janela.isMinimized()) janela.restore()
  janela.show()
  janela.focus()
}

// Item Relatar problema da bandeja (Fase R1): abre a janela e o diálogo. Janela nova espera
// a tela carregar antes de pedir.
function abrirRelatar(): void {
  const nova = !janela || janela.isDestroyed()
  abrirJanela()
  const j = janela
  if (!j) return
  if (nova || j.webContents.isLoading()) {
    j.webContents.once('did-finish-load', () => j.webContents.send('app:relatar'))
  } else j.webContents.send('app:relatar')
}

// Tema salvo, lido antes de abrir a janela (Passo 53).
let temaDaJanela: TemaApp = 'sistema'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 1024,
    minHeight: 640,
    title: 'HubSquare',
    icon: iconeJanela, // a logo nova (o .ico tem a pequena e a completa)
    // Mesma cor do --fundo do tema salvo, para não piscar outra cor ao abrir.
    backgroundColor: corDaJanelaAtual(temaDaJanela),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  janela = mainWindow
  mainWindow.on('ready-to-show', () => mainWindow.show())
  // Tamanho da interface (Passo 53): o zoom vale de novo a cada carga da tela.
  mainWindow.webContents.on('did-finish-load', () => {
    lerAparencia()
      .then((a) => aplicarZoom(mainWindow.webContents, a.tamanhoInterface))
      .catch(registrarErro('index.ts', 'aplicar o tamanho da interface'))
  })

  // Fundo animado (Fase V2): minimizada ou na bandeja, o fundo para. Avisa a tela pelos eventos
  // da janela (o document.hidden do Chromium nem sempre muda ao minimizar).
  const visivel = (v: boolean) => (): void => mainWindow.webContents.send('janela:visivel', v)
  mainWindow.on('minimize', visivel(false))
  mainWindow.on('hide', visivel(false))
  mainWindow.on('restore', visivel(true))
  mainWindow.on('show', visivel(true))

  // Fechar a janela só esconde o app na bandeja; o servidor continua ligado.
  mainWindow.on('close', (evento) => {
    if (saindo) return
    // Modo amigo sem nada rodando (Fase M6): fecha o app de verdade, sem ir para a bandeja.
    if (fecharDeVerdade(modoAtual(), lerEstado())) {
      saindo = true
      app.quit()
      return
    }
    evento.preventDefault()
    mainWindow.hide()
  })

  // Navegação, links externos e IPC por origem: segurancaJanela.ts (protegerJanelas).
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function avisarJanelas(canal: string, dado: unknown): void {
  for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(canal, dado)
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.hubsquare.app')
  void corrigirPerfisMigrados() // Fase E2: gameDir dos perfis, se o launcher estiver fechado
  // Fase V4: o protocolo das imagens de fundo e a migração dos fundos antigos (uma vez).
  servirFundos()
  // Passo 37: dados do CurseForge gravados antes (só os ids ficam), com cópia do arquivo antigo.
  await limparDadosDoCurseForge().catch(registrarErro('index.ts', 'limpar os dados do CurseForge'))
  await limparSobras().catch(registrarErro('index.ts', 'limpar os arquivos de servidores apagados'))
  // Aplica o tema salvo antes de abrir a janela. Se o arquivo estiver estragado, segue o padrão.
  temaDaJanela = (await lerAparencia().catch(() => null))?.temaApp ?? 'sistema'
  aplicarTema(temaDaJanela)
  await migrarFundosDasInstalacoes().catch(
    registrarErro('index.ts', 'migrar os fundos das instalações')
  )
  // Modo do app (Fase M6): os serviços do ServSquare (painel do celular, convites e avisos de
  // atualização de servidor) só ligam no modo completo. No amigo e nas boas-vindas, nada escuta.
  if ((await modoPronto) === 'completo') await ligarServicosDoServ()
  iniciarAvisoVersaoApp(() => ({
    servidor: lerEstado(),
    backups: backupsEmAndamento,
    modpacks: modpacksInstalando,
    jogar: preparandoJogo
  }))

  // F12 abre o DevTools em desenvolvimento; Ctrl+R é ignorado na versão final.
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

  aoAvisar(avisarJanelas)
  // Passo 63, parte B. Também devolve a ação da tampa se o app fechou de repente com ela trocada.
  await iniciarEnergia().catch(registrarErro('index.ts', 'iniciar o bloqueio de suspensão'))
  ipcMain.handle('energia:estado', (_e, comNotebook: unknown) =>
    tentar(() => estadoEnergia(comNotebook !== false))
  )
  ipcMain.handle('energia:mudar', (_e, v: unknown) => tentar(() => mudarEnergia(v)))
  ipcMain.handle('energia:conferiTampa', () => tentar(async () => conferiTampa()))
  // Passo 73: Java mais novo. A conferência roda em segundo plano; ninguém espera por ela.
  aoMudarJavas(() => avisarJanelas('java:mudou', null))
  ipcMain.handle('java:estado', () =>
    tentar(() => {
      void conferirJavas()
      return estadoDosJavas()
    })
  )
  ipcMain.handle('java:atualizar', (_e, familia: unknown) => tentar(() => atualizarJava(familia)))
  void iniciarJavas().catch(registrarErro('index.ts', 'conferir o Java'))
  const progresso = (p: unknown): void => avisarJanelas('download:progresso', p)

  ipcMain.handle('app:versao', () => app.getVersion())
  ipcMain.handle('app:avisoMigracao', () => avisoDaMigracao())
  ipcMain.handle('servidor:atual', () => tentar(servidorAtual))
  ipcMain.handle('servidor:versoes', (_e, tipo: unknown) => tentar(() => listarVersoes(tipo)))
  ipcMain.handle('servidor:criar', (_e, pedido: unknown) =>
    tentar(() => criarServidor(pedido, progresso))
  )
  // Passo 74b: quantas coisas estão salvando o mundo agora (o painel mostra "salvando").
  ipcMain.handle('servidor:salvando', () => lerSalvando())
  ipcMain.handle('servidor:ligar', () => tentar(ligar))
  ipcMain.handle('servidor:ligarEmprestado', () => tentar(ligarMesmoEmprestado))
  ipcMain.handle('servidor:desligar', () => tentar(desligar))
  ipcMain.handle('servidor:forcar', () => tentar(async () => forcarDesligamento()))
  ipcMain.handle('servidor:comando', (_e, comando: unknown) => tentar(() => enviarComando(comando)))
  ipcMain.handle('servidor:console', () => lerConsole())
  ipcMain.handle('servidor:reiniciar', () => tentar(reiniciar))
  ipcMain.handle('servidor:abrirPasta', () => tentar(abrirPastaDoServidor))
  // Sem id, renomeia o servidor ativo.
  ipcMain.handle('servidor:renomear', (_e, nome: unknown, id: unknown) =>
    tentar(() => renomearServidor(nome, id))
  )

  // Vários servidores (Fase 11). Só o ativo pode estar ligado.
  ipcMain.handle('servidores:listar', () => tentar(listarServidores))
  ipcMain.handle('servidores:tamanhos', () => tentar(tamanhosDosServidores))
  ipcMain.handle('servidores:ativar', (_e, id: unknown) => tentar(() => ativarServidor(id)))
  ipcMain.handle('servidores:trocar', (_e, id: unknown, ligarDepois: unknown) =>
    tentar(() => trocarServidor(id, ligarDepois))
  )
  ipcMain.handle('servidores:apagar', (_e, id: unknown, confirmacao: unknown) =>
    tentar(() => apagarServidor(id, confirmacao))
  )
  // Passo 65 (D): Duplicar. A prévia mostra nome, porta, tamanho e espaço livre antes.
  ipcMain.handle('servidores:previaDuplicar', (_e, id: unknown) => tentar(() => previaDuplicar(id)))
  // abrir: a cópia vira o servidor ativo ("Testar numa cópia antes").
  ipcMain.handle('servidores:duplicar', (_e, id: unknown, abrir: unknown) =>
    tentar(async () => {
      const novo = await duplicarServidor(id)
      if (abrir === true) await ativarServidor(novo)
      return novo
    })
  )
  ipcMain.handle('importar:analisar', (e) =>
    tentar(() => analisarZip(BrowserWindow.fromWebContents(e.sender)))
  )
  // Passar o servidor (Fase M7).
  ipcMain.handle('passar:previa', (_e, id: unknown) =>
    tentar(async () => previaPassar(await infoPorId(id)))
  )
  ipcMain.handle('passar:gerar', (e, id: unknown, para: unknown) =>
    tentar(async () =>
      passarServidor(await infoPorId(id), para, BrowserWindow.fromWebContents(e.sender))
    )
  )
  ipcMain.handle('passar:analisar', (e) =>
    tentar(() => analisarHubserver(BrowserWindow.fromWebContents(e.sender)))
  )
  ipcMain.handle('passar:receber', (_e, pedido: unknown) =>
    tentar(() => receberHubserver(pedido, progresso))
  )
  ipcMain.handle('importar:criar', (_e, pedido: unknown) =>
    tentar(() => criarDeZip(pedido, progresso))
  )
  ipcMain.handle('software:trocar', (_e, pedido: unknown) =>
    tentar(() => trocarSoftware(pedido, progresso))
  )
  ipcMain.handle('jogadores:listar', () => lerJogadores())

  ipcMain.handle('config:ler', () => tentar(async () => lerConfiguracoes(await exigirServidor())))
  ipcMain.handle('config:salvar', (_e, configuracoes: unknown) =>
    tentar(async () => {
      const info = await exigirServidor()
      await atualizarInfo(info, await salvarConfiguracoes(info, configuracoes))
      return { precisaReiniciar: lerEstado() !== 'desligado' }
    })
  )

  // Passo 61: interruptor da whitelist e "Adicionar quem já entrou".
  ipcMain.handle('whitelist:situacao', () =>
    tentar(async () => whitelistLigada(await exigirServidor()))
  )
  ipcMain.handle('whitelist:ligar', (_e, ligar: unknown) =>
    tentar(async () => ligarWhitelist(await exigirServidor(), ligar))
  )
  ipcMain.handle('whitelist:quemJaEntrou', () =>
    tentar(async () => quemJaEntrou(await exigirServidor()))
  )
  ipcMain.handle('whitelist:adicionarQuemEntrou', (_e, nomes: unknown) =>
    tentar(async () => adicionarQuemJaEntrou(await exigirServidor(), nomes))
  )
  ipcMain.handle('listas:listar', (_e, lista: unknown) =>
    tentar(async () => listar(await exigirServidor(), lista))
  )
  ipcMain.handle('listas:adicionar', (_e, lista: unknown, valor: unknown) =>
    tentar(async () => adicionar(await exigirServidor(), lista, valor))
  )
  ipcMain.handle('listas:remover', (_e, lista: unknown, valor: unknown) =>
    tentar(async () => remover(await exigirServidor(), lista, valor))
  )
  ipcMain.handle('jogadores:todos', () => tentar(async () => listarTodos(await exigirServidor())))
  ipcMain.handle('jogadores:detalhes', (_e, nome: unknown) =>
    tentar(async () => detalhesJogador(await exigirServidor(), nome))
  )
  ipcMain.handle('jogadores:cabeca', (_e, uuid: unknown) =>
    tentar(async () =>
      cabecaJogador(
        // Sem servidor neste PC (amigo na tela Jogar): a pasta de dados não tem server.properties.
        (await servidorAtual()) ?? ({ pasta: app.getPath('userData') } as InfoServidor),
        uuid
      )
    )
  )
  ipcMain.handle('jogadores:acao', (_e, nome: unknown, acao: unknown) =>
    tentar(() => acaoJogador(nome, acao))
  )
  ipcMain.handle('jogadores:inventario', (_e, nome: unknown) =>
    tentar(async () => inventarioJogador(await exigirServidor(), nome))
  )
  ipcMain.handle('jogadores:estatisticas', (_e, nome: unknown) =>
    tentar(async () => estatisticasJogador(await exigirServidor(), nome))
  )
  ipcMain.handle('jogadores:excluir', (_e, nome: unknown, opcoes: unknown) =>
    tentar(async () => excluirDadosJogador(await exigirServidor(), nome, opcoes))
  )
  ipcMain.handle('icones:estado', () => tentar(async () => estadoIcones(await exigirServidor())))
  ipcMain.handle('icones:baixar', () =>
    tentar(async () => baixarIcones(await exigirServidor(), progresso))
  )

  // Arquivos, Mundos e Registro de eventos (Fase 14). A janela é usada pelos diálogos de salvar/abrir.
  // Dentro de um canal "play:..." o alvo é a instalação do PlaySquare (Fase P3).
  const comServidor = <T>(fn: (info: InfoServidor) => Promise<T> | T): Promise<Resultado<T>> =>
    tentar(async () => fn(alvoJogador.getStore() ?? (await exigirServidor())))
  // Canal que serve ao servidor e, com "play:" na frente e o id da instalação primeiro, a ela.
  const ambos = (canal: string, tratar: Parameters<typeof ipcMain.handle>[1]): void => {
    ipcMain.handle(canal, tratar)
    ipcMain.handle(`play:${canal}`, async (e, id: unknown, ...a: unknown[]) => {
      const r = await tentar(() => infoDaInstalacao(id))
      return r.ok ? alvoJogador.run(r.valor, () => tratar(e, ...a)) : r
    })
  }
  const janelaDe = (e: Electron.IpcMainInvokeEvent): BrowserWindow | null =>
    BrowserWindow.fromWebContents(e.sender)
  ipcMain.handle('arquivos:listar', (_e, c: unknown) => comServidor((i) => listarArquivos(i, c)))
  ipcMain.handle('arquivos:ler', (_e, c: unknown) => comServidor((i) => lerArquivoTexto(i, c)))
  ipcMain.handle('arquivos:salvar', (_e, c: unknown, t: unknown) =>
    comServidor((i) => salvarArquivoTexto(i, c, t))
  )
  ipcMain.handle('arquivos:renomear', (_e, c: unknown, n: unknown) =>
    comServidor((i) => renomearArquivo(i, c, n))
  )
  ipcMain.handle('arquivos:novaPasta', (_e, c: unknown, n: unknown) =>
    comServidor((i) => criarPasta(i, c, n))
  )
  ipcMain.handle('arquivos:apagar', (_e, c: unknown) => comServidor((i) => apagarArquivo(i, c)))
  ipcMain.handle('arquivos:baixar', (e, c: unknown) =>
    comServidor((i) => baixarArquivo(i, c, janelaDe(e)))
  )
  ipcMain.handle('arquivos:enviar', (_e, c: unknown, origens: unknown) =>
    comServidor((i) => enviarArquivos(i, c, origens))
  )

  ipcMain.handle('mundos:listar', () => comServidor(listarMundos))
  ipcMain.handle('mundos:ativar', (_e, n: unknown) => comServidor((i) => ativarMundo(i, n)))
  ipcMain.handle('mundos:gerar', (_e, n: unknown, seed: unknown) =>
    comServidor((i) => gerarMundo(i, n, seed))
  )
  ipcMain.handle('mundos:apagar', (_e, n: unknown) => comServidor((i) => apagarMundo(i, n)))
  ipcMain.handle('mundos:exportar', (e, n: unknown) =>
    comServidor((i) => exportarMundo(i, n, janelaDe(e)))
  )
  ipcMain.handle('mundos:importarPasta', (e) =>
    comServidor((i) => importarMundoDePasta(i, janelaDe(e)))
  )
  ipcMain.handle('mundos:importarZip', (e) =>
    comServidor((i) => importarMundoDeZip(i, janelaDe(e)))
  )

  ipcMain.handle('logs:listar', () => comServidor(listarLogs))
  ipcMain.handle('logs:ler', (_e, n: unknown) => comServidor((i) => lerLog(i, n)))
  ipcMain.handle('logs:travamentos', () => comServidor(listarTravamentos))
  ipcMain.handle('logs:travamento', (_e, n: unknown) => comServidor((i) => lerTravamento(i, n)))
  ipcMain.handle('logs:baixar', (e, tipo: unknown, n: unknown) =>
    comServidor((i) => baixarLog(i, tipo, n, janelaDe(e)))
  )

  // Mods e plugins pelo Modrinth (Fase 16).
  ambos('mods:instalados', () => comServidor(listarInstalados))
  ambos('mods:planejar', (_e, id: unknown, fonte: unknown) =>
    comServidor((i) => planejarInstalacao(i, id, fonte))
  )
  ambos('mods:instalar', (_e, token: unknown) =>
    comServidor((i) => instalarPlano(i, token, progresso))
  )
  ambos('mods:alternar', (_e, arquivo: unknown, ativo: unknown) =>
    comServidor((i) => alternarMod(i, arquivo, ativo))
  )
  ambos('mods:atualizacoes', () => comServidor(listarAtualizacoes))
  ambos('mods:atualizar', (_e, arquivos: unknown) =>
    comServidor((i) => atualizarMods(i, arquivos, progresso))
  )
  // Passo 67 (A): Atualizar tudo, um por vez, e o Desfazer do lote.
  ambos('mods:planejarAtualizarTudo', () => comServidor(planejarAtualizarTudo))
  ambos('mods:atualizarTudo', (_e, arquivos: unknown) =>
    comServidor((i) => atualizarTudo(i, arquivos, progresso))
  )
  ambos('mods:desfazerAtualizarTudo', (_e, arquivos: unknown, pendentes: unknown) =>
    comServidor((i) => desfazerAtualizarTudo(i, arquivos, pendentes))
  )

  // Explorar (Fase 23; fontes CurseForge e Hangar na Fase 24).
  ambos('explorar:opcoes', (_e, tipo: unknown, fonte: unknown) =>
    tentar(() => opcoesExplorar(tipo, fonte))
  )
  ambos('explorar:buscar', (_e, filtros: unknown) => comServidor((i) => buscarExplorar(i, filtros)))
  ambos('explorar:detalhes', (_e, id: unknown, tipo: unknown, fonte: unknown) =>
    comServidor((i) => detalhesProjeto(i, id, tipo, fonte))
  )
  ambos('explorar:datapack', (_e, id: unknown, fonte: unknown) =>
    comServidor((i) => instalarDatapack(i, id, fonte, progresso))
  )

  // CurseForge (passo 38): o proxy tem a chave? A tela só sabe sim ou não (o nome do canal é antigo).
  ipcMain.handle('curseforge:temChave', () => tentar(proxyAtivo))
  ipcMain.handle('modpacks:analisarCurseForge', (_e, id: unknown) =>
    tentar(() => analisarDoCurseForge(id, progresso))
  )
  ambos('explorar:removerDatapack', (_e, id: unknown) => comServidor((i) => removerDatapack(i, id)))
  ambos('explorar:resourcePack', (_e, id: unknown, obrigatorio: unknown) =>
    comServidor((i) => usarResourcePack(i, id, obrigatorio))
  )
  ambos('explorar:pararResourcePack', () => comServidor(pararResourcePack))
  ambos('explorar:amigos', (_e, id: unknown, tipo: unknown) =>
    comServidor((i) => adicionarAosAmigos(i, id, tipo))
  )
  ambos('explorar:removerAmigos', (_e, id: unknown) => comServidor((i) => removerDosAmigos(i, id)))

  // Central de comandos (Fase 26). As ações são validadas e montadas no processo principal.
  ipcMain.handle('central:estado', () => comServidor(estadoDadosComandos))
  ipcMain.handle('central:preparar', () => comServidor((i) => prepararDadosComandos(i, progresso)))
  ipcMain.handle('central:dados', () => comServidor(dadosCentral))
  ipcMain.handle('central:icones', (_e, ids: unknown) => comServidor((i) => iconesDosItens(i, ids)))
  ipcMain.handle('central:executar', (_e, acao: unknown, confirmado: unknown) =>
    comServidor((i) => executarAcao(i, acao, confirmado))
  )
  ipcMain.handle('central:gamerules', () => comServidor(lerGamerules))
  ipcMain.handle('atalhos:listar', () => tentar(listarAtalhos))
  ipcMain.handle('atalhos:salvar', (_e, atalho: unknown) => tentar(() => salvarAtalho(atalho)))
  ipcMain.handle('atalhos:apagar', (_e, id: unknown) => tentar(() => apagarAtalho(id)))
  ipcMain.handle('atalhos:executar', (_e, id: unknown, jogador: unknown, confirmado: unknown) =>
    comServidor((i) => executarAtalho(i, id, jogador, confirmado))
  )
  ipcMain.handle('console:historico', () => tentar(lerHistoricoConsole))
  ipcMain.handle('console:adicionar', (_e, comando: unknown) =>
    tentar(() => adicionarAoHistorico(comando))
  )
  ipcMain.handle('console:favorito', (_e, comando: unknown, favorito: unknown) =>
    tentar(() => mudarFavorito(comando, favorito))
  )

  // Mods personalizáveis (Fase 25): configs, versões, perfis, etiquetas, travamento e lista.
  ambos('mods:configs', (_e, arquivo: unknown) => comServidor((i) => configsDoMod(i, arquivo)))
  ambos('mods:lerConfig', (_e, caminho: unknown) => comServidor((i) => lerConfigMod(i, caminho)))
  ambos('mods:salvarConfig', (_e, caminho: unknown, hash: unknown, mudancas: unknown) =>
    comServidor((i) => salvarConfigMod(i, caminho, hash, mudancas))
  )
  ambos('mods:restaurarConfig', (_e, caminho: unknown) =>
    comServidor((i) => restaurarConfigPadrao(i, caminho))
  )
  ambos('mods:versoes', (_e, arquivo: unknown) => comServidor((i) => versoesDoMod(i, arquivo)))
  ambos('mods:trocarVersao', (_e, arquivo: unknown, versaoId: unknown) =>
    comServidor((i) => trocarVersao(i, arquivo, versaoId, progresso))
  )
  ambos('mods:trocarCompativel', (_e, arquivo: unknown) =>
    comServidor((i) => trocarParaCompativel(i, arquivo, progresso))
  )
  ambos('mods:voltarVersao', (_e, arquivo: unknown) => comServidor((i) => voltarVersao(i, arquivo)))
  ambos('mods:travar', (_e, idMod: unknown, travar: unknown) =>
    comServidor((i) => travarVersao(i, idMod, travar))
  )
  ambos('mods:etiqueta', (_e, idMod: unknown, cor: unknown, nota: unknown) =>
    comServidor((i) => mudarEtiqueta(i, idMod, cor, nota))
  )
  ambos('mods:perfis', () => comServidor(listarPerfis))
  ambos('mods:salvarPerfil', (_e, nome: unknown) => comServidor((i) => salvarPerfil(i, nome)))
  ambos('mods:aplicarPerfil', (_e, nome: unknown) => comServidor((i) => aplicarPerfil(i, nome)))
  ambos('mods:apagarPerfil', (_e, nome: unknown) => comServidor((i) => apagarPerfil(i, nome)))
  ambos('mods:planejarPorId', (_e, modId: unknown) =>
    comServidor((i) => planejarPorModId(i, modId))
  )
  ambos('mods:travamento', () => comServidor(travamentoRecente))
  ambos('mods:dispensarTravamento', (_e, nome: unknown) =>
    comServidor((i) => dispensarTravamento(i, nome))
  )
  ambos('mods:desativarETentar', (_e, chaves: unknown, nome: unknown) =>
    comServidor((i) => desativarETentar(i, chaves, nome))
  )
  ambos('mods:exportar', (e) => comServidor((i) => exportarLista(i, janelaDe(e))))
  ambos('mods:importar', (e) => comServidor((i) => importarLista(i, janelaDe(e))))

  // Aba Instalados (Fase 23.2): tudo o que o servidor tem, remover e desfazer.
  ambos('instalados:listar', () => comServidor((i) => listarTudo(i, progresso)))
  ambos('instalados:remover', (_e, itens: unknown) =>
    comServidor((i) => removerInstalados(i, itens))
  )
  ambos('instalados:desfazer', (_e, lote: unknown) => comServidor((i) => desfazerRemocao(i, lote)))
  ambos('instalados:removidos', () => comServidor(listarRemovidos))
  ambos('instalados:restaurar', (_e, id: unknown) => comServidor((i) => restaurarRemovido(i, id)))

  // Modpacks e Pacote pros amigos (Fase 17).
  ipcMain.handle('modpacks:buscar', (_e, termo: unknown, pagina: unknown, tamanho: unknown) =>
    tentar(() => buscarModpacks(termo, pagina, tamanho))
  )
  ipcMain.handle('modpacks:analisarModrinth', (_e, id: unknown) =>
    tentar(() => analisarDoModrinth(id, progresso))
  )
  ipcMain.handle('modpacks:analisarArquivo', (e) => tentar(() => analisarDeArquivo(janelaDe(e))))
  ipcMain.handle('modpacks:criar', (_e, pedido: unknown) =>
    tentar(() => instalandoModpack(() => criarDeModpack(pedido, progresso)))
  )
  // Fase V2: o fundo animado fica parado enquanto um modpack instala.
  ipcMain.handle('fundo:modpackInstalando', () => modpacksInstalando > 0)
  // Correção: instalação de modpacks. Cancelar vale para análise e criação (ServSquare e PlaySquare).
  ipcMain.handle('modpacks:cancelar', () => tentar(cancelarModpack))
  ipcMain.handle('modpacks:descartar', (_e, token: unknown) =>
    tentar(() => descartarAnalise(token))
  )
  ipcMain.handle('modpacks:atualizacao', () => comServidor(verificarAtualizacaoModpack))
  ipcMain.handle('modpacks:planejar', () =>
    comServidor((i) => planejarAtualizacaoModpack(i, progresso))
  )
  ipcMain.handle('modpacks:atualizar', (_e, token: unknown, escolhas: unknown) =>
    comServidor((i) => atualizarModpack(i, token, escolhas, progresso))
  )
  ipcMain.handle('modpacks:amigos', (e) => comServidor((i) => gerarPacoteAmigos(i, janelaDe(e))))

  // Desempenho (Fase 18).
  ipcMain.handle('desempenho:visao', () => comServidor(visaoGeral))
  ipcMain.handle('desempenho:javaOtimizado', (_e, valor: unknown) =>
    comServidor((i) => definirJavaOtimizado(i, valor))
  )
  ipcMain.handle('desempenho:pregeracao', () => comServidor(estadoPregeracao))
  ipcMain.handle('desempenho:iniciarPregeracao', (_e, raio: unknown) =>
    comServidor((i) => iniciarPregeracao(i, raio))
  )
  ipcMain.handle('desempenho:controlarPregeracao', (_e, acao: unknown) =>
    tentar(() => controlarPregeracao(acao))
  )
  ipcMain.handle('desempenho:diagnostico', () => comServidor(estadoDiagnostico))
  ipcMain.handle('desempenho:diagnosticar', () => comServidor(diagnosticar))
  ipcMain.handle('desempenho:mapa', () => comServidor(estadoMapa))
  ipcMain.handle('desempenho:aceitarMapa', () => comServidor(aceitarTermosDoMapa))
  ipcMain.handle('desempenho:abrirMapa', () => comServidor(abrirMapa))

  // Automação e ações do app (Fase 19).
  ipcMain.handle('automacao:ler', () => comServidor(lerAutomacao))
  ipcMain.handle('religar:ler', () => tentar(async () => lerQueda()))
  ipcMain.handle('religar:dispensar', () => tentar(async () => dispensarQueda()))
  ipcMain.handle('automacao:salvar', (_e, valor: unknown) =>
    comServidor((i) => salvarAutomacao(i, valor))
  )
  ipcMain.handle('acoes:listar', () => comServidor(lerAcoes))
  // Avisos no Discord (Passo 67). O link nunca volta para a tela.
  ipcMain.handle('discord:ler', () => comServidor(lerDiscord))
  ipcMain.handle('discord:salvar', (_e, valor: unknown) =>
    comServidor((i) => salvarDiscord(i, valor))
  )
  ipcMain.handle('discord:testar', (_e, link: unknown) =>
    comServidor((i) => testarDiscord(i, link))
  )

  // Painel pelo celular (Fase 20).
  ipcMain.handle('celular:estado', () => tentar(async () => estadoCelular()))
  ipcMain.handle('celular:pin', (_e, pin: unknown) => tentar(() => definirPin(pin)))
  ipcMain.handle('celular:ativar', (_e, valor: unknown) => tentar(() => ativarCelular(valor)))
  ipcMain.handle('celular:porta', (_e, porta: unknown) => tentar(() => definirPortaCelular(porta)))
  ipcMain.handle('celular:desconectar', () => tentar(desconectarTodos))

  // Ícone, MOTD e avisos de atualização (Fase 21). Nada é atualizado sem o clique do usuário.
  ipcMain.handle('icone:ler', () => comServidor((i) => lerIcone(i.pasta)))
  ipcMain.handle('icone:salvar', (_e, dataUrl: unknown) =>
    comServidor((i) => salvarIcone(i, dataUrl))
  )
  ipcMain.handle('icone:remover', () => comServidor(removerIcone))
  ipcMain.handle('atualizacoes:ler', () => tentar(lerAtualizacoes))
  ipcMain.handle('atualizacoes:verificar', () => tentar(verificar))
  ipcMain.handle('atualizacoes:build', () => comServidor((i) => atualizarBuild(i, progresso)))
  ipcMain.handle('ajustes:ler', () => tentar(lerAjustes))
  ipcMain.handle('ajustes:salvar', (_e, valor: unknown) => tentar(() => salvarAjustes(valor)))
  // Versão nova do HubSquare (Fase M2): só avisa; "Baixar" abre a página do release.
  ipcMain.handle('appVersao:aviso', () => tentar(avisoVersaoApp))
  ipcMain.handle('appVersao:baixar', () => tentar(abrirPaginaVersaoApp))
  ipcMain.handle('appVersao:lembrarDepois', () => tentar(lembrarVersaoDepois))
  ipcMain.handle('appVersao:pular', () => tentar(pularVersaoApp))
  ipcMain.handle('appVersao:instalar', () => tentar(instalarVersaoApp))
  ipcMain.handle('appVersao:ligado', () => tentar(avisoVersaoLigado))
  ipcMain.handle('appVersao:ligar', (_e, v: unknown) => tentar(() => ligarAvisoVersao(v)))

  ipcMain.handle('conexao:estado', () => tentar(estadoConexao))
  ipcMain.handle('conexao:modo', (_e, modo: unknown) => tentar(() => escolherModo(modo)))
  ipcMain.handle('conexao:vincularPlayit', () => tentar(() => vincularPlayit(progresso)))
  ipcMain.handle('conexao:enderecoPlayit', (_e, endereco: unknown) =>
    tentar(() => salvarEnderecoPlayit(endereco))
  )
  ipcMain.handle('conexao:testar', (_e, modo: unknown) => tentar(() => testarConexao(modo)))
  // Só roda quando o usuário clica; o Windows pede a permissão de administrador.
  ipcMain.handle('conexao:firewall', () => tentar(liberarFirewall))
  ipcMain.handle('conexao:upnp', () => tentar(tentarUpnp))
  ipcMain.handle('conexao:ipPublico', () => tentar(lerIpPublico))
  ipcMain.handle('config:limitesRam', () => limitesRam())

  ipcMain.handle('aparencia:ler', () => tentar(lerAparencia))
  ipcMain.handle('aparencia:salvar', (_e, valor: unknown) => tentar(() => salvarAparencia(valor)))
  // A tela está fechando com uma mudança por gravar: ela espera a resposta.
  ipcMain.on('aparencia:salvarAoSair', (e, valor: unknown) => {
    void tentar(() => salvarAparencia(valor)).finally(() => (e.returnValue = null))
  })
  ipcMain.handle('aparencia:fundo', () => tentar(lerFundo))
  // Fundos (Fase V4): imagens guardadas na pasta de fundos, vistas pelo hubsquare-fundo://.
  ipcMain.handle('fundos:escolher', (e) =>
    tentar(() => escolherImagem(BrowserWindow.fromWebContents(e.sender)))
  )
  ipcMain.handle('fundos:arrastada', (_e, caminho: unknown) =>
    tentar(() => guardarImagemArrastada(caminho))
  )
  ipcMain.handle('fundos:listar', () => tentar(async () => listarImagens(await usosDosFundos())))
  ipcMain.handle('fundos:apagar', (_e, nome: unknown) => tentar(() => apagarImagemFundo(nome)))
  ipcMain.handle('fundos:avisos', () => pegarAvisosDeFundo())

  // PlaySquare: instalações e Jogar pelo launcher oficial (Fase P1).
  ipcMain.handle('instalacoes:listar', () => tentar(listarInstalacoes))
  ipcMain.handle('instalacoes:entrarDireto', (_e, id: unknown, valor: unknown) =>
    tentar(() => escolherEntrarDireto(id, valor))
  )
  ipcMain.handle('instalacoes:atualizacoes', () => tentar(atualizacoesDasInstalacoes))
  ipcMain.handle('instalacoes:versoes', (_e, loader: unknown) =>
    tentar(() => versoesDoLoader(loader))
  )
  ipcMain.handle('instalacoes:criar', (_e, pedido: unknown) => tentar(() => criarDoZero(pedido)))
  // Passo 78: importar de outros launchers (sempre cópia).
  ipcMain.handle('importarDeFora:listar', (e, escolher: unknown) =>
    tentar(() => listarDeFora(escolher === true, BrowserWindow.fromWebContents(e.sender)))
  )
  ipcMain.handle('importarDeFora:copiar', (_e, ids: unknown) =>
    tentar(() => instalandoModpack(() => importarDeFora(ids, progresso)))
  )
  ipcMain.handle('instalacoes:criarModpack', (_e, id: unknown, ajustes: unknown) =>
    tentar(() => instalandoModpack(() => criarInstalacaoDeModpack(id, progresso, ajustes)))
  )
  // Passo 71: criar a partir de um mod do Modrinth.
  ipcMain.handle('criarDeMod:buscar', (_e, filtros: unknown) =>
    tentar(() => buscarExplorar(alvoDaEscolha(), filtros))
  )
  ipcMain.handle('criarDeMod:detalhes', (_e, id: unknown, tipo: unknown, fonte: unknown) =>
    tentar(() => detalhesProjeto(alvoDaEscolha(), id, tipo, fonte))
  )
  ipcMain.handle('instalacoes:criarDeMod', (_e, pedido: unknown) =>
    tentar(() => instalandoModpack(() => criarInstalacaoDeMod(pedido, progresso)))
  )
  ipcMain.handle('criarDeMod:opcoes', (_e, id: unknown, tipo: unknown) =>
    tentar(() => opcoesDaCriacao(id, tipo))
  )
  ipcMain.handle('instalacoes:instalarModEm', (_e, instalacaoId: unknown, projetoId: unknown) =>
    tentar(() =>
      instalandoModpack(() => instalarModNaInstalacao(instalacaoId, projetoId, progresso))
    )
  )
  ipcMain.handle('criarDeMod:servidor', (_e, id: unknown) => tentar(() => escolhaParaServidor(id)))
  ipcMain.handle('instalacoes:editar', (_e, id: unknown, edicao: unknown) =>
    tentar(() => editarInstalacao(id, edicao))
  )
  ipcMain.handle('instalacoes:duplicar', (_e, id: unknown) =>
    tentar(() => duplicarInstalacao(id, progresso))
  )
  ipcMain.handle('pcFraco:estado', (_e, id: unknown) => tentar(() => estadoPcFraco(id)))
  ipcMain.handle('pcFraco:responderOpcoes', (_e, id: unknown, copiar: unknown) =>
    tentar(() => responderOpcoesPcFraco(id, copiar))
  )
  ipcMain.handle('pcFraco:aplicar', (_e, id: unknown) =>
    tentar(() => aplicarPcFraco(id, progresso))
  )
  ipcMain.handle('pcFraco:voltar', (_e, id: unknown) => tentar(() => voltarPcFraco(id)))
  ipcMain.handle('pcFraco:openGL', (_e, id: unknown, ligar: unknown) =>
    tentar(() => usarOpenGLPcFraco(id, ligar))
  )
  ipcMain.handle('pcFraco:openGLLigado', (_e, id: unknown) => tentar(() => openGLLigado(id)))
  ipcMain.handle('instalacoes:pasta', (_e, id: unknown) => tentar(() => abrirPastaInstalacao(id)))
  // Passo 77: mundos do singleplayer da instalação.
  ipcMain.handle('mundosJogo:listar', (_e, id: unknown) => tentar(() => listarMundosJogo(id)))
  ipcMain.handle('mundosJogo:pasta', (_e, id: unknown, mundo: unknown) =>
    tentar(() => abrirPastaDoMundo(id, mundo))
  )
  ipcMain.handle('mundosJogo:backups', (_e, id: unknown) => tentar(() => abrirBackupsDeMundos(id)))
  ipcMain.handle('mundosJogo:backup', (_e, id: unknown, mundo: unknown) =>
    tentar(() => backupDoMundo(id, mundo))
  )
  ipcMain.handle('mundosJogo:jogoAberto', (_e, id: unknown) =>
    tentar(() => jogoAbertoNaInstalacao(id))
  )
  ipcMain.handle('mundosJogo:mods', (_e, id: unknown) => tentar(() => modsDaInstalacao(id)))
  ipcMain.handle('mundosJogo:analisarModpack', (_e, id: unknown) =>
    tentar(() => analisarModpackDaInstalacao(id, progresso))
  )
  ipcMain.handle('instalacoes:apagar', (_e, id: unknown) => tentar(() => apagarInstalacao(id)))
  ipcMain.handle('instalacoes:imagem', (e, id: unknown) =>
    tentar(() => escolherImagemInstalacao(id, BrowserWindow.fromWebContents(e.sender)))
  )
  ipcMain.handle('instalacoes:jogar', (_e, id: unknown, opcoes: unknown) =>
    tentar(() => preparando(() => jogar(id, opcoes, progresso)))
  )

  // Convites (Fase P2). Dono: do servidor ativo. Amigo: código, link ou arquivo.
  ipcMain.handle('convites:estado', () => comServidor(estadoConvite))
  ipcMain.handle('convites:novo', () => comServidor(novoConvite))
  ipcMain.handle('convites:revogar', () => comServidor(revogarConvite))
  ipcMain.handle('convites:proibidos', (_e, lista: unknown) =>
    comServidor((i) => salvarProibidos(i, lista))
  )
  ipcMain.handle('convites:configurar', (_e, porta: unknown, playit: unknown) =>
    tentar(() => configurarConvites(porta, playit))
  )
  ipcMain.handle('convites:exportar', (e) =>
    comServidor((i) => exportarConvite(i, BrowserWindow.fromWebContents(e.sender)))
  )
  ipcMain.handle('convites:entrar', (_e, texto: unknown, pedido: unknown) =>
    tentar(() => entrarComConvite(texto, pedido))
  )
  ipcMain.handle('convites:entrarArquivo', (e, pedido: unknown) =>
    tentar(() => entrarComArquivoDeConvite(BrowserWindow.fromWebContents(e.sender), pedido))
  )
  // Pedidos para entrar na whitelist pelo convite (Fase M4), do servidor ativo.
  ipcMain.handle('pedidos:listar', () => comServidor(listarPedidos))
  // Diagnóstico de conexão (Fase M5): só lê; os consertos rodam só com o clique.
  // Fase M8: o último diagnóstico fica guardado (só em memória) para o relatório de erro.
  ipcMain.handle('diagnostico:dono', () =>
    tentar(async () => {
      const linhas = await diagnosticarDono()
      lembrarDiagnostico(t('p.index.testarTudoDono'), linhas)
      return linhas
    })
  )
  ipcMain.handle('diagnostico:amigo', (_e, id: unknown) =>
    tentar(async () => {
      const linhas = await diagnosticarInstalacao(id)
      lembrarDiagnostico(t('p.index.naoConsigoEntrarAmigo'), linhas)
      return linhas
    })
  )
  // Relatório de erro (Fase M8): só grava na Área de Trabalho; nunca envia nada.
  ipcMain.handle('relatorio:opcoes', () => tentar(opcoesRelatorio))
  ipcMain.handle('relatorio:gerar', (_e, pedido: unknown) => tentar(() => gerarRelatorio(pedido)))
  ipcMain.handle('relatorio:abrirPasta', () => tentar(abrirPastaDoRelatorio))
  ipcMain.handle('relatar:enviar', (_e, pedido: unknown) => tentar(() => enviarRelato(pedido)))
  ipcMain.handle('relatar:mostrarArquivo', () => tentar(async () => mostrarUltimoRelatorio()))
  // startDrag precisa acontecer durante o arrasto, então é "on"; a origem é conferida aqui.
  ipcMain.on('relatar:arrastar', (e) => {
    if (!origemConfiavel(e)) return recusarOrigem('relatar:arrastar', e)
    try {
      arrastarUltimoRelatorio(e.sender)
    } catch (erro) {
      registrarErro('index.ts', 'arrastar o relatório para fora do app')(erro)
    }
  })
  // Apoiar o projeto: os dados do Pix e o Sponsors; só abre a página no navegador (nada de pagamento aqui).
  ipcMain.handle('apoio:dados', () => tentar(async () => dadosDeApoio()))
  ipcMain.handle('apoio:sponsors', () => tentar(abrirSponsors))
  ipcMain.handle('diagnostico:consertar', (_e, conserto: unknown) =>
    tentar(() => consertarDono(conserto))
  )
  ipcMain.handle('pedidos:decidir', (_e, uuid: unknown, aprovar: unknown) =>
    comServidor((i) => decidirPedido(i, uuid, aprovar))
  )
  ipcMain.handle('convites:aprovarAutomatico', (_e, ligado: unknown) =>
    comServidor((i) => definirAprovarAutomatico(i, ligado))
  )
  ipcMain.handle('convites:verificar', () => tentar(verificarConvites))
  ipcMain.handle('instalacoes:info', (_e, id: unknown) => tentar(() => infoDaInstalacao(id)))
  ipcMain.handle('instalacoes:recomendados', (_e, id: unknown, recusados: unknown) =>
    tentar(() => definirRecomendados(id, recusados, progresso))
  )
  ipcMain.handle('ajustesJogo:ler', () => tentar(lerAjustesJogo))
  // Tela Jogar (Fase P4).
  aoMudarJogo((id, estado) => {
    avisarJanelas('jogo:estado', { id, estado })
    // Passo 72 (A2): o jogo soltou os .jar; a troca de versão que esperava entra agora.
    if (estado?.fase === 'fechou')
      void infoDaInstalacao(id)
        .then(aplicarPendentes)
        .catch(registrarErro('index.ts', 'aplicar os mods que esperavam o jogo fechar'))
  })
  ipcMain.handle('jogo:estados', () => tentar(estadosDoJogo))
  // Correção P1: INSTALAR monta a pasta; abrir o launcher fica desligado (opção interna).
  ipcMain.handle('jogo:abrirLauncherLigado', () => ABRIR_LAUNCHER_LIGADO)
  ipcMain.handle('instalacoes:instalar', (_e, id: unknown, opcoes: unknown) =>
    tentar(() => instalar(id, opcoes, progresso))
  )
  ipcMain.handle('instalacoes:exportarMrpack', (e, id: unknown) =>
    tentar(() => exportarMrpack(id, BrowserWindow.fromWebContents(e.sender)))
  )
  // Fase P5: capturas, ajustes do jogo, atalho e "Testar no meu jogo".
  ipcMain.handle('app:pedidoInicial', () => {
    const id = jogarPendente
    jogarPendente = null
    return id
  })
  ipcMain.handle('capturas:listar', (_e, id: unknown) =>
    tentar(async () => listarCapturas(await pastasDePrints(id)))
  )
  ipcMain.handle('capturas:grande', (_e, id: unknown, nome: unknown) =>
    tentar(async () => capturaGrande(await pastaDePrints(id), nome))
  )
  ipcMain.handle('capturas:copiar', (_e, id: unknown, nome: unknown) =>
    tentar(async () => copiarCaptura(await pastaDePrints(id), nome))
  )
  ipcMain.handle('capturas:mostrar', (_e, id: unknown, nome: unknown) =>
    tentar(async () => mostrarCapturaNaPasta(await pastaDePrints(id), nome))
  )
  ipcMain.handle('capturas:apagar', (_e, id: unknown, nome: unknown) =>
    tentar(async () => apagarCaptura(await pastaDePrints(id), nome))
  )
  ipcMain.handle('capturas:usarComoFundo', (_e, id: unknown, nome: unknown) =>
    tentar(() => usarCapturaComoFundo(id, nome))
  )
  ipcMain.handle('ajustesJogo:salvar', (_e, v: unknown) => tentar(() => salvarAjustesJogo(v)))
  ipcMain.handle('ajustesJogo:launcherOficial', (_e, v: unknown) =>
    tentar(() => definirLauncherOficial(v))
  )
  ipcMain.handle('ajustesJogo:pasta', (e, voltar: unknown) =>
    tentar(() => escolherPastaInstalacoes(BrowserWindow.fromWebContents(e.sender), voltar))
  )
  ipcMain.handle('ajustesJogo:pastaAtual', () => tentar(pastaJogo))
  ipcMain.handle('ajustesJogo:abrirPasta', () =>
    tentar(async () => {
      const pasta = await pastaJogo()
      await mkdir(pasta, { recursive: true })
      const erro = await shell.openPath(pasta)
      if (erro) throw new ErroApp(t('p.index.naoConseguiAbrirAPasta'), erro)
    })
  )
  ipcMain.handle('instalacoes:atalho', (_e, id: unknown) => tentar(() => criarAtalho(id)))
  ipcMain.handle('instalacoes:prepararTeste', (_e, servidorId: unknown) =>
    tentar(() => prepararTeste(servidorId, progresso))
  )
  ipcMain.handle('jogo:dispensar', (_e, id: unknown) => tentar(() => dispensarSessao(id)))
  ipcMain.handle('jogo:status', (_e, id: unknown) => tentar(() => statusDoServidor(id)))
  ipcMain.handle('jogo:memoria', (_e, id: unknown) => tentar(() => memoriaDoJogo(id)))
  ipcMain.handle('jogo:definirMemoria', (_e, id: unknown, ram: unknown) =>
    tentar(() => definirMemoria(id, ram))
  )
  ipcMain.handle('jogo:ligarEJogar', (_e, id: unknown, opcoes: unknown) =>
    tentar(() => preparando(() => ligarServidorEJogar(id, opcoes, progresso)))
  )
  ipcMain.handle('jogo:fundo', (_e, id: unknown, escolha: unknown) =>
    tentar(() => definirFundoInstalacao(id, escolha))
  )
  // Fase V10: fundo do servidor ativo (Painel › Fundo).
  ipcMain.handle('servidor:fundo', () => comServidor(fundoDoServidorAtual))
  ipcMain.handle('servidor:definirFundo', (_e, escolha: unknown) =>
    comServidor((i) => definirFundoServidor(i, escolha))
  )
  ipcMain.handle('jogo:fundoEmTodas', (_e, escolha: unknown) =>
    tentar(() => usarFundoEmTodas(escolha))
  )
  ipcMain.handle('servidores:mensagem', (_e, id: unknown) => tentar(() => lerMensagem(id)))
  ipcMain.handle('servidores:salvarMensagem', (_e, id: unknown, texto: unknown) =>
    tentar(() => salvarMensagem(id, texto))
  )
  ipcMain.handle('ajustesJogo:ocultar', (_e, tipo: unknown, ocultar: unknown) =>
    tentar(() => ocultarAviso(tipo, ocultar))
  )
  // Fase D: downloads manuais (a página oficial abre no navegador; o app só reconhece pelo hash).
  ipcMain.handle('downloads:listar', () => tentar(listarPendencias))
  ipcMain.handle('downloads:procurar', () => tentar(procurar))
  ipcMain.handle('downloads:abrirPagina', (_e, id: unknown) => tentar(() => abrirPagina(id)))
  ipcMain.handle('downloads:escolher', (e, id: unknown) =>
    tentar(() => escolherArquivo(id, BrowserWindow.fromWebContents(e.sender)))
  )
  ipcMain.handle('downloads:conferir', (_e, id: unknown, caminho: unknown) =>
    tentar(() => conferirArquivo(id, caminho))
  )
  ipcMain.handle('downloads:limparProntos', () => tentar(limparProntos))
  ipcMain.handle('servidor:buscarModFaltando', (_e, id: unknown) =>
    tentar(() => buscarModFaltando(id))
  )
  ipcMain.handle('ajustesJogo:pastaDownloads', (e, remover: unknown) =>
    tentar(async () => {
      const r = await mudarPastaDownloads(BrowserWindow.fromWebContents(e.sender), remover)
      await pastasMudaram()
      return r
    })
  )
  iniciarDownloadsManuais().catch(registrarErro('index.ts', 'iniciar os downloads manuais'))
  // Modo do app (Fase M6). Trocar só muda a tela e os serviços: nenhum dado é apagado.
  ipcMain.on('idioma:obter', (e) => {
    if (origemConfiavel(e)) e.returnValue = estadoIdioma()
    else {
      recusarOrigem('idioma:obter', e)
      e.returnValue = null
    }
  })
  ipcMain.handle('idioma:escolher', (_e, valor: unknown) => tentar(() => escolherIdioma(valor)))
  aoMudarIdioma(() => atualizarBandeja())
  ipcMain.handle('modo:estado', () => tentar(async () => (await modoPronto, estadoModo())))
  ipcMain.handle('modo:escolher', (_e, valor: unknown) =>
    tentar(async () => {
      const novo = await escolherModoDoApp(valor, lerEstado())
      if (novo === 'completo') await ligarServicosDoServ()
      else await suspenderServicosDoServ()
      return estadoModo()
    })
  )
  ipcMain.handle('modo:conviteUsado', () => convitePegou())
  ipcMain.handle('aparencia:screenshots', () => tentar(listarScreenshots))
  ipcMain.handle('aparencia:usarScreenshot', (_e, nome: unknown) =>
    tentar(() => usarScreenshotComoFundo(nome))
  )

  ipcMain.handle('backups:alerta', () => comServidor(alertaBackups))
  ipcMain.handle('backups:listar', () => tentar(async () => listarBackups(await exigirServidor())))
  // Passo 61: "Fazer backup" do Início, só com o servidor desligado. null: ainda não há mundo.
  ipcMain.handle('backups:fazer', () =>
    tentar(async () => {
      const i = await exigirServidor()
      return comServidorDesligado(() => compactarMundo(i, undefined, 'manual'))
    })
  )
  // Passo 67 (C2): Limpar backups antigos (a tela confirma antes).
  ipcMain.handle('backups:planejarLimpeza', () => comServidor(planejarLimpeza))
  ipcMain.handle('backups:limparAntigos', (_e, arquivos: unknown) =>
    comServidor((i) => limparAntigos(i, arquivos))
  )
  ipcMain.handle('backups:apagar', (_e, arquivos: unknown, nome: unknown) =>
    comServidor((i) => apagarBackups(i, arquivos, nome))
  )
  // Passo 65 (C3): cópia extra numa pasta escolhida pela pessoa.
  ipcMain.handle('backups:copiaExtra', () => comServidor(estadoCopiaExtra))
  ipcMain.handle('backups:escolherCopiaExtra', (e, ligar: unknown) =>
    comServidor((i) => escolherCopiaExtra(i, BrowserWindow.fromWebContents(e.sender), ligar))
  )
  ipcMain.handle('backups:proteger', (_e, arquivo: unknown, protegido: unknown) =>
    comServidor((i) => protegerBackup(i, arquivo, protegido))
  )
  // Passo 41: mods postos de lado quando travaram o servidor, e o aviso de online-mode=false.
  ipcMain.handle('quarentena:listar', () => comServidor(modsDesativados))
  ipcMain.handle('quarentena:devolver', (_e, arquivo: unknown) =>
    comServidor((i) => devolverMod(i, arquivo))
  )
  ipcMain.handle('online:estado', () => comServidor(estadoOnlineMode))
  ipcMain.handle('online:esconder', () => comServidor(esconderAvisoOnline))
  // Conta Microsoft (prévia): login até o XSTS do Xbox.
  ipcMain.handle('conta:estado', () => tentar(estadoDaConta))
  ipcMain.handle('conta:entrar', () => tentar(entrar))
  ipcMain.handle('conta:sair', () => tentar(sair))
  // Passo 75: área Visual › Skins (as chamadas com o token ficam em skins.ts).
  ipcMain.handle('visual:listar', (_e, reler: unknown) =>
    tentar(() => listarVisual(reler === true))
  )
  ipcMain.handle('visual:guardarDaConta', () => tentar(guardarDaConta))
  ipcMain.handle('visual:adicionarArquivo', () => tentar(adicionarDeArquivo))
  ipcMain.handle('visual:copiarJogador', (_e, nome: unknown) => tentar(() => copiarDeJogador(nome)))
  ipcMain.handle('visual:renomear', (_e, id: unknown, nome: unknown) =>
    tentar(() => renomearSkin(id, nome))
  )
  ipcMain.handle('visual:modelo', (_e, id: unknown, modelo: unknown) =>
    tentar(() => mudarModelo(id, modelo))
  )
  ipcMain.handle('visual:apagar', (_e, id: unknown) => tentar(() => apagarSkin(id)))
  ipcMain.handle('visual:aplicar', (_e, id: unknown) => tentar(() => aplicarSkin(id)))
  ipcMain.handle('visual:padrao', () => tentar(voltarParaPadrao))
  ipcMain.handle('visual:capas', () => tentar(capasDaConta))
  ipcMain.handle('visual:capa', (_e, id: unknown) => tentar(() => escolherCapa(id)))
  ipcMain.handle('backups:restaurar', (_e, arquivo: unknown) =>
    tentar(async () => restaurarBackup(await exigirServidor(), arquivo))
  )

  ipcMain.handle('app:copiar', (_e, texto: unknown) => {
    if (typeof texto === 'string' && texto.length <= 300) clipboard.writeText(texto)
  })

  createWindow()
  criarBandeja({ abrir: abrirJanela, relatar: abrirRelatar, sair: () => app.quit() })
})

// Sair (pela bandeja ou pelo Windows): impede o servidor de ligar, desliga do jeito certo,
// espera o backup terminar e só então fecha. Assim o Java nunca fica rodando sozinho.
let pronto = false
let esperandoParaSair = false
// Passo 64: o Java não fechou 60 s depois do "stop". A janela volta (mesmo da bandeja) com o
// Forçar e o aviso de perda. Cancelar continua esperando; sair de novo mostra o aviso outra vez.
function mostrarJavaTravado(): void {
  abrirJanela()
  avisarTravado('sair')
}
app.on('before-quit', (evento) => {
  saindo = true
  if (pronto) return
  evento.preventDefault()
  if (esperandoParaSair) {
    if (lerConsole().demorou) mostrarJavaTravado()
    return
  }
  esperandoParaSair = true
  impedirLigar()
  void desligarAteDemorar().then((fechou) => fechou || mostrarJavaTravado())
  // Passo 63: sem limite de tempo para o Java salvar o mundo; depois, a tampa volta ao que era.
  desligar()
    .then(esperarTarefas)
    .then(devolverAoSair)
    .finally(() => {
      pronto = true
      app.quit()
    })
})

// Com a bandeja, a janela só fecha de verdade quando o app está saindo.
app.on('window-all-closed', () => {
  if (saindo) app.quit()
})
