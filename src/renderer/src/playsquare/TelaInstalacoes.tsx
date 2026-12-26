import { NOMES_LOADER } from '../../../shared/tipos'
import { ehForgeAntigo } from '../../../shared/forgeAntigoRegras'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { irPara, pegarConviteParaColar, pegarNovaPedida } from '../estrutura/navegar'
import {
  LOADERS_CLIENTE,
  type ErroTela,
  type Instalacao,
  type LimitesRam,
  type LoaderCliente,
  type Progresso
} from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { desatualizada, useJogar } from './useJogar'
import { JogarEmBreve, precisaInstalar, rotuloInstalar, useAbrirLauncherLigado } from './Instalar'
import { IconeConfiguracoes, IconeInstalacoes } from '../icones'
import { Janela } from '../componentes/Janela'
import { ultimaInstalacao } from '../../../shared/inicioRegras'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { abrirEscolhaDeMod } from '../estrutura/criacao'
import { AndamentoModpack } from '../componentes/AndamentoModpack'
import {
  Aviso,
  Botao,
  Campo,
  Dialogo,
  EstadoVazio,
  Menu,
  Selecao,
  Selo,
  Slider
} from '../componentes/ui'
import { botaoIcone } from '../componentes/estilos'
import { corDoNome } from '../componentes/paineis'
import { oQueEInstalacao, quandoJogou } from '../../../shared/instanciasRegras'
import { t } from '../../../shared/i18n'
import { useComoAbre } from './useComoAbre'
import { ComoCriar, DialogoImportar } from './DialogoImportar'

// Tela Instalações do PlaySquare (Fase P1, DESIGN.md seção 6.1.4): cards no padrão "notícias",
// com Jogar, editar, duplicar, abrir pasta e apagar. Jogar abre o Minecraft Launcher oficial.

// "Jogada há 3 dias" contado de agora.
const jogadaHa = (iso: string | null): string => quandoJogou(iso, Date.now())

type Dialogos =
  | { tipo: 'nova' }
  | { tipo: 'importar' }
  | { tipo: 'editar'; i: Instalacao }
  | { tipo: 'apagar'; i: Instalacao }
  | { tipo: 'convite' }
  | null

