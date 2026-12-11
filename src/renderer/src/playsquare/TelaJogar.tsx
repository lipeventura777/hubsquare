import { ehForgeAntigo } from '../../../shared/forgeAntigoRegras'
import { DURACOES } from '../../../shared/animacaoRegras'
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ContaTela,
  ErroTela,
  EstadoJogo,
  Instalacao,
  MemoriaJogo,
  Progresso,
  StatusServidorJogo,
  TravamentoMods
} from '../../../shared/tipos'
import {
  comoOJogoAbre,
  fraseDaInstalacao,
  instalacoesRecentes,
  oQueEInstalacao
} from '../../../shared/instanciasRegras'
import { FundoAnimado } from '../fundo/Fundo'
import { CamadaFundo } from '../fundo/CamadaFundo'
import { escolhaDeImagem, PainelFundo, useImagensFundo } from '../fundo/EscolherFundo'
import { fundoEfetivo, type EscolhaFundo } from '../../../shared/fundoRegras'
import { BotaoDiagnostico } from '../componentes/Diagnostico'
import { useAparencia } from '../aparencia/useAparencia'
import { BlocoVitrine, BotaoVitrine } from '../componentes/Vitrine'
import { IconeDoServidor } from '../componentes/IconeDoServidor'
import { classesBotao } from '../componentes/estilos'
import { IconeAtencao, IconeInstalacoes, IconeOk } from '../icones'
import { MensagemErro } from '../componentes/MensagemErro'
import { BarraProgresso, BolinhaStatus, Esqueleto } from '../componentes/movimento'
import { CabecaJogador } from '../componentes/paineis'
import {
  Aviso,
  Botao,
  CaixaSelecao,
  EstadoVazio,
  Menu,
  Selo,
  Slider,
  Selecao
} from '../componentes/ui'
import { abrirDownloads, useDownloads } from '../mods/DownloadsNecessarios'
import { irPara, pedirNovaInstalacao } from '../estrutura/navegar'
import { desatualizada, useJogar, type ModoJogar } from './useJogar'
import {
  AcoesDaInstalada,
  JogarEmBreve,
  precisaInstalar,
  rotuloInstalar,
  useAbrirLauncherLigado
} from './Instalar'
import { t } from '../../../shared/i18n'
import { NOMES_LOADER } from '../../../shared/tipos'
import { Capa } from '../componentes/CapaInstalacao'

// Tela Jogar do PlaySquare (Passo 56, ESPEC-UI seção 7): o destaque com a capa da instalação
// escolhida, o JOGAR e como ele vai abrir; embaixo, "Suas instalações" para trocar com um clique
// e, por último, Memória, Servidor e Conta, uma linha cada. O JOGAR só abre o jogo: nunca liga nem
// desliga o servidor. Só o dono tem o botão separado "Ligar servidor e jogar".

const CHAVE = 'hubsquare:instalacaoEscolhida' // a mesma do Explorar e do Conteúdo
const RECENTES = 3 // cartões da fileira, além do "Nova instalação"

