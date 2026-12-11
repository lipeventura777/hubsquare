import { useCallback, useEffect, useState } from 'react'
import {
  AVISOS,
  NOMES_AVISOS,
  type AjustesJogo,
  type ErroTela,
  type InfoServidor,
  type LimitesRam,
  type Instalacao,
  type Resultado
} from '../../../shared/tipos'
import { ApiDaInstalacao } from '../componentes/api'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeInstalacoes } from '../icones'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import {
  Botao,
  CaixaSelecao,
  Campo,
  EstadoVazio,
  Interruptor,
  PaginaAjustes,
  Secao,
  Selecao,
  Slider
} from '../componentes/ui'
import { Explorar, type ExtrasExplorar } from '../mods/Explorar'
import { useAvisosOcultos } from '../mods/FraseCompat'
import { Instalados } from '../mods/Instalados'
import { BotaoDownloadsPendentes } from '../mods/DownloadsNecessarios'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { useMudancasPendentes } from '../estrutura/mudancasPendentes'
import { t } from '../../../shared/i18n'
import { CHAVE_INSTALACAO, irParaRota } from '../estrutura/navegar'
import { GrupoEnergia } from '../configuracoes/Energia'

// PlaySquare (Fase P3, DESIGN.md seção 6.1.5): Explorar e Conteúdo são os MESMOS componentes da
// tela Mods do ServSquare, só que apontados para a instalação escolhida (ApiDaInstalacao).

const CHAVE = 'hubsquare:instalacaoEscolhida'

function lerEscolhida(): string | null {
  try {
    return localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

// Instalação escolhida (lembrada entre as telas) e o "info" dela no formato das telas de mods.
// "fixa": a página em volta já escolheu (o seletor dela manda, mesmo sem armazenamento).
function useInstalacao(fixa?: string): {
  lista: Instalacao[] | null
  escolhida: Instalacao | null
  info: InfoServidor | null
  erro: ErroTela | null
  escolher: (id: string) => void
  recarregar: () => Promise<void>
} {
  const [lista, setLista] = useState<Instalacao[] | null>(null)
  const [id, setId] = useState<string | null>(() => fixa ?? lerEscolhida())
  const [info, setInfo] = useState<InfoServidor | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => {
    window.api.listarInstalacoes().then((r) => (r.ok ? setLista(r.valor) : setErro(r.erro)))
  }, [])

  const escolhida = lista?.find((i) => i.id === id) ?? lista?.[0] ?? null

  const recarregar = useCallback(async (): Promise<void> => {
    if (!escolhida) return
    const [r, l] = await Promise.all([
      window.api.instalacaoInfo(escolhida.id),
      window.api.listarInstalacoes()
    ])
    if (r.ok) setInfo(r.valor)
    else setErro(r.erro)
    if (l.ok) setLista(l.valor)
  }, [escolhida])

  useEffect(() => {
    if (!escolhida) return
    let vivo = true
    window.api.instalacaoInfo(escolhida.id).then((r) => {
      if (!vivo) return
      if (r.ok) setInfo(r.valor)
      else setErro(r.erro)
    })
    return () => {
      vivo = false
    }
  }, [escolhida])

  return {
    lista,
    escolhida,
    info: info && escolhida && info.jogador?.instalacaoId === escolhida.id ? info : null,
    erro,
    escolher: (novo) => {
      setId(novo)
      try {
        localStorage.setItem(CHAVE, novo)
      } catch {
        // sem armazenamento: só não lembra
      }
    },
    recarregar
  }
}

function Seletor({
  lista,
  escolhida,
  aoEscolher
}: {
  lista: Instalacao[]
  escolhida: Instalacao
  aoEscolher: (id: string) => void
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-3 border border-linha bg-panel p-4">
      <span className="text-meta font-bold">{t('conteudoDoJogo.instalacao')}</span>
      <Selecao
        aria-label={t('conteudoDoJogo.instalacao')}
        value={escolhida.id}
        onChange={(e) => aoEscolher(e.target.value)}
        className="min-w-[16rem]"
      >
        {lista.map((i) => (
          <option key={i.id} value={i.id}>
            {i.nome} · {i.versao}
          </option>
        ))}
      </Selecao>
      <span className="text-xs text-muted">{t('conteudoDoJogo.tudoOQueVoceInstalar')}</span>
    </div>
  )
}

function SemInstalacao(): React.JSX.Element {
  return (
    <EstadoVazio
      icone={<IconeInstalacoes />}
      titulo={t('conteudoDoJogo.nenhumaInstalacaoAinda')}
      texto={t('conteudoDoJogo.crieUmaInstalacaoOuEntre')}
    />
  )
}

// instalacaoId: a página em volta já diz qual é a instalação e mostra o seletor dela (Passo 54).
export function TelaDoJogo({
  tela,
  instalacaoId,
  explorar
}: {
  tela: 'Explorar' | 'Conteúdo'
  instalacaoId?: string
  explorar?: ExtrasExplorar // Passo 60: o que a página do Explorar passa
}): React.JSX.Element {
  const semSeletor = !!instalacaoId
  const { lista, escolhida, info, erro, escolher, recarregar } = useInstalacao(instalacaoId)
  if (!lista) {
    return (
      <PaginaAjustes>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={4} />}
      </PaginaAjustes>
    )
  }
  if (!escolhida)
    return (
      <PaginaAjustes>
        <SemInstalacao />
      </PaginaAjustes>
    )
  return (
    <PaginaAjustes largo>
      {!semSeletor && <Seletor lista={lista} escolhida={escolhida} aoEscolher={escolher} />}
      {erro && <MensagemErro erro={erro} />}
      {tela === 'Conteúdo' && <BotaoDownloadsPendentes alvo={`jogo:${escolhida.id}`} />}
      {!info ? (
        <Esqueleto linhas={4} />
      ) : (
        <ApiDaInstalacao id={escolhida.id}>
          {tela === 'Explorar' ? (
            <Explorar key={escolhida.id} info={info} aoInstalar={recarregar} {...explorar} />
          ) : (
            <>
              <Recomendados key={`r-${escolhida.id}`} i={escolhida} aoMudar={recarregar} />
              <Instalados
                key={escolhida.id}
                info={info}
                estado="desligado"
                aoMudar={recarregar}
                // Adicionar conteúdo: o Explorar abre travado nesta instalação (Passo 60).
                aoAdicionar={() => {
                  try {
                    localStorage.setItem(CHAVE_INSTALACAO, escolhida.id)
                  } catch {
                    // sem armazenamento: o Explorar abre na primeira instalação
                  }
                  irParaRota({ pagina: 'Explorar', aba: 'jogo', secao: 'travado' })
                }}
              />
            </>
          )}
        </ApiDaInstalacao>
      )}
    </PaginaAjustes>
  )
}