export function TelaInstalacoes(): React.JSX.Element {
  const [lista, setLista] = useState<Instalacao[] | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null) // id da instalação (ou "nova")
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  // Fase M6: o convite que abriu o app vem colado no "Entrar com convite" (já aberto).
  const [conviteColado] = useState(pegarConviteParaColar)
  const [dialogo, setDialogo] = useState<Dialogos>(() =>
    conviteColado ? { tipo: 'convite' } : pegarNovaPedida() ? { tipo: 'nova' } : null
  )
  const [avisoAtalho, setAvisoAtalho] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const r = await window.api.listarInstalacoes()
    if (r.ok) setLista(r.valor)
    else setErro(r.erro)
  }, [])

  // Mostra a lista na hora e, depois de perguntar aos servidores dos convites, de novo com as
  // versões novas (o botão vira "Atualizar e jogar" quando o servidor mudou os mods).
  useEffect(() => {
    const mostrar = (): Promise<void> =>
      window.api.listarInstalacoes().then((r) => (r.ok ? setLista(r.valor) : setErro(r.erro)))
    void mostrar()
      .then(() => window.api.verificarConvites())
      .then(mostrar)
  }, [])
  useEffect(() => window.api.aoProgredir(setProgresso), [])

  // A última ação longa, para "Tentar de novo só os que falharam" (o que já baixou não baixa de novo).
  const [ultima, setUltima] = useState<{
    id: string
    acao: () => Promise<{ ok: true; valor: unknown } | { ok: false; erro: ErroTela }>
  } | null>(null)

  // Roda uma ação longa mostrando a barra de progresso; erro aparece em cima da lista.
  async function executar<T>(
    id: string,
    acao: () => Promise<{ ok: true; valor: T } | { ok: false; erro: ErroTela }>
  ): Promise<T | undefined> {
    setOcupado(id)
    setProgresso(null)
    setErro(null)
    setUltima({ id, acao })
    try {
      const r = await acao()
      if (!r.ok) {
        setErro(r.erro.cancelado ? null : r.erro)
        return undefined
      }
      return r.valor
    } finally {
      setOcupado(null)
      await carregar()
    }
  }

  // Jogar (com os diálogos de cada situação) é o mesmo da tela Jogar.
  const fluxo = useJogar(carregar)
  const abrirLigado = useAbrirLauncherLigado()
  const jogar = (i: Instalacao): Promise<void> => fluxo.jogar(i)
  const algumOcupado = ocupado ?? fluxo.ocupado

  // A jogada por último ganha o selo "Última jogada" e a moldura de escolhida (Bancada 95).
  // Sem nenhuma jogada, ultimaInstalacao devolve a mais nova: aí não há selo.
  const recente = lista ? ultimaInstalacao(lista) : null
  const ultimaJogada = recente?.ultimoUso ? recente : null
  const comoAbre = useComoAbre()
  const explorar = (): void => {
    setDialogo(null)
    abrirEscolhaDeMod({ alvo: 'jogo', tipoInicial: 'mod' })
  }

  return (
    <>
      <Janela
        icone={<IconeInstalacoes />}
        titulo={t('telaInstalacoes.instalacoes')}
        canto="PlaySquare"
        // Lista vazia: os dois botões ficam só no estado vazio (sem repetir na barra).
        ferramentas={
          !!lista?.length && (
            <>
              <Botao
                variante="primario"
                disabled={!!algumOcupado}
                onClick={() => setDialogo({ tipo: 'nova' })}
              >
                {t('telaInstalacoes.novaInstalacao')}
              </Botao>
              <Botao disabled={!!algumOcupado} onClick={() => setDialogo({ tipo: 'convite' })}>
                {t('telaInstalacoes.entrarComConvite')}
              </Botao>
            </>
          )
        }
        status={
          <>
            <span className="shrink-0">
              {t('inicio.statusInstalacoes', { count: lista?.length ?? 0 })}
            </span>
            <span
              className="min-w-0 flex-1 truncate"
              title={t('telaInstalacoes.cadaInstalacaoTemAPropria')}
            >
              {ultimaJogada && t('telaInstalacoes.statusUltima', { nome: ultimaJogada.nome })}
            </span>
            <span className="shrink-0" data-testid="status-como-abre">
              {comoAbre.abre === 'direto'
                ? t('telaInstalacoes.statusAbreDireto')
                : t('telaInstalacoes.statusAbreLauncher')}
            </span>
          </>
        }
        corpo="flex flex-col px-3 py-3.5"
      >
        {avisoAtalho && (
          <div className="mb-4">
            <Aviso tipo="sucesso">{avisoAtalho}</Aviso>
          </div>
        )}
        {(erro ?? fluxo.erro) && (
          <div className="mb-4">
            <MensagemErro
              erro={(erro ?? fluxo.erro)!}
              aoTentarDeNovo={
                erro?.falhas?.length && ultima
                  ? () => void executar(ultima.id, ultima.acao)
                  : undefined
              }
            />
          </div>
        )}
        {ocupado === 'modpack' ? (
          <div className="mb-4">
            <AndamentoModpack progresso={progresso} />
          </div>
        ) : (
          algumOcupado && (
            <div className="mb-4">
              <BarraProgresso
                rotulo={progresso?.etapa ?? t('telaInstalacoes.preparando')}
                valor={progresso?.recebido ?? 0}
                maximo={progresso?.total ?? 0}
              />
            </div>
          )
        )}

        {lista === null ? (
          <Esqueleto linhas={3} forma="cards" />
        ) : lista.length === 0 ? (
          <EstadoVazio
            icone={<IconeInstalacoes />}
            titulo={t('telaInstalacoes.nenhumaInstalacaoAinda')}
            texto={t('telaInstalacoes.crieUmaDoZeroOu')}
          >
            <div className="flex flex-wrap justify-center gap-3">
              <Botao
                variante="primario"
                disabled={!!algumOcupado}
                onClick={() => setDialogo({ tipo: 'nova' })}
              >
                {t('telaInstalacoes.novaInstalacao')}
              </Botao>
              <Botao disabled={!!algumOcupado} onClick={() => setDialogo({ tipo: 'convite' })}>
                {t('telaInstalacoes.entrarComConvite')}
              </Botao>
            </div>
          </EstadoVazio>
        ) : (
          <ul className="grid grid-cols-3 gap-3.5" aria-label={t('telaInstalacoes.instalacoes')}>
            {lista.map((i) => (
              <CartaoInstalacao
                key={i.id}
                i={i}
                ultima={i.id === ultimaJogada?.id}
                aoAbrir={() => {
                  // Abre a página desta instalação, na Visão geral.
                  irPara({ area: 'play', pagina: 'Servidores', instalacaoId: i.id })
                }}
              >
                <Menu
                  rotulo={t('telaInstalacoes.maisAcoesPara', { nome: i.nome })}
                  desabilitado={!!algumOcupado}
                  classeBotao={botaoIcone}
                  itens={[
                    {
                      rotulo: t('telaInstalacoes.editar'),
                      aoClicar: () => setDialogo({ tipo: 'editar', i })
                    },
                    {
                      rotulo: t('telaInstalacoes.trocarImagem'),
                      aoClicar: () =>
                        void executar(i.id, () => window.api.escolherImagemInstalacao(i.id))
                    },
                    ...(i.instalada || i.ultimoUso
                      ? [
                          {
                            rotulo: t('telaInstalacoes.exportarParaModrinthAppPrism'),
                            aoClicar: async () => {
                              const r = await window.api.exportarMrpack(i.id)
                              if (!r.ok) return setErro(r.erro)
                              setErro(null)
                              if (r.valor)
                                setAvisoAtalho(
                                  t('telaInstalacoes.salvoEmDownloadsComoNo', { valor: r.valor })
                                )
                            }
                          }
                        ]
                      : []),
                    {
                      rotulo: t('telaInstalacoes.duplicar'),
                      aoClicar: () => void executar(i.id, () => window.api.duplicarInstalacao(i.id))
                    },
                    {
                      rotulo: t('telaInstalacoes.abrirPasta'),
                      aoClicar: () =>
                        void window.api
                          .abrirPastaInstalacao(i.id)
                          .then((r) => !r.ok && setErro(r.erro))
                    },
                    {
                      // Só quando o jogador pede (nunca automático).
                      rotulo: t('telaInstalacoes.criarAtalhoNaAreaDe'),
                      aoClicar: async () => {
                        const r = await window.api.criarAtalhoInstalacao(i.id)
                        if (!r.ok) return setErro(r.erro)
                        setErro(null)
                        setAvisoAtalho(
                          t('telaInstalacoes.atalhoCriadoNaAreaDe', {
                            replace: r.valor.replace(/\.lnk$/, ''),
                            nome: i.nome
                          })
                        )
                      }
                    },
                    {
                      rotulo: t('telaInstalacoes.apagar'),
                      aoClicar: () => setDialogo({ tipo: 'apagar', i })
                    }
                  ]}
                >
                  <IconeConfiguracoes />
                </Menu>
                {abrirLigado ? (
                  <Botao
                    variante="primario"
                    disabled={!!algumOcupado}
                    onClick={() => void jogar(i)}
                  >
                    {algumOcupado === i.id
                      ? t('telaInstalacoes.preparando')
                      : desatualizada(i)
                        ? t('telaInstalacoes.atualizarEJogar')
                        : t('telaInstalacoes.jogar')}
                  </Botao>
                ) : precisaInstalar(i) || algumOcupado === i.id ? (
                  <Botao
                    variante="primario"
                    disabled={!!algumOcupado}
                    onClick={() => void fluxo.jogar(i, undefined, 'instalar')}
                  >
                    {algumOcupado === i.id
                      ? t('telaInstalacoes.instalando')
                      : rotuloInstalar(i, false)}
                  </Botao>
                ) : (
                  <Botao
                    onClick={() =>
                      void window.api
                        .abrirPastaInstalacao(i.id)
                        .then((r) => !r.ok && setErro(r.erro))
                    }
                  >
                    {t('telaInstalacoes.abrirPasta')}
                  </Botao>
                )}
                {!abrirLigado && <JogarEmBreve />}
              </CartaoInstalacao>
            ))}
            {/* O último cartão da grade cria outra (ESPEC-UI seção 7, Instalações). */}
            <li className="list-none">
              <button
                type="button"
                data-testid="cartao-nova-instalacao"
                disabled={!!algumOcupado}
                onClick={() => setDialogo({ tipo: 'nova' })}
                className="poco flex h-full min-h-[15rem] w-full flex-col items-center justify-center gap-2 p-6 text-center text-texto-suave outline-1 -outline-offset-8 outline-borda-campo outline-dashed enabled:passar:text-texto disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span aria-hidden="true" className="text-[1.7333rem] leading-none font-bold">
                  +
                </span>
                <span className="text-corpo font-bold text-texto">{t('jogar.novaInstalacao')}</span>
                <span className="text-secundario">{t('telaInstalacoes.novaDica')}</span>
              </button>
            </li>
          </ul>
        )}
      </Janela>

      {dialogo?.tipo === 'nova' && (
        <DialogoNova
          aoFechar={() => setDialogo(null)}
          aoExplorar={explorar}
          aoImportar={() => setDialogo({ tipo: 'importar' })}
          aoCriar={async (acao, id) => {
            setDialogo(null)
            await executar(id, acao)
          }}
        />
      )}
      {dialogo?.tipo === 'importar' && (
        <DialogoImportar
          aoFechar={() => setDialogo(null)}
          aoDoZero={() => setDialogo({ tipo: 'nova' })}
          aoExplorar={explorar}
          aoMudar={carregar}
        />
      )}
      {dialogo?.tipo === 'editar' && (
        <DialogoEditar
          i={dialogo.i}
          aoFechar={() => setDialogo(null)}
          aoSalvar={async (edicao) => {
            const id = dialogo.i.id
            setDialogo(null)
            await executar(id, () => window.api.editarInstalacao(id, edicao))
          }}
        />
      )}
      <Dialogo
        aberto={dialogo?.tipo === 'apagar'}
        titulo={
          dialogo?.tipo === 'apagar'
            ? t('telaInstalacoes.apagar2', { nome: dialogo.i.nome })
            : t('telaInstalacoes.apagar3')
        }
        aoCancelar={() => setDialogo(null)}
        acao={{
          rotulo: t('telaInstalacoes.apagar3'),
          variante: 'perigo',
          aoClicar: () => {
            if (dialogo?.tipo !== 'apagar') return
            const id = dialogo.i.id
            setDialogo(null)
            void executar(id, () => window.api.apagarInstalacao(id))
          }
        }}
      >
        <p className="text-meta">{t('telaInstalacoes.aInstalacaoSaiDoApp')}</p>
      </Dialogo>
      {fluxo.dialogo}
      {dialogo?.tipo === 'convite' && (
        <DialogoConvite
          inicial={conviteColado ?? ''}
          aoFechar={() => setDialogo(null)}
          aoEntrar={async (acao) => {
            setDialogo(null)
            await executar('convite', acao)
          }}
        />
      )}
    </>
  )
}

