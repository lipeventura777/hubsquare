import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type {
  AtualizacoesDisponiveis,
  ErroTela,
  EstadoModo,
  EstadoServidor,
  InfoServidor,
  Instalacao
} from '../../shared/tipos'
import { NOMES_LOADER, NOMES_TIPOS } from '../../shared/tipos'
import { oQueEInstalacao, quandoJogou } from '../../shared/instanciasRegras'
import { AparenciaProvider, useAparencia } from './aparencia/useAparencia'
import { OfertaMinecraft } from './aparencia/OfertaMinecraft'
import { CriarServidor } from './servidores/CriarServidor'
import { Avisos } from './componentes/Avisos'
import {
  IconeAtencao,
  IconeConfiguracoes,
  IconeInstalacoes,
  IconeMundos,
  IconeServidor
} from './icones'
import { PaginaJanela } from './componentes/PaginaJanela'
import { useEnderecoAtivo } from './conexao/useEnderecoAtivo'
import { estadoDoPainel } from '../../shared/painelServidorRegras'
import type { NomeIcone } from './icones/formas'
import { Esqueleto } from './componentes/movimento'
import { Botao, Dialogo, EstadoVazio, PaginaAjustes } from './componentes/ui'
import { MensagemErro } from './componentes/MensagemErro'
import { IconeDoServidor } from './componentes/IconeDoServidor'
import { useIconeAtivo } from './componentes/useIconeAtivo'
import { TelaArquivos } from './arquivos/TelaArquivos'
import { TelaConexao } from './conexao/TelaConexao'
import { TelaConvites } from './conexao/TelaConvites'
import { ConfiguracoesGerais, TelaConfiguracoes } from './configuracoes/TelaConfiguracoes'
import { BarraLateral } from './estrutura/BarraLateral'
import { Divisoes } from './estrutura/CabecalhoPagina'
import { TelaInicio } from './estrutura/TelaInicio'
import { FundoDoApp } from './fundo/Fundo'
import { Tour } from './estrutura/Tour'
import { paradasDoTour } from '../../shared/tourRegras'
import { EscolherIdioma } from './estrutura/EscolherIdioma'
import { voltouDoIdioma } from './idioma'
import { descartarMudancasPendentes, temMudancasPendentes } from './estrutura/mudancasPendentes'
import { precisaConfirmarSaida } from '../../shared/configuracoesRegras'
import {
  CHAVE_ABRIR_SERVIDOR,
  CHAVE_DESTINO,
  CHAVE_INSTALACAO,
  EVENTO_ROTA,
  CHAVE_ROTA,
  recarregarNoServidor,
  EVENTO_ABRIR,
  EVENTO_AREA,
  EVENTO_CRIAR_MODPACK,
  EVENTO_FUNDO_SERVIDOR,
  irPara,
  EVENTO_MODO,
  EVENTO_TOUR,
  guardarConviteParaColar,
  type PedidoDeArea
} from './estrutura/navegar'
import type { Fonte } from '../../shared/fontes'
import { ListaDoServidor } from './configuracoes/Whitelist'
import { TelaJogadores } from './jogadores/TelaJogadores'
import { TelaAutomacao } from './automacao/TelaAutomacao'
import { TelaDesempenho } from './desempenho/TelaDesempenho'
import { TelaCelular } from './integracoes/TelaCelular'
import { TelaMods } from './mods/TelaMods'
import { DownloadsNecessarios } from './mods/DownloadsNecessarios'
import { TelaMundos } from './mundos/TelaMundos'
import { TelaRegistro } from './registro/TelaRegistro'
import { AvisosDeEnergia } from './configuracoes/Energia'
import { useEstadoServidor, useSalvando } from './servidor/comandos'
import { JavaTravado } from './servidor/JavaTravado'
import { TelaServidor } from './servidor/TelaServidor'
import { TelaSkins } from './visual/TelaSkins'
import { CriarModpack } from './servidores/CriarModpack'
import { IntegracaoCurseForge } from './configuracoes/IntegracaoCurseForge'
import { SecaoDoApp } from './configuracoes/ConfiguracoesDoApp'
import { ConfiguracoesDaInstalacao } from './playsquare/ConfiguracoesDaInstalacao'
import { PaginaDeConfiguracoes } from './componentes/ListaConfiguracoes'
import { TelaComandos } from './comandos/TelaComandos'
import { TelaServidores } from './servidores/TelaServidores'
import { TelaSoftware } from './software/TelaSoftware'
import { CapaDaInstalacao, JogarDaInstalacao, TelaInstalacoes } from './playsquare/TelaInstalacoes'
import { VisaoGeralDaInstalacao } from './playsquare/TelaJogar'
import { DialogoDoJogar } from './playsquare/useJogar'
import { TelaServidoresJogo } from './playsquare/TelaServidoresJogo'
import { TelaCapturas } from './playsquare/TelaCapturas'
import { TelaMundosJogo } from './playsquare/TelaMundosJogo'
import { TelaDoJogo } from './playsquare/ConteudoDoJogo'
import { PaginaExplorar } from './mods/PaginaExplorar'
import { AvisoDeCriacao } from './estrutura/AvisoDeCriacao'
import { PaginaCriarDeMod } from './mods/PaginaCriarDeMod'
import {
  EVENTO_CRIACAO,
  EVENTO_TRANSFORMAR_MUNDO,
  definirEscolha,
  escolhaEmAndamento,
  guardarRascunho,
  limparMundoATransformar,
  type EventoDeCriacao,
  type PedidoDeEscolha
} from './estrutura/criacao'
import { lerDestino } from '../../shared/destinoExplorarRegras'
import {
  abasDaPagina,
  areaDaRota,
  barraRecolhida,
  completarRota,
  rotaGuardada,
  deAntigo,
  lerEscolhaDaBarra,
  secoesDa,
  subsDa,
  telaAntiga,
  type PaginaApp,
  type Rota
} from '../../shared/navegacaoRegras'
import { t, tNome } from '../../shared/i18n'

const CHAVE_RECOLHIDA = 'servsquare:barraRecolhida'

// Vitrine dos componentes (#galeria): só em desenvolvimento e no build dos prints (VITE_VITRINE=1).
// Fora deles o import some do build.
const Galeria =
  import.meta.env.DEV || import.meta.env.VITE_VITRINE === '1'
    ? lazy(() => import('./componentes/Galeria'))
    : null

