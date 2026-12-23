import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aceita, fontesDe, tiposAceitos } from '../../../shared/destinoExplorarRegras'
import { MarcaDaFonte, NomeDaFonte, fraseNaoAceita } from './DestinoExplorar'
import { useApi } from '../componentes/api'
import {
  LOADERS_CONTEUDO,
  NOMES_CONTEUDO,
  NOMES_TIPOS,
  TIPOS_CONTEUDO,
  type ErroTela,
  type FiltrosExplorar,
  type InfoServidor,
  type OpcoesExplorar,
  type OrdemExplorar,
  type ProjetoExplorar,
  type TipoConteudo
} from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeAtencao, IconeExplorar, IconeMods, IconeOk } from '../icones'
import { motivoDeNaoServir } from '../../../shared/criarDeModRegras'
import {
  Aviso,
  Botao,
  CaixaSelecao,
  Campo,
  EstadoVazio,
  OpcaoRadio,
  Segmentado,
  Selecao,
  Selo
} from '../componentes/ui'
import { NOMES_FONTES, type Fonte } from '../../../shared/fontes'
import { podeGuardar, podePreBuscar } from '../../../shared/cacheFontesRegras'
import {
  muitosResultados,
  paginaValida,
  tamanhoValido,
  totalAlcancavel,
  totalPaginas
} from '../../../shared/paginaRegras'
import { BarraDePaginas, TopoDaLista } from '../componentes/Paginas'
import type { ResultadoExplorar } from '../../../shared/tipos'
import { DetalhesDoProjeto } from './DetalhesProjeto'
import { NOMES_AMBIENTE, nomeCategoria, nomeGrupo, nomeLoader } from './nomesModrinth'
import {
  CardProjeto,
  EsqueletoDeCards,
  Etiqueta,
  EtiquetasDeFiltro,
  GrupoFiltro,
  ListaDeCards,
  usePreferencia
} from './partesExplorar'
import { t, idiomaAtual } from '../../../shared/i18n'

const numero = new Intl.NumberFormat(idiomaAtual(), {
  notation: 'compact',
  maximumFractionDigits: 1
})

// As mesmas ordenações nas três fontes; o processo principal traduz para cada API.
function ordens(fonte: Fonte): { valor: OrdemExplorar; rotulo: string }[] {
  return [
    {
      valor: 'relevance',
      rotulo: fonte === 'modrinth' ? t('explorar.relevancia') : t('explorar.popularidade')
    },
    { valor: 'downloads', rotulo: t('explorar.downloads') },
    { valor: 'follows', rotulo: SEGUIDORES[fonte].ordem },
    { valor: 'newest', rotulo: t('explorar.maisRecentes') },
    { valor: 'updated', rotulo: t('explorar.atualizadosRecentemente') }
  ]
}

const SEGUIDORES: Record<Fonte, { ordem: string; card: string }> = {
  modrinth: { ordem: t('explorar.seguidores'), card: 'seguidores' },
  curseforge: { ordem: t('explorar.avaliacao'), card: 'curtidas' },
  hangar: { ordem: t('explorar.estrelas'), card: 'estrelas' }
}

// Loaders que o filtro oferece em cada fonte (o Hangar é só Paper; plugins do CurseForge, Bukkit).
function loadersDoFiltro(fonte: Fonte, tipo: TipoConteudo): string[] {
  if (fonte === 'hangar') return []
  if (fonte === 'curseforge')
    return tipo === 'mod' || tipo === 'modpack' ? LOADERS_CONTEUDO[tipo] : []
  return LOADERS_CONTEUDO[tipo]
}

const temAmbiente = (t: TipoConteudo): boolean => t === 'mod' || t === 'plugin' || t === 'datapack'

const ehDeMods = (info: InfoServidor): boolean =>
  info.tipo === 'fabric' || info.tipo === 'forge' || info.tipo === 'neoforge'

// O loader "do servidor" só existe quando o tipo combina com o software do servidor.
function loaderDoServidor(tipo: TipoConteudo, info: InfoServidor): string | null {
  if (tipo === 'mod' || tipo === 'modpack') return ehDeMods(info) ? NOMES_TIPOS[info.tipo] : null
  if (tipo === 'plugin') return info.tipo === 'paper' ? t('explorar.paperSpigotEBukkit') : null
  return null
}