function useVersoes(loader: LoaderCliente): string[] | null {
  // Guarda de qual loader é a lista: trocar de loader mostra "Carregando..." até a nova chegar.
  const [carregadas, setCarregadas] = useState<{ loader: LoaderCliente; lista: string[] } | null>(
    null
  )
  useEffect(() => {
    let vivo = true
    window.api
      .versoesDoLoader(loader)
      .then((r) => vivo && setCarregadas({ loader, lista: r.ok ? r.valor : [] }))
    return () => {
      vivo = false
    }
  }, [loader])
  return carregadas?.loader === loader ? carregadas.lista : null
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLimites(): LimitesRam | null {
  const [limites, setLimites] = useState<LimitesRam | null>(null)
  useEffect(() => {
    window.api.limitesRam().then(setLimites)
  }, [])
  return limites
}

export function CamposVersao({
  loader,
  versao,
  aoMudar,
  salva
}: {
  loader: LoaderCliente
  versao: string
  aoMudar: (loader: LoaderCliente, versao: string) => void
  salva?: { loader: LoaderCliente; versao: string } // na edição: continua na lista
}): React.JSX.Element {
  const doCatalogo = useVersoes(loader)
  const fixa = salva?.loader === loader ? salva.versao : null
  const versoes = useMemo(
    () => (doCatalogo && fixa && !doCatalogo.includes(fixa) ? [fixa, ...doCatalogo] : doCatalogo),
    [doCatalogo, fixa]
  )
  // A mais nova vem escolhida quando a lista chega (ou quando a versão não existe nesse loader).
  useEffect(() => {
    if (versoes?.length && !versoes.includes(versao)) aoMudar(loader, versoes[0])
  }, [versoes, versao, loader, aoMudar])
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="flex flex-col gap-1 text-meta">
        {t('telaInstalacoes.loader')}
        <Selecao
          aria-label={t('telaInstalacoes.loader')}
          value={loader}
          onChange={(e) => aoMudar(e.target.value as LoaderCliente, versao)}
        >
          {LOADERS_CLIENTE.map((l) => (
            <option key={l} value={l}>
              {NOMES_LOADER[l]}
            </option>
          ))}
        </Selecao>
      </label>
      <label className="flex flex-col gap-1 text-meta">
        {t('telaInstalacoes.versaoDoMinecraft')}
        {versoes === null ? (
          <span className="text-muted">{t('telaInstalacoes.carregando')}</span>
        ) : (
          <Selecao
            aria-label={t('telaInstalacoes.versaoDoMinecraft')}
            value={versao}
            onChange={(e) => aoMudar(loader, e.target.value)}
          >
            {versoes.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </Selecao>
        )}
      </label>
      {/* Fase F1: Forge de 1.7.10 a 1.12.1 */}
      {loader === 'forge' && ehForgeAntigo(versao) && (
        <p className="col-span-2 text-xs text-muted">{t('tipos.forge.estaVersaoUsaJava8')}</p>
      )}
    </div>
  )
}

function DialogoNova({
  aoFechar,
  aoCriar,
  aoExplorar,
  aoImportar
}: {
  aoFechar: () => void
  aoCriar: (
    acao: () => Promise<{ ok: true; valor: void } | { ok: false; erro: ErroTela }>,
    id: 'nova' | 'modpack' // "modpack": mostra etapa e Cancelar
  ) => void
  // De um mod ou modpack: o Explorar normal escolhe o projeto (Passo 71b).
  aoExplorar: () => void
  aoImportar: () => void
}): React.JSX.Element {
  const limites = useLimites()
  const [nome, setNome] = useState('')
  const [loader, setLoader] = useState<LoaderCliente>('vanilla')
  const [versao, setVersao] = useState('')
  const [ram, setRam] = useState<number | null>(null)
  // Ajustes do jogo › Memória padrão: vale para a instalação nova, até a pessoa mexer na barra.
  const [padrao, setPadrao] = useState<number | null>(null)
  const mudarVersao = useCallback((l: LoaderCliente, v: string) => {
    setLoader(l)
    setVersao(v)
  }, [])

  useEffect(() => {
    window.api.lerAjustesJogo().then((r) => r.ok && setPadrao(r.valor.memoriaPadrao))
  }, [])

  const ramAtual = ram ?? Math.min(padrao ?? 4, limites?.max ?? 4)

  return (
    <Dialogo
      aberto
      titulo={t('telaInstalacoes.novaInstalacao2')}
      aoCancelar={aoFechar}
      acao={{
        rotulo: t('telaInstalacoes.criar'),
        variante: 'primario',
        desabilitado: !nome.trim() || !versao,
        aoClicar: () =>
          aoCriar(
            () => window.api.criarInstalacao({ nome: nome.trim(), loader, versao, ram: ramAtual }),
            'nova'
          )
      }}
    >
      <ComoCriar atual="zero" aoExplorar={aoExplorar} aoImportar={aoImportar} />

      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-meta">
          {t('telaInstalacoes.nome')}
          <Campo value={nome} maxLength={48} onChange={(e) => setNome(e.target.value)} autoFocus />
        </label>
        <CamposVersao loader={loader} versao={versao} aoMudar={mudarVersao} />
        {limites && (
          <Slider
            rotulo={t('telaInstalacoes.memoriaRam')}
            valor={ramAtual}
            min={limites.min}
            max={limites.max}
            aoMudar={setRam}
            formatar={(v) => `${v} GB`}
          />
        )}
      </div>
    </Dialogo>
  )
}

function DialogoEditar({
  i,
  aoFechar,
  aoSalvar
}: {
  i: Instalacao
  aoFechar: () => void
  aoSalvar: (e: { nome: string; ram: number; versao?: string; loader?: LoaderCliente }) => void
}): React.JSX.Element {
  const limites = useLimites()
  const [nome, setNome] = useState(i.nome)
  const [ram, setRam] = useState(i.ram)
  const [loader, setLoader] = useState(i.loader)
  const [versao, setVersao] = useState(i.versao)
  const mudarVersao = useCallback((l: LoaderCliente, v: string) => {
    setLoader(l)
    setVersao(v)
  }, [])
  const livre = i.origem.tipo === 'zero'
  return (
    <Dialogo
      aberto
      titulo={t('telaInstalacoes.editar2', { nome: i.nome })}
      aoCancelar={aoFechar}
      acao={{
        rotulo: t('telaInstalacoes.salvar'),
        variante: 'primario',
        desabilitado: !nome.trim(),
        aoClicar: () =>
          aoSalvar(livre ? { nome: nome.trim(), ram, loader, versao } : { nome: nome.trim(), ram })
      }}
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-meta">
          {t('telaInstalacoes.nome')}
          <Campo value={nome} maxLength={48} onChange={(e) => setNome(e.target.value)} />
        </label>
        {livre ? (
          <CamposVersao loader={loader} versao={versao} aoMudar={mudarVersao} />
        ) : (
          <p className="text-xs text-muted">
            {i.origem.tipo === 'servidor'
              ? t('telaInstalacoes.aVersaoEOLoader')
              : t('telaInstalacoes.aVersaoEOLoader2')}
          </p>
        )}
        {limites && (
          <Slider
            rotulo={t('telaInstalacoes.memoriaRam')}
            valor={ram}
            min={limites.min}
            max={limites.max}
            aoMudar={setRam}
            formatar={(v) => `${v} GB`}
          />
        )}
        <p className="text-xs text-muted">{t('telaInstalacoes.mundosPrintsEConfiguracoesDa')}</p>
      </div>
    </Dialogo>
  )
}

function DialogoConvite({
  inicial,
  aoFechar,
  aoEntrar
}: {
  inicial: string
  aoFechar: () => void
  aoEntrar: (
    acao: () => Promise<{ ok: true; valor: unknown } | { ok: false; erro: ErroTela }>
  ) => void
}): React.JSX.Element {
  const [texto, setTexto] = useState(inicial)
  // Fase M4: o nick vai junto, para o dono aprovar a entrada na whitelist (lembrado do último).
  const [nick, setNick] = useState('')
  const [recado, setRecado] = useState('')
  useEffect(() => {
    window.api.lerAjustesJogo().then((r) => r.ok && r.valor.nick && setNick(r.valor.nick))
  }, [])
  const pedido = { nick: nick.trim(), recado: recado.trim() }
  const nickOk = /^[A-Za-z0-9_]{3,16}$/.test(pedido.nick)
  return (
    <Dialogo
      aberto
      titulo={t('telaInstalacoes.entrarComConvite')}
      aoCancelar={aoFechar}
      acao={{
        rotulo: t('telaInstalacoes.entrar'),
        variante: 'primario',
        desabilitado: !texto.trim() || !nickOk,
        aoClicar: () => aoEntrar(() => window.api.entrarComConvite(texto.trim(), pedido))
      }}
    >
      <div className="flex flex-col gap-3 text-meta">
        <p>{t('telaInstalacoes.coleOCodigoOuO')}</p>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          autoFocus
          aria-label={t('telaInstalacoes.codigoOuLinkDoConvite')}
          placeholder="26.12.34.56:8788#K7QF-M2XA-9TBC-H4PZ"
          className="border border-linha bg-panel-2 p-2 font-mono text-meta"
        />
        <label className="flex flex-col gap-1">
          {t('telaInstalacoes.seuNickNoMinecraft')}
          <Campo
            value={nick}
            maxLength={16}
            aria-label={t('telaInstalacoes.seuNickNoMinecraft')}
            placeholder={t('telaInstalacoes.steve')}
            onChange={(e) => setNick(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          {t('telaInstalacoes.recadoParaODonoOpcional')}
          <Campo
            value={recado}
            maxLength={100}
            aria-label={t('telaInstalacoes.recadoParaODono')}
            placeholder={t('telaInstalacoes.oiSouOAmigoDo')}
            onChange={(e) => setRecado(e.target.value)}
          />
        </label>
        <p className="text-xs text-muted">{t('telaInstalacoes.oAppConfereONick')}</p>
        <Botao
          className="self-start"
          disabled={!nickOk}
          onClick={() => aoEntrar(() => window.api.entrarComArquivoDeConvite(pedido))}
        >
          {t('telaInstalacoes.abrirArquivoDeConviteHubsquare')}
        </Botao>
      </div>
    </Dialogo>
  )
}

// Cartão de instalação (ESPEC-UI seção 6): capa, nome, o que é, versão e última vez jogada, JOGAR
// e mais opções. O nome abre a página da instalação.
function CartaoInstalacao({
  i,
  ultima,
  aoAbrir,
  children
}: {
  i: Instalacao
  ultima: boolean
  aoAbrir: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const cor = corDoNome(i.nome)
  return (
    <li
      data-testid="cartao-instalacao"
      data-instalacao={i.nome}
      data-id={i.id}
      // Cartão levantado da Bancada 95; a jogada por último com a moldura em --sel.
      className={`anim-item flex list-none flex-col bg-superficie-2 p-1 ${
        ultima
          ? 'shadow-[inset_1px_1px_0_var(--luz),inset_-1px_-1px_0_var(--sombra),0_0_0_2px_var(--sel)]'
          : 'relevo'
      }`}
    >
      <div className="relative h-[10.4rem] overflow-hidden shadow-[inset_0_0_0_1px_var(--contorno)]">
        {ultima && (
          <span className="absolute top-2 left-2 z-10 bg-(--prim) px-2 text-selo font-semibold text-(--sobre-prim)">
            {t('telaInstalacoes.ultimaJogada')}
          </span>
        )}
        {i.imagem ? (
          <img src={i.imagem} alt="" className="h-full w-full object-cover" />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full"
            style={{
              background: `linear-gradient(135deg, ${cor}, color-mix(in srgb, ${cor} 55%, black))`
            }}
          />
        )}
      </div>
      {/* Passo 74b: nome e uma linha de detalhe à esquerda; Ajustes e Jogar à direita, na mesma linha. */}
      <div className="flex items-center gap-2 px-1.5 pt-2 pb-1">
        <div className="min-w-0 flex-1">
          <h2 className="min-w-0 truncate text-corpo font-bold" title={i.nome}>
            <button
              type="button"
              data-testid="abrir-item"
              onClick={aoAbrir}
              className="max-w-full truncate text-left underline-offset-4 passar:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque"
            >
              {i.nome}
            </button>
          </h2>
          <p
            className="truncate text-meta text-texto-suave tabular-nums"
            title={`${NOMES_LOADER[i.loader]} ${i.versao} · ${oQueEInstalacao(i.origem, i.mods)} · ${jogadaHa(i.ultimoUso)}`}
          >
            {NOMES_LOADER[i.loader]} {i.versao} ·{' '}
            <span data-campo="o-que-e">{oQueEInstalacao(i.origem, i.mods)}</span> ·{' '}
            {jogadaHa(i.ultimoUso)}
          </p>
          {i.origem.tipo === 'convite' && i.convite?.online === false && (
            <Selo tom="aviso" className="mt-1 self-start">
              {t('telaInstalacoes.servidorForaDoAr')}
            </Selo>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">{children}</div>
      </div>
    </li>
  )
}

// Passo 55: a ação principal do cabeçalho da página da instalação. O mesmo fluxo do cartão:
// JOGAR (ou Atualizar e jogar), INSTALAR enquanto a pasta não está pronta, e o erro embaixo.
export function JogarDaInstalacao({
  i,
  aoMudar
}: {
  i: Instalacao
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  const fluxo = useJogar(aoMudar)
  const abrirLigado = useAbrirLauncherLigado()
  const ocupada = fluxo.ocupado === i.id
  return (
    <div className="flex flex-col items-end gap-2">
      {abrirLigado ? (
        <Botao
          variante="primario"
          tamanho="grande"
          data-testid="jogar-instalacao"
          className="font-titulo tracking-wide uppercase"
          disabled={!!fluxo.ocupado}
          onClick={() => void fluxo.jogar(i)}
        >
          {ocupada
            ? t('telaInstalacoes.preparando')
            : desatualizada(i)
              ? t('telaInstalacoes.atualizarEJogar')
              : t('telaInstalacoes.jogar')}
        </Botao>
      ) : (
        <>
          {(precisaInstalar(i) || ocupada) && (
            <Botao
              variante="primario"
              disabled={!!fluxo.ocupado}
              onClick={() => void fluxo.jogar(i, undefined, 'instalar')}
            >
              {ocupada ? t('telaInstalacoes.instalando') : rotuloInstalar(i, false)}
            </Botao>
          )}
          <JogarEmBreve />
        </>
      )}
      {fluxo.erro && <MensagemErro erro={fluxo.erro} />}
      {fluxo.dialogo}
    </div>
  )
}

// Capa pequena do cabeçalho da página (64 px).
export function CapaDaInstalacao({ i }: { i: Instalacao }): React.JSX.Element {
  const cor = corDoNome(i.nome)
  return i.imagem ? (
    <img src={i.imagem} alt="" className="h-16 w-16 rounded-(--raio-item) object-cover" />
  ) : (
    <span
      aria-hidden="true"
      className="block h-16 w-16 rounded-(--raio-item)"
      style={{
        background: `linear-gradient(135deg, ${cor}, color-mix(in srgb, ${cor} 55%, black))`
      }}
    />
  )
}