function App(): React.JSX.Element {
  return (
    <AparenciaProvider>
      <FundoDoTema />
      {Galeria && (location.pathname === '/dev/componentes' || location.hash === '#galeria') ? (
        <Suspense>
          <Galeria />
        </Suspense>
      ) : (
        <>
          <Janela />
          {/* O fim do JOGAR aparece em qualquer página (Passo 74b). */}
          <DialogoDoJogar />
        </>
      )}
    </AparenciaProvider>
  )
}

// Passo 53: o fundo animado só existe no tema Minecraft. No Escuro e no Claro ele nem é montado.
function FundoDoTema(): React.JSX.Element | null {
  const { tema } = useAparencia()
  return tema === 'minecraft' ? <FundoDoApp /> : null
}

function lerArmazenado(chave: string): string | null {
  try {
    return localStorage.getItem(chave)
  } catch {
    return null
  }
}
function guardar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor)
  } catch {
    // sem armazenamento: só não lembra na próxima vez
  }
}

// Onde o app abre: no Início. Depois de trocar o idioma, em Configurações › Aparência › Idioma;
// depois de criar, importar ou trocar de servidor, na página dele; em qualquer outra recarga, na
// mesma tela (a sessão some quando o app fecha).
function rotaInicial(): Rota {
  if (voltouDoIdioma) {
    return { pagina: 'Configurações', secao: 'Aparência', sub: 'Idioma / Language' }
  }
  try {
    if (sessionStorage.getItem(CHAVE_ABRIR_SERVIDOR)) {
      sessionStorage.removeItem(CHAVE_ABRIR_SERVIDOR)
      return { pagina: 'Servidor' }
    }
    const salva = sessionStorage.getItem(CHAVE_ROTA)
    if (salva) return rotaGuardada(JSON.parse(salva))
  } catch {
    // sem armazenamento (ou rota ilegível): abre no Início
  }
  return { pagina: 'Início' }
}

// Largura da janela em px CSS (já com o zoom do "Tamanho da interface").
function useLargura(): number {
  const [largura, setLargura] = useState(() => window.innerWidth)
  useEffect(() => {
    const medir = (): void => setLargura(window.innerWidth)
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])
  return largura
}

// Ctrl+B não recolhe a barra enquanto se escreve num campo ou editor.
function escrevendo(alvo: EventTarget | null): boolean {
  const el = alvo as HTMLElement | null
  return !!el?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]')
}