function lerEscolhida(): string | null {
  try {
    return localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

function guardarEscolhida(id: string): void {
  try {
    localStorage.setItem(CHAVE, id)
  } catch {
    // sem armazenamento: só não lembra
  }
}

function tempo(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

function duracaoLonga(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 1) return t('telaJogar.menosDe1Minuto')
  if (min < 60) return `${min} ${min === 1 ? t('telaJogar.minuto') : t('telaJogar.minutos')}`
  const h = Math.floor(min / 60)
  const resto = min % 60
  return `${h} h${resto ? t('telaJogar.min', { resto }) : ''}`
}

function bytes(n: number): string {
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

// Velocidade e tempo restante a partir das amostras do progresso (média dos últimos ~3 s).
function useVelocidade(p: Progresso | null): { porSegundo: number; restante: number | null } {
  const amostras = useRef<{ t: number; b: number }[]>([])
  const [r, setR] = useState<{ porSegundo: number; restante: number | null }>({
    porSegundo: 0,
    restante: null
  })
  useEffect(() => {
    if (!p || !p.total) {
      amostras.current = []
      return
    }
    const agora = Date.now()
    const lista = amostras.current.filter((a) => agora - a.t < 3000 && a.b <= p.recebido)
    lista.push({ t: agora, b: p.recebido })
    amostras.current = lista
    const primeira = lista[0]
    const dt = (agora - primeira.t) / 1000
    const porSegundo = dt > 0.3 ? (p.recebido - primeira.b) / dt : 0

    setR({
      porSegundo,
      restante: porSegundo > 0 ? (p.total - p.recebido) / porSegundo : null
    })
  }, [p])
  return r
}

// A conta e a opção "Abrir o jogo pelo launcher oficial": as mesmas entradas do jogar() do
// processo principal, para a frase de como o JOGAR vai abrir.
function useComoAbre(): { conta: ContaTela | null; abre: 'direto' | 'launcher' } {
  const [conta, setConta] = useState<ContaTela | null>(null)
  const [sempreLauncher, setSempreLauncher] = useState(false)
  useEffect(() => {
    window.api.contaEstado().then((r) => r.ok && setConta(r.valor))
    window.api
      .lerAjustesJogo()
      .then((r) => r.ok && setSempreLauncher(r.valor.sempreLauncherOficial))
  }, [])
  return { conta, abre: comoOJogoAbre(conta?.estado ?? null, sempreLauncher) }
}

export function TelaJogar(): React.JSX.Element {
  const [lista, setLista] = useState<Instalacao[] | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [id, setId] = useState<string | null>(lerEscolhida)
  const [estados, setEstados] = useState<Record<string, EstadoJogo>>({})

  const carregar = useCallback(async (): Promise<void> => {
    const r = await window.api.listarInstalacoes()
    if (r.ok) setLista(r.valor)
    else setErro(r.erro)
  }, [])

  useEffect(() => {
    const mostrar = (): Promise<void> =>
      window.api.listarInstalacoes().then((r) => (r.ok ? setLista(r.valor) : setErro(r.erro)))
    void mostrar()
      .then(() => window.api.verificarConvites())
      .then(mostrar)
    window.api.estadosDoJogo().then((r) => r.ok && setEstados(r.valor))
    return window.api.aoMudarJogo(({ id: qual, estado }) =>
      setEstados((e) => {
        const n = { ...e }
        if (estado) n[qual] = estado
        else delete n[qual]
        return n
      })
    )
  }, [])

  const escolhida = lista?.find((i) => i.id === id) ?? lista?.[0] ?? null

  if (!lista) {
    return (
      <div className="p-10">{erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={6} />}</div>
    )
  }
  if (!escolhida) {
    return (
      <div className="p-10">
        <EstadoVazio
          icone={<IconeInstalacoes />}
          titulo={t('telaJogar.nenhumaInstalacaoAinda')}
          texto={t('telaJogar.crieUmaInstalacaoOuEntre')}
        />
      </div>
    )
  }

  return (
    <JogarCom
      i={escolhida}
      lista={lista}
      estado={estados[escolhida.id] ?? null}
      carregar={carregar}
      aoEscolher={(novo) => {
        setId(novo)
        guardarEscolhida(novo)
      }}
    />
  )
}

function JogarCom({
  i,
  lista,
  estado,
  carregar,
  aoEscolher
}: {
  i: Instalacao
  lista: Instalacao[]
  estado: EstadoJogo | null
  carregar: () => Promise<void>
  aoEscolher: (id: string) => void
}): React.JSX.Element {
  const fluxo = useJogar(carregar)
  // Fase V11: modo vitrine (só o bloco com o JOGAR; a tela não rola).
  const { vitrine, definirVitrine } = useAparencia()
  const { conta, abre } = useComoAbre()
  const status = useStatus(i)
  const abrirLigado = useAbrirLauncherLigado()
  const ocupado = fluxo.ocupado === i.id
  const outroOcupado = !!fluxo.ocupado && !ocupado
  const jogando = estado?.fase === 'jogando'
  const abrindo = estado?.fase === 'abrindo'
  const clicavel = !ocupado && !jogando && !outroOcupado
  // Dono com o servidor desligado: o botão separado liga pelo ServSquare e só então prepara o jogo.
  const mostrarLigar =
    abrirLigado && !!status?.dono && !status.online && status.podeLigar && clicavel && !abrindo
  const jogar = (modo: ModoJogar): void => void fluxo.jogar(i, undefined, modo)
  const principal = (
    <BotaoJogar
      i={i}
      estado={estado}
      ocupado={ocupado}
      outroOcupado={outroOcupado}
      mostrarLigar={mostrarLigar}
      aoJogar={jogar}
    />
  )

  return (
    <div
      ref={(el) => {
        if (el && vitrine) el.scrollTop = 0
      }}
      className={`relative min-h-0 flex-1 ${vitrine ? 'overflow-hidden' : 'overflow-auto'}`}
    >
      <div
        className="vitrine-sai coluna-pagina flex flex-col gap-5 py-6"
        data-escondido={vitrine || undefined}
        inert={vitrine}
      >
        <Destaque
          i={i}
          status={status}
          aoMudar={carregar}
          principal={principal}
          comoAbre={
            abrirLigado && (abre === 'direto' ? t('jogar.abreDireto') : t('jogar.abrePeloLauncher'))
          }
        />
        {fluxo.ocupado && (
          <AndamentoJogar
            progresso={fluxo.progresso}
            de={outroOcupado ? lista.find((x) => x.id === fluxo.ocupado)?.nome : undefined}
          />
        )}
        {fluxo.erro && <MensagemErro erro={fluxo.erro} />}
        <CardModsFaltando i={i} status={status} />
        <CardSessao i={i} estado={estado} aoJogarDeNovo={() => void fluxo.jogar(i)} />
        <SuasInstalacoes lista={lista} escolhida={i.id} aoEscolher={aoEscolher} />
        {/* Memória e Conta lado a lado (mockup); o Servidor, com mais a dizer, na largura toda. */}
        <div className="grid grid-cols-2 gap-3">
          <LinhaMemoria key={i.id} i={i} />
          <LinhaConta conta={conta} abre={abre} />
          <div className="col-span-2">
            <LinhaServidor
              i={i}
              status={status}
              aoAtualizar={() => jogar('instalar')}
              aoGravar={carregar}
            />
          </div>
        </div>
      </div>
      {vitrine && (
        <BlocoVitrine
          icone={
            i.imagem ? (
              <img
                src={i.imagem}
                alt=""
                className="h-14 w-14 shrink-0 border-2 border-linha object-cover [image-rendering:pixelated]"
              />
            ) : (
              <IconeDoServidor icone={null} nome={i.nome} tam={56} />
            )
          }
          nome={i.nome}
          principal={principal}
          aoMostrar={() => definirVitrine(false)}
        />
      )}
      {fluxo.dialogo}
    </div>
  )
}

// ---------- Destaque ----------

function Destaque({
  i,
  status,
  aoMudar,
  principal,
  comoAbre
}: {
  i: Instalacao
  status: StatusServidorJogo | null
  aoMudar: () => Promise<void>
  principal: React.ReactNode
  comoAbre: string | false
}): React.JSX.Element {
  const { aparencia, fundoApp, definirVitrine, tema } = useAparencia()
  const imgs = useImagensFundo()
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [falhou, setFalhou] = useState<string | null>(null) // imagem que não abriu
  const [soltando, setSoltando] = useState(false)
  // Prévia ao vivo enquanto mexe nos ajustes (salva logo depois); some quando a instalação recarrega.
  const [previa, setPrevia] = useState<{ id: string; escolha: EscolhaFundo | null } | null>(null)
  const salvar = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [agora] = useState(() => Date.now()) // "jogada há N dias" não precisa andar sozinho
  // O texto só anima quando a instalação muda (na primeira vez a tela já está entrando).
  const [anterior, setAnterior] = useState(i.id)
  const [trocou, setTrocou] = useState(false)
  if (anterior !== i.id) {
    setAnterior(i.id)
    setTrocou(true)
    setPrevia(null)
  }

  // Ordem (fundoRegras.ts): fundo da instalação > fundo do app > bioma padrão.
  const daInstalacao = previa && previa.id === i.id ? previa.escolha : i.fundo
  let efetivo = fundoEfetivo(daInstalacao, fundoApp, aparencia?.bioma ?? 'dia')
  if (efetivo.tipo === 'imagem' && efetivo.imagem === falhou) {
    efetivo = { tipo: 'bioma', bioma: aparencia?.bioma ?? 'dia' }
  }
  const minecraft = tema === 'minecraft'

  // Imagens: a nova entra por cima da anterior com crossfade (a anterior sai depois).
  const nomeImagem = efetivo.tipo === 'imagem' ? efetivo.imagem : null
  const [camadas, setCamadas] = useState<{ nome: string; chave: number; entra: boolean }[]>(() =>
    nomeImagem ? [{ nome: nomeImagem, chave: 0, entra: false }] : []
  )
  const topo = camadas[camadas.length - 1]
  if ((topo?.nome ?? null) !== nomeImagem) {
    setCamadas(
      nomeImagem
        ? [
            ...camadas.slice(-1),
            { nome: nomeImagem, chave: (topo?.chave ?? 0) + 1, entra: camadas.length > 0 }
          ]
        : []
    )
  }
  useEffect(() => {
    if (camadas.length < 2) return
    // A camada de baixo sai depois do crossfade (--dur-base).
    const t = setTimeout(() => setCamadas((c) => c.slice(-1)), DURACOES.normal)
    return () => clearTimeout(t)
  }, [camadas.length])
  useEffect(() => () => clearTimeout(salvar.current), [])

  // Guarda a escolha da instalação. "imediato": botão; senão, depois de parar de mexer.
  function definir(escolha: EscolhaFundo | null, imediato = true): void {
    setPrevia({ id: i.id, escolha })
    clearTimeout(salvar.current)
    const id = i.id
    salvar.current = setTimeout(
      async () => {
        const r = await window.api.definirFundoInstalacao(id, escolha)
        setErro(r.ok ? null : r.erro)
        await aoMudar() // a instalação volta com o fundo novo
        setPrevia((p) => (p && p.id === id && p.escolha === escolha ? null : p))
      },
      imediato ? 0 : 300
    )
  }

  async function soltar(e: React.DragEvent): Promise<void> {
    e.preventDefault()
    setSoltando(false)
    const arquivo = e.dataTransfer.files[0]
    if (!arquivo) return
    const nome = await imgs.arrastada(arquivo)
    if (nome) definir(escolhaDeImagem(nome, daInstalacao))
  }

  const imagemEfetiva = efetivo.tipo === 'imagem' ? efetivo : null

  return (
    <section
      aria-label={t('telaJogar.instalacao', { nome: i.nome })}
      data-testid="destaque-jogar"
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return
        e.preventDefault()
        setSoltando(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setSoltando(false)
      }}
      onDrop={(e) => void soltar(e)}
      // 340 px em 1366 × 768; encolhe com a altura para o Jogar caber sem rolar em 1024 × 640.
      className="relative isolate flex h-[clamp(14rem,calc(100vh-28.5rem),22.6667rem)] shrink-0 flex-col justify-between overflow-hidden rounded-[1.2rem] border border-borda text-on-dark"
    >
      {/* Fundo (Fase V4, seção 7.2): no tema Minecraft, o bioma vivo ou a imagem com os ajustes;
          nos outros, a imagem escolhida ou a capa da instalação (sem fundo animado). */}
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        {efetivo.tipo === 'bioma' &&
          (minecraft ? (
            <FundoAnimado bioma={efetivo.bioma} className="absolute inset-0 h-full w-full" />
          ) : (
            <Capa i={i} />
          ))}
        {imagemEfetiva &&
          camadas.map((c) => (
            <CamadaFundo
              key={c.chave}
              escolha={{ ...imagemEfetiva, imagem: c.nome }}
              className={c.entra ? 'anim-fundo' : ''}
              aoFalhar={() => setFalhou(c.nome)}
            />
          ))}
        {/* Escurece de baixo para cima: o nome e o JOGAR ficam legíveis sobre qualquer capa. */}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--text-on-light)_85%,transparent),color-mix(in_srgb,var(--text-on-light)_30%,transparent)_55%,transparent_85%)]" />
      </div>

      <div className="flex items-start justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          {minecraft && <BotaoVitrine ligada={false} aoAlternar={() => definirVitrine(true)} />}
          <Menu
            rotulo={t('telaJogar.trocarOFundo')}
            classeBotao={classesBotao('secundario', 'pequeno')}
            painel={
              <PainelFundo
                titulo={t('telaJogar.fundoDe', { nome: i.nome })}
                rotulo={t('telaJogar.fundoDaInstalacao')}
                atual={daInstalacao}
                definir={(e, imediato) => {
                  if (e?.tipo !== 'instalacao') definir(e, imediato)
                }}
                imgs={imgs}
                emTodas={async (e) => {
                  const r = await window.api.usarFundoEmTodas(e)
                  setErro(r.ok ? null : r.erro)
                  await aoMudar()
                }}
              />
            }
          >
            {t('telaJogar.fundo')}
          </Menu>
        </div>
        <PilulaServidor status={status} />
      </div>

      <div
        key={i.id}
        className={`flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-8 pb-7 ${trocou ? 'anim-pagina' : ''}`}
      >
        <div className="flex min-w-0 flex-1 basis-[20rem] flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Selo tom="play">{oQueEInstalacao(i.origem, i.mods)}</Selo>
            <Selo>
              {NOMES_LOADER[i.loader]} {i.versao}
            </Selo>
          </div>
          <h2
            className="truncate font-titulo text-titulo-jogar leading-[1.15] font-bold [text-shadow:0_2px_12px_color-mix(in_srgb,var(--text-on-light)_60%,transparent)]"
            title={i.nome}
          >
            {i.nome}
          </h2>
          <p className="truncate text-corpo opacity-90">
            {fraseDaInstalacao(i, status?.nome ?? null, agora)}
            {i.loader === 'forge' && ehForgeAntigo(i.versao) && (
              <> {t('tipos.forge.estaVersaoUsaJava8')}</>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2">
          {principal}
          {comoAbre && (
            <span data-testid="como-abre" className="text-secundario opacity-90">
              {comoAbre}
            </span>
          )}
        </div>
      </div>

      {soltando && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 grid place-items-center rounded-(--raio-item) border-2 border-dashed border-accent bg-(--text-on-light)/60 text-corpo font-bold text-on-dark"
        >
          {t('telaJogar.solteAImagemParaUsar')}
        </div>
      )}
      {(erro ||
        falhou === nomeImagem ||
        (falhou && efetivo.tipo === 'bioma' && i.fundo?.tipo === 'imagem')) && (
        <div className="absolute top-16 left-4 flex max-w-sm flex-col gap-2 text-texto">
          {erro && <MensagemErro erro={erro} />}
          {falhou && i.fundo?.tipo === 'imagem' && i.fundo.imagem === falhou && (
            <Aviso tipo="atencao">
              <span>{t('telaJogar.aImagemDestaInstalacaoNao')}</span>
            </Aviso>
          )}
        </div>
      )}
    </section>
  )
}

