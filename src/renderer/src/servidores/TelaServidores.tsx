import { useCallback, useEffect, useState } from 'react'
import {
  EXTRAS_TIPOS,
  NOMES_TIPOS,
  type ErroTela,
  type EstadoServidor,
  type ItemServidor
} from '../../../shared/tipos'
import { backupAtrasado, oQueEServidor, quandoFoi } from '../../../shared/instanciasRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeMaisAcoes, IconeSeta, IconeServidor } from '../icones'
import { Esqueleto } from '../componentes/movimento'
import { CabecalhoPagina } from '../estrutura/CabecalhoPagina'
import { Botao, Campo, Dialogo, EstadoVazio, Menu, Selo, type ItemMenu } from '../componentes/ui'
import { botaoIcone, classesBotao } from '../componentes/estilos'
import { tamanho } from '../componentes/formato'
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
  const [tamanhos, setTamanhos] = useState<Record<string, number> | null>(null)
  // A hora em que a lista chegou: "Hoje", "Ontem" e o backup atrasado contam a partir dela.
  const [agora, setAgora] = useState(0)
  const [troca, setTroca] = useState<Troca | null>(null)
  const [renomear, setRenomear] = useState<ItemServidor | null>(null)
  const [recado, setRecado] = useState<ItemServidor | null>(null)
  const [apagar, setApagar] = useState<ItemServidor | null>(null)
  const [passar, setPassar] = useState<ItemServidor | null>(null)
  const [duplicar, setDuplicar] = useState<ItemServidor | null>(null)
  const [confirmacao, setConfirmacao] = useState('')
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

  // O tamanho vem depois da lista (somar uma pasta grande demora), uma vez por abertura. Espera a
  // tela ficar aberta um instante: quem só passa pela lista não paga a soma no processo principal.
  useEffect(() => {
    const espera = setTimeout(() => {
      // Na falha, "—" em todas as linhas (sem ficar em "…").
      window.api.tamanhosDosServidores().then((r) => setTamanhos(r.ok ? r.valor : {}))
    }, 600)
    return () => clearTimeout(espera)
  }, [])

  const ligado = lista?.find((s) => s.estado !== 'desligado') ?? null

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

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="coluna-pagina flex flex-col pb-8">
        <CabecalhoPagina
          titulo={t('telaServidores.servidores')}
          detalhe={
            lista?.length ? (
              <span className="text-secundario text-texto-suave">
                {t('telaServidores.frase', { count: lista.length })}
              </span>
            ) : undefined
          }
          acoes={
            lista?.length ? (
              <>
                {importar}
                <span title={ligado ? t('telaServidores.desligueOServidorParaCriar') : undefined}>
                  <Botao variante="primario" disabled={!!ligado} onClick={() => aoCriar('zero')}>
                    {t('telaServidores.criarServidor')}
                  </Botao>
                </span>
              </>
            ) : undefined
          }
        />

        <div className="mt-6 flex flex-col gap-4">
          {erro && <MensagemErro erro={erro} />}
          {zip.elementos}
          {receber.elementos}

          {lista === null ? (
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
            <ul
              className="@container flex flex-col gap-4"
              aria-label={t('telaServidores.servidores')}
            >
              {lista.map((s) => (
                <LinhaServidor
                  key={s.id}
                  s={s}
                  agora={agora}
                  tamanho={tamanhos ? (tamanhos[s.id] ?? null) : undefined}
                  ocupado={ocupado}
                  outroLigado={!!ligado && ligado.id !== s.id}
                  aoAbrir={() => abrir(s)}
                  aoLigar={() => ligarOuDesligar(s)}
                  menu={[
                    { rotulo: t('telaServidores.renomear'), aoClicar: () => setRenomear(s) },
                    {
                      rotulo:
                        s.estado === 'desligado'
                          ? t('duplicar.duplicar')
                          : t('duplicar.duplicarDesligueAntes'),
                      desabilitado: s.estado !== 'desligado',
                      aoClicar: () => setDuplicar(s)
                    },
                    {
                      rotulo: t('telaServidores.recadoParaOsAmigos'),
                      aoClicar: () => setRecado(s)
                    },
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
                  ]}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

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
        aoDuplicar={() => {
          carregar()
          window.api.tamanhosDosServidores().then((r) => r.ok && setTamanhos(r.valor))
        }}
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
    </div>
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

const TEXTO_ESTADO: Record<EstadoServidor, string> = {
  desligado: t('telaServidores.desligado'),
  ligando: t('telaServidores.ligando'),
  ligado: t('telaServidores.ligado'),
  desligando: t('telaServidores.desligando')
}

// Uma coluna de dados da linha: rótulo em cima, valor embaixo.
function Coluna({
  rotulo,
  children,
  className = ''
}: {
  rotulo: string
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-secundario text-texto-suave">{rotulo}</span>
      <span className="truncate text-corpo font-semibold tabular-nums">{children}</span>
    </div>
  )
}

// Item de lista rico (ESPEC-UI seção 6): ícone de 72 px, nome com etiquetas, colunas alinhadas e
// ações à direita. O servidor ativo tem a borda em --destaque.
function LinhaServidor({
  s,
  agora,
  tamanho: bytes,
  ocupado,
  outroLigado,
  aoAbrir,
  aoLigar,
  menu
}: {
  s: ItemServidor
  agora: number
  tamanho: number | null | undefined // undefined: ainda somando
  ocupado: boolean
  outroLigado: boolean
  aoAbrir: () => void
  aoLigar: () => void
  menu: ItemMenu[]
}): React.JSX.Element {
  const atrasado = backupAtrasado(s.ultimoBackup, agora)
  const ligadoOuSaindo = s.estado === 'ligado' || s.estado === 'desligando'
  const transicao = s.estado === 'ligando' || s.estado === 'desligando'
  const estado =
    s.estado === 'ligado' && s.jogadores
      ? t('telaServidores.ligadoJogadores', { online: s.jogadores.online, max: s.jogadores.max })
      : TEXTO_ESTADO[s.estado]
  return (
    <li
      data-testid="linha-servidor"
      data-servidor={s.nome}
      className={`anim-item relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-6 gap-y-4 rounded-(--raio-item) border bg-(--superficie) p-5 transition-colors duration-(--dur-fast) passar:bg-superficie-2 @min-[56rem]:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,2fr)_auto] ${
        s.ativo ? 'border-destaque' : 'border-borda'
      }`}
    >
      <span className="overflow-hidden rounded-(--raio-item)">
        <IconeDoServidor icone={s.icone} nome={s.nome} tam={72} />
      </span>
      <div className="min-w-0">
        {/* A linha inteira abre a página do servidor (o botão cobre a linha; ações ficam por cima). */}
        <button
          type="button"
          onClick={aoAbrir}
          data-testid="abrir-servidor"
          data-ativo={s.ativo || undefined}
          disabled={ocupado}
          title={s.nome}
          className="block max-w-full truncate text-left text-cartao font-bold after:absolute after:inset-0 after:rounded-(--raio-item) focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-destaque"
        >
          {s.nome}
        </button>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Selo>
            {oQueEServidor({
              modpack: s.modpack,
              extras: EXTRAS_TIPOS[s.tipo] ?? null,
              quantos: s.extras
            })}
          </Selo>
          <Selo className="bg-transparent text-texto-suave ring-1 ring-borda">
            {NOMES_TIPOS[s.tipo]} {s.versao}
          </Selo>
          {s.emprestado && <Selo tom="aviso">{s.emprestado}</Selo>}
        </div>
      </div>
      <div className="col-span-3 row-start-2 grid grid-cols-3 gap-6 @min-[56rem]:col-span-1 @min-[56rem]:row-start-auto">
        <Coluna rotulo={t('telaServidores.estado')}>
          <span className="inline-flex items-center gap-2" data-coluna="estado">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                s.estado === 'ligado'
                  ? 'bg-destaque'
                  : s.estado === 'desligado'
                    ? 'border-2 border-texto-suave'
                    : 'bg-aviso'
              }`}
            />
            {estado}
          </span>
        </Coluna>
        <Coluna rotulo={t('telaServidores.ultimoBackup')}>
          <span data-coluna="backup" className={atrasado ? 'text-aviso' : undefined}>
            {quandoFoi(s.ultimoBackup, agora)}
          </span>
        </Coluna>
        <Coluna rotulo={t('telaServidores.tamanho')}>
          <span data-coluna="tamanho">
            {bytes === undefined ? '…' : bytes === null ? '—' : tamanho(bytes)}
          </span>
        </Coluna>
      </div>
      <div className="relative z-10 col-start-3 row-start-1 flex items-center gap-2 @min-[56rem]:col-start-4">
        <span title={outroLigado && !s.ativo ? t('telaServidores.ligarTroca') : undefined}>
          <Botao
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
        <Menu
          rotulo={t('telaServidores.maisAcoesPara', { nome: s.nome })}
          classeBotao={botaoIcone}
          itens={menu}
        >
          <IconeMaisAcoes />
        </Menu>
      </div>
    </li>
  )
}