function Janela(): React.JSX.Element {
  const { area, setArea, definirFundoTela, vitrine, definirVitrine } = useAparencia()
  const [rota, setRota] = useState<Rota>(() => completarRota(rotaInicial()))
  // Cada página lembra a última aba enquanto o app está aberto.
  const ultimas = useRef<Partial<Record<PaginaApp, Rota>>>({ [rota.pagina]: rota })
  // undefined: ainda verificando; null: primeira vez, mostra o assistente.
  const [info, setInfo] = useState<InfoServidor | null | undefined>(undefined)
  const [novoJogador, setNovoJogador] = useState(false)
  const [alertaBackups, setAlertaBackups] = useState<string | null>(null)
  const [escolhaBarra, setEscolhaBarra] = useState(() =>
    lerEscolhaDaBarra(lerArmazenado(CHAVE_RECOLHIDA))
  )
  const largura = useLargura()
  // "+ Criar" da tela Servidores abre o assistente por cima de tudo.
  const [criando, setCriando] = useState<false | 'zero' | 'modpack'>(false)
  // Passo 71b: a escolha de um mod para criar uma instalação ou um servidor (Explorar normal).
  const [escolha, setEscolha] = useState<PedidoDeEscolha | null>(null)
  const criandoRef = useRef(criando)
  useEffect(() => {
    criandoRef.current = criando
  }, [criando])
  // Explorar › Modpacks › "Criar servidor com este modpack" já chega com o pack escolhido.
  const [packInicial, setPackInicial] = useState<{ id: string; fonte: Fonte } | undefined>(
    undefined
  )
  const { estado, comErro, demorou } = useEstadoServidor()
  const [atualizacoes, setAtualizacoes] = useState<AtualizacoesDisponiveis | null>(null)
  // "navegacao" remonta a tela, para ela ler a instalação escolhida de novo.
  const [navegacao, setNavegacao] = useState(0)

  // Fase V11: modo vitrine, só na Visão geral da instalação (era o Jogar até o Passo 74). O título
  // recolhe e a barra fica como estava; Esc ou trocar de tela traz o painel de volta.
  const emVitrine = vitrine && rota.pagina === 'Instalação' && rota.aba === 'Visão geral'
  // Passo 62: o tour. Enquanto ele roda a barra fica aberta sem gravar a escolha, então ela volta
  // como estava no fim. O tour termina no Início, que tem "Criar um servidor".
  const [tour, setTour] = useState<{ amigo: boolean; indice: number } | null>(null)
  const convitePendente = useRef<string | null>(null)
  const recolhida = tour ? false : barraRecolhida(escolhaBarra, largura)

  // Passo 57: sair de um grupo com campos não salvos pergunta antes.
  // "depois" roda só quando a troca acontece (o atalho relê o servidor e remonta a tela).
  const [saida, setSaida] = useState<{ rota: Rota; depois?: () => void } | null>(null)
  const rotaAtual = useRef(rota)
  useEffect(() => {
    rotaAtual.current = rota
  }, [rota])
  const ir = useCallback(
    (nova: Rota, forcar = false, depois?: () => void): void => {
      const r = completarRota(nova)
      if (!forcar && precisaConfirmarSaida(temMudancasPendentes(), rotaAtual.current, r)) {
        setSaida({ rota: r, depois })
        return
      }
      definirVitrine(false) // trocar de tela mostra o painel
      ultimas.current[r.pagina] = r
      if (r.pagina === 'Servidor' && r.aba === 'Jogadores') setNovoJogador(false)
      setRota(r)
      depois?.()
    },
    [definirVitrine]
  )

  // Recarregar o app volta à mesma tela.
  useEffect(() => {
    try {
      sessionStorage.setItem(CHAVE_ROTA, JSON.stringify(rota))
    } catch {
      // sem armazenamento: recarregar volta ao Início
    }
  }, [rota])

  // A área (cores, fundo e a transição de área) segue a página.
  useEffect(() => {
    const nova = areaDaRota(rota, area)
    if (nova !== area) setArea(nova)
  }, [rota, area, setArea])

  // Selos de atualização em Configurações › Versão e loader e em Conteúdo (Fase 21).
  useEffect(() => {
    window.api.lerAtualizacoes().then((r) => r.ok && setAtualizacoes(r.valor))
    return window.api.aoMudarAtualizacoes(setAtualizacoes)
  }, [])

  // Fase P5: atalhos entre as áreas e o atalho da área de trabalho (abre o Jogar da instalação).
  // Os nomes de tela antigos continuam valendo (deAntigo).
  useEffect(() => {
    const irPedido = (e: Event): void => {
      const { area: a, pagina: p } = (e as CustomEvent<PedidoDeArea>).detail
      ir(deAntigo(a, p), false, () => {
        // O atalho pode ter trocado o servidor ativo: relê.
        if (a === 'serv')
          window.api.servidorAtual().then((r) => r.ok && r.valor && setInfo(r.valor))
        setNavegacao((n) => n + 1)
      })
    }
    const jogar = (id: string): void => irPara({ area: 'play', pagina: 'Jogar', instalacaoId: id })
    window.addEventListener(EVENTO_AREA, irPedido)
    window.api.pedidoInicial().then((id) => id && jogar(id))
    const parar = window.api.aoAbrirJogar(jogar)
    // Convite aberto com o app já aberto (Fase M6): Instalações com ele colado.
    const pararConvite = window.api.aoConvite((texto) => {
      guardarConviteParaColar(texto)
      irPara({ area: 'play', pagina: 'Instalações' })
    })
    return () => {
      window.removeEventListener(EVENTO_AREA, irPedido)
      parar()
      pararConvite()
    }
  }, [ir])

  // Modo do app (Fase M6): boas-vindas na primeira vez; no amigo, só o PlaySquare.
  const [modoApp, setModoApp] = useState<EstadoModo | undefined>(undefined)
  // Lê o modo uma vez só, na abertura. A primeira abertura grava o modo: uma segunda leitura (o efeito
  // de baixo roda de novo quando "ir" muda) já acharia o modo gravado e não começaria o tour.
  useEffect(() => {
    // Com a pergunta do idioma na tela, espera: a escolha recarrega a janela e o tour vem depois.
    if (window.api.idioma.perguntar) return
    window.api.estadoModo().then(async (r) => {
      if (!r.ok) return setModoApp({ modo: 'completo', sugerirAmigo: false, convite: null })
      // Primeira abertura (sem modo-app.json): grava o modo completo já, para fechar no meio do tour
      // contar como visto, e começa o tour. O convite que abriu o app fica para depois dele.
      if (r.valor.modo === null) {
        const escolhido = await window.api.escolherModoApp('completo')
        convitePendente.current = r.valor.convite
        setTour({ amigo: false, indice: 0 })
        return setModoApp(escolhido.ok ? escolhido.valor : { ...r.valor, modo: 'completo' })
      }
      setModoApp(r.valor)
      // Já escolhido e aberto por um convite: Instalações com ele colado.
      if (r.valor.modo && r.valor.convite) {
        guardarConviteParaColar(r.valor.convite)
        irPara({ area: 'play', pagina: 'Instalações' })
      }
    })
  }, [])
  useEffect(() => {
    const mudou = (e: Event): void => {
      const novo = (e as CustomEvent<EstadoModo>).detail
      setModoApp(novo)
      // No amigo, fica onde o modo é trocado (fim de Configurações › Aparência); no completo, o servidor.
      ir(
        novo.modo === 'amigo'
          ? { pagina: 'Configurações', secao: 'Aparência', sub: 'Modo do app' }
          : { pagina: 'Servidor', aba: 'Visão geral' }
      )
    }
    window.addEventListener(EVENTO_MODO, mudou)
    return () => window.removeEventListener(EVENTO_MODO, mudou)
  }, [ir])
  const amigo = modoApp?.modo === 'amigo'

  // Configurações › Ajuda e problemas › Rever o tour.
  useEffect(() => {
    const rever = (): void => setTour({ amigo, indice: 0 })
    window.addEventListener(EVENTO_TOUR, rever)
    return () => window.removeEventListener(EVENTO_TOUR, rever)
  }, [amigo])

  // Outras telas pedem para abrir uma página pelo nome antigo (ex.: o card de atualizações).
  useEffect(() => {
    const abrir = (e: Event): void => {
      const { pagina: p, aba } = (e as CustomEvent<{ pagina: string; aba?: string }>).detail
      ir(deAntigo('serv', p, aba))
    }
    window.addEventListener(EVENTO_ABRIR, abrir)
    // Passo 60: uma rota nova direto (o Explorar travado do Adicionar conteúdo).
    const irRota = (e: Event): void => ir((e as CustomEvent<Rota>).detail)
    window.addEventListener(EVENTO_ROTA, irRota)
    return () => {
      window.removeEventListener(EVENTO_ABRIR, abrir)
      window.removeEventListener(EVENTO_ROTA, irRota)
    }
  }, [ir])

  // Passo 71b: abrir, cancelar e concluir a escolha de um mod para criar uma instalação ou servidor.
  useEffect(() => {
    const fim = (): PedidoDeEscolha | null => {
      const antes = escolhaEmAndamento()
      definirEscolha(null)
      setEscolha(null)
      descartarMudancasPendentes()
      return antes
    }
    const tratar = (e: Event): void => {
      const ev = (e as CustomEvent<EventoDeCriacao>).detail
      if (ev.acao === 'abrir') {
        const pedido = {
          ...ev.pedido,
          voltar: rotaAtual.current,
          daSobreposicao: criandoRef.current === 'zero'
        }
        definirEscolha(pedido)
        setEscolha(pedido)
        setCriando(false)
        ir(
          {
            pagina: 'Explorar',
            aba: pedido.alvo === 'servidor' ? 'servidor' : 'jogo',
            secao: 'criar'
          },
          true
        )
      } else if (ev.acao === 'pronto') {
        fim()
        if (!ev.instalacaoId) return ir({ pagina: 'Instalações' }, true)
        try {
          localStorage.setItem(CHAVE_INSTALACAO, ev.instalacaoId)
        } catch {
          // sem armazenamento: abre na primeira instalação
        }
        ir({ pagina: 'Instalação' }, true, () => setNavegacao((n) => n + 1))
      } else {
        const antes = fim()
        if (antes?.voltar) ir(antes.voltar, true)
        if (antes?.daSobreposicao) setCriando('zero')
      }
    }
    window.addEventListener(EVENTO_CRIACAO, tratar)
    return () => window.removeEventListener(EVENTO_CRIACAO, tratar)
  }, [ir])

  // Sair da escolha pela barra lateral desiste da criação (o rascunho do servidor vai junto).
  useEffect(() => {
    if (escolha && !(rota.pagina === 'Explorar' && rota.secao === 'criar')) {
      definirEscolha(null)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a rota saiu da escolha
      setEscolha(null)
      guardarRascunho(null)
    }
  }, [escolha, rota])

  // Passo 77: "Transformar em servidor" (aba Mundos da instalação) abre a página Criar servidor.
  useEffect(() => {
    const abrir = (): void => setCriando('zero')
    window.addEventListener(EVENTO_TRANSFORMAR_MUNDO, abrir)
    return () => window.removeEventListener(EVENTO_TRANSFORMAR_MUNDO, abrir)
  }, [])

  useEffect(() => {
    const criar = (e: Event): void => {
      setPackInicial((e as CustomEvent<{ id: string; fonte: Fonte }>).detail)
      setCriando('modpack')
    }
    window.addEventListener(EVENTO_CRIAR_MODPACK, criar)
    return () => window.removeEventListener(EVENTO_CRIAR_MODPACK, criar)
  }, [])

  useEffect(() => {
    // Se der erro ao ler, segue para o app: a página do servidor mostra o erro com "Ver detalhes".
    window.api.servidorAtual().then((r) => setInfo(r.ok ? r.valor : undefined))
  }, [])

  // Fase V10: nas páginas de um servidor, o fundo próprio dele. Relê ao trocar de servidor, de
  // página ou de área e quando a Visão geral muda o fundo.
  const telaDoServidor =
    !!info &&
    (rota.pagina === 'Servidor' || (rota.pagina === 'Explorar' && rota.aba === 'servidor'))
  useEffect(() => {
    if (!telaDoServidor) return definirFundoTela(null)
    let vivo = true
    const ler = (): void =>
      void window.api
        .fundoDoServidor()
        .then((r) => vivo && definirFundoTela(r.ok ? r.valor.efetivo : null))
    ler()
    window.addEventListener(EVENTO_FUNDO_SERVIDOR, ler)
    return () => {
      vivo = false
      window.removeEventListener(EVENTO_FUNDO_SERVIDOR, ler)
    }
  }, [telaDoServidor, info?.id, definirFundoTela])

  useEffect(() => {
    if (!emVitrine) return
    const tecla = (e: KeyboardEvent): void => {
      // Esc de um diálogo ou menu aberto é dele (fecha o diálogo), não da vitrine.
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('dialog[open], :popover-open')) return
      definirVitrine(false)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [emVitrine, definirVitrine])

  // Selo ⚠ em Mundos e backups: o último backup falhou ou ainda não há nenhum.
  useEffect(() => {
    const ver = (): void => {
      window.api.alertaBackups().then((r) => setAlertaBackups(r.ok ? r.valor : null))
    }
    ver()
    return window.api.aoMudarBackups(ver)
  }, [])

  // Ponto de novidade em Jogadores quando alguém entra e a pessoa está em outra tela.
  useEffect(
    () =>
      window.api.aoAvisoJogador((aviso) => {
        if (aviso.tipo === 'entrou') setNovoJogador(true)
      }),
    []
  )

  const alternarRecolhida = useCallback((): void => {
    const nova = !barraRecolhida(escolhaBarra, window.innerWidth)
    guardar(CHAVE_RECOLHIDA, nova ? '1' : '0')
    setEscolhaBarra(nova)
  }, [escolhaBarra])

  // Ctrl+B recolhe e abre a barra (o mesmo atalho de editores como o VS Code). Durante o tour não:
  // a barra fica aberta e a escolha de antes volta no fim.
  const emTour = tour !== null
  useEffect(() => {
    if (emTour) return
    const tecla = (e: KeyboardEvent): void => {
      if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.key.toLowerCase() !== 'b') return
      if (e.defaultPrevented || escrevendo(e.target)) return
      e.preventDefault()
      alternarRecolhida()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [alternarRecolhida, emTour])

  if (window.api.idioma.perguntar) return <EscolherIdioma />
  if (modoApp === undefined) return <div className="h-screen" />
  // O assistente abre só pelo "Criar" (Início ou Servidores). Sem servidor, o app fica no Início.
  if (criando) {
    return (
      // A página Criar servidor não tem barra lateral e usa só o fundo do app.
      <div className="flex h-screen overflow-clip bg-app text-texto">
        {criando === 'modpack' ? (
          <CriarModpack
            projetoInicial={packInicial}
            aoConcluir={recarregarNoServidor}
            aoCancelar={() => {
              setPackInicial(undefined)
              setCriando(false)
            }}
          />
        ) : (
          <CriarServidor
            // O servidor novo vira o ativo; recarregar faz todas as telas lerem ele.
            aoConcluir={() => {
              limparMundoATransformar()
              recarregarNoServidor()
            }}
            aoCancelar={() => {
              limparMundoATransformar()
              setCriando(false)
            }}
          />
        )}
        <OfertaMinecraft />
      </div>
    )
  }

  // Pela barra lateral: a página com a última aba vista. Explorar abre sempre fora do modo travado,
  // no último destino escolhido por aqui (Passo 60).
  // forcar: o tour troca de tela sem perguntar sobre campos não salvos (nada de diálogo nele).
  function irPagina(p: PaginaApp, forcar = false): void {
    if (p === 'Explorar') {
      const servidor = lerDestino(lerArmazenado(CHAVE_DESTINO))?.tipo === 'servidor'
      return ir(
        { pagina: 'Explorar', aba: servidor && !amigo && info ? 'servidor' : 'jogo' },
        forcar
      )
    }
    ir(ultimas.current[p] ?? { pagina: p }, forcar)
  }

  // Fim do tour (Começar, Pular, Esc): a janela volta a responder na hora e fica no Início.
  function fecharTour(): void {
    setTour(null)
    ir({ pagina: 'Início' }, true)
    // Aberto por um convite: fica guardado e Instalações abre com ele colado.
    if (convitePendente.current) {
      guardarConviteParaColar(convitePendente.current)
      convitePendente.current = null
    }
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-nav="Início"]')?.focus())
  }
  const paradas = tour ? paradasDoTour(tour.amigo) : []

  const marcas = {
    novidade: (
      <span className="h-1.5 w-1.5 rounded-full bg-destaque">
        <span className="sr-only">{t('barraLateral.novidade')}</span>
      </span>
    ),
    alerta: (texto: string) => (
      <span title={texto} className="text-aviso">
        <IconeAtencao className="h-3.5 w-3.5" />
        <span className="sr-only">{texto}</span>
      </span>
    )
  }
  const marcasDoServidor = {
    abas: {
      Jogadores: novoJogador ? marcas.novidade : undefined,
      'Mundos e backups': alertaBackups ? marcas.alerta(alertaBackups) : undefined,
      Conteúdo: atualizacoes?.mods || atualizacoes?.modpack ? marcas.novidade : undefined,
      Configurações: atualizacoes?.build || atualizacoes?.minecraft ? marcas.novidade : undefined
    } as Partial<Record<string, React.ReactNode>>,
    secoes: {
      'Cópias de segurança': alertaBackups ? marcas.alerta(alertaBackups) : undefined,
      Atualizações: atualizacoes?.mods || atualizacoes?.modpack ? marcas.novidade : undefined,
      'Versão e loader':
        atualizacoes?.build || atualizacoes?.minecraft ? marcas.novidade : undefined
    } as Partial<Record<string, React.ReactNode>>
  }

  const acoes = {
    aoCriar: setCriando,
    aoAbrirPainel: () => ir({ pagina: 'Servidor', aba: 'Visão geral' })
  }

  return (
    <div
      className="flex h-screen bg-app text-texto"
      data-vitrine={emVitrine || undefined}
      inert={tour !== null}
    >
      <BarraLateral
        rota={rota}
        aoIr={irPagina}
        recolhida={recolhida}
        aoRecolher={alternarRecolhida}
        amigo={amigo}
        estado={estado}
      />
      {/* key: remonta a página quando um atalho troca a instalação ou o servidor. */}
      <div key={navegacao} className="flex min-w-0 flex-1 flex-col">
        <Conteudo
          rota={rota}
          tela={(r) => (
            <Pagina
              rota={r}
              ir={ir}
              info={info ?? null}
              estado={estado}
              comErro={comErro}
              demorou={demorou}
              amigo={amigo}
              emVitrine={emVitrine}
              marcas={marcasDoServidor}
              acoes={acoes}
            />
          )}
        />
      </div>
      <Avisos />
      <JavaTravado />
      <DownloadsNecessarios />
      {tour === null && <OfertaMinecraft />}
      {tour && (
        <Tour
          paradas={paradas}
          indice={tour.indice}
          aoMudar={(indice) => setTour({ ...tour, indice })}
          aoIr={(p) => irPagina(p, true)}
          aoFechar={fecharTour}
        />
      )}
      <Dialogo
        aberto={saida !== null}
        titulo={t('configuracoes.sairSemSalvar')}
        aoCancelar={() => setSaida(null)}
        rotuloCancelar={t('configuracoes.continuarEditando')}
        acao={{
          rotulo: t('configuracoes.sairSemSalvarAcao'),
          variante: 'perigo',
          aoClicar: () => {
            const destino = saida
            setSaida(null)
            descartarMudancasPendentes()
            if (destino) ir(destino.rota, true, destino.depois)
          }
        }}
      >
        <p className="text-corpo">{t('configuracoes.sairSemSalvarTexto')}</p>
      </Dialogo>
    </div>
  )
}

// Troca de página (seção 8, Passo 59): a tela nova monta na hora do clique, no lugar da antiga, e
// só clareia (.anim-pagina). Nada fica por cima nem espera dados. A chave diz qual é a página:
// mudar só a seção de uma lista de Configurações atualiza a mesma página, e o foco fica na lista.
function Conteudo({
  rota,
  tela
}: {
  rota: Rota
  tela: (r: Rota) => React.ReactNode
}): React.JSX.Element {
  const lista = rota.pagina === 'Configurações' || rota.aba === 'Configurações'
  return (
    // overflow-clip (e não hidden): o navegador não consegue rolar este contêiner sozinho ao focar algo.
    <main
      data-testid="conteudo"
      className="vidro-painel moldura relative flex min-h-0 flex-1 flex-col overflow-clip"
    >
      <div
        key={JSON.stringify(lista ? { ...rota, secao: undefined } : rota)}
        className="anim-pagina relative flex min-h-0 flex-1 flex-col"
      >
        {tela(rota)}
      </div>
    </main>
  )
}

interface AcoesTela {
  aoCriar: (modo: 'zero' | 'modpack') => void
  aoAbrirPainel: () => void
}

interface PropsPagina {
  rota: Rota
  ir: (r: Rota) => void
  info: InfoServidor | null
  estado: EstadoServidor
  comErro: boolean
  demorou: boolean
  amigo: boolean
  emVitrine: boolean
  marcas: {
    abas: Partial<Record<string, React.ReactNode>>
    secoes: Partial<Record<string, React.ReactNode>>
  }
  acoes: AcoesTela
}

// Cada página do mapa novo (ESPEC-UI seção 2). Até os Passos 55 a 57, o corpo é a tela de antes.
function Pagina(p: PropsPagina): React.JSX.Element {
  const { rota, ir, acoes } = p
  switch (rota.pagina) {
    case 'Início':
      return (
        <TelaInicio
          amigo={p.amigo}
          aoAbrirServidor={acoes.aoAbrirPainel}
          aoCriarServidor={() => acoes.aoCriar('zero')}
        />
      )
    case 'Servidores':
      return <TelaServidores aoCriar={acoes.aoCriar} aoAbrirPainel={acoes.aoAbrirPainel} />
    case 'Instalações':
      return <TelaInstalacoes />
    case 'Servidor':
      return <PaginaServidor {...p} />
    case 'Instalação':
      return <PaginaInstalacao rota={rota} ir={ir} />
    case 'Explorar':
      if (rota.secao === 'criar' && escolhaEmAndamento()) {
        return <PaginaCriarDeMod pedido={escolhaEmAndamento()!} />
      }
      return (
        <PaginaExplorar
          // Destino novo (ou sair do travado): a página lê de novo o destino lembrado.
          key={`${rota.aba ?? ''}|${rota.secao ?? ''}`}
          rota={rota}
          ir={ir}
          info={p.info}
          amigo={p.amigo}
        />
      )
    case 'Visual':
      return <TelaSkins />
    case 'Configurações':
      return (
        <PaginaDeConfiguracoes
          rotulo={tNome('Configurações')}
          secoes={secoesDa(rota)}
          ativa={rota.secao}
          aoEscolher={(secao) => ir({ pagina: 'Configurações', secao })}
          janela={{
            icone: <IconeConfiguracoes />,
            titulo: tNome('Configurações'),
            icones: ICONES_DAS_SECOES,
            status: (
              <span className="flex-1">
                {subsDa(rota).length
                  ? t('configuracoes.statusGrupos', {
                      secao: tNome(rota.secao ?? ''),
                      count: subsDa(rota).length
                    })
                  : tNome(rota.secao ?? '')}
              </span>
            )
          }}
        >
          <SecaoDoApp key={rota.secao} secao={rota.secao ?? ''} grupo={rota.sub} />
        </PaginaDeConfiguracoes>
      )
  }
}

// Ícones da lista de seções das Configurações do app (Passo 74, Bancada 95).
const ICONES_DAS_SECOES: Partial<Record<string, NomeIcone>> = {
  Aparência: 'olho',
  Jogo: 'instalacoes',
  'Pastas e downloads': 'arquivos',
  'Conta Microsoft': 'jogadores',
  Atualizações: 'recarregar',
  'Ajuda e problemas': 'atencao'
}

// Corpo de uma rota: a tela de hoje que desenha aquele lugar.
function CorpoAntigo({ rota, acoes }: { rota: Rota; acoes: AcoesTela }): React.JSX.Element {
  const antiga = telaAntiga(rota)
  if (!antiga) {
    return (
      <EmBreve
        icone={rota.pagina === 'Instalação' ? <IconeMundos /> : <IconeConfiguracoes />}
        titulo={tNome(rota.aba ?? rota.pagina)}
      />
    )
  }
  if (antiga.area === 'play') return <TelaPlay pagina={antiga.pagina} />
  return <Tela pagina={antiga.pagina} aba={antiga.aba ?? ''} {...acoes} />
}

// ---------- Página do servidor ----------

const ESTADO_SERVIDOR: Record<EstadoServidor | 'erro', string> = {
  desligado: t('barraLateral.desligado'),
  ligando: t('barraLateral.ligando'),
  ligado: t('telaServidores.ligado'),
  desligando: t('barraLateral.desligando'),
  erro: t('barraLateral.erro')
}

// Barra de status da página do servidor: o estado em frase curta (Passo 74b).
const STATUS_SERVIDOR: Record<ReturnType<typeof estadoDoPainel> | 'erro', string> = {
  desligado: t('servidorJanela.statusDesligado'),
  ligando: t('servidorJanela.statusLigando'),
  ligado: t('servidorJanela.statusLigado'),
  salvando: t('servidorJanela.statusSalvando'),
  desligando: t('servidorJanela.statusDesligando'),
  erro: t('servidorJanela.statusErro')
}

function PaginaServidor(p: PropsPagina): React.JSX.Element {
  const { rota, ir, info, estado, comErro, marcas, acoes } = p
  const icone = useIconeAtivo(info?.id)
  const salvando = useSalvando()
  const painel = estadoDoPainel(estado, salvando)
  const status = comErro && estado === 'desligado' ? 'erro' : estado
  const titulo = info?.nome ?? tNome('Servidor')
  const configuracoes = rota.aba === 'Configurações'
  const divisoes = secoesDa(rota)
  // No Console › Ao vivo, Ligar, Reiniciar e Desligar ficam no painel da TV (Passo 74b).
  const naTv = rota.aba === 'Console' && (rota.secao ?? 'Ao vivo') === 'Ao vivo'
  const pagina = (corpoDaAba: React.ReactNode): React.JSX.Element => (
    <PaginaJanela
      icone={<IconeServidor />}
      caminho={[{ nome: tNome('Servidores'), aoClicar: () => ir({ pagina: 'Servidores' }) }]}
      titulo={titulo}
      canto={info && `${NOMES_TIPOS[info.tipo]} ${info.versao}`}
      capa={info && <IconeDoServidor icone={icone} nome={info.nome} tam={52} />}
      detalhe={
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 ${
              status === 'ligado'
                ? painel === 'salvando'
                  ? 'bg-(--luz-azul)'
                  : 'bg-sucesso'
                : status === 'erro'
                  ? 'bg-perigo'
                  : status === 'desligado'
                    ? 'bg-texto-suave'
                    : 'bg-aviso'
            }`}
          />
          {painel === 'salvando' ? t('barraLateral.salvando') : ESTADO_SERVIDOR[status]}
        </span>
      }
      acoes={
        info && (
          <>
            <CopiarEndereco estado={estado} />
            {/* Na TV o painel tem Desligar; o Forçar desligamento (60 s) continua aqui. */}
            {(!naTv || (estado === 'desligando' && p.demorou)) && (
              <LigarOuDesligar estado={estado} demorou={p.demorou} />
            )}
          </>
        )
      }
      abas={abasDaPagina('Servidor').map((id) => ({
        id,
        nome: tNome(id),
        marca: marcas.abas[id]
      }))}
      aba={rota.aba}
      aoEscolherAba={(aba) => ir({ pagina: 'Servidor', aba })}
      status={
        <span className="flex-1" data-testid="status-servidor">
          {STATUS_SERVIDOR[status === 'ligado' ? painel : status]}
        </span>
      }
    >
      <AvisosDeEnergia />
      <AvisoDeCriacao />
      {corpoDaAba}
    </PaginaJanela>
  )
  const corpo = <CorpoAntigo rota={rota} acoes={acoes} />
  if (configuracoes) {
    // Geral e Automação são listas de opções; o resto (Versão e loader, Conexão, Integrações,
    // Proibidos) são fluxos e mostram a tela de antes, com as divisões em abas.
    const lista =
      rota.secao === 'Geral' ? (
        <ConfiguracoesGerais />
      ) : rota.secao === 'Automação' ? (
        <TelaAutomacao />
      ) : (
        corpo
      )
    return pagina(
      <PaginaDeConfiguracoes
        rotulo={tNome('Configurações')}
        secoes={divisoes}
        ativa={rota.secao}
        aoEscolher={(secao) => ir({ ...rota, secao, sub: undefined })}
        marcas={marcas.secoes}
        divisoes={
          subsDa(rota).length > 1 && (
            <Divisoes
              rotulo={tNome(rota.secao ?? '')}
              divisoes={subsDa(rota)}
              ativa={rota.sub}
              aoEscolher={(sub) => ir({ ...rota, sub })}
            />
          )
        }
      >
        {lista}
      </PaginaDeConfiguracoes>
    )
  }
  return pagina(
    <>
      {/* Passo 75: na TV, os botões de canal do painel fazem as vezes dos chips. */}
      {!naTv && (divisoes.length > 1 || subsDa(rota).length > 1) && (
        <div className="flex shrink-0 flex-col gap-3 px-2.5 pt-2.5">
          <Divisoes
            rotulo={tNome(rota.aba ?? '')}
            divisoes={divisoes}
            ativa={rota.secao}
            aoEscolher={(secao) => ir({ ...rota, secao, sub: undefined })}
            marcas={marcas.secoes}
          />
          <Divisoes
            rotulo={tNome(rota.secao ?? '')}
            divisoes={subsDa(rota)}
            ativa={rota.sub}
            aoEscolher={(sub) => ir({ ...rota, sub })}
          />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col">{corpo}</div>
    </>
  )
}

// Copiar endereço (Passo 74b): copia o endereço da conexão ativa. Desligado, não há endereço.
function CopiarEndereco({ estado }: { estado: EstadoServidor }): React.JSX.Element {
  const { endereco, aviso } = useEnderecoAtivo(estado === 'ligado')
  const [copiado, setCopiado] = useState(false)
  const pronto = estado === 'ligado' && !!endereco
  return (
    <Botao
      data-testid="copiar-endereco"
      disabled={!pronto}
      title={pronto ? endereco! : aviso || t('servidorJanela.semEndereco')}
      onClick={async () => {
        if (!endereco) return
        await window.api.copiar(endereco)
        setCopiado(true)
        setTimeout(() => setCopiado(false), 2000)
      }}
    >
      {copiado ? t('servidorJanela.copiado') : t('servidorJanela.copiarEndereco')}
    </Botao>
  )
}

// Passo 63: desligando, o botão diz o motivo (o Java está salvando o mundo) e não aceita clique.
// O Ligar volta sozinho quando o Java termina.
const ROTULO_LIGAR: Record<EstadoServidor, string> = {
  desligado: t('barraDeAcao.ligar'),
  ligando: t('barraDeAcao.ligando'),
  ligado: t('barraDeAcao.desligar'),
  desligando: t('barraDeAcao.desligandoSalvando')
}

// LIGAR quando desligado (primário), Desligar quando ligado.
function LigarOuDesligar({
  estado,
  demorou
}: {
  estado: EstadoServidor
  demorou: boolean
}): React.JSX.Element {
  const [erro, setErro] = useState<ErroTela | null>(null)
  const ligado = estado === 'ligado' || estado === 'desligando'
  const ocupado = estado === 'ligando' || estado === 'desligando'
  const podeForcar = estado === 'desligando' && demorou
  return (
    <>
      {/* Passo 63: depois de 60 s desligando, a pessoa decide se força. O app nunca força sozinho. */}
      {podeForcar && <ForcarDesligamento aoErrar={setErro} />}
      <Botao
        data-testid="ligar-desligar"
        variante={ligado ? 'secundario' : 'primario'}
        carregando={ocupado}
        onClick={async () => {
          const r = await (ligado ? window.api.desligar() : window.api.ligar())
          if (!r.ok) setErro(r.erro)
        }}
      >
        {/* Passo 58: o nome da ação, como no mockup (antes ficava na barra de ação da Visão geral). */}
        {ROTULO_LIGAR[estado]}
      </Botao>
      <Dialogo
        aberto={!!erro}
        titulo={t('barraLateral.naoDeuCerto')}
        aoCancelar={() => setErro(null)}
        acao={{ rotulo: t('barraLateral.ok'), aoClicar: () => setErro(null) }}
      >
        {erro && <MensagemErro erro={erro} />}
      </Dialogo>
    </>
  )
}

// Só existe enquanto dá para forçar: se o Java fechar antes da confirmação, o diálogo some junto
// e não reaparece sozinho num próximo desligamento.
function ForcarDesligamento({ aoErrar }: { aoErrar: (erro: ErroTela) => void }): React.JSX.Element {
  const [confirmar, setConfirmar] = useState(false)
  return (
    <>
      <span className="text-secundario text-texto-suave">{t('barraDeAcao.demorando')}</span>
      <Botao data-testid="forcar-desligamento" onClick={() => setConfirmar(true)}>
        {t('barraDeAcao.forcar')}
      </Botao>
      <Dialogo
        aberto={confirmar}
        titulo={t('barraDeAcao.forcarTitulo')}
        aoCancelar={() => setConfirmar(false)}
        acao={{
          rotulo: t('barraDeAcao.forcar'),
          variante: 'perigo',
          aoClicar: async () => {
            setConfirmar(false)
            const r = await window.api.forcarDesligamento()
            if (!r.ok) aoErrar(r.erro)
          }
        }}
      >
        <p className="text-corpo">{t('barraDeAcao.forcarAviso')}</p>
      </Dialogo>
    </>
  )
}

// ---------- Página da instalação ----------

// "Jogada há 3 dias" contado de agora.
const jogadaHa = (iso: string | null): string => quandoJogou(iso, Date.now())

function lerInstalacaoEscolhida(): string | null {
  return lerArmazenado(CHAVE_INSTALACAO)
}

// A lista de instalações e a escolhida (a mesma chave que o Jogar e o Conteúdo usam).
function useInstalacoes(): {
  lista: Instalacao[] | null
  escolhida: Instalacao | null
  definida: boolean // a pessoa já escolheu uma (ou só existe uma)
  escolher: (id: string) => void
  recarregar: () => Promise<void>
} {
  const [lista, setLista] = useState<Instalacao[] | null>(null)
  const [id, setId] = useState(lerInstalacaoEscolhida)
  const recarregar = useCallback(async (): Promise<void> => {
    const r = await window.api.listarInstalacoes()
    setLista(r.ok ? r.valor : [])
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura da lista
    void recarregar()
  }, [recarregar])
  return {
    lista,
    escolhida: lista?.find((i) => i.id === id) ?? lista?.[0] ?? null,
    definida: !!lista && (lista.length === 1 || lista.some((i) => i.id === id)),
    escolher: (novo) => {
      guardar(CHAVE_INSTALACAO, novo)
      setId(novo)
    },
    recarregar
  }
}

function PaginaInstalacao({ rota, ir }: { rota: Rota; ir: (r: Rota) => void }): React.JSX.Element {
  const { lista, escolhida, recarregar } = useInstalacoes()
  // Passo 74b (Bancada 95): a página numa janela, como a do servidor. No cabeçalho, a capa, o nome,
  // a memória e quando foi jogada, Abrir a pasta e o JOGAR. Na Visão geral o JOGAR fica no
  // destaque (um só por tela, com o andamento).
  return (
    <PaginaJanela
      icone={<IconeInstalacoes />}
      caminho={[{ nome: tNome('Instalações'), aoClicar: () => ir({ pagina: 'Instalações' }) }]}
      titulo={escolhida?.nome ?? tNome('Instalação')}
      canto={escolhida && `${NOMES_LOADER[escolhida.loader]} ${escolhida.versao}`}
      capa={escolhida && <CapaDaInstalacao i={escolhida} />}
      detalhe={
        escolhida &&
        t('paginaInstalacao.detalhe', {
          gb: escolhida.ram,
          quando: jogadaHa(escolhida.ultimoUso)
        })
      }
      acoes={
        escolhida && (
          <>
            <Botao onClick={() => void window.api.abrirPastaInstalacao(escolhida.id)}>
              {t('paginaInstalacao.abrirAPasta')}
            </Botao>
            {rota.aba !== 'Visão geral' && (
              <JogarDaInstalacao key={escolhida.id} i={escolhida} aoMudar={recarregar} />
            )}
          </>
        )
      }
      abas={abasDaPagina('Instalação').map((id) => ({ id, nome: tNome(id) }))}
      aba={rota.aba}
      aoEscolherAba={(aba) => ir({ pagina: 'Instalação', aba })}
      status={
        escolhida && (
          <span className="flex-1" data-testid="status-instalacao">
            {oQueEInstalacao(escolhida.origem, escolhida.mods)}
          </span>
        )
      }
    >
      {lista === null ? (
        <Carregando />
      ) : (
        <CorpoInstalacao
          key={escolhida?.id ?? ''}
          rota={rota}
          instalacao={escolhida}
          lista={lista}
          ir={ir}
          aoMudar={recarregar}
        />
      )}
    </PaginaJanela>
  )
}

function CorpoInstalacao({
  rota,
  instalacao,
  lista,
  ir,
  aoMudar
}: {
  rota: Rota
  instalacao: Instalacao | null
  lista: Instalacao[]
  ir: (r: Rota) => void
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  const instalacaoId = instalacao?.id
  if (rota.aba === 'Configurações') {
    return (
      <PaginaDeConfiguracoes
        rotulo={tNome('Configurações')}
        secoes={secoesDa(rota)}
        ativa={rota.secao}
        aoEscolher={(secao) => ir({ ...rota, secao })}
      >
        <ConfiguracoesDaInstalacao instalacao={instalacao} aoMudar={aoMudar} />
      </PaginaDeConfiguracoes>
    )
  }
  // Passo 77: os mundos do singleplayer da instalação.
  if (rota.aba === 'Mundos' && instalacao) return <TelaMundosJogo instalacao={instalacao} />
  const antiga = telaAntiga(rota)
  switch (antiga && 'pagina' in antiga ? antiga.pagina : null) {
    case 'Conteúdo':
      return <TelaDoJogo tela="Conteúdo" instalacaoId={instalacaoId} />
    case 'Servidores':
      // Visão geral (Passo 74): o que era a página Jogar e, embaixo, os servidores para entrar.
      return instalacao ? (
        <VisaoGeralDaInstalacao i={instalacao} lista={lista} aoMudar={aoMudar}>
          <TelaServidoresJogo instalacaoId={instalacaoId} embutida />
        </VisaoGeralDaInstalacao>
      ) : (
        <TelaServidoresJogo instalacaoId={instalacaoId} />
      )
    case 'Capturas de tela':
      return <TelaCapturas instalacaoId={instalacaoId} />
  }
  return <CorpoAntigo rota={rota} acoes={{ aoCriar: () => {}, aoAbrirPainel: () => {} }} />
}

// Corpo da página enquanto a lista de instalações não chegou.
function Carregando(): React.JSX.Element {
  return (
    <PaginaAjustes>
      <Esqueleto linhas={4} />
    </PaginaAjustes>
  )
}

// Telas que ainda não existem mostram "Em breve" (seção 6.23).
function EmBreve({
  icone,
  titulo,
  children
}: {
  icone: React.ReactNode
  titulo: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <PaginaAjustes>
      <EstadoVazio icone={icone} titulo={titulo} texto={t('app.emBreveEstaParteChega')}>
        {children}
      </EstadoVazio>
    </PaginaAjustes>
  )
}

// Telas antigas do PlaySquare que viraram abas da página da instalação.
function TelaPlay({ pagina }: { pagina: string }): React.JSX.Element {
  switch (pagina) {
    case 'Conteúdo':
    case 'Explorar':
      return <TelaDoJogo key={pagina} tela={pagina} />
    default:
      return <TelaInstalacoes />
  }
}

// Telas antigas do ServSquare (o nome e a aba de antes do Passo 54).
function Tela({
  pagina,
  aba,
  aoCriar,
  aoAbrirPainel
}: {
  pagina: string
  aba: string
} & AcoesTela): React.JSX.Element {
  switch (pagina) {
    case 'Servidores':
      return <TelaServidores aoCriar={aoCriar} aoAbrirPainel={aoAbrirPainel} />
    case 'Opções':
      // Só a aba Integrações (CurseForge) ainda é tela antiga; Gerais virou ConfiguracoesGerais.
      return (
        <PaginaAjustes>
          <IntegracaoCurseForge />
        </PaginaAjustes>
      )
    case 'Console':
      return <TelaServidor aba="Console" />
    case 'Comandos':
      return <TelaComandos key={aba} aba={aba} />
    case 'Registro de eventos':
      return <TelaRegistro key={aba} aba={aba} />
    case 'Jogadores':
      if (aba === 'Todos' || aba === 'Online') {
        return <TelaJogadores aba={aba} />
      }
      if (aba === 'Whitelist') return <TelaConfiguracoes aba="Whitelist" />
      return (
        <PaginaAjustes>
          <ListaDoServidor
            key={aba}
            lista={aba === 'Operadores' ? 'ops' : aba === 'Banidos' ? 'banidos' : 'ipsBanidos'}
          />
        </PaginaAjustes>
      )
    case 'Software':
      return <TelaSoftware />
    case 'Mods':
      return <TelaMods aba={aba} />
    case 'Arquivos':
      return <TelaArquivos />
    case 'Mundos':
      return <TelaMundos />
    case 'Cópias de segurança':
      return <TelaServidor aba="Backups" />
    case 'Desempenho':
      return <TelaDesempenho aba={aba} />
    case 'Integrações':
      return <TelaCelular />
    case 'Conexão':
      return aba === 'Convites' ? <TelaConvites /> : <TelaConexao aba={aba} />
    default:
      return <TelaServidor aba="Painel" />
  }
}

export default App