// Estado do servidor ligado à instalação, no canto do destaque (o detalhe fica na linha Servidor).
function PilulaServidor({
  status
}: {
  status: StatusServidorJogo | null
}): React.JSX.Element | null {
  if (!status) return null
  const situacao = status.ligando ? 'ligando' : status.online ? 'ligado' : 'desligado'
  return (
    <span
      data-testid="pilula-servidor"
      className="flex h-9 max-w-[60%] items-center gap-2 rounded-full bg-(--flutuante) px-3.5 text-secundario font-semibold text-texto"
    >
      <BolinhaStatus estado={situacao} />
      <span className="truncate">
        {status.ligando
          ? t('jogar.servidorLigando')
          : status.online === null
            ? t('jogar.servidorSemEndereco')
            : status.online
              ? t('jogar.servidorLigado', {
                  count: status.contagem?.online ?? status.jogadores.length
                })
              : t('telaJogar.servidorDesligado')}
      </span>
    </span>
  )
}

// Botão principal do Jogar (INSTALAR/ATUALIZAR, ou JOGAR com o launcher ligado): o mesmo no
// destaque e no bloco da vitrine (Fase V11).
function BotaoJogar({
  i,
  estado,
  ocupado,
  outroOcupado,
  mostrarLigar,
  aoJogar
}: {
  i: Instalacao
  estado: EstadoJogo | null
  ocupado: boolean
  outroOcupado: boolean
  mostrarLigar: boolean
  aoJogar: (modo: ModoJogar) => void
}): React.JSX.Element {
  const abrirLigado = useAbrirLauncherLigado()
  const [agora, setAgora] = useState(() => Date.now())
  const jogando = estado?.fase === 'jogando'
  const abrindo = estado?.fase === 'abrindo'
  useEffect(() => {
    if (!jogando) return
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [jogando])
  const texto = ocupado
    ? t('telaJogar.preparando2')
    : abrindo
      ? t('telaJogar.abrindoOLauncher')
      : jogando
        ? t('telaJogar.jogando', { tempo: tempo(agora - Date.parse(estado.desde)) })
        : desatualizada(i)
          ? t('telaJogar.atualizarEJogar')
          : t('telaJogar.jogar')
  const clicavel = !ocupado && !jogando && !outroOcupado
  const instalar = precisaInstalar(i) || ocupado
  if (!abrirLigado) {
    return instalar ? (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={!ocupado && !outroOcupado ? () => aoJogar('instalar') : undefined}
          aria-disabled={ocupado || outroOcupado}
          className={`${classesBotao('primario', 'grande')} ${
            ocupado || outroOcupado
              ? 'cursor-default active:translate-y-0! active:border-b-[3px]!'
              : ''
          } ${ocupado ? 'anim-brilho' : ''}`}
        >
          <span
            key={rotuloInstalar(i, ocupado)}
            className={`anim-linha ${ocupado ? 'pontos' : ''}`}
          >
            {rotuloInstalar(i, ocupado)}
          </span>
        </button>
        <JogarEmBreve />
      </div>
    ) : (
      <div className="flex items-start gap-2 text-texto">
        <AcoesDaInstalada key={i.id} i={i} />
        <JogarEmBreve />
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={clicavel ? () => aoJogar('jogar') : undefined}
        aria-disabled={!clicavel}
        className={`${classesBotao('primario', 'grande')} tabular-nums ${
          texto.length > 10 ? 'text-lg!' : ''
        } ${
          // Sem clique (preparando, abrindo, jogando): o relevo não afunda.
          clicavel ? '' : 'cursor-default active:translate-y-0! active:border-b-[3px]!'
        } ${ocupado || abrindo ? 'anim-brilho' : ''}`}
      >
        <span
          key={texto.split(' ·')[0]}
          className={`anim-linha ${ocupado || abrindo ? 'pontos' : ''}`}
        >
          {texto}
        </span>
      </button>
      {mostrarLigar && (
        <Botao variante="secundario" onClick={() => aoJogar('ligar')}>
          {t('telaJogar.ligarServidorEJogar')}
        </Botao>
      )}
    </div>
  )
}

// Barra de progresso do JOGAR (baixando e preparando), logo abaixo do destaque. `de`: o nome da
// instalação em andamento, quando a pessoa está olhando outra.
function AndamentoJogar({
  progresso,
  de
}: {
  progresso: Progresso | null
  de?: string
}): React.JSX.Element {
  const vel = useVelocidade(progresso)
  const etapa = progresso?.etapa ?? t('telaJogar.preparando')
  return (
    <div
      data-testid="andamento-jogar"
      className="flex flex-col gap-1 rounded-(--raio-item) border border-borda bg-(--superficie) px-5 py-3 text-meta"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <span className="min-w-0 truncate">
          {de ? t('jogar.andamentoDe', { nome: de, etapa }) : etapa}
        </span>
        {progresso && progresso.total > 0 && (
          <span className="shrink-0 font-mono text-xs text-muted">
            {t('telaJogar.de', {
              bytes: bytes(progresso.recebido),
              bytes2: bytes(progresso.total)
            })}
            {vel.porSegundo > 0 && ` · ${bytes(vel.porSegundo)}/s`}
            {vel.restante !== null && ` · falta ${tempo(vel.restante * 1000)}`}
          </span>
        )}
      </div>
      <BarraProgresso
        rotulo={progresso?.etapa ?? t('telaJogar.preparando3')}
        valor={progresso?.recebido ?? 0}
        maximo={progresso?.total ?? 0}
      />
    </div>
  )
}

// ---------- Suas instalações ----------

// A fileira para trocar de instalação com um clique: as jogadas por último, a escolhida marcada
// e o cartão de Nova instalação. "Ver todas" leva a Instalações.
function SuasInstalacoes({
  lista,
  escolhida,
  aoEscolher
}: {
  lista: Instalacao[]
  escolhida: string
  aoEscolher: (id: string) => void
}): React.JSX.Element {
  return (
    <section aria-labelledby="suas-instalacoes" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="suas-instalacoes" className="text-secao font-bold">
          {t('jogar.suasInstalacoes')}
        </h2>
        <button
          type="button"
          onClick={() => irPara({ area: 'play', pagina: 'Instalações' })}
          className="text-secundario font-semibold text-play underline underline-offset-4"
        >
          {t('jogar.verTodas')}
        </button>
      </div>
      <ul className="grid grid-cols-4 gap-4">
        {instalacoesRecentes(lista, escolhida, RECENTES).map((x) => (
          <li key={x.id} className="anim-item">
            <CartaoJogar i={x} escolhida={x.id === escolhida} aoEscolher={() => aoEscolher(x.id)} />
          </li>
        ))}
        <li>
          <button
            type="button"
            data-testid="jogar-nova-instalacao"
            onClick={pedirNovaInstalacao}
            className="flex h-full min-h-[8rem] w-full flex-col items-center justify-center gap-1 rounded-(--raio-item) border-2 border-dashed border-borda bg-(--superficie) text-texto-suave transition-colors duration-(--dur-fast) passar:border-borda-campo passar:text-texto"
          >
            <span aria-hidden="true" className="text-2xl leading-none">
              +
            </span>
            <span className="text-corpo font-semibold">{t('jogar.novaInstalacao')}</span>
          </button>
        </li>
      </ul>
    </section>
  )
}

function CartaoJogar({
  i,
  escolhida,
  aoEscolher
}: {
  i: Instalacao
  escolhida: boolean
  aoEscolher: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid="cartao-jogar"
      data-instalacao={i.nome}
      aria-pressed={escolhida}
      onClick={aoEscolher}
      className={`flex h-full w-full flex-col overflow-hidden rounded-(--raio-item) border-2 bg-(--superficie) text-left transition-colors duration-(--dur-fast) ${
        escolhida ? 'border-destaque' : 'border-borda passar:border-borda-campo'
      }`}
    >
      <div className="relative aspect-[16/5] w-full overflow-hidden">
        <Capa i={i} />
        {escolhida && (
          <span className="absolute top-2 left-2 inline-flex h-[1.6rem] items-center rounded-full bg-destaque px-2.5 text-selo font-bold text-texto-no-destaque">
            {t('jogar.escolhida')}
          </span>
        )}
      </div>
      <span className="flex min-w-0 flex-col gap-0.5 px-3 py-2.5">
        <span className="truncate text-corpo font-bold" title={i.nome}>
          {i.nome}
        </span>
        <span className="truncate text-meta text-texto-suave">
          {NOMES_LOADER[i.loader]} {i.versao} · {oQueEInstalacao(i.origem, i.mods)}
        </span>
      </span>
    </button>
  )
}

// ---------- Memória, Servidor e Conta (uma linha cada) ----------

function Linha({
  rotulo,
  children,
  acao,
  titulo
}: {
  rotulo: string
  children: React.ReactNode
  acao?: React.ReactNode
  titulo?: string
}): React.JSX.Element {
  return (
    <div className="flex min-h-[3.2rem] min-w-0 items-center gap-3 rounded-(--raio-item) border border-borda bg-(--superficie) px-4 py-2">
      <span className="shrink-0 text-secundario text-texto-suave">{rotulo}</span>
      <span
        className="flex min-w-0 flex-1 items-center gap-2 text-corpo font-semibold"
        title={titulo}
      >
        {children}
      </span>
      {acao}
    </div>
  )
}

function LinhaMemoria({ i }: { i: Instalacao }): React.JSX.Element {
  const [m, setM] = useState<MemoriaJogo | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [aberta, setAberta] = useState(false)
  const salvar = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    window.api.memoriaDoJogo(i.id).then((r) => (r.ok ? setM(r.valor) : setErro(r.erro)))
  }, [i.id])

  function mudar(ram: number): void {
    setM((x) => x && { ...x, atual: ram, cabe: ram <= x.disponivel })
    clearTimeout(salvar.current)
    salvar.current = setTimeout(() => {
      window.api.definirMemoriaDoJogo(i.id, ram).then((r) => {
        setErro(r.ok ? null : r.erro)
        if (r.ok) setM(r.valor)
      })
    }, 400)
  }

  const valor = !m
    ? t('telaJogar.contandoMods')
    : m.atual !== m.sugerida
      ? t('jogar.memoriaOutra', { atual: m.atual, sugerida: m.sugerida })
      : m.mods > 0
        ? t('jogar.memoriaSugerida', { atual: m.atual, count: m.mods })
        : t('jogar.memoriaSugeridaSemMods', { atual: m.atual })

  return (
    <>
      <Linha
        rotulo={t('jogar.memoria')}
        titulo={valor}
        acao={
          m && (
            <Botao tamanho="pequeno" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
              {aberta ? t('jogar.pronto') : t('jogar.ajustar')}
            </Botao>
          )
        }
      >
        {m && !m.cabe && <IconeAtencao className="h-4 w-4 shrink-0 text-warning" />}
        <span className={`truncate tabular-nums ${m && !m.cabe ? 'text-warning' : ''}`}>
          {valor}
        </span>
      </Linha>
      {/* O ajuste abre embaixo das três linhas, na largura toda. */}
      {/* O erro de ler ou gravar continua à vista com o ajuste fechado. */}
      {(aberta || erro) && (
        <section className="order-last col-span-full flex flex-col gap-2 rounded-(--raio-item) border border-borda bg-(--superficie) p-4">
          {aberta && m && (
            <>
              <Slider
                rotulo={t('telaJogar.memoriaDoJogo')}
                valor={m.atual}
                min={m.min}
                max={m.max}
                aoMudar={mudar}
                formatar={(v) => `${v} GB`}
              />
              <p className="text-xs text-muted">
                {t('telaJogar.sugeridoGb', { sugerida: m.sugerida, mods: m.mods })}{' '}
                {m.mods === 1 ? t('telaJogar.mod') : t('telaJogar.mods')}{' '}
                {t('telaJogar.eAMemoriaDestePc')}
                {m.servidor !== null &&
                  t('telaJogar.oServidorRodaNestePc', {
                    servidor: m.servidor,
                    disponivel: m.disponivel
                  })}
                {m.atual !== m.sugerida && (
                  <>
                    {' '}
                    <button
                      type="button"
                      className="underline hover:text-texto"
                      onClick={() => mudar(m.sugerida)}
                    >
                      {t('telaJogar.usarASugestao')}
                    </button>
                  </>
                )}
              </p>
              {!m.cabe && (
                <p className="text-meta text-warning">
                  <IconeAtencao className="mr-1 inline-block h-3.5 w-3.5 shrink-0 align-[-2px]" />{' '}
                  {t('telaJogar.comOServidorLigadoNeste', {
                    atual: m.atual,
                    disponivel: m.disponivel
                  })}
                </p>
              )}
            </>
          )}
          {erro && <MensagemErro erro={erro} />}
        </section>
      )}
    </>
  )
}