// Recomendados do servidor (convite): o jogador escolhe quais quer. Vale na hora.
function Recomendados({
  i,
  aoMudar
}: {
  i: Instalacao
  aoMudar: () => Promise<void>
}): React.JSX.Element | null {
  const opcionais = i.convite?.opcionais ?? []
  const [recusados, setRecusados] = useState(
    () => new Set(opcionais.filter((o) => o.recusado).map((o) => o.path))
  )
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [progresso, setProgresso] = useState<{
    etapa: string
    recebido: number
    total: number
  } | null>(null)
  useEffect(() => window.api.aoProgredir(setProgresso), [])
  if (!opcionais.length) return null
  const mudou = opcionais.some((o) => o.recusado !== recusados.has(o.path))
  return (
    <Secao
      titulo={t('conteudoDoJogo.recomendadosPeloServidor', {
        v: i.origem.tipo === 'convite' ? i.origem.servidor : ''
      })}
    >
      <p className="text-meta text-muted">{t('conteudoDoJogo.oServidorSugereEstesItens')}</p>
      {opcionais.map((o) => (
        <CaixaSelecao
          key={o.path}
          marcada={!recusados.has(o.path)}
          disabled={ocupado}
          aoMudar={(marcada) =>
            setRecusados((r) => {
              const n = new Set(r)
              if (marcada) n.delete(o.path)
              else n.add(o.path)
              return n
            })
          }
        >
          {o.path.split('/').pop()}
        </CaixaSelecao>
      ))}
      <Botao
        className="self-start"
        variante="primario"
        disabled={ocupado || !mudou}
        onClick={async () => {
          setOcupado(true)
          setErro(null)
          const r = await window.api.definirRecomendados(i.id, [...recusados])
          setOcupado(false)
          if (!r.ok) return setErro(r.erro)
          await aoMudar()
        }}
      >
        {ocupado ? t('conteudoDoJogo.aplicando') : t('conteudoDoJogo.salvarEscolha')}
      </Botao>
      {ocupado && progresso && (
        <BarraProgresso
          rotulo={progresso.etapa}
          valor={progresso.recebido}
          maximo={progresso.total}
        />
      )}
      {erro && <MensagemErro erro={erro} />}
    </Secao>
  )
}

