import { useCallback, useEffect, useState } from 'react'
import { irPara, irParaRota } from '../estrutura/navegar'
import { ProibidosParaJogadores } from './ProibidosParaJogadores'
import {
  EXTRAS_TIPOS,
  NOMES_TIPOS,
  type AtualizacaoMod,
  type ErroTela,
  type InfoServidor,
  type ListaMods,
  type Progresso
} from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeMods } from '../icones'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { CardPainel, corDoNome } from '../componentes/paineis'
import { Aviso, Botao, EstadoVazio, PaginaAjustes, PainelLateral } from '../componentes/ui'
import { useEstadoServidor } from '../servidor/comandos'
import { Explorar, type ExtrasExplorar } from './Explorar'
import { classesBotao } from '../componentes/estilos'
import { NOMES_FONTES } from '../../../shared/fontes'
import { Instalados } from './Instalados'
import { BotaoDownloadsPendentes } from './DownloadsNecessarios'
import { AtualizacaoDoModpack, BotaoPacoteAmigos } from './ModpackEAmigos'
import { t } from '../../../shared/i18n'

// Tela Mods (Fase 16): mods ou plugins do servidor ativo, pelo Modrinth. Passo 55: fora o
// Explorar e os Proibidos, toda aba antiga (Instalados, Atualizações) é o Servidor › Conteúdo.
// explorar: o que a página do Explorar passa (Passo 60: cartão de destino, travado, sem destino).
export function TelaMods({
  aba,
  explorar
}: {
  aba?: string
  explorar?: ExtrasExplorar
}): React.JSX.Element {
  const { estado } = useEstadoServidor()
  const [info, setInfo] = useState<InfoServidor | null>(null)
  const [lista, setLista] = useState<ListaMods | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [trocarVersao, setTrocarVersao] = useState(false)

  useEffect(() => {
    window.api.servidorAtual().then((r) => (r.ok ? setInfo(r.valor) : setErro(r.erro)))
  }, [])

  const extras = info ? EXTRAS_TIPOS[info.tipo] : undefined

  const recarregar = useCallback(async (): Promise<void> => {
    const r = await window.api.listarMods()
    if (r.ok) {
      setLista(r.valor)
      setErro(null)
    } else setErro(r.erro)
  }, [])

  // Ao desligar/ligar, as mudanças pendentes são aplicadas: a lista muda.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relê quando o servidor muda de estado
    if (extras && (estado === 'desligado' || estado === 'ligado')) void recarregar()
  }, [extras, estado, recarregar])

  if (!info) {
    return (
      <PaginaAjustes>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={4} />}
      </PaginaAjustes>
    )
  }

  if (aba === 'Proibidos para jogadores') return <ProibidosParaJogadores />

  // Explorar serve a qualquer servidor (datapacks, resource packs, shaders, modpacks).
  // Instalados também (datapacks, resource pack, Pacote pros amigos).
  if (aba === 'Explorar' && !extras) {
    return (
      <PaginaAjustes largo>
        <Explorar info={info} aoInstalar={async () => {}} {...explorar} />
      </PaginaAjustes>
    )
  }
  const ligado = estado !== 'desligado'
  const atualizarInfo = async (): Promise<void> => {
    const r = await window.api.servidorAtual()
    if (r.ok) setInfo(r.valor)
  }

  // Servidor › Conteúdo (ESPEC-UI seção 7): a lista única, com a faixa do modpack no topo.
  if (aba !== 'Explorar') {
    return (
      <PaginaAjustes largo>
        {lista && lista.pendentes > 0 && (
          <Aviso tipo="atencao">
            <span className="flex-1">{t('telaMods.reinicieOServidorParaAplicar', { extras })}</span>
            {estado === 'ligado' && (
              <Botao variante="secundario" tamanho="pequeno" onClick={() => window.api.reiniciar()}>
                {t('telaMods.reiniciar')}
              </Botao>
            )}
          </Aviso>
        )}
        {erro && <MensagemErro erro={erro} />}
        {extras && <BotaoDownloadsPendentes alvo={info.id} />}
        <Instalados
          info={info}
          estado={estado}
          aoMudar={extras ? recarregar : async () => {}}
          // Passo 60: o Explorar abre travado neste servidor, com o Voltar para cá.
          aoAdicionar={() => irParaRota({ pagina: 'Explorar', aba: 'servidor', secao: 'travado' })}
          ferramentas={<TestarNoJogo info={info} curto />}
          acoesDoModpack={
            <>
              {info.modpack && (
                <Botao tamanho="pequeno" onClick={() => setTrocarVersao(true)}>
                  {t('telaMods.trocarVersao')}
                </Botao>
              )}
              <BotaoPacoteAmigos info={info} ligado={estado === 'ligado'} curto />
            </>
          }
          painelAtualizacoes={
            extras &&
            ((abrir, mudancas) => (
              <AbaAtualizacoes
                extras={extras}
                mudancas={mudancas}
                aoAtualizar={recarregar}
                aoAbrir={abrir}
              />
            ))
          }
        />
        {/* A versão do modpack só é procurada quando a pessoa pede (sem busca ao abrir). */}
        {trocarVersao && (
          <PainelLateral
            rotulo={t('telaMods.trocarVersao')}
            aoFechar={() => setTrocarVersao(false)}
            cabecalho={<h2 className="text-secao font-bold">{t('telaMods.trocarVersao')}</h2>}
          >
            <AtualizacaoDoModpack
              ligado={ligado}
              aoAtualizar={async () => {
                await recarregar()
                await atualizarInfo()
              }}
            />
          </PainelLateral>
        )}
      </PaginaAjustes>
    )
  }

  if (!extras) {
    return (
      <PaginaAjustes>
        <EstadoVazio
          icone={<IconeMods />}
          titulo={t('telaMods.oNaoAceitaModsNem', { v: NOMES_TIPOS[info.tipo] })}
          texto={t('telaMods.paraUsarModsTroqueO')}
        />
      </PaginaAjustes>
    )
  }

  return (
    <PaginaAjustes largo>
      {lista && lista.pendentes > 0 && (
        <Aviso tipo="atencao">
          <span className="flex-1">{t('telaMods.reinicieOServidorParaAplicar', { extras })}</span>
          {estado === 'ligado' && (
            <Botao variante="secundario" tamanho="pequeno" onClick={() => window.api.reiniciar()}>
              {t('telaMods.reiniciar')}
            </Botao>
          )}
        </Aviso>
      )}
      {erro && <MensagemErro erro={erro} />}
      <BotaoDownloadsPendentes alvo={info.id} />

      <Explorar info={info} aoInstalar={recarregar} {...explorar} />
    </PaginaAjustes>
  )
}