const TEXTO_PEDIDO: Record<NonNullable<StatusServidorJogo['pedido']>['situacao'], string> = {
  pendente: t('telaJogar.aguardandoODonoAprovar'),
  aprovado: t('telaJogar.aprovadoVoceEstaNaWhitelist'),
  recusado: t('telaJogar.recusadoPeloDono'),
  desconhecido: t('telaJogar.aguardandoODonoAprovar'),
  naoEnviado: t('telaJogar.pedidoParaEntrarVaiQuando')
}

// O servidor ligado à instalação: estado, endereço, o recado do dono e o pedido para entrar.
// Para o amigo, "Não consigo entrar" (Fase M5).
// Passo 65 (B2): o JOGAR abre já conectado neste servidor, ou normal ("Nenhum").
function EscolhaEntrar({
  i,
  nome,
  aoGravar
}: {
  i: Instalacao
  nome: string
  aoGravar: () => Promise<void>
}): React.JSX.Element {
  const [valor, setValor] = useState(i.entrarDireto)
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  async function mudar(novo: boolean): Promise<void> {
    setValor(novo)
    setGravando(true) // uma escolha por vez: a volta de uma falha não pisa na outra
    const r = await window.api.escolherEntrarDireto(i.id, novo)
    setGravando(false)
    setErro(r.ok ? null : r.erro.mensagem)
    if (!r.ok) setValor(!novo)
    else await aoGravar() // a lista guarda a escolha: trocar de instalação e voltar não a desfaz
  }
  return (
    <span className="flex shrink-0 items-center gap-2" data-testid="escolha-entrar">
      <span className="text-secundario text-texto-suave">{t('jogar.aoJogarEntrarEm')}</span>
      <Selecao
        aria-label={t('jogar.aoJogarEntrarEm')}
        abrirParaBaixo
        title={erro ?? undefined}
        value={valor ? 'servidor' : 'nenhum'}
        disabled={gravando}
        onChange={(e) => void mudar(e.target.value === 'servidor')}
      >
        <option value="nenhum">{t('jogar.entrarNenhum')}</option>
        <option value="servidor">{nome}</option>
      </Selecao>
      {erro && (
        <span role="alert" className="text-secundario text-danger">
          {erro}
        </span>
      )}
    </span>
  )
}