// Os antigos Ajustes do jogo (Fases P3 e P5), em duas seções das Configurações desde o Passo 57.
function useAjustesJogo(): {
  ajustes: AjustesJogo | null
  limites: LimitesRam | null
  pasta: string
  erro: ErroTela | null
  usar: (pedido: Promise<Resultado<AjustesJogo>>) => Promise<boolean>
} {
  const [ajustes, setAjustes] = useState<AjustesJogo | null>(null)
  const [limites, setLimites] = useState<LimitesRam | null>(null)
  const [pasta, setPasta] = useState('')
  const [erro, setErro] = useState<ErroTela | null>(null)
  const receber = useCallback((a: AjustesJogo): void => {
    setAjustes(a)
    window.api.pastaDasInstalacoes().then((r) => r.ok && setPasta(r.valor))
  }, [])
  useEffect(() => {
    window.api.lerAjustesJogo().then((r) => (r.ok ? receber(r.valor) : setErro(r.erro)))
    window.api.limitesRam().then(setLimites)
  }, [receber])
  const usar = async (pedido: Promise<Resultado<AjustesJogo>>): Promise<boolean> => {
    const r = await pedido
    if (!r.ok) {
      setErro(r.erro)
      return false
    }
    setErro(null)
    receber(r.valor)
    return true
  }
  return { ajustes, limites, pasta, erro, usar }
}

// Configurações › Jogo: memória padrão e janela do jogo (grupos com Salvar), launcher e avisos
// escondidos (salvam na hora).
export function SecaoJogo(): React.JSX.Element {
  const { ajustes, limites, erro, usar } = useAjustesJogo()
  const [ocultos, mudarAviso] = useAvisosOcultos()
  const avisar = useAvisarSalvo()
  // Enquanto um grupo salva, os dois ficam travados: gravam o mesmo arquivo, e a resposta remonta o
  // grupo sem apagar nada novo.
  const [salvando, setSalvando] = useState(false)
  if (!ajustes || !limites) {
    return (
      <CorpoDeConfiguracoes>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={5} />}
      </CorpoDeConfiguracoes>
    )
  }
  const salvar = async (
    m: Partial<Pick<AjustesJogo, 'memoriaPadrao' | 'resolucao'>>
  ): Promise<boolean> => {
    setSalvando(true)
    const ok = await usar(
      window.api.salvarAjustesJogo({
        memoriaPadrao: ajustes.memoriaPadrao,
        resolucao: ajustes.resolucao,
        ...m
      })
    ).finally(() => setSalvando(false))
    if (ok) avisar()
    return ok
  }
  return (
    <CorpoDeConfiguracoes>
      {erro && <MensagemErro erro={erro} />}
      <GrupoMemoria
        key={`memoria-${ajustes.memoriaPadrao}`}
        ajustes={ajustes}
        limites={limites}
        salvar={salvar}
        salvando={salvando}
      />
      <GrupoJanela
        key={`janela-${JSON.stringify(ajustes.resolucao)}`}
        ajustes={ajustes}
        salvar={salvar}
        salvando={salvando}
      />
      <GrupoConfig titulo={t('conteudoDoJogo.launcher')}>
        <LinhaConfig
          testid="opcao-launcher-oficial"
          rotulo={t('conteudoDoJogo.abrirPeloLauncherOficial')}
          explicacao={`${t('conteudoDoJogo.abrirPeloLauncherOficialDica')} ${t('conteudoDoJogo.modrinthAppEPrismLauncher')}`}
        >
          <Interruptor
            rotulo={t('conteudoDoJogo.abrirPeloLauncherOficial')}
            ligado={ajustes.sempreLauncherOficial}
            aoMudar={async (v) => {
              if (await usar(window.api.definirLauncherOficial(v))) avisar()
            }}
          />
        </LinhaConfig>
      </GrupoConfig>
      <GrupoConfig titulo={t('conteudoDoJogo.avisosDeCompatibilidade')}>
        <LinhaConfig
          testid="opcao-avisos-ocultos"
          rotulo={t('conteudoDoJogo.avisosEscondidos')}
          explicacao={t('conteudoDoJogo.avisosQueVocePediuPara')}
          largo
        >
          {!ocultos.length ? (
            <p className="text-secundario text-texto-suave">
              {t('conteudoDoJogo.todosOsAvisosEstaoAparecendo')}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-linha">
              {AVISOS.filter((a) => ocultos.includes(a)).map((a) => (
                <li key={a} className="flex items-center gap-3 py-2">
                  <span className="flex-1 text-corpo">{NOMES_AVISOS[a]}</span>
                  <Botao
                    tamanho="pequeno"
                    onClick={() => {
                      mudarAviso(a, false)
                      avisar()
                    }}
                  >
                    {t('conteudoDoJogo.mostrarDeNovo')}
                  </Botao>
                </li>
              ))}
            </ul>
          )}
        </LinhaConfig>
      </GrupoConfig>
      <GrupoEnergia />
    </CorpoDeConfiguracoes>
  )
}