export function IconeProjeto({
  url,
  titulo,
  tam = 40
}: {
  url: string | null
  titulo: string
  tam?: number
}): React.JSX.Element {
  const [falhou, setFalhou] = useState(false)
  const estilo = { width: tam, height: tam }
  if (url && !falhou) {
    return (
      <img
        src={url}
        alt=""
        // Fase V9: só baixa quando aparece, decodifica fora da tela e reserva o espaço.
        loading="lazy"
        decoding="async"
        width={tam}
        height={tam}
        style={estilo}
        className="shrink-0 bg-panel-2 object-cover"
        onError={() => setFalhou(true)}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...estilo, background: corDoNome(titulo) }}
      className="texto-pixel flex shrink-0 items-center justify-center text-white"
    >
      {titulo.charAt(0).toUpperCase()}
    </span>
  )
}

// ---------- Atualizações ----------

function AbaAtualizacoes({
  extras,
  mudancas,
  aoAtualizar,
  aoAbrir
}: {
  extras: 'mods' | 'plugins'
  mudancas: number // ações feitas no Conteúdo (painel, remover, ativar)
  aoAtualizar: () => Promise<void>
  aoAbrir: (arquivo: string) => void
}): React.JSX.Element {
  const [itens, setItens] = useState<AtualizacaoMod[] | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [atualizando, setAtualizando] = useState<string | 'todos' | null>(null)
  const [progresso, setProgresso] = useState<Progresso | null>(null)

  useEffect(() => window.api.aoProgredir(setProgresso), [])

  const procurar = useCallback(async (): Promise<void> => {
    setErro(null)
    const r = await window.api.listarAtualizacoesMods()
    if (r.ok) setItens(r.valor)
    else {
      setItens([])
      setErro(r.erro)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê e relê a lista
    void procurar()
  }, [procurar, mudancas])

  async function atualizar(arquivo?: string): Promise<void> {
    setAtualizando(arquivo ?? 'todos')
    setErro(null)
    const r = await window.api.atualizarMods(arquivo ? [arquivo] : undefined)
    setAtualizando(null)
    setProgresso(null)
    if (!r.ok) setErro(r.erro)
    await Promise.all([procurar(), aoAtualizar()])
  }

  if (!itens) return <Esqueleto linhas={4} />

  return (
    <div className="flex flex-col gap-4">
      {erro && <MensagemErro erro={erro} />}
      {!itens.length && !erro ? (
        <EstadoVazio
          icone={<IconeMods />}
          titulo={t('telaMods.tudoEmDia')}
          texto={t('telaMods.osDoModrinthJaEstao', { extras })}
        >
          <Botao onClick={procurar}>{t('telaMods.procurarDeNovo')}</Botao>
        </EstadoVazio>
      ) : (
        itens.length > 0 && (
          <CardPainel
            titulo={`${itens.length} ${itens.length === 1 ? t('telaMods.atualizacao') : t('telaMods.atualizacoes')}`}
            acoes={
              <Botao
                variante="primario"
                tamanho="pequeno"
                disabled={!!atualizando || itens.every((a) => a.manual)}
                onClick={() => atualizar()}
              >
                {atualizando === 'todos' ? t('telaMods.atualizando') : t('telaMods.atualizarTodos')}
              </Botao>
            }
          >
            <p className="mb-3 text-xs text-muted">
              {t('telaMods.antesDeAtualizarOApp', { extras })}
            </p>
            <ul className="flex flex-col divide-y divide-linha">
              {itens.map((a) => (
                <li key={a.arquivo} className="anim-item flex items-center gap-3 py-2">
                  <IconeProjeto url={a.icone} titulo={a.titulo} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      className="block max-w-full truncate text-left text-sm font-bold hover:underline"
                      title={a.titulo}
                      onClick={() => aoAbrir(a.arquivo)}
                    >
                      {a.titulo}
                    </button>
                    <p className="truncate text-xs text-muted">
                      {a.versaoAtual} → <span className="text-texto">{a.versaoNova}</span> ·{' '}
                      {NOMES_FONTES[a.fonte]}
                    </p>
                  </div>
                  {a.manual ? (
                    // O autor não deixa outros apps baixarem: o app só mostra a página.
                    <a
                      href={a.manual}
                      target="_blank"
                      rel="noreferrer"
                      className={classesBotao('secundario', 'pequeno')}
                    >
                      {t('telaMods.baixePeloSite')}
                    </a>
                  ) : (
                    <Botao
                      tamanho="pequeno"
                      disabled={!!atualizando}
                      onClick={() => atualizar(a.arquivo)}
                    >
                      {atualizando === a.arquivo
                        ? t('telaMods.atualizando')
                        : t('telaMods.atualizar')}
                    </Botao>
                  )}
                </li>
              ))}
            </ul>
          </CardPainel>
        )
      )}
      {atualizando && progresso && (
        <div className="flex flex-col gap-1 text-meta">
          <span>{progresso.etapa}</span>
          <BarraProgresso
            rotulo={progresso.etapa}
            valor={progresso.recebido}
            maximo={progresso.total}
          />
        </div>
      )}
    </div>
  )
}

// Fase P5: "Testar no meu jogo" deixa a instalação deste servidor igual a ele (mods, packs) e troca
// para o PlaySquare, no Jogar, com ela escolhida (mesma animação da troca Serv/Play).
// curto: só o botão, para a linha de ferramentas do Conteúdo (a frase vira a dica do botão).
function TestarNoJogo({
  info,
  curto = false
}: {
  info: InfoServidor
  curto?: boolean
}): React.JSX.Element {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  useEffect(() => window.api.aoProgredir(setProgresso), [])
  return (
    <div className="flex flex-col gap-2">
      <div
        className={
          curto
            ? 'flex items-center'
            : 'flex flex-wrap items-center gap-3 border border-linha bg-panel p-3'
        }
      >
        {!curto && (
          <p className="flex-1 text-meta text-muted">{t('telaMods.querVerComoFicouNo')}</p>
        )}
        <Botao
          variante={curto ? 'secundario' : 'primario'}
          title={curto ? t('telaMods.querVerComoFicouNo') : undefined}
          disabled={ocupado}
          onClick={async () => {
            setOcupado(true)
            setErro(null)
            const r = await window.api.prepararTeste(info.id)
            setOcupado(false)
            if (!r.ok) return setErro(r.erro)
            irPara({ area: 'play', pagina: 'Jogar', instalacaoId: r.valor })
          }}
        >
          {ocupado ? t('telaMods.preparando') : t('telaMods.testarNoMeuJogo')}
        </Botao>
      </div>
      {ocupado && progresso && (
        <BarraProgresso
          rotulo={progresso.etapa}
          valor={progresso.recebido}
          maximo={progresso.total}
        />
      )}
      {erro && <MensagemErro erro={erro} />}
    </div>
  )
}