function LinhaServidor({
  i,
  status,
  aoAtualizar,
  aoGravar
}: {
  i: Instalacao
  status: StatusServidorJogo | null
  aoAtualizar: () => void
  aoGravar: () => Promise<void>
}): React.JSX.Element {
  if (!status) {
    return (
      <Linha rotulo={t('jogar.servidor')}>
        <span className="truncate font-normal text-texto-suave">
          {t('telaJogar.semServidorLigadoAEsta')}
        </span>
      </Linha>
    )
  }
  const situacao = status.ligando ? 'ligando' : status.online ? 'ligado' : 'desligado'
  const estado = status.ligando
    ? t('telaJogar.ligando')
    : status.online === null
      ? t('telaJogar.semEndereco')
      : status.online
        ? status.contagem
          ? `${status.contagem.online}/${status.contagem.max} online`
          : t('telaJogar.online', { length: status.jogadores.length })
        : t('telaJogar.servidorDesligado')
  const recado =
    !status.online && status.mensagem
      ? t('telaJogar.recadoDoDono', { mensagem: status.mensagem })
      : null
  const pedido = status.pedido
    ? `${TEXTO_PEDIDO[status.pedido.situacao]} (${status.pedido.nick})`
    : null
  return (
    <Linha
      rotulo={t('jogar.servidor')}
      titulo={[status.nome, estado, status.endereco, recado, pedido].filter(Boolean).join(' · ')}
      acao={
        <>
          <EscolhaEntrar
            key={`${i.id}-${i.entrarDireto}`}
            i={i}
            nome={status.nome}
            aoGravar={aoGravar}
          />
          {!status.dono && (
            <BotaoDiagnostico
              rotulo={t('telaJogar.naoConsigoEntrar')}
              titulo={t('telaJogar.naoConsigoEntrarEm', { nome: i.nome })}
              tamanho="pequeno"
              rodar={() => window.api.diagnosticarInstalacao(i.id)}
              aoConsertar={async () => {
                // Único conserto do amigo: atualizar a instalação (mesmo fluxo do ATUALIZAR).
                aoAtualizar()
                return 'fechar'
              }}
            />
          )}
        </>
      }
    >
      <BolinhaStatus estado={situacao} />
      <span className="min-w-0 truncate">
        {status.nome}
        <span className="font-normal text-texto-suave">
          {' · '}
          {estado}
          {status.endereco && (
            <>
              {' · '}
              <span className="font-mono text-meta">{status.endereco}</span>
            </>
          )}
          {recado && ` · ${recado}`}
        </span>
        {pedido && (
          <span
            className={`font-normal ${
              status.pedido!.situacao === 'aprovado'
                ? 'text-online'
                : status.pedido!.situacao === 'recusado'
                  ? 'text-danger'
                  : 'text-warning'
            }`}
          >
            {' · '}
            {pedido}
          </span>
        )}
      </span>
    </Linha>
  )
}

