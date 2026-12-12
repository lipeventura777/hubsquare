import { IconeAtencao } from '../icones'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApi } from '../componentes/api'
import type {
  DetalhesProjeto,
  ErroTela,
  InfoServidor,
  PlanoMods,
  Progresso,
  Resultado,
  TipoConteudo
} from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { AndamentoModpack } from '../componentes/AndamentoModpack'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, CaixaSelecao, Dialogo, EstadoVazio } from '../componentes/ui'
import { criarComModpack } from '../estrutura/navegar'
import { FraseCompat } from './FraseCompat'
import { useEstadoServidor } from '../servidor/comandos'
import { classesBotao } from '../componentes/estilos'
import { NOMES_FONTES, type Fonte } from '../../../shared/fontes'
import { DialogoPlano } from './DialogoPlano'
import { NomeDaFonte } from './DestinoExplorar'
import { Markdown } from './Markdown'
import { NOMES_AMBIENTE, nomeLoader } from './nomesModrinth'
import { IconeProjeto } from './TelaMods'
import { DadosDoItem, PainelDeConteudo, type AbaDoPainel } from './PainelDeConteudo'
import { Configuracao } from './PainelMod'
import { IconeMods } from '../icones'
import { t, idiomaAtual } from '../../../shared/i18n'

const numero = new Intl.NumberFormat(idiomaAtual(), {
  notation: 'compact',
  maximumFractionDigits: 1
})
const data = new Intl.DateTimeFormat(idiomaAtual(), { dateStyle: 'short' })

const TIPOS_VERSAO: Record<string, string> = {
  release: t('detalhesProjeto.estavel'),
  beta: t('detalhesProjeto.beta'),
  alpha: t('detalhesProjeto.alfa')
}

// Card da ação: a frase de para onde vai e o que acompanha a ação (compatibilidade, progresso).
export function CardAcao({
  frase,
  children
}: {
  frase: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3 rounded-(--raio-item) border border-borda bg-superficie p-4">
      <p className="border-l-4 border-accent pl-3 text-corpo">{frase}</p>
      {children}
    </section>
  )
}