type Salvar = (m: Partial<Pick<AjustesJogo, 'memoriaPadrao' | 'resolucao'>>) => Promise<boolean>

// Memória padrão: "usar a sugestão" salva na hora; o valor escolhido tem o Salvar do grupo.
function GrupoMemoria({
  ajustes,
  limites,
  salvar,
  salvando
}: {
  ajustes: AjustesJogo
  limites: LimitesRam
  salvar: Salvar
  salvando: boolean
}): React.JSX.Element {
  const [valor, setValor] = useState(ajustes.memoriaPadrao)
  const sujo = valor !== ajustes.memoriaPadrao
  useMudancasPendentes(sujo)
  return (
    <GrupoConfig
      ocupado={salvando}
      titulo={t('conteudoDoJogo.memoriaPadrao')}
      rodape={
        ajustes.memoriaPadrao !== null && (
          <Botao
            variante="primario"
            disabled={!sujo}
            onClick={() => void salvar({ memoriaPadrao: valor })}
          >
            {t('conteudoDoJogo.salvarMemoria')}
          </Botao>
        )
      }
    >
      <LinhaConfig
        testid="opcao-memoria-padrao"
        rotulo={t('conteudoDoJogo.usarASugestaoDoApp')}
        explicacao={t('conteudoDoJogo.valeParaInstalacoesNovasCada')}
      >
        <Interruptor
          rotulo={t('conteudoDoJogo.usarASugestaoDoApp')}
          ligado={ajustes.memoriaPadrao === null}
          aoMudar={(v) => void salvar({ memoriaPadrao: v ? null : Math.min(4, limites.max) })}
        />
      </LinhaConfig>
      {ajustes.memoriaPadrao !== null && valor !== null && (
        <LinhaConfig rotulo={t('conteudoDoJogo.memoriaDasInstalacoesNovas')} largo>
          <Slider
            rotulo={t('conteudoDoJogo.memoriaDasInstalacoesNovas')}
            rotuloOculto
            valor={valor}
            min={limites.min}
            max={limites.max}
            aoMudar={setValor}
            formatar={(v) => `${v} GB`}
          />
        </LinhaConfig>
      )}
    </GrupoConfig>
  )
}

