import { useCallback, useEffect, useState } from 'react'
import {
  NOMES_TIPOS,
  type ErroTela,
  type EstadoServidor,
  type ItemServidor
} from '../../../shared/tipos'
import { progressoDoMundo, resumoDoServidor } from '../../../shared/linhaServidorRegras'
import { useEnderecoAtivo } from '../conexao/useEnderecoAtivo'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeExplorar, IconeMaisAcoes, IconeSeta, IconeServidor } from '../icones'
import { Esqueleto } from '../componentes/movimento'
import { Janela } from '../componentes/Janela'
import { Botao, Campo, Dialogo, EstadoVazio, Menu, Selo, type ItemMenu } from '../componentes/ui'
import { botaoIcone, classesBotao } from '../componentes/estilos'
import { IconeDoServidor } from '../componentes/IconeDoServidor'
import { DialogoRenomear } from '../estrutura/RenomearServidor'
import { DialogoDuplicar } from './DuplicarServidor'
import { EVENTO_ICONE, recarregarNoServidor } from '../estrutura/navegar'
import { useImportarZip } from './ImportarZip'
import { DialogoPassar, useReceberServidor } from './PassarServidor'
import { t } from '../../../shared/i18n'

// Pedido de troca quando outro servidor está ligado: "Desligar X e ligar/abrir Y?"
interface Troca {
  de: ItemServidor
  para: ItemServidor
  ligar: boolean
}

