import { useEffect, useState } from 'react'
import {
  NOMES_TIPOS,
  type ErroTela,
  type Instalacao,
  type InfoServidor
} from '../../../shared/tipos'
import { data, t } from '../../../shared/i18n'
import { Botao, Cartao, EstadoVazio, Selo } from '../componentes/ui'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeDoServidor } from '../componentes/IconeDoServidor'
import { useIconeAtivo } from '../componentes/useIconeAtivo'
import { BarraProgresso } from '../componentes/movimento'
import { IconeInstalacoes, IconeServidor } from '../icones'
import { useEstadoServidor } from '../servidor/comandos'
import { useJogar } from '../playsquare/useJogar'
import { precisaInstalar, rotuloInstalar } from '../playsquare/Instalar'
import { CabecalhoPagina } from './CabecalhoPagina'
import { irPara } from './navegar'

// Passo 54: Início simples, com o que já existe (ESPEC-UI seção 7). O servidor ativo e a última
// instalação jogada, lado a lado. O desenho completo (outros servidores e instalações) vem no
// Passo 55.

const ESTADO: Record<string, string> = {
  desligado: t('barraLateral.desligado'),
  ligando: t('barraLateral.ligando'),
  ligado: t('barraLateral.online'),
  desligando: t('barraLateral.desligando')
}

// A instalação jogada por último; se nenhuma foi jogada, a mais nova.
function ultima(lista: Instalacao[]): Instalacao | null {
  const jogadas = lista.filter((i) => i.ultimoUso)
  const grupo = jogadas.length ? jogadas : lista
  const chave = (i: Instalacao): string => i.ultimoUso ?? i.criada
  return [...grupo].sort((a, b) => chave(b).localeCompare(chave(a)))[0] ?? null
}

export function TelaInicio({
  amigo,
  aoAbrirServidor,
  aoCriarServidor
}: {
  amigo: boolean
  aoAbrirServidor: () => void
  aoCriarServidor: () => void
}): React.JSX.Element {
  const [info, setInfo] = useState<InfoServidor | null | undefined>(undefined)
  const [lista, setLista] = useState<Instalacao[] | null>(null)
  const carregar = async (): Promise<void> => {
    const r = await window.api.listarInstalacoes()
    setLista(r.ok ? r.valor : [])
  }
  useEffect(() => {
    if (!amigo) window.api.servidorAtual().then((r) => setInfo(r.ok ? r.valor : null))
    window.api.listarInstalacoes().then((r) => setLista(r.ok ? r.valor : []))
  }, [amigo])

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="coluna-pagina flex flex-col gap-8 pb-8">
        <CabecalhoPagina titulo={t('inicio.titulo')} detalhe={t('inicio.frase')} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-6">
          {!amigo && (
            <CartaoServidor info={info} aoAbrir={aoAbrirServidor} aoCriar={aoCriarServidor} />
          )}
          <CartaoInstalacao lista={lista} aoMudar={carregar} />
        </div>
      </div>
    </div>
  )
}

function Rotulo({ cor, children }: { cor: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-texto-suave">
      <span aria-hidden="true" className={`h-2 w-2 rounded-[2px] ${cor}`} />
      {children}
    </p>
  )
}