// Para onde vai cada tipo, numa frase (requisito da Fase 23).
function fraseDoTipo(tipo: TipoConteudo, info: InfoServidor): string {
  // PlaySquare (Fase P3): tudo vai para a instalação do jogador.
  if (info.jogador) {
    switch (tipo) {
      case 'mod':
        return ehDeMods(info)
          ? t('explorar.modsVaoParaAPasta', { nome: info.nome })
          : t('explorar.estaInstalacaoEVanillaMods')
      case 'shader':
        return t('explorar.shadersVaoParaAPasta')
      case 'resourcepack':
        return t('explorar.resourcePacksVaoParaA')
      case 'modpack':
        return t('explorar.umModpackCriaUmaInstalacao')
      default:
        return t('explorar.naoServeParaOJogo')
    }
  }
  switch (tipo) {
    case 'mod':
      return ehDeMods(info)
        ? t('explorar.modsQueRodamNoServidor')
        : t('explorar.oNaoUsaModsPara', { v: NOMES_TIPOS[info.tipo] })
    case 'plugin':
      return info.tipo === 'paper'
        ? t('explorar.pluginsVaoParaAPasta')
        : t('explorar.oNaoUsaPluginsPara', { v: NOMES_TIPOS[info.tipo] })
    case 'modpack':
      return t('explorar.umModpackCriaUmServidor')
    case 'resourcepack':
      return t('explorar.umResourcePackPodeSer')
    case 'shader':
      return t('explorar.oServidorNaoUsaShaders')
    case 'datapack':
      return t('explorar.datapacksVaoParaAPasta')
  }
}

// Páginas já vistas (Fase V9): a mesma busca, filtros, página e tamanho por 5 minutos. Só o
// Modrinth e o Hangar (podeGuardar): os termos do CurseForge proíbem guardar os dados dele.
const GUARDAR_MS = 5 * 60_000
const guardadas = new Map<string, { quando: number; valor: ResultadoExplorar }>()
const guardada = (chave: string): ResultadoExplorar | null => {
  const g = guardadas.get(chave)
  return g && Date.now() - g.quando < GUARDAR_MS ? g.valor : null
}

// info null: sem destino, sem versão nem loader de partida.
function filtrosIniciais(
  tipo: TipoConteudo,
  info: InfoServidor | null,
  termo = '',
  fonte: Fonte = 'modrinth',
  tamanho = 24
): FiltrosExplorar {
  return {
    fonte,
    tipo,
    termo,
    versao: info?.versao ?? null,
    loader:
      info && loaderDoServidor(tipo, info) && loadersDoFiltro(fonte, tipo).length
        ? 'servidor'
        : null,
    categorias: [],
    ambiente: null,
    codigoAberto: false,
    esconderInstalados: false,
    ordem: 'relevance',
    pagina: 1,
    tamanho
  }
}

// Passo 60: o que a página do Explorar passa além do destino (info).
export interface ExtrasExplorar {
  topo?: React.ReactNode // o cartão "Instalando em", acima da busca
  travado?: boolean // veio do Adicionar conteúdo: só os tipos que o destino aceita
  // Sem destino escolhido: info é só onde a busca roda. Instalar pede o destino antes.
  aoSemDestino?: (p: ProjetoExplorar, tipo: TipoConteudo) => void
  aoTrocarDestino?: () => void
  // Tipo, busca e fonte atravessam a troca de destino (o Explorar monta de novo).
  inicio?: { tipo: TipoConteudo; termo: string; fonte: Fonte }
  aoMudarFiltros?: (f: {
    tipo: TipoConteudo
    termo: string
    fonte: Fonte
    versao?: string | null
  }) => void
  pendente?: ProjetoExplorar // escolhido antes do destino: o painel abre e a instalação segue
  aoInstalado?: () => void // aviso "Instalado em" da página
  // Passo 71b: escolher um mod ou modpack para criar uma instalação ou servidor. Só Mods e Modpacks,
  // só Modrinth, só busca, versão do Minecraft e ordem; vale junto com aoSemDestino (o clique
  // entrega o projeto, nada é criado aqui). escolhidoId marca o card já escolhido.
  modoEscolha?: { alvo: 'jogo' | 'servidor'; escolhidoId: string | null }
}