// A conta e por onde o JOGAR vai abrir. "Trocar" (ou "Entrar") leva a Configurações › Conta.
function LinhaConta({
  conta,
  abre
}: {
  conta: ContaTela | null
  abre: 'direto' | 'launcher'
}): React.JSX.Element {
  const perfil = conta?.perfil
  const caminho = abre === 'direto' ? t('jogar.abreDireto') : t('jogar.abrePeloLauncher')
  return (
    <Linha
      rotulo={t('jogar.conta')}
      titulo={`${perfil?.nome ?? t('jogar.semConta')} · ${caminho}`}
      acao={
        <Botao
          tamanho="pequeno"
          onClick={() => irPara({ area: 'play', pagina: 'Conta Microsoft' })}
        >
          {perfil ? t('jogar.trocar') : t('jogar.entrar')}
        </Botao>
      }
    >
      {perfil ? (
        <span data-conta-jogar className="flex min-w-0 items-center gap-2">
          <CabecaJogador nome={perfil.nome} imagem={perfil.cabeca} tamanho={28} />
          <span className="truncate">{perfil.nome}</span>
        </span>
      ) : (
        <span className="shrink-0">{t('jogar.semConta')}</span>
      )}
      <span className="truncate font-normal text-texto-suave">· {caminho}</span>
    </Linha>
  )
}