function CartaoServidor({
  info,
  aoAbrir,
  aoCriar
}: {
  info: InfoServidor | null | undefined
  aoAbrir: () => void
  aoCriar: () => void
}): React.JSX.Element {
  const { estado } = useEstadoServidor()
  const icone = useIconeAtivo(info?.id)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const ligado = estado === 'ligado'
  const ocupado = estado === 'ligando' || estado === 'desligando'

  if (info === null) {
    return (
      <Cartao className="flex flex-col">
        <EstadoVazio
          icone={<IconeServidor />}
          titulo={t('inicio.semServidor')}
          texto={t('inicio.semServidorTexto')}
        >
          <Botao variante="primario" onClick={aoCriar}>
            {t('inicio.criarServidor')}
          </Botao>
        </EstadoVazio>
      </Cartao>
    )
  }
  return (
    <Cartao className="flex flex-col gap-5" escolhido={ligado}>
      <Rotulo cor="bg-destaque">{t('inicio.servidorAtivo')}</Rotulo>
      {info && (
        <div className="flex min-w-0 items-center gap-4">
          <IconeDoServidor icone={icone} nome={info.nome} tam={64} />
          <div className="min-w-0">
            <h2 title={info.nome} className="truncate text-secao font-bold">
              {info.nome}
            </h2>
            <div className="mt-1 flex flex-wrap gap-2">
              <Selo>{`${NOMES_TIPOS[info.tipo]} ${info.versao}`}</Selo>
              <Selo tom={ligado ? 'destaque' : 'neutro'}>{ESTADO[estado] ?? estado}</Selo>
            </div>
          </div>
        </div>
      )}
      {erro && <MensagemErro erro={erro} />}
      <div className="mt-auto flex flex-wrap gap-3">
        <Botao variante="primario" onClick={aoAbrir}>
          {t('inicio.abrirServidor')}
        </Botao>
        <Botao
          carregando={ocupado}
          onClick={async () => {
            setErro(null)
            const r = await (ligado ? window.api.desligar() : window.api.ligar())
            if (!r.ok) setErro(r.erro)
          }}
        >
          {ligado ? t('inicio.desligar') : t('inicio.ligar')}
        </Botao>
      </div>
    </Cartao>
  )
}

function CartaoInstalacao({
  lista,
  aoMudar
}: {
  lista: Instalacao[] | null
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  const fluxo = useJogar(aoMudar)
  const i = lista ? ultima(lista) : null
  if (lista && !i) {
    return (
      <Cartao className="flex flex-col">
        <EstadoVazio
          icone={<IconeInstalacoes />}
          titulo={t('inicio.semInstalacao')}
          texto={t('inicio.semInstalacaoTexto')}
        >
          <Botao
            variante="primario"
            onClick={() => irPara({ area: 'play', pagina: 'Instalações' })}
          >
            {t('inicio.novaInstalacao')}
          </Botao>
        </EstadoVazio>
      </Cartao>
    )
  }
  const ocupado = !!i && fluxo.ocupado === i.id
  const instalar = !!i && precisaInstalar(i)
  return (
    <Cartao className="flex flex-col gap-5">
      <Rotulo cor="bg-play">{t('inicio.ultimaInstalacao')}</Rotulo>
      {i && (
        <div className="min-w-0">
          <h2 title={i.nome} className="truncate text-secao font-bold">
            {i.nome}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Selo>{i.versao}</Selo>
            <span className="text-sm text-texto-suave">
              {i.ultimoUso
                ? t('inicio.jogadaEm', { data: data(i.ultimoUso) })
                : t('inicio.nuncaJogada')}
            </span>
          </div>
        </div>
      )}
      {fluxo.erro && <MensagemErro erro={fluxo.erro} />}
      {ocupado && fluxo.progresso && (
        <BarraProgresso
          rotulo={fluxo.progresso.etapa}
          valor={fluxo.progresso.recebido}
          maximo={fluxo.progresso.total}
        />
      )}
      <div className="mt-auto flex flex-wrap gap-3">
        <Botao
          variante="primario"
          disabled={!i || (!!fluxo.ocupado && !ocupado)}
          carregando={ocupado}
          className="font-(family-name:--fonte-titulo) uppercase"
          onClick={() => i && void fluxo.jogar(i, undefined, instalar ? 'instalar' : 'jogar')}
        >
          {i && instalar ? rotuloInstalar(i, ocupado) : t('inicio.jogar')}
        </Botao>
        <Botao onClick={() => irPara({ area: 'play', pagina: 'Instalações' })}>
          {t('inicio.trocarInstalacao')}
        </Botao>
      </div>
      {fluxo.dialogo}
    </Cartao>
  )
}