export function Explorar({
  info,
  aoInstalar,
  topo: cartao,
  travado = false,
  aoSemDestino,
  aoTrocarDestino,
  inicio,
  aoMudarFiltros,
  pendente,
  aoInstalado,
  modoEscolha: escolha
}: {
  info: InfoServidor
  aoInstalar: () => Promise<void>
} & ExtrasExplorar): React.JSX.Element {
  const api = useApi()
  const semDestino = !!aoSemDestino
  const modoEscolha = !!escolha
  const { tipo: tipoDoAlvo, jogador } = info
  // Memorizados: o compilador do React assume que funções comuns podem mudar o objeto recebido.
  const perfil = useMemo(
    () => (semDestino ? null : { tipo: tipoDoAlvo, jogador: !!jogador }),
    [semDestino, tipoDoAlvo, jogador]
  )
  // Pela barra lateral, todos os tipos (o que o destino não aceita vira o estado vazio); travado,
  // só os que ele aceita. Modpack cria outro servidor ou instalação, então não entra no travado.
  const tipos = useMemo<TipoConteudo[]>(
    () =>
      modoEscolha
        ? ['mod', 'modpack']
        : travado && perfil
          ? tiposAceitos(perfil, TIPOS_CONTEUDO)
          : [...TIPOS_CONTEUDO],
    [travado, perfil, modoEscolha]
  )
  // O primeiro tipo que o destino aceita: o de partida e o atalho do estado vazio.
  const primeiroAceito = perfil ? tiposAceitos(perfil, tipos)[0] : undefined
  const tipoDoInicio =
    inicio && tipos.includes(inicio.tipo) ? inicio.tipo : (primeiroAceito ?? tipos[0] ?? 'mod')
  const fonteDoInicio =
    inicio && !modoEscolha && fontesDe(tipoDoInicio, perfil).includes(inicio.fonte)
      ? inicio.fonte
      : 'modrinth'
  // O tamanho da página fica salvo por tela (ServSquare e PlaySquare).
  const [tamanhoSalvo, setTamanhoSalvo] = usePreferencia(
    `hubsquare:explorar-por-pagina:${info.jogador ? 'play' : 'serv'}`,
    '24'
  )
  const tamanho = tamanhoValido(Number(tamanhoSalvo))
  const [filtros, setFiltros] = useState<FiltrosExplorar>(() =>
    filtrosIniciais(
      tipoDoInicio,
      semDestino ? null : info,
      inicio?.termo ?? '',
      fonteDoInicio,
      tamanho
    )
  )
  const [termo, setTermo] = useState(inicio?.termo ?? '')
  const [opcoes, setOpcoes] = useState<OpcoesExplorar | null>(null)
  const [itens, setItens] = useState<ProjetoExplorar[] | null>(null)
  const [total, setTotal] = useState(0)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [vista, setVista] = usePreferencia('servsquare:explorar-vista', 'lista')
  // Em janela estreita os filtros ficam atrás do botão "Filtros (N)".
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const [mudarVersao, setMudarVersao] = useState(false)
  const [aberto, setAberto] = useState<ProjetoExplorar | null>(pendente ?? null)
  // "Instalar" no cartão abre o painel com o foco na ação principal.
  const [focarAcao, setFocarAcao] = useState(!!pendente)
  const [iniciar, setIniciar] = useState(!!pendente)
  const controle = useRef<AbortController | null>(null)
  const topo = useRef<HTMLDivElement>(null)
  // CurseForge sem a chave oficial no build (Fase L1): a aba dele fica apagada, com "em breve".
  const [temChave, setTemChave] = useState<boolean | null>(null)
  const fonte = filtros.fonte
  const fontes: Fonte[] = modoEscolha ? ['modrinth'] : fontesDe(filtros.tipo, perfil)
  // O destino aceita o tipo? Sem destino ou modpack, sim (modpack cria outro destino).
  const aceitaTipo = !perfil || filtros.tipo === 'modpack' || aceita(filtros.tipo, perfil)
  const pronta = aceitaTipo && (fonte !== 'curseforge' || temChave === true)

  useEffect(() => {
    api.temChaveCurseForge().then((r) => setTemChave(r.ok && r.valor))
  }, [api])

  // Tipo, busca e fonte sobem para a página, para atravessar a troca de destino.
  const avisarFiltros = useRef(aoMudarFiltros)
  useEffect(() => {
    avisarFiltros.current = aoMudarFiltros
  })
  useEffect(() => {
    avisarFiltros.current?.({
      tipo: filtros.tipo,
      termo: filtros.termo,
      fonte,
      versao: filtros.versao
    })
  }, [filtros.tipo, filtros.termo, filtros.versao, fonte])

  // Opções reais da fonte (categorias e versões) para o tipo escolhido.
  useEffect(() => {
    if (!pronta) return
    let vivo = true
    api.opcoesExplorar(filtros.tipo, fonte).then((r) => {
      if (!vivo) return
      if (r.ok) setOpcoes(r.valor)
      else setErro(r.erro)
    })
    return () => {
      vivo = false
    }
  }, [api, filtros.tipo, fonte, pronta])

  // A chave da página guardada: os filtros (com página e tamanho) e o servidor ou instalação.
  const idAlvo = info.id
  const chaveDe = useCallback(
    (f: FiltrosExplorar): string => `${idAlvo}|${JSON.stringify(f)}`,
    [idAlvo]
  )

  // Só a página aberta. Trocar de página cancela o que a anterior ainda esperava: o processo
  // principal aborta os pedidos, e os cards (e as imagens) da anterior saem da tela.
  const buscar = useCallback(
    async (f: FiltrosExplorar): Promise<void> => {
      controle.current?.abort()
      const c = new AbortController()
      controle.current = c
      setErro(null)
      const pronto = podeGuardar(f.fonte) ? guardada(chaveDe(f)) : null
      if (pronto) {
        setCarregando(false)
        setTotal(pronto.total)
        setItens(pronto.itens)
        return
      }
      setItens(null)
      setCarregando(true)
      const r = await api.buscarExplorar(f)
      if (c.signal.aborted) return // chegou depois de outra página
      setCarregando(false)
      if (!r.ok) return setErro(r.erro)
      if (podeGuardar(f.fonte)) guardadas.set(chaveDe(f), { quando: Date.now(), valor: r.valor })
      setTotal(r.valor.total)
      setItens(r.valor.itens)
    },
    [api, chaveDe]
  )
  // Sem destino, o "Instalado" seria o do lugar onde a busca roda: não vale.
  const visiveis = semDestino ? itens?.map((p) => ({ ...p, instalado: false })) : itens

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao mudar os filtros
    if (pronta) void buscar(filtros)
  }, [filtros, buscar, pronta])

  // Com o app parado, adianta só os dados da próxima página (as imagens, nunca). Nunca no CurseForge.
  const alcancavel = totalAlcancavel(fonte, total)
  useEffect(() => {
    if (!itens || carregando || !pronta || !podePreBuscar(fonte)) return
    const proxima = { ...filtros, pagina: filtros.pagina + 1 }
    if (proxima.pagina > totalPaginas(alcancavel, filtros.tamanho)) return
    if (guardada(chaveDe(proxima))) return
    const id = requestIdleCallback(
      () =>
        void api.buscarExplorar(proxima).then((r) => {
          if (r.ok) guardadas.set(chaveDe(proxima), { quando: Date.now(), valor: r.valor })
        }),
      { timeout: 3000 }
    )
    return () => cancelIdleCallback(id)
  }, [api, alcancavel, carregando, chaveDe, filtros, fonte, itens, pronta])

  // Busca, filtro, ordem ou tamanho novos: volta para a página 1.
  function mudar(parcial: Partial<FiltrosExplorar>): void {
    setFiltros((f) => ({ ...f, ...parcial, pagina: 1 }))
  }

  // Trocar de página mantém os filtros e leva a lista para o topo.
  function irPara(pagina: number): void {
    setFiltros((f) => ({ ...f, pagina: paginaValida(pagina, alcancavel, f.tamanho) }))
    topo.current?.scrollIntoView({ block: 'start' })
  }

  // Passo 56: os detalhes abrem num painel por cima da lista, que fica montada e visível atrás.
  function abrir(p: ProjetoExplorar, focar = false): void {
    setFocarAcao(focar)
    setIniciar(false)
    setAberto(p)
  }

  // A fonte fica se servir ao tipo novo; senão, a primeira que serve.
  function trocarTipo(tipo: TipoConteudo): void {
    const servem = fontesDe(tipo, perfil)
    setOpcoes(null)
    setAberto(null)
    setFiltros(
      filtrosIniciais(
        tipo,
        semDestino ? null : info,
        filtros.termo,
        servem.includes(fonte) ? fonte : servem[0],
        tamanho
      )
    )
  }

  function trocarFonte(nova: Fonte): void {
    setOpcoes(null)
    setAberto(null)
    setItens(null)
    setErro(null)
    setFiltros(
      filtrosIniciais(filtros.tipo, semDestino ? null : info, filtros.termo, nova, tamanho)
    )
  }

  // Modrinth deixa marcar várias categorias; CurseForge e Hangar, uma só.
  const umaCategoria = fonte !== 'modrinth'
  const rotuloCategoria = (c: string): string =>
    opcoes?.categorias.find((x) => x.nome === c)?.rotulo ?? nomeCategoria(c)
  // Etiquetas dos filtros ativos, cada uma com o jeito de tirar.
  const doServidor = semDestino ? null : loaderDoServidor(filtros.tipo, info)
  const ativos: { rotulo: string; tirar: Partial<FiltrosExplorar> }[] = [
    ...(filtros.versao
      ? [{ rotulo: t('explorar.minecraft', { versao: filtros.versao }), tirar: { versao: null } }]
      : []),
    ...(filtros.loader
      ? [
          {
            rotulo:
              filtros.loader === 'servidor'
                ? `${doServidor} (${info.jogador ? t('explorar.daInstalacao') : t('explorar.doServidor')})`
                : nomeLoader(filtros.loader),
            tirar: { loader: null }
          }
        ]
      : []),
    ...filtros.categorias.map((c) => ({
      rotulo: rotuloCategoria(c),
      tirar: { categorias: filtros.categorias.filter((x) => x !== c) }
    })),
    ...(filtros.ambiente
      ? [{ rotulo: NOMES_AMBIENTE[filtros.ambiente], tirar: { ambiente: null } }]
      : []),
    ...(filtros.codigoAberto
      ? [{ rotulo: t('explorar.codigoAberto'), tirar: { codigoAberto: false } }]
      : []),
    ...(filtros.esconderInstalados
      ? [{ rotulo: t('explorar.semOsInstalados'), tirar: { esconderInstalados: false } }]
      : [])
  ]

  const grupos = opcoes
    ? [...new Set(opcoes.categorias.map((c) => c.grupo))].map((g) => ({
        grupo: g,
        nomes: opcoes.categorias.filter((c) => c.grupo === g).map((c) => c.nome)
      }))
    : []
  const versoes =
    !semDestino && opcoes && !opcoes.versoes.includes(info.versao)
      ? [info.versao, ...opcoes.versoes]
      : opcoes?.versoes

  // Passo 56: a busca diz para qual versão e loader procura; o rótulo continua dizendo a fonte.
  const nomeDoLoader =
    filtros.loader === 'servidor' ? doServidor : filtros.loader ? nomeLoader(filtros.loader) : null
  // Passo 60: na busca, o loader do destino pelo nome (Paper, e não "Paper, Spigot e Bukkit").
  const loaderNaBusca = filtros.loader === 'servidor' ? NOMES_TIPOS[info.tipo] : nomeDoLoader
  const alvo = [loaderNaBusca, filtros.versao].filter(Boolean).join(' ')
  const rotuloBusca = t('explorar.procurarNo', {
    toLowerCase: NOMES_CONTEUDO[filtros.tipo].toLowerCase(),
    v: NOMES_FONTES[fonte]
  })
  const textoBusca = alvo
    ? t('explorar.procurarPara', { tipo: NOMES_CONTEUDO[filtros.tipo].toLowerCase(), alvo })
    : rotuloBusca
  const resumoVersao = [filtros.versao ?? t('explorar.qualquerVersao'), nomeDoLoader]
    .filter(Boolean)
    .join(' · ')

  // Passo 71b: no modo escolha o card diz se serve ao alvo, marca o escolhido e só tem "Escolher".
  const peEscolha = (p: ProjetoExplorar, e: NonNullable<typeof escolha>): React.JSX.Element => {
    const motivo = motivoDeNaoServir(p.ambiente ?? null, e.alvo)
    const marcado = e.escolhidoId === p.id
    return (
      <>
        <span className="flex min-w-0 flex-col gap-0.5">
          <NomeDaFonte fonte={p.fonte} />
          {motivo ? (
            <span id={`motivo-${p.id}`} className="text-sm text-warning">
              <IconeAtencao className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />
              {t(
                motivo === 'soDoJogador'
                  ? 'criarDeMod.cardSoDoJogador'
                  : 'criarDeMod.cardSoDoServidor'
              )}
            </span>
          ) : marcado ? (
            <span className="text-sm font-semibold text-accent">
              <IconeOk className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />
              {t('criarDeMod.marcado')}
            </span>
          ) : (
            p.ambiente && (
              <span className="truncate text-sm text-texto-suave">
                {NOMES_AMBIENTE[p.ambiente]}
              </span>
            )
          )}
        </span>
        <Botao
          tamanho="pequeno"
          variante={marcado ? 'secundario' : 'primario'}
          disabled={!!motivo}
          aria-pressed={marcado}
          aria-describedby={motivo ? `motivo-${p.id}` : undefined}
          aria-label={`${t('criarDeMod.escolher')}: ${p.titulo}`}
          onClick={() => aoSemDestino?.(p, filtros.tipo)}
        >
          {t('criarDeMod.escolher')}
        </Botao>
      </>
    )
  }

  const filtrosDoLado = (
    <aside
      aria-label={t('partesExplorar.filtros3')}
      className={`${filtrosAbertos ? 'flex' : 'hidden'} anim-item flex-col gap-5 rounded-(--raio-item) border border-borda bg-superficie p-4 @min-[64rem]/explorar:sticky @min-[64rem]/explorar:top-0 @min-[64rem]/explorar:flex @min-[64rem]/explorar:max-h-[calc(100vh-10rem)] @min-[64rem]/explorar:w-64 @min-[64rem]/explorar:shrink-0 @min-[64rem]/explorar:overflow-y-auto`}
    >
      {modoEscolha ? (
        <GrupoFiltro titulo={t('explorar.versaoDoMinecraft')}>
          <Selecao
            aria-label={t('explorar.versaoDoMinecraft')}
            value={filtros.versao ?? ''}
            onChange={(e) => mudar({ versao: e.target.value || null })}
          >
            <option value="">{t('explorar.todas')}</option>
            {(versoes ?? []).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </Selecao>
        </GrupoFiltro>
      ) : (
        <GrupoFiltro titulo={t('explorar.versaoELoader')}>
          <p className="text-corpo">{resumoVersao}</p>
          {!semDestino && (
            <p className="text-meta text-texto-suave">
              {fraseDoTipo(filtros.tipo, info)}
              {fonte === 'curseforge' && t('explorar.noCurseforgeArquivosQueO')}
            </p>
          )}
          <button
            type="button"
            aria-expanded={mudarVersao}
            onClick={() => setMudarVersao(!mudarVersao)}
            className="self-start text-sm font-semibold text-accent underline-offset-2 passar:underline"
          >
            {mudarVersao ? t('explorar.pronto') : t('explorar.mudar')}
          </button>
          {mudarVersao && (
            <div className="flex flex-col gap-3 pt-1">
              <label className="flex flex-col gap-1 text-meta text-texto-suave">
                {t('explorar.versaoDoMinecraft')}
                <Selecao
                  aria-label={t('explorar.versaoDoMinecraft')}
                  value={filtros.versao ?? ''}
                  onChange={(e) => mudar({ versao: e.target.value || null })}
                >
                  <option value="">{t('explorar.todas')}</option>
                  {(versoes ?? (semDestino ? [] : [info.versao])).map((v) => (
                    <option key={v} value={v}>
                      {v}
                      {!semDestino && v === info.versao
                        ? info.jogador
                          ? t('explorar.daInstalacaoSufixo')
                          : t('explorar.doServidor2')
                        : ''}
                    </option>
                  ))}
                </Selecao>
              </label>
              {loadersDoFiltro(fonte, filtros.tipo).length > 0 && (
                <label className="flex flex-col gap-1 text-meta text-texto-suave">
                  {t('explorar.loader')}
                  <Selecao
                    aria-label={t('explorar.loader')}
                    value={filtros.loader ?? ''}
                    onChange={(e) => mudar({ loader: e.target.value || null })}
                  >
                    <option value="">{t('explorar.todos')}</option>
                    {doServidor && (
                      <option value="servidor">
                        {info.jogador
                          ? t('explorar.daInstalacaoLoader', { doServidor })
                          : t('explorar.doServidor3', { doServidor })}
                      </option>
                    )}
                    {loadersDoFiltro(fonte, filtros.tipo).map((l) => (
                      <option key={l} value={l}>
                        {nomeLoader(l)}
                      </option>
                    ))}
                  </Selecao>
                </label>
              )}
            </div>
          )}
        </GrupoFiltro>
      )}

      {!modoEscolha && fonte === 'modrinth' && temAmbiente(filtros.tipo) && (
        <GrupoFiltro titulo={t('explorar.ondeRoda')}>
          <OpcaoRadio
            nome="ambiente"
            marcada={!filtros.ambiente}
            aoEscolher={() => mudar({ ambiente: null })}
          >
            {t('explorar.qualquerLugar')}
          </OpcaoRadio>
          {(['servidor', 'jogador', 'ambos'] as const).map((a) => (
            <OpcaoRadio
              key={a}
              nome="ambiente"
              marcada={filtros.ambiente === a}
              aoEscolher={() => mudar({ ambiente: a })}
            >
              {NOMES_AMBIENTE[a]}
            </OpcaoRadio>
          ))}
        </GrupoFiltro>
      )}

      {!modoEscolha && (
        <GrupoFiltro titulo={t('explorar.outros')}>
          {fonte === 'modrinth' && (
            <CaixaSelecao
              marcada={filtros.codigoAberto}
              aoMudar={(v) => mudar({ codigoAberto: v })}
            >
              {t('explorar.soCodigoAberto')}
            </CaixaSelecao>
          )}
          {filtros.tipo !== 'modpack' && (
            <CaixaSelecao
              marcada={filtros.esconderInstalados}
              aoMudar={(v) => mudar({ esconderInstalados: v })}
            >
              {t('explorar.esconderOQueJaEsta')}
            </CaixaSelecao>
          )}
        </GrupoFiltro>
      )}

      {!modoEscolha &&
        grupos.map((g) => (
          <GrupoFiltro key={g.grupo} titulo={nomeGrupo(g.grupo)}>
            {g.nomes.map((c) => (
              <CaixaSelecao
                key={c}
                marcada={filtros.categorias.includes(c)}
                aoMudar={(v) =>
                  mudar({
                    categorias: v
                      ? umaCategoria
                        ? [c]
                        : [...filtros.categorias, c]
                      : filtros.categorias.filter((x) => x !== c)
                  })
                }
              >
                {rotuloCategoria(c)}
              </CaixaSelecao>
            ))}
          </GrupoFiltro>
        ))}
    </aside>
  )

  // As abas de fonte: só as que servem ao destino e ao tipo. Sem a chave, o CurseForge fica apagado.
  const cfEmBreve = temChave === false
  const abasDeFonte = fontes.map((f) => {
    const apagada = f === 'curseforge' && temChave !== true
    return {
      valor: f,
      nome: NOMES_FONTES[f],
      icone: <MarcaDaFonte fonte={f} />,
      motivo: !apagada
        ? undefined
        : cfEmBreve
          ? t('explorar.paraProcurarNoCurseforgeO')
          : t('partesExplorar.carregando'),
      extra: apagada && cfEmBreve ? <Selo>{t('destino.emBreve')}</Selo> : undefined
    }
  })
  return (
    <div className="@container/explorar flex flex-col gap-5">
      {cartao}
      {/* Busca grande, o tipo de conteúdo e a fonte (ESPEC-UI seção 7, Explorar; Passo 60). */}
      <div className="flex flex-col gap-3">
        <form
          role="search"
          className="relative flex min-w-0 flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            mudar({ termo })
          }}
        >
          <IconeExplorar
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-texto-suave"
          />
          <Campo
            aria-label={rotuloBusca}
            placeholder={textoBusca}
            title={textoBusca}
            value={termo}
            maxLength={100}
            enterKeyHint="search"
            onChange={(e) => setTermo(e.target.value)}
            className="h-12 w-full pl-12 text-corpo"
          />
        </form>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Segmentado
            rotulo={t('explorar.tipoDeConteudo')}
            opcoes={tipos.map((t) => ({ valor: t, nome: NOMES_CONTEUDO[t] }))}
            valor={filtros.tipo}
            aoMudar={trocarTipo}
            className="flex-wrap"
          />
          {!modoEscolha && (
            <div className="flex flex-wrap items-center gap-3">
              <span aria-hidden="true" className="text-meta text-texto-suave">
                {t('explorar.fonte')}
              </span>
              <Segmentado
                rotulo={t('explorar.fonte')}
                opcoes={abasDeFonte}
                valor={fonte}
                aoMudar={(f) => fonte !== f && trocarFonte(f)}
              />
            </div>
          )}
        </div>
        {cfEmBreve && fontes.includes('curseforge') && (
          <p className="text-meta text-texto-suave">{t('explorar.paraProcurarNoCurseforgeO')}</p>
        )}
      </div>

      {aberto && (
        <DetalhesDoProjeto
          key={`${aberto.fonte}:${aberto.id}`}
          fonte={aberto.fonte}
          projeto={aberto}
          tipo={filtros.tipo}
          info={info}
          focarAcao={focarAcao}
          iniciar={iniciar}
          aoPedirDestino={
            aoSemDestino && !modoEscolha ? () => aoSemDestino(aberto, filtros.tipo) : undefined
          }
          aoEscolher={
            aoSemDestino && modoEscolha ? () => aoSemDestino(aberto, filtros.tipo) : undefined
          }
          aoFechar={() => setAberto(null)}
          aoMudar={async (instalado) => {
            guardadas.clear() // o "Instalado" das páginas guardadas mudou
            if (instalado && !aberto.instalado) aoInstalado?.()
            setItens(
              (atuais) => atuais?.map((p) => (p.id === aberto.id ? { ...p, instalado } : p)) ?? null
            )
            await aoInstalar()
          }}
        />
      )}

      <div className="flex flex-col items-start gap-6 @min-[64rem]/explorar:flex-row">
        {filtrosDoLado}

        <div
          ref={topo}
          tabIndex={-1}
          className="@container flex w-full min-w-0 flex-1 scroll-mt-4 flex-col gap-3 outline-none focus-visible:rounded-(--raio-item) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-destaque"
        >
          {!aceitaTipo ? (
            // Passo 60: o destino não aceita o tipo. Nada de cartões com Instalar que não funciona.
            <EstadoVazio icone={<IconeMods />} titulo={fraseNaoAceita(info, filtros.tipo)}>
              <div className="flex flex-wrap justify-center gap-3">
                {aoTrocarDestino && (
                  <Botao variante="primario" onClick={aoTrocarDestino}>
                    {t('destino.trocarDestino')}
                  </Botao>
                )}
                {primeiroAceito && (
                  <Botao onClick={() => trocarTipo(primeiroAceito)}>
                    {t('destino.verTipo', { tipo: NOMES_CONTEUDO[primeiroAceito].toLowerCase() })}
                  </Botao>
                )}
              </div>
            </EstadoVazio>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <TopoDaLista
                    pagina={filtros.pagina}
                    tamanho={filtros.tamanho}
                    total={itens ? alcancavel : 0}
                    aoMudarTamanho={(t) => {
                      setTamanhoSalvo(String(t))
                      mudar({ tamanho: t })
                    }}
                  />
                </div>
                <Botao
                  tamanho="pequeno"
                  className="@min-[64rem]/explorar:hidden"
                  aria-expanded={filtrosAbertos}
                  onClick={() => setFiltrosAbertos(!filtrosAbertos)}
                >
                  {ativos.length
                    ? t('explorar.filtrosN', { n: ativos.length })
                    : t('partesExplorar.filtros')}
                </Botao>
                <Selecao
                  aria-label={t('partesExplorar.ordenarPor')}
                  value={filtros.ordem}
                  onChange={(e) => mudar({ ordem: e.target.value as OrdemExplorar })}
                  className="w-56"
                >
                  {ordens(fonte).map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {t('partesExplorar.ordenar', { rotulo: o.rotulo })}
                    </option>
                  ))}
                </Selecao>
                <Segmentado
                  rotulo={t('partesExplorar.mostrarResultadosEm')}
                  opcoes={[
                    { valor: 'grade', nome: t('partesExplorar.grade') },
                    { valor: 'lista', nome: t('partesExplorar.lista') }
                  ]}
                  valor={vista}
                  aoMudar={setVista}
                />
              </div>

              <EtiquetasDeFiltro
                itens={ativos.map((e) => ({ rotulo: e.rotulo, aoTirar: () => mudar(e.tirar) }))}
                aoLimpar={() =>
                  mudar({
                    versao: null,
                    loader: null,
                    categorias: [],
                    ambiente: null,
                    codigoAberto: false,
                    esconderInstalados: false
                  })
                }
              />
              {itens && muitosResultados(fonte, total) && (
                <Aviso tipo="atencao">{t('explorar.muitosResultadosUseOsFiltros')}</Aviso>
              )}
              {total > 0 && !erro && (
                <BarraDePaginas
                  pagina={filtros.pagina}
                  tamanho={filtros.tamanho}
                  total={alcancavel}
                  aoIr={irPara}
                  emCima
                />
              )}
              {erro ? (
                // A página que falhou fica com o erro e o "Tentar de novo"; filtros e página continuam.
                <div className="flex flex-col items-start gap-3">
                  <MensagemErro erro={erro} />
                  <Botao onClick={() => void buscar(filtros)}>{t('explorar.tentarDeNovo')}</Botao>
                </div>
              ) : !visiveis ? (
                <EsqueletoDeCards
                  vista={vista}
                  quantos={Math.min(
                    filtros.tamanho,
                    Math.max(1, alcancavel - (filtros.pagina - 1) * filtros.tamanho) ||
                      filtros.tamanho
                  )}
                />
              ) : !visiveis.length ? (
                <EstadoVazio
                  icone={<IconeMods />}
                  titulo={t('explorar.nadaEncontrado')}
                  texto={t('explorar.tireAlgunsFiltrosOuProcure', { v: NOMES_FONTES[fonte] })}
                />
              ) : (
                <ListaDeCards vista={vista}>
                  {visiveis.map((p) => (
                    <CardProjeto
                      key={`${p.fonte}:${p.id}`}
                      icone={p.icone}
                      titulo={p.titulo}
                      linha={t('explorar.porDownloads', {
                        autor: p.autor,
                        format: numero.format(p.downloads),
                        format2: numero.format(p.seguidores),
                        card: SEGUIDORES[p.fonte].card
                      })}
                      descricao={p.descricao}
                      coluna={numero.format(p.downloads)}
                      vista={vista}
                      marcado={modoEscolha && escolha?.escolhidoId === p.id}
                      aoAbrir={() => abrir(p)}
                      etiquetas={
                        vista === 'grade' &&
                        p.categorias.length > 0 && (
                          <>
                            {p.categorias.slice(0, 3).map((c) => (
                              <Etiqueta key={c}>{rotuloCategoria(c)}</Etiqueta>
                            ))}
                          </>
                        )
                      }
                      pe={
                        escolha ? (
                          peEscolha(p, escolha)
                        ) : (
                          <>
                            <span className="flex min-w-0 flex-col gap-0.5">
                              <NomeDaFonte fonte={p.fonte} />
                              {p.instalado ? (
                                <span className="text-sm font-semibold text-accent">
                                  {filtros.tipo === 'shader'
                                    ? t('explorar.noPacote')
                                    : t('explorar.jaInstalado')}
                                </span>
                              ) : p.ambiente === 'jogador' &&
                                filtros.tipo !== 'shader' &&
                                !info.jogador ? (
                                // O aviso fica no cartão afetado: este não vai para o servidor.
                                <span className="text-sm text-warning">
                                  <IconeAtencao className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />
                                  {t('explorar.soDoJogador')}
                                </span>
                              ) : (
                                p.ambiente && (
                                  <span className="truncate text-sm text-texto-suave">
                                    {NOMES_AMBIENTE[p.ambiente]}
                                  </span>
                                )
                              )}
                            </span>
                            <Botao
                              tamanho="pequeno"
                              variante={p.instalado ? 'secundario' : 'primario'}
                              aria-label={`${p.instalado ? t('explorar.detalhes') : t('explorar.instalar')}: ${p.titulo}`}
                              onClick={() =>
                                aoSemDestino && !p.instalado
                                  ? aoSemDestino(p, filtros.tipo)
                                  : abrir(p, !p.instalado)
                              }
                            >
                              {p.instalado ? t('explorar.detalhes') : t('explorar.instalar')}
                            </Botao>
                          </>
                        )
                      }
                    />
                  ))}
                </ListaDeCards>
              )}
              {/* Fica enquanto a página nova carrega (com o total já conhecido): dá para trocar de
                  novo, e a troca cancela a anterior (seção 6.9.2 do DESIGN). */}
              {total > 0 && !erro && (
                <BarraDePaginas
                  pagina={filtros.pagina}
                  tamanho={filtros.tamanho}
                  total={alcancavel}
                  aoIr={irPara}
                  inicio={topo}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