// Status do servidor da instalação (atualiza a cada 15 s).
function useStatus(i: Instalacao): StatusServidorJogo | null {
  const [s, setS] = useState<{ id: string; valor: StatusServidorJogo | null } | null>(null)
  useEffect(() => {
    let vivo = true
    const ler = (): void => {
      window.api
        .statusDoServidorDoJogo(i.id)
        .then((r) => vivo && setS({ id: i.id, valor: r.ok ? r.valor : null }))
    }
    ler()
    const t = setInterval(ler, 15_000)
    const parar = window.api.aoMudarEstado(() => ler())
    const pararDownloads = window.api.aoMudarDownloads(() => ler()) // mods que faltaram ao ligar
    return () => {
      vivo = false
      clearInterval(t)
      parar()
      pararDownloads()
    }
  }, [i.id])
  return s?.id === i.id ? s.valor : null
}

// ---------- Depois de fechar o jogo ----------

function CardSessao({
  i,
  estado,
  aoJogarDeNovo
}: {
  i: Instalacao
  estado: EstadoJogo | null
  aoJogarDeNovo: () => void
}): React.JSX.Element | null {
  const [travamento, setTravamento] = useState<TravamentoMods | null>(null)
  const [suspeitos, setSuspeitos] = useState<Set<string>>(new Set())
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const fechou = estado?.fase === 'fechou' ? estado : null

  useEffect(() => {
    if (!fechou?.travou) return
    // A mesma análise da Fase 25 (relatório × mods), na pasta da instalação.
    window.api
      .paraInstalacao(i.id)
      .travamentoMods()
      .then((r) => {
        if (!r.ok || !r.valor) return
        setTravamento(r.valor)
        setSuspeitos(new Set(r.valor.suspeitos.map((s) => s.chave)))
      })
  }, [fechou?.travou, fechou?.quando, i.id])

  if (!fechou) return null
  const fechar = (): void => void window.api.dispensarSessao(i.id)
  return (
    <section
      className="anim-item flex flex-col gap-3 border border-linha bg-panel p-4"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <p className="flex-1 text-meta">
          {fechou.travou ? (
            <span className="text-warning">
              <IconeAtencao className="inline-block h-3.5 w-3.5 shrink-0 align-[-2px] mr-1" />
              {t('telaJogar.oJogoFechouComUm')}
            </span>
          ) : (
            t('telaJogar.sessaoEncerrada')
          )}{' '}
          {t('telaJogar.voceJogou')} <b>{duracaoLonga(fechou.duracaoMs)}</b>.
        </p>
        <Botao tamanho="pequeno" onClick={fechar}>
          {t('telaJogar.fechar')}
        </Botao>
      </div>
      {fechou.travou && travamento && (
        <div className="flex flex-col gap-2 border-t border-linha pt-3 text-meta">
          {travamento.causa && <p>{travamento.causa}</p>}
          {travamento.suspeitos.length ? (
            <>
              <p className="text-muted">{t('telaJogar.modsQuePodemTerCausado')}</p>
              {travamento.suspeitos.map((s) => (
                <CaixaSelecao
                  key={s.chave}
                  marcada={suspeitos.has(s.chave)}
                  disabled={ocupado}
                  aoMudar={(v) =>
                    setSuspeitos((x) => {
                      const n = new Set(x)
                      if (v) n.add(s.chave)
                      else n.delete(s.chave)
                      return n
                    })
                  }
                >
                  <b>{s.titulo}</b> <span className="text-muted">— {s.motivo}</span>
                </CaixaSelecao>
              ))}
              <Botao
                className="self-start"
                variante="primario"
                disabled={ocupado || !suspeitos.size}
                onClick={async () => {
                  setOcupado(true)
                  const api = window.api.paraInstalacao(i.id)
                  const r = await api.desativarETentar([...suspeitos], travamento.nome)
                  setOcupado(false)
                  if (!r.ok) return setErro(r.erro)
                  fechar()
                  aoJogarDeNovo()
                }}
              >
                {t('telaJogar.desativarETentarDeNovo')}
              </Botao>
            </>
          ) : (
            <p className="text-muted">{t('telaJogar.oRelatorioNaoApontaNenhum')}</p>
          )}
          {erro && <MensagemErro erro={erro} />}
        </div>
      )}
    </section>
  )
}