// Tela Servidores (ESPEC-UI seção 7, Passo 55). Uma linha rica por servidor: ícone, nome,
// etiquetas, Estado, Último backup e Tamanho, com Ligar ou Desligar e mais opções. A linha inteira
// abre a página do servidor. Só um servidor fica ativo e só o ativo liga.
export function TelaServidores({
  aoCriar,
  aoAbrirPainel
}: {
  aoCriar: (modo: 'zero' | 'modpack') => void
  aoAbrirPainel: () => void
}): React.JSX.Element {
  const [lista, setLista] = useState<ItemServidor[] | null>(null)
  // A hora em que a lista chegou: "Hoje", "Ontem" e o backup atrasado contam a partir dela.
  const [agora, setAgora] = useState(0)
  const [troca, setTroca] = useState<Troca | null>(null)
  const [renomear, setRenomear] = useState<ItemServidor | null>(null)
  const [recado, setRecado] = useState<ItemServidor | null>(null)
  const [apagar, setApagar] = useState<ItemServidor | null>(null)
  const [passar, setPassar] = useState<ItemServidor | null>(null)
  const [duplicar, setDuplicar] = useState<ItemServidor | null>(null)
  const [confirmacao, setConfirmacao] = useState('')
  const [termo, setTermo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const zip = useImportarZip()
  const receber = useReceberServidor()

  const carregar = useCallback((): void => {
    window.api.listarServidores().then((r) => {
      setAgora(Date.now())
      if (r.ok) setLista(r.valor)
      else setErro(r.erro)
    })
  }, [])

  // Com um servidor ligado, o "Ligado há" anda sozinho (a lista só recarrega com algum evento).
  const algumLigado = !!lista?.some((s) => s.estado === 'ligado')
  useEffect(() => {
    if (!algumLigado) return
    const relogio = setInterval(() => setAgora(Date.now()), 30_000)
    return () => clearInterval(relogio)
  }, [algumLigado])

  useEffect(() => {
    carregar()
    window.addEventListener(EVENTO_ICONE, carregar)
    const pararEstado = window.api.aoMudarEstado(() => carregar())
    // Entrou ou saiu alguém: a coluna Estado diz quantos jogam.
    const pararJogadores = window.api.aoMudarJogadores(() => carregar())
    return () => {
      pararEstado()
      pararJogadores()
      window.removeEventListener(EVENTO_ICONE, carregar)
    }
  }, [carregar])

  const ligado = lista?.find((s) => s.estado !== 'desligado') ?? null
  const aoVivo = useAoVivo(ligado?.estado ?? 'desligado')

  // Ações que trocam o servidor ativo recarregam a janela, para todas as telas lerem o novo.
  async function executar(
    acao: () => Promise<{ ok: boolean; erro?: ErroTela }>,
    recarregar: boolean
  ): Promise<void> {
    setErro(null)
    setOcupado(true)
    const r = await acao()
    setOcupado(false)
    if (!r.ok) {
      setErro(r.erro ?? null)
      carregar()
      return
    }
    if (recarregar) recarregarNoServidor()
    else carregar()
  }

  function abrir(s: ItemServidor): void {
    if (s.ativo) return aoAbrirPainel()
    if (ligado) return setTroca({ de: ligado, para: s, ligar: false })
    void executar(() => window.api.ativarServidor(s.id), true)
  }

  function ligarOuDesligar(s: ItemServidor): void {
    if (s.estado === 'ligado') return void executar(() => window.api.desligar(), false)
    if (s.ativo) return void executar(() => window.api.ligar(), false)
    if (ligado) return setTroca({ de: ligado, para: s, ligar: true })
    void executar(() => window.api.trocarServidor(s.id, true), true)
  }

  const menuDe = (s: ItemServidor): ItemMenu[] => [
    { rotulo: t('telaServidores.renomear'), aoClicar: () => setRenomear(s) },
    {
      rotulo:
        s.estado === 'desligado' ? t('duplicar.duplicar') : t('duplicar.duplicarDesligueAntes'),
      desabilitado: s.estado !== 'desligado',
      aoClicar: () => setDuplicar(s)
    },
    { rotulo: t('telaServidores.recadoParaOsAmigos'), aoClicar: () => setRecado(s) },
    {
      rotulo:
        s.estado === 'desligado'
          ? t('telaServidores.passarParaOutroAmigo')
          : t('telaServidores.passarParaOutroAmigoDesligue'),
      desabilitado: s.estado !== 'desligado',
      aoClicar: () => setPassar(s)
    },
    {
      rotulo:
        s.estado === 'desligado'
          ? t('telaServidores.apagarServidor')
          : t('telaServidores.apagarDesligueAntes'),
      desabilitado: s.estado !== 'desligado' || !!ligado,
      aoClicar: () => {
        setConfirmacao('')
        setApagar(s)
      }
    }
  ]

  const motivoBloqueio = ligado ? t('importarZip.desligueOServidorParaImportar') : undefined
  const importar = (
    <span title={motivoBloqueio}>
      <Menu
        rotulo={t('telaServidores.importar')}
        desabilitado={!!ligado || zip.abrindo || receber.abrindo}
        classeBotao={`${classesBotao('secundario')} gap-2`}
        itens={[
          { rotulo: t('importarZip.importarDeArquivoZip'), aoClicar: () => void zip.escolher() },
          {
            rotulo: t('passarServidor.receberServidorHubserver'),
            aoClicar: () => void receber.escolher()
          },
          { rotulo: t('telaServidores.aPartirDeUmModpack'), aoClicar: () => aoCriar('modpack') }
        ]}
      >
        {t('telaServidores.importar')}
        <IconeSeta className="h-4 w-4" />
      </Menu>
    </span>
  )

  const termoBusca = termo.trim().toLowerCase()
  const visiveis = lista?.filter((s) => !termoBusca || s.nome.toLowerCase().includes(termoBusca))
  const quantosLigados = lista?.filter((s) => s.estado === 'ligado').length ?? 0
  const quantosLigando = lista?.filter((s) => s.estado === 'ligando').length ?? 0

  return (
    <>
      <Janela
        icone={<IconeServidor />}
        titulo={t('telaServidores.servidores')}
        canto="ServSquare"
        // Lista vazia: os botões ficam só no estado vazio (sem repetir na barra).
        ferramentas={
          !!lista?.length && (
            <>
              <span title={ligado ? t('telaServidores.desligueOServidorParaCriar') : undefined}>
                <Botao variante="primario" disabled={!!ligado} onClick={() => aoCriar('zero')}>
                  {t('telaServidores.criarServidor')}
                </Botao>
              </span>
              {importar}
              <label className="relative ml-auto flex w-60 items-center">
                <IconeExplorar
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 h-4 w-4 text-texto-suave"
                />
                <Campo
                  type="search"
                  aria-label={t('telaServidores.procurarServidor')}
                  placeholder={t('telaServidores.procurarServidor')}
                  value={termo}
                  maxLength={100}
                  onChange={(e) => setTermo(e.target.value)}
                  className="w-full pl-8"
                />
              </label>
            </>
          )
        }
        status={
          <>
            <span className="min-w-0 flex-1 truncate" data-testid="status-servidores">
              {lista
                ? [
                    t('telaServidores.statusQuantos', { count: lista.length }),
                    quantosLigados
                      ? t('telaServidores.statusLigados', { count: quantosLigados })
                      : '',
                    quantosLigando
                      ? t('telaServidores.statusLigando', { count: quantosLigando })
                      : ''
                  ]
                    .filter(Boolean)
                    .join(' ')
                : ''}
            </span>
            <span className="shrink-0">{t('telaServidores.soUmPorVez')}</span>
          </>
        }
        corpo="flex flex-col gap-3 px-3 py-3.5"
      >
        {erro && <MensagemErro erro={erro} />}
        {zip.elementos}
        {receber.elementos}

        {lista === null || visiveis === undefined ? (
          <Esqueleto linhas={3} forma="lista" />
        ) : lista.length === 0 ? (
          <EstadoVazio
            icone={<IconeServidor />}
            titulo={t('telaServidores.nenhumServidorAinda')}
            texto={t('telaServidores.vazioTexto')}
          >
            <div className="flex flex-wrap justify-center gap-3">
              <Botao variante="primario" onClick={() => aoCriar('zero')}>
                {t('telaServidores.criarServidor')}
              </Botao>
              <Botao carregando={zip.abrindo} onClick={() => void zip.escolher()}>
                {t('importarZip.importarDeArquivoZip')}
              </Botao>
              <Botao carregando={receber.abrindo} onClick={() => void receber.escolher()}>
                {t('passarServidor.receberServidorHubserver')}
              </Botao>
            </div>
          </EstadoVazio>
        ) : (
          // Lista com cabeçalho (Bancada 95): quadradinho do estado, ícone, nome com o resumo, tipo,
          // jogadores e as ações. A linha do servidor ativo fica na cor da seleção.
          <div className="poco flex min-h-0 flex-1 flex-col overflow-auto">
            <div className="cab-95 sticky top-0 z-20" style={{ gridTemplateColumns: COLUNAS }}>
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span>{t('telaServidores.colunaNome')}</span>
              <span>{t('telaServidores.colunaTipo')}</span>
              <span>{t('telaServidores.colunaJogadores')}</span>
              <span aria-hidden="true" />
            </div>
            <ul aria-label={t('telaServidores.servidores')}>
              {visiveis.map((s) => (
                <LinhaServidor
                  key={s.id}
                  s={s}
                  agora={agora}
                  aoVivo={s.estado !== 'desligado' ? aoVivo : SEM_AO_VIVO}
                  ocupado={ocupado}
                  outroLigado={!!ligado && ligado.id !== s.id}
                  aoAbrir={() => abrir(s)}
                  aoLigar={() => ligarOuDesligar(s)}
                  menu={menuDe(s)}
                />
              ))}
            </ul>
            {visiveis.length === 0 && (
              <p className="px-3 py-4 text-meta text-texto-suave">
                {t('telaServidores.nenhumComEsseNome')}
              </p>
            )}
          </div>
        )}
      </Janela>

      <Dialogo
        aberto={troca !== null}
        titulo={
          troca?.ligar
            ? t('telaServidores.ligar2', { nome: troca.para.nome })
            : t('telaServidores.abrir', { v: troca?.para.nome ?? '' })
        }
        aoCancelar={() => setTroca(null)}
        acao={{
          rotulo: ocupado
            ? t('telaServidores.trocando')
            : troca?.ligar
              ? t('telaServidores.desligarELigar')
              : t('telaServidores.desligarEAbrir'),
          variante: 'perigo',
          ocupado,
          aoClicar: () =>
            troca &&
            void executar(() => window.api.trocarServidor(troca.para.id, troca.ligar), true)
        }}
      >
        {t('telaServidores.desligar2')} <b>{troca?.de.nome}</b> {t('telaServidores.e')}{' '}
        {troca?.ligar ? t('telaServidores.ligar3') : t('telaServidores.abrir2')}{' '}
        <b>{troca?.para.nome}</b>
        {t('telaServidores.soUmServidorFicaLigado')}
      </Dialogo>

      <Dialogo
        aberto={apagar !== null}
        titulo={t('telaServidores.apagar', { v: apagar?.nome ?? '' })}
        aoCancelar={() => setApagar(null)}
        acao={{
          rotulo: ocupado ? t('telaServidores.apagando') : t('telaServidores.apagarParaSempre'),
          variante: 'perigo',
          ocupado,
          desabilitado: confirmacao !== apagar?.nome,
          aoClicar: () =>
            apagar && void executar(() => window.api.apagarServidor(apagar.id, confirmacao), true)
        }}
      >
        <p>{t('telaServidores.aPastaDoServidorE')}</p>
        <label className="mt-3 flex flex-col gap-1 text-meta">
          {t('telaServidores.paraConfirmarDigiteONome')} <b>{apagar?.nome}</b>
          <Campo value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoFocus />
        </label>
      </Dialogo>

      <DialogoRenomear servidor={renomear} aoFechar={() => setRenomear(null)} />
      <DialogoDuplicar
        servidor={duplicar}
        aoFechar={() => setDuplicar(null)}
        aoDuplicar={carregar}
      />
      {passar && (
        <DialogoPassar
          key={passar.id}
          servidor={passar}
          aoFechar={(gerou) => {
            setPassar(null)
            if (gerou) carregar()
          }}
        />
      )}
      {recado && (
        <DialogoRecado key={recado.id} servidor={recado} aoFechar={() => setRecado(null)} />
      )}
    </>
  )
}

// Recado do dono (Fase P4): aparece para os amigos na tela Jogar do PlaySquare quando o servidor
// está desligado (ex.: "Ligo às 20 h"). Vai pelo convite, então precisa do HubSquare aberto.
function DialogoRecado({
  servidor,
  aoFechar
}: {
  servidor: ItemServidor
  aoFechar: () => void
}): React.JSX.Element {
  const [texto, setTexto] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  useEffect(() => {
    window.api
      .mensagemDoServidor(servidor.id)
      .then((r) => (r.ok ? setTexto(r.valor) : setErro(r.erro)))
  }, [servidor.id])
  return (
    <Dialogo
      aberto
      titulo={t('telaServidores.recadoParaOsAmigosDe', { nome: servidor.nome })}
      aoCancelar={aoFechar}
      acao={{
        rotulo: t('telaServidores.salvar'),
        variante: 'primario',
        desabilitado: texto === null,
        aoClicar: async () => {
          const r = await window.api.salvarMensagemDoServidor(servidor.id, texto ?? '')
          if (r.ok) aoFechar()
          else setErro(r.erro)
        }
      }}
    >
      <p className="text-meta">{t('telaServidores.quemEntrouPeloConviteVe')}</p>
      <Campo
        className="mt-3"
        value={texto ?? ''}
        maxLength={200}
        disabled={texto === null}
        placeholder={t('telaServidores.exLigoHojeAs20')}
        onChange={(e) => setTexto(e.target.value)}
        autoFocus
      />
      {erro && <MensagemErro erro={erro} />}
    </Dialogo>
  )
}

// Passo 75 (B3): o que a linha do servidor ligado mostra além do estado. O tempo ligado e o
// progresso do mundo vêm do console; o endereço, do mesmo lugar que a Visão geral lê.
interface AoVivo {
  ligadoDesde: number | null
  progresso: number | null
  endereco: string | null
}
const SEM_AO_VIVO: AoVivo = { ligadoDesde: null, progresso: null, endereco: null }

function useAoVivo(estado: EstadoServidor): AoVivo {
  const { endereco } = useEnderecoAtivo(estado === 'ligado')
  const [ligadoDesde, setDesde] = useState<number | null>(null)
  const [progresso, setProgresso] = useState<number | null>(null)
  useEffect(() => {
    if (estado === 'desligado') return
    const ler = (textos: string[]): void => {
      for (let i = textos.length - 1; i >= 0; i--) {
        const p = progressoDoMundo(textos[i])
        if (p !== null) return setProgresso(p)
      }
    }
    void window.api.lerConsole().then((c) => {
      setDesde(c.ligadoDesde)
      if (estado === 'ligando') ler(c.historico.map((l) => l.texto))
    })
    const parar =
      estado === 'ligando' ? window.api.aoReceberConsole((ls) => ler(ls.map((l) => l.texto))) : null
    return () => {
      parar?.()
      setDesde(null)
      setProgresso(null)
    }
  }, [estado])
  return { ligadoDesde, progresso, endereco: estado === 'ligado' ? endereco : null }
}

// Colunas da lista: estado, ícone, nome com o resumo, tipo, jogadores e ações.
const COLUNAS = '2rem 3.2rem minmax(0,1fr) 10rem 7rem 11.5rem'

// Quadradinho do estado: verde ligado, âmbar abrindo ou fechando, cinza desligado.
const COR_ESTADO: Record<EstadoServidor, string> = {
  ligado: 'bg-sucesso',
  ligando: 'bg-aviso',
  desligando: 'bg-aviso',
  desligado: 'bg-texto-suave'
}

// Uma linha da lista (Bancada 95). O botão Abrir cobre a linha inteira (o clique em qualquer
// lugar abre a página do servidor); Ligar ou Desligar e o menu ficam por cima.
function LinhaServidor({
  s,
  agora,
  aoVivo,
  ocupado,
  outroLigado,
  aoAbrir,
  aoLigar,
  menu
}: {
  s: ItemServidor
  agora: number
  aoVivo: AoVivo
  ocupado: boolean
  outroLigado: boolean
  aoAbrir: () => void
  aoLigar: () => void
  menu: ItemMenu[]
}): React.JSX.Element {
  const ligadoOuSaindo = s.estado === 'ligado' || s.estado === 'desligando'
  const transicao = s.estado === 'ligando' || s.estado === 'desligando'
  return (
    <li
      data-testid="linha-servidor"
      data-servidor={s.nome}
      data-escolhida={s.ativo || undefined}
      className="linha-95 relative"
      style={{ gridTemplateColumns: COLUNAS }}
    >
      <span className="flex justify-center">
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 shadow-[0_0_0_1px_var(--contorno)] ${COR_ESTADO[s.estado]}`}
        />
      </span>
      <span className="flex">
        <IconeDoServidor icone={s.icone} nome={s.nome} tam={36} />
      </span>
      <div className="min-w-0 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-corpo font-bold" title={s.nome}>
            {s.nome}
          </span>
          {s.emprestado && <Selo tom="aviso">{s.emprestado}</Selo>}
        </div>
        <div data-coluna="estado" className="truncate text-meta opacity-85">
          {resumoDoServidor({ estado: s.estado, usadoEm: s.usadoEm, agora, ...aoVivo })}
        </div>
      </div>
      <span className="truncate text-corpo">
        {NOMES_TIPOS[s.tipo]} {s.versao}
      </span>
      <span className="truncate text-corpo tabular-nums">
        {s.estado === 'ligado' && s.jogadores
          ? t('telaServidores.jogadoresDe', { online: s.jogadores.online, max: s.jogadores.max })
          : '-'}
      </span>
      <div className="flex items-center justify-end gap-1.5">
        <span
          className="relative z-10"
          title={outroLigado && !s.ativo ? t('telaServidores.ligarTroca') : undefined}
        >
          <Botao
            tamanho="pequeno"
            variante={ligadoOuSaindo ? 'secundario' : 'primario'}
            carregando={transicao}
            disabled={ocupado}
            aria-label={
              ligadoOuSaindo
                ? t('telaServidores.desligar', { nome: s.nome })
                : t('telaServidores.ligar', { nome: s.nome })
            }
            onClick={aoLigar}
          >
            {ligadoOuSaindo ? t('telaServidores.botaoDesligar') : t('telaServidores.botaoLigar')}
          </Botao>
        </span>
        <button
          type="button"
          onClick={aoAbrir}
          data-testid="abrir-servidor"
          data-ativo={s.ativo || undefined}
          disabled={ocupado}
          aria-label={t('telaServidores.abrirNome', { nome: s.nome })}
          className={`${classesBotao('secundario', 'pequeno')} after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-destaque`}
        >
          {t('telaServidores.botaoAbrir')}
        </button>
        <span className="relative z-10">
          <Menu
            rotulo={t('telaServidores.maisAcoesPara', { nome: s.nome })}
            classeBotao={botaoIcone}
            itens={menu}
          >
            <IconeMaisAcoes />
          </Menu>
        </span>
      </div>
    </li>
  )
}