// Janela do jogo: "deixar o launcher decidir" salva na hora; largura e altura têm o Salvar.
function GrupoJanela({
  ajustes,
  salvar,
  salvando
}: {
  ajustes: AjustesJogo
  salvar: Salvar
  salvando: boolean
}): React.JSX.Element {
  const [largura, setLargura] = useState(ajustes.resolucao ? String(ajustes.resolucao.largura) : '')
  const [altura, setAltura] = useState(ajustes.resolucao ? String(ajustes.resolucao.altura) : '')
  const sujo =
    !!ajustes.resolucao &&
    (largura !== String(ajustes.resolucao.largura) || altura !== String(ajustes.resolucao.altura))
  useMudancasPendentes(sujo)
  return (
    <GrupoConfig
      ocupado={salvando}
      titulo={t('conteudoDoJogo.janelaDoJogo')}
      rodape={
        ajustes.resolucao !== null && (
          <Botao
            variante="primario"
            disabled={!sujo}
            onClick={async () => {
              const resolucao = { largura: Number(largura), altura: Number(altura) }
              if (!(await salvar({ resolucao }))) return
              // O mesmo valor de antes ("0800" sobre 800) não remonta o grupo: o campo acerta aqui.
              setLargura(String(resolucao.largura))
              setAltura(String(resolucao.altura))
            }}
          >
            {t('conteudoDoJogo.salvarTamanho')}
          </Botao>
        )
      }
    >
      <LinhaConfig
        testid="opcao-janela-do-jogo"
        rotulo={t('conteudoDoJogo.deixarOMinecraftLauncherDecidir')}
        explicacao={t('conteudoDoJogo.valeDaProximaVezQue')}
      >
        <Interruptor
          rotulo={t('conteudoDoJogo.deixarOMinecraftLauncherDecidir')}
          ligado={ajustes.resolucao === null}
          aoMudar={(v) => void salvar({ resolucao: v ? null : { largura: 1280, altura: 720 } })}
        />
      </LinhaConfig>
      {ajustes.resolucao !== null && (
        <LinhaConfig rotulo={t('conteudoDoJogo.tamanhoDaJanela')}>
          <label className="flex items-center gap-2 text-secundario">
            {t('conteudoDoJogo.largura')}
            <Campo
              inputMode="numeric"
              aria-label={t('conteudoDoJogo.largura')}
              className="w-24"
              value={largura}
              onChange={(e) => setLargura(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
          <span aria-hidden="true">{t('conteudoDoJogo.texto')}</span>
          <label className="flex items-center gap-2 text-secundario">
            {t('conteudoDoJogo.altura')}
            <Campo
              inputMode="numeric"
              aria-label={t('conteudoDoJogo.altura')}
              className="w-24"
              value={altura}
              onChange={(e) => setAltura(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
        </LinhaConfig>
      )}
    </GrupoConfig>
  )
}

// Configurações › Pastas e downloads. Trocar a pasta passa pelo seletor do Windows.
export function SecaoPastas(): React.JSX.Element {
  const { ajustes, pasta, erro, usar } = useAjustesJogo()
  const avisar = useAvisarSalvo()
  if (!ajustes) {
    return (
      <CorpoDeConfiguracoes>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={3} />}
      </CorpoDeConfiguracoes>
    )
  }
  const mudar = async (pedido: Promise<Resultado<AjustesJogo>>): Promise<void> => {
    if (await usar(pedido)) avisar()
  }
  return (
    <CorpoDeConfiguracoes>
      {erro && <MensagemErro erro={erro} />}
      <GrupoConfig>
        <LinhaConfig
          testid="opcao-pasta-instalacoes"
          rotulo={t('conteudoDoJogo.pastaDasInstalacoes')}
          explicacao={t('conteudoDoJogo.valeParaAsInstalacoesNovas')}
          largo
        >
          <p className="font-mono text-secundario break-all">{pasta}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao onClick={() => void window.api.abrirPastaDasInstalacoes()}>
              {t('conteudoDoJogo.abrirPasta')}
            </Botao>
            <Botao onClick={() => void mudar(window.api.escolherPastaInstalacoes(false))}>
              {t('conteudoDoJogo.escolherOutraPasta')}
            </Botao>
            {ajustes.pastaInstalacoes && (
              <Botao onClick={() => void mudar(window.api.escolherPastaInstalacoes(true))}>
                {t('conteudoDoJogo.voltarAoPadrao')}
              </Botao>
            )}
          </div>
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-downloads-manuais"
          rotulo={t('conteudoDoJogo.downloadsManuais')}
          explicacao={t('conteudoDoJogo.quandoUmModPrecisaSer')}
          largo
        >
          {ajustes.pastasDownloads.length > 0 && (
            <ul className="mb-3 flex flex-col divide-y divide-linha">
              {ajustes.pastasDownloads.map((p) => (
                <li key={p} className="flex items-center gap-2 py-2">
                  <span className="flex-1 font-mono text-secundario break-all">{p}</span>
                  <Botao
                    tamanho="pequeno"
                    onClick={() => void mudar(window.api.mudarPastaDownloads(p))}
                  >
                    {t('conteudoDoJogo.tirar')}
                  </Botao>
                </li>
              ))}
            </ul>
          )}
          <Botao onClick={() => void mudar(window.api.mudarPastaDownloads())}>
            {t('conteudoDoJogo.adicionarPasta')}
          </Botao>
        </LinhaConfig>
      </GrupoConfig>
    </CorpoDeConfiguracoes>
  )
}