// Painel de um projeto (Explorar, Fase 23; Conteúdo, Fase 23.2; fontes, Fase 24; Passo 56 na
// moldura comum do painel). `extra` entra no rodapé (ex.: o Remover da aba Conteúdo) e `dados`
// na lista de dados (o arquivo no disco, quando já está instalado).
export function DetalhesDoProjeto({
  projeto,
  tipo,
  info,
  aoFechar,
  aoMudar,
  extra,
  dados = [],
  semAcaoPrincipal = false,
  focarAcao = false,
  fonte = 'modrinth',
  aoPedirDestino,
  aoEscolher,
  iniciar = false
}: {
  projeto: { id: string; titulo: string; autor?: string; icone?: string | null }
  fonte?: Fonte
  tipo: TipoConteudo
  info: InfoServidor
  aoFechar: () => void
  aoMudar: (instalado: boolean) => Promise<void>
  extra?: React.ReactNode
  dados?: [string, React.ReactNode][]
  semAcaoPrincipal?: boolean
  focarAcao?: boolean // "Instalar" no cartão: o foco vai para a ação principal quando ela aparece
  // Passo 60: Explorar ainda sem destino. A ação principal vira "Instalar" e pede o destino; a frase
  // de para onde vai fica de fora (ela seria a de um destino que ninguém escolheu).
  aoPedirDestino?: () => void
  // Passo 71b: escolher o projeto para criar uma instalação ou um servidor. Nada é criado aqui.
  aoEscolher?: () => void
  iniciar?: boolean // o destino acabou de ser escolhido para este projeto: a ação roda sozinha
}): React.JSX.Element {
  const api = useApi()
  const { estado: estadoServidor } = useEstadoServidor()
  // PlaySquare (Fase P3): o alvo é uma instalação do jogador; o servidor ligado não importa.
  const jogo = !!info.jogador
  const ligado = !jogo && estadoServidor !== 'desligado'
  const [d, setD] = useState<DetalhesProjeto | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null) // qual ação está rodando
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [plano, setPlano] = useState<PlanoMods | null>(null)
  const [removendo, setRemovendo] = useState(false)
  const [foto, setFoto] = useState(0)
  const [aba, setAba] = useState<AbaDoPainel>('geral')
  const iniciada = useRef(false)

  useEffect(() => api.aoProgredir(setProgresso), [api])

  const carregado = !!d
  useEffect(() => {
    if (!carregado) return
    const acao = document.querySelector<HTMLButtonElement>(
      'aside[role=dialog] [data-acao-principal]'
    )
    if (focarAcao || iniciar) acao?.focus()
    // Depois de escolher o destino, a instalação segue sem outro clique (uma vez só).
    if (iniciar && !iniciada.current && acao && !acao.disabled) {
      iniciada.current = true
      acao.click()
    }
  }, [focarAcao, iniciar, carregado])

  const carregar = useCallback(async (): Promise<void> => {
    const r = await api.detalhesProjeto(projeto.id, tipo, fonte)
    if (r.ok) setD(r.valor)
    else setErro(r.erro)
  }, [api, projeto.id, tipo, fonte])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura
    void carregar()
  }, [carregar])

  // Roda uma ação, mostra o erro ou o aviso e relê a página.
  async function rodar(
    nome: string,
    acao: () => Promise<Resultado<unknown>>,
    depois?: string
  ): Promise<boolean> {
    setOcupado(nome)
    setErro(null)
    setAviso(null)
    const r = await acao()
    setOcupado(null)
    setProgresso(null)
    if (!r.ok) {
      setErro(r.erro.cancelado ? null : r.erro)
      return false
    }
    if (depois) setAviso(depois)
    await carregar()
    return true
  }

  const linhaDoAutor = [
    projeto.autor && t('detalhesProjeto.porAutor', { autor: projeto.autor }),
    NOMES_FONTES[fonte]
  ]
    .filter(Boolean)
    .join(' · ')
  const moldura = (corpo: React.ReactNode, rodape?: React.ReactNode): React.JSX.Element => (
    <PainelDeConteudo
      rotulo={projeto.titulo}
      icone={d?.icone ?? projeto.icone ?? null}
      titulo={d?.titulo ?? projeto.titulo}
      linha={linhaDoAutor}
      aba={aba}
      aoMudarAba={setAba}
      aoFechar={aoFechar}
      rodape={rodape}
    >
      {corpo}
    </PainelDeConteudo>
  )

  if (!d) return moldura(erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={6} />, extra)

  const extras = info.tipo === 'paper' ? 'plugins' : 'mods'
  const reiniciar = ligado ? t('detalhesProjeto.comOServidorLigadoEle') : ''

  // ---------- Ações de cada destino ----------

  async function instalarNoServidor(): Promise<void> {
    if (!d) return
    if (d.estado === 'atualizar' && d.arquivo) {
      const arquivo = d.arquivo
      await rodar(
        'principal',
        () => api.atualizarMods([arquivo]),
        t('detalhesProjeto.atualizado', { reiniciar })
      )
      return aoMudar(true)
    }
    setOcupado('principal')
    setErro(null)
    const r = await api.planejarMod(d.id, d.fonte)
    setOcupado(null)
    if (!r.ok) return setErro(r.erro)
    setPlano(r.valor)
  }

  async function confirmarPlano(): Promise<void> {
    if (!plano) return
    const ok = await rodar(
      'plano',
      () => api.instalarMods(plano.token),
      t('detalhesProjeto.instaladoNaPasta', { extras, reiniciar })
    )
    setPlano(null)
    if (ok) await aoMudar(true)
  }

  async function principal(): Promise<void> {
    if (!d) return
    switch (d.destino) {
      case 'servidor':
        return instalarNoServidor()
      case 'datapack':
        if (
          await rodar(
            'principal',
            () => api.instalarDatapack(d.id, d.fonte),
            ligado
              ? t('detalhesProjeto.datapackCopiadoRodeReloadNo')
              : t('detalhesProjeto.datapackCopiadoEleAtivaQuando')
          )
        )
          await aoMudar(true)
        return
      case 'resourcepack':
        if (
          await rodar(
            'principal',
            () => api.usarResourcePack(d.id, d.obrigatorio),
            t('detalhesProjeto.prontoOServerPropertiesAponta', {
              v: ligado ? t('detalhesProjeto.valeDepoisDeReiniciarO') : ''
            })
          )
        )
          await aoMudar(true)
        return
      case 'amigos':
        if (
          await rodar(
            'principal',
            () => api.adicionarAosAmigos(d.id, d.tipo),
            jogo
              ? t('detalhesProjeto.instaladoNaInstalacao', {
                  nome: info.nome,
                  v: d.tipo === 'shader' ? t('detalhesProjeto.oModDeShadersVeio') : ''
                })
              : t('detalhesProjeto.adicionadoGereOPacotePros')
          )
        )
          await aoMudar(true)
        return
      case 'modpack':
        if (jogo) {
          await rodar(
            'principal',
            () => api.criarInstalacaoDeModpack(d.id),
            t('detalhesProjeto.instalacaoCriadaElaApareceEm')
          )
          return
        }
        return criarComModpack(d.id, d.fonte)
      case 'incompativel':
        return
    }
  }

  const rotulosJogo: Record<string, Record<string, string>> = {
    servidor: {
      instalar: t('detalhesProjeto.instalarNoMeuJogo'),
      instalado: t('detalhesProjeto.noMeuJogo'),
      atualizar: t('detalhesProjeto.atualizar')
    },
    amigos: {
      instalar: t('detalhesProjeto.instalarNoMeuJogo'),
      instalado: t('detalhesProjeto.noMeuJogo'),
      atualizar: t('detalhesProjeto.atualizar')
    },
    modpack: { instalar: t('detalhesProjeto.criarInstalacaoComEsteModpack') },
    incompativel: { instalar: t('detalhesProjeto.naoServeParaEstaInstalacao') }
  }
  const rotulos: Record<string, Record<string, string>> = jogo
    ? rotulosJogo
    : {
        servidor: {
          instalar: t('detalhesProjeto.instalar'),
          instalado: t('detalhesProjeto.instalado'),
          atualizar: t('detalhesProjeto.atualizar')
        },
        datapack: {
          instalar: t('detalhesProjeto.instalarNoMundo'),
          instalado: t('detalhesProjeto.instalado'),
          atualizar: t('detalhesProjeto.atualizar')
        },
        resourcepack: {
          instalar: t('detalhesProjeto.usarComoResourcePackDo'),
          instalado: t('detalhesProjeto.emUsoNoServidor'),
          atualizar: t('detalhesProjeto.atualizarNoServidor')
        },
        amigos: {
          instalar: t('detalhesProjeto.adicionarAoPacoteProsAmigos'),
          instalado: t('detalhesProjeto.noPacoteProsAmigos'),
          atualizar: t('detalhesProjeto.atualizarNoPacote')
        },
        modpack: { instalar: t('detalhesProjeto.criarServidorComEsteModpack') },
        incompativel: { instalar: t('detalhesProjeto.naoServeParaEsteServidor') }
      }
  const rotulo =
    ocupado === 'principal'
      ? d.destino === 'servidor' && d.estado === 'instalar'
        ? t('detalhesProjeto.verificando')
        : t('detalhesProjeto.instalando')
      : (rotulos[d.destino][d.estado] ?? rotulos[d.destino].instalar)
  const semVersao = d.destino !== 'modpack' && d.destino !== 'incompativel' && !d.versoes.length
  const desabilitado =
    !!ocupado ||
    d.destino === 'incompativel' ||
    d.estado === 'instalado' ||
    semVersao ||
    !!d.compat?.bloqueia ||
    (jogo && d.destino === 'modpack' && d.fonte !== 'modrinth')

  const imagem = d.galeria[foto]
  // Página completa: a do projeto no site da fonte (só o Modrinth tem endereço pelo slug).
  const paginaCompleta = d.fonte === 'modrinth' ? `https://modrinth.com/project/${d.slug}` : null
  // Configuração: só de mod ou plugin já instalado (o arquivo que o app conhece).
  const configArquivo = d.destino === 'servidor' && d.estado !== 'instalar' ? d.arquivo : null

  // ---------- Rodapé: as ações principais, sempre à mostra ----------

  const rodape = (
    <>
      {/* O resultado da ação fica junto dos botões, à vista em qualquer aba. */}
      {(aviso || erro) && (
        <div className="flex max-h-[11rem] w-full flex-col gap-2 overflow-y-auto">
          {aviso && <Aviso tipo="sucesso">{aviso}</Aviso>}
          {erro && (
            <MensagemErro
              erro={erro}
              aoTentarDeNovo={
                erro.falhas?.length && jogo && d.tipo === 'modpack'
                  ? () => void principal()
                  : undefined
              }
            />
          )}
        </div>
      )}
      {paginaCompleta && (
        <a
          href={paginaCompleta}
          target="_blank"
          rel="noreferrer"
          className={`${classesBotao('secundario')} mr-auto`}
        >
          {t('painelMod.paginaCompleta')}
        </a>
      )}
      {/* No Conteúdo, o Remover vem pelo `extra`. */}
      {!extra && d.destino === 'datapack' && d.estado !== 'instalar' && (
        <Botao variante="perigo" disabled={!!ocupado} onClick={() => setRemovendo(true)}>
          {t('detalhesProjeto.removerDoMundo')}
        </Botao>
      )}
      {d.destino === 'resourcepack' && d.estado !== 'instalar' && (
        <Botao
          disabled={!!ocupado}
          onClick={async () => {
            if (
              await rodar(
                'parar',
                () => api.pararResourcePack(),
                t('detalhesProjeto.oServidorNaoMandaMais')
              )
            )
              await aoMudar(d.noPacote)
          }}
        >
          {t('detalhesProjeto.pararDeUsarNoServidor')}
        </Botao>
      )}
      {/* Resource pack também pode ir para o pacote; nos outros, o principal já é o pacote. */}
      {(d.destino === 'resourcepack' || d.destino === 'amigos') &&
        (d.noPacote ? (
          <Botao
            disabled={!!ocupado}
            onClick={async () => {
              if (
                await rodar(
                  'amigos',
                  () => api.removerDosAmigos(d.id),
                  jogo
                    ? t('detalhesProjeto.saiuDaInstalacao')
                    : t('detalhesProjeto.saiuDoPacoteProsAmigos')
                )
              )
                await aoMudar(d.destino === 'resourcepack' && d.estado !== 'instalar')
            }}
          >
            {jogo
              ? t('detalhesProjeto.tirarDoMeuJogo')
              : t('detalhesProjeto.tirarDoPacoteProsAmigos')}
          </Botao>
        ) : (
          d.destino === 'resourcepack' && (
            <Botao
              variante="primario"
              disabled={!!ocupado || semVersao}
              onClick={async () => {
                if (
                  await rodar(
                    'amigos',
                    () => api.adicionarAosAmigos(d.id, d.tipo),
                    t('detalhesProjeto.adicionadoAoPacoteProsAmigos')
                  )
                )
                  await aoMudar(true)
              }}
            >
              {ocupado === 'amigos'
                ? t('detalhesProjeto.adicionando')
                : t('detalhesProjeto.adicionarAoPacoteProsAmigos')}
            </Botao>
          )
        ))}
      {extra}
      {/* O autor não deixa outros apps baixarem: só o link da página (sem baixar). */}
      {!semAcaoPrincipal && d.baixarPeloSite && d.estado !== 'instalado' && (
        <a
          href={d.baixarPeloSite}
          target="_blank"
          rel="noreferrer"
          className={classesBotao('primario')}
        >
          {t('detalhesProjeto.baixePeloSite')}
        </a>
      )}
      {aoPedirDestino || aoEscolher ? (
        <Botao variante="primario" data-acao-principal onClick={aoEscolher ?? aoPedirDestino}>
          {aoEscolher ? t('criarDeMod.escolher') : t('explorar.instalar')}
        </Botao>
      ) : (
        !semAcaoPrincipal &&
        !(d.baixarPeloSite && d.estado !== 'instalado') && (
          <Botao
            variante="primario"
            data-acao-principal
            disabled={desabilitado}
            onClick={principal}
          >
            {rotulo}
          </Botao>
        )
      )}
    </>
  )

  // ---------- Visão geral ----------

  const geral = (
    <>
      {/* No topo, para onde vai e o que precisa de atenção (compatibilidade, versão, progresso). */}
      <CardAcao
        frase={
          aoEscolher
            ? t('criarDeMod.fraseEscolher')
            : aoPedirDestino
              ? t('destino.escolhaAntesDeInstalar')
              : d.frase
        }
      >
        <FraseCompat compat={d.compat} />
        {semVersao && (
          <p className="text-meta text-warning">
            <IconeAtencao className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />
            {t('detalhesProjeto.naoHaVersaoParaO', { versao: info.versao })}
            {d.destino === 'servidor'
              ? t('detalhesProjeto.com', { nomeLoader: nomeLoader(info.tipo) })
              : ''}
            .
          </p>
        )}
        {d.destino === 'resourcepack' && (
          <CaixaSelecao
            marcada={d.obrigatorio}
            disabled={!!ocupado}
            aoMudar={(v) => {
              // Em uso: grava na hora. Ainda não: vale quando clicar em "Usar".
              if (d.estado === 'instalar') setD({ ...d, obrigatorio: v })
              else
                void rodar(
                  'obrigatorio',
                  () => api.usarResourcePack(d.id, v),
                  v
                    ? t('detalhesProjeto.agoraEObrigatorioQuemRecusar')
                    : t('detalhesProjeto.agoraEOpcionalCadaJogador')
                )
            }}
          >
            {t('detalhesProjeto.obrigatorioParaEntrarQuemRecusar')}
          </CaixaSelecao>
        )}
        {d.tipo === 'shader' && !jogo && (
          <p className="text-xs text-muted">{t('detalhesProjeto.paraUsarShadersSeusAmigos')}</p>
        )}
        {ocupado && jogo && d.tipo === 'modpack' ? (
          <AndamentoModpack progresso={progresso} />
        ) : (
          ocupado &&
          progresso && (
            <div className="flex flex-col gap-1 text-meta">
              <span>{progresso.etapa}</span>
              <BarraProgresso
                rotulo={progresso.etapa}
                valor={progresso.recebido}
                maximo={progresso.total}
              />
            </div>
          )
        )}
      </CardAcao>

      <DadosDoItem
        itens={[
          [t('painelMod.veioDe'), <NomeDaFonte key="fonte" fonte={d.fonte} />],
          ...(d.ambiente
            ? [
                [
                  t('painelMod.ondeRoda'),
                  d.ambiente === 'jogador' && !jogo
                    ? `${NOMES_AMBIENTE[d.ambiente]}. ${t('painelMod.naoVaiProServidor')}`
                    : NOMES_AMBIENTE[d.ambiente]
                ] as [string, string]
              ]
            : []),
          [
            t('painelMod.downloads'),
            `${numero.format(d.downloads)} · ${t('detalhesProjeto.seguidores', { n: numero.format(d.seguidores) })}`
          ],
          [
            t('detalhesProjeto.licenca'),
            d.licenca.url ? (
              <a
                href={d.licenca.url}
                target="_blank"
                rel="noreferrer"
                className="text-play underline"
              >
                {d.licenca.nome || d.licenca.id}
              </a>
            ) : (
              d.licenca.nome || d.licenca.id
            )
          ],
          ...dados
        ]}
      />

      {d.descricao && <p className="text-corpo">{d.descricao}</p>}

      {imagem && (
        <section aria-label={t('detalhesProjeto.galeria')} className="flex flex-col gap-2">
          <figure className="flex flex-col gap-1">
            <img
              src={imagem.url}
              alt={
                imagem.titulo ?? t('detalhesProjeto.imagemDe', { v: foto + 1, titulo: d.titulo })
              }
              className="max-h-[16rem] w-full rounded-(--raio-pequeno) bg-panel-2 object-contain"
            />
            {(imagem.titulo || imagem.descricao) && (
              <figcaption className="text-xs text-muted">
                {imagem.titulo && <b className="text-texto">{imagem.titulo}</b>} {imagem.descricao}
              </figcaption>
            )}
          </figure>
          {d.galeria.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {d.galeria.map((g, i) => (
                <button
                  key={g.url}
                  type="button"
                  aria-label={t('detalhesProjeto.verImagem', { v: i + 1 })}
                  aria-pressed={i === foto}
                  onClick={() => setFoto(i)}
                  className={`shrink-0 border-2 ${i === foto ? 'border-accent' : 'border-transparent hover:border-muted'}`}
                >
                  <img src={g.url} alt="" loading="lazy" className="h-14 w-24 object-cover" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {d.corpo && (
        <details className="group rounded-(--raio-item) border border-borda bg-superficie p-4">
          <summary className="cursor-pointer text-corpo font-semibold">
            {t('painelMod.descricaoCompleta')}
          </summary>
          <div className="mt-3">
            <Markdown texto={d.corpo} />
          </div>
        </details>
      )}

      <section className="flex flex-col gap-2">
        <h3 className="text-corpo font-bold">{t('detalhesProjeto.dependencias')}</h3>
        {!d.dependencias.length ? (
          <p className="text-meta text-muted">{t('detalhesProjeto.naoPrecisaDeOutrosProjetos')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {d.dependencias.map((dep) => (
              <li key={dep.id} className="flex items-center gap-2 text-meta">
                <IconeProjeto url={dep.icone} titulo={dep.titulo} tam={28} />
                <span className="min-w-0 flex-1 truncate" title={dep.titulo}>
                  {dep.titulo}
                </span>
                <span className="bg-panel-2 px-1.5 text-xs">
                  {dep.obrigatoria
                    ? t('detalhesProjeto.necessario')
                    : t('detalhesProjeto.opcional')}
                </span>
              </li>
            ))}
          </ul>
        )}
        {d.destino === 'servidor' && d.dependencias.some((x) => x.obrigatoria) && (
          <p className="text-xs text-muted">
            {t('detalhesProjeto.asNecessariasSaoInstaladasJunto')}
          </p>
        )}
      </section>

      {d.links.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-corpo font-bold">{t('detalhesProjeto.links')}</h3>
          <ul className="flex flex-col gap-1.5 text-meta">
            {d.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noreferrer" className="text-play underline">
                  {l.rotulo}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )

  // ---------- Versões ----------

  const versoes = (
    <section className="flex flex-col gap-2">
      <h3 className="text-corpo font-bold">
        {d.destino === 'modpack'
          ? t('detalhesProjeto.versoes')
          : t('detalhesProjeto.versoesPara', {
              versao: info.versao,
              v: d.versoes.length ? ` (${d.versoes.length})` : ''
            })}
      </h3>
      {!d.versoes.length ? (
        <p className="text-meta text-muted">
          {t('detalhesProjeto.nenhumaVersaoCompativelComEste')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-linha">
          {d.versoes.map((v, i) => (
            <li key={v.id} className="py-2">
              <details open={i === 0}>
                <summary className="flex cursor-pointer flex-wrap items-baseline gap-2 text-meta">
                  <b>{v.numero}</b>
                  <span className="bg-panel-2 px-1.5 text-xs">
                    {TIPOS_VERSAO[v.tipo] ?? v.tipo}
                  </span>
                  <span className="text-xs text-muted">
                    {data.format(new Date(v.data))} · {v.loaders.map(nomeLoader).join(', ')} ·{' '}
                    {v.jogos.slice(-3).join(', ')}
                  </span>
                </summary>
                <div className="mt-2 pl-2">
                  {v.changelog ? (
                    <Markdown texto={v.changelog} />
                  ) : (
                    <p className="text-xs text-muted">{t('detalhesProjeto.semNotasDestaVersao')}</p>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  // ---------- Configuração ----------

  const config = configArquivo ? (
    <Configuracao arquivo={configArquivo} ligado={ligado} />
  ) : (
    <EstadoVazio
      icone={<IconeMods />}
      titulo={t('painelMod.configuracao')}
      texto={
        d.destino === 'servidor'
          ? t('painelMod.instaleParaConfigurar')
          : t('painelMod.semConfiguracao')
      }
    />
  )

  return (
    <>
      {moldura(aba === 'geral' ? geral : aba === 'versoes' ? versoes : config, rodape)}

      {/* Mods e plugins: mesma confirmação da Fase 16, com as dependências. */}
      <DialogoPlano
        plano={plano}
        titulo={t('detalhesProjeto.instalar2', { titulo: d.titulo })}
        extras={extras}
        ocupado={ocupado === 'plano'}
        progresso={progresso}
        aoCancelar={() => setPlano(null)}
        aoConfirmar={confirmarPlano}
      />

      <Dialogo
        aberto={removendo}
        titulo={t('detalhesProjeto.remover', { titulo: d.titulo })}
        aoCancelar={() => setRemovendo(false)}
        acao={{
          rotulo:
            ocupado === 'remover' ? t('detalhesProjeto.removendo') : t('detalhesProjeto.remover2'),
          variante: 'perigo',
          ocupado: ocupado === 'remover',
          aoClicar: async () => {
            let agendado = false
            const ok = await rodar(
              'remover',
              async () => {
                const r = await api.removerDatapack(d.id)
                agendado = r.ok && r.valor
                return r
              },
              t('detalhesProjeto.prontoOArquivoFica7')
            )
            if (ok && agendado) setAviso(t('detalhesProjeto.seraRemovidoAoDesligarO'))
            setRemovendo(false)
            if (ok) await aoMudar(false)
          }
        }}
      >
        <p>
          {t('detalhesProjeto.oDatapackSaiDaPasta')}
          {ligado && t('detalhesProjeto.comOServidorLigadoEle2')}
        </p>
      </Dialogo>
    </>
  )
}