// ---------- Mods que faltaram ao ligar o servidor ----------

const ESTADO_DO_MOD: Record<string, { texto: string; cor: string }> = {
  aguardando: { texto: t('telaJogar.aguardandoODownload'), cor: 'text-muted' },
  conferindo: { texto: t('telaJogar.detectadoConferindo'), cor: 'text-warning' },
  pronto: { texto: t('telaJogar.instalado'), cor: 'text-online' },
  diferente: { texto: t('telaJogar.arquivoDiferente'), cor: 'text-danger' }
}

// Só o dono: o servidor desta instalação fechou ao ligar porque faltam mods. Cada mod achado no
// Modrinth tem o link da página; o app reconhece o arquivo baixado (pelo hash) e põe na pasta mods.
function CardModsFaltando({
  i,
  status
}: {
  i: Instalacao
  status: StatusServidorJogo | null
}): React.JSX.Element | null {
  const downloads = useDownloads()
  const [erro, setErro] = useState<ErroTela | null>(null)
  const faltando = status?.dono ? status.faltando : null
  if (!faltando?.mods.length) return null
  const linhas = faltando.mods.map((m) => ({
    m,
    d: m.arquivo ? (downloads.find((x) => x.arquivo === m.arquivo) ?? null) : null
  }))
  const achados = linhas.filter((l) => l.d)
  const tudoPronto =
    achados.length === linhas.length && achados.every((l) => l.d!.estado === 'pronto')
  const abrir = async (r: Promise<{ ok: boolean; erro?: ErroTela }>): Promise<void> => {
    const x = await r
    setErro(x.ok ? null : (x.erro ?? null))
  }
  return (
    <section
      className="anim-item flex flex-col gap-3 border border-warning bg-panel p-4"
      aria-live="polite"
    >
      <p className="text-meta text-warning">
        <IconeAtencao className="mr-1 inline-block h-3.5 w-3.5 shrink-0 align-[-2px]" />
        {tudoPronto ? (
          <>
            {t('telaJogar.tudoInstaladoLigueOServidor')} <b>{status!.nome}</b>{' '}
            {t('telaJogar.deNovo')}
          </>
        ) : (
          <>
            {t('telaJogar.oServidor')} <b>{status!.nome}</b> {t('telaJogar.naoLigouFalta')}{' '}
            {linhas.length === 1
              ? t('telaJogar.n1Mod')
              : t('telaJogar.mods2', { length: linhas.length })}
          </>
        )}
      </p>
      {!tudoPronto && (
        <p className="text-meta text-muted">{t('telaJogar.algunsModsDoServidorPrecisam')}</p>
      )}
      <ul className="flex flex-col divide-y divide-linha border-y border-linha">
        {linhas.map(({ m, d }) => {
          const e = d ? ESTADO_DO_MOD[d.estado] : null
          return (
            <li key={m.id} className="flex items-center gap-3 py-2 text-meta">
              <span className="min-w-0 flex-1">
                <b>{m.titulo ?? m.id}</b>
                <span className="text-muted">
                  {' '}
                  {t('telaJogar.pedidoPor', { pedidoPor: m.pedidoPor })}
                  {m.exige &&
                    t('telaJogar.versao', {
                      replace: m.exige.replace(/ or later$/, t('telaJogar.ouMaisNova'))
                    })}
                </span>
                {!d && (
                  <span className="block text-xs text-muted">
                    {t('telaJogar.oAppNaoAchouEste', { versao: i.versao })}
                  </span>
                )}
              </span>
              {e && (
                <span className={`text-xs ${e.cor}`}>
                  {d?.motivo ?? e.texto}
                  {!d?.motivo && d?.estado === 'pronto' && (
                    <IconeOk className="ml-1 inline h-[1em] w-[1em] align-[-0.125em]" />
                  )}
                </span>
              )}
              {d && d.estado !== 'pronto' && (
                <Botao
                  tamanho="pequeno"
                  variante="primario"
                  onClick={() => void abrir(window.api.abrirPaginaDownload(d.id))}
                >
                  {t('telaJogar.abrirPagina')}
                </Botao>
              )}
              {!d && (
                <Botao
                  tamanho="pequeno"
                  onClick={() => void abrir(window.api.buscarModFaltando(m.id))}
                >
                  {t('telaJogar.procurarNoModrinth')}
                </Botao>
              )}
            </li>
          )
        })}
      </ul>
      {achados.length > 0 && !tudoPronto && (
        <Botao
          className="self-start"
          tamanho="pequeno"
          onClick={() => abrirDownloads(achados[0].d!.alvo)}
        >
          {t('telaJogar.jaBaixeiEscolherOArquivo')}
        </Botao>
      )}
      {erro && <MensagemErro erro={erro} />}
    </section>
  )
}
