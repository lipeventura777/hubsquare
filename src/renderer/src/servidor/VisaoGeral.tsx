import { useEffect, useState } from 'react'
import {
  EXTRAS_TIPOS,
  type EstadoServidor,
  type ErroTela,
  type InfoServidor,
  type ItemServidor
} from '../../../shared/tipos'
import { backupAtrasado, oQueEServidor, quandoFoi } from '../../../shared/instanciasRegras'
import { tamanho } from '../componentes/formato'
import { type Velocidade, velocidadeDoServidor } from '../../../shared/saudeRegras'
import { idiomaAtual, t } from '../../../shared/i18n'
import { MensagemErro } from '../componentes/MensagemErro'
import { CardPainel } from '../componentes/paineis'
import { Botao, EstadoVazio, Menu } from '../componentes/ui'
import { classesBotao } from '../componentes/estilos'
import { AvisoJavaDoServidor } from '../componentes/Javas'
import { BotaoDiagnostico, consertoDoDono } from '../componentes/Diagnostico'
import { irPara } from '../estrutura/navegar'
import { useEnderecoAtivo } from '../conexao/useEnderecoAtivo'
import { IconeConsole, IconeCopiar } from '../icones'
import { BotoesAtalhos } from '../comandos/Atalhos'
import { AvisoOnlineMode, CardModsDesativados } from './AvisosDoServidor'
import { AvisoQueda } from './AvisoQueda'
import { CardAtualizacoes } from './CardAtualizacoes'
import { Console } from './Console'
import { ListaJogadores } from './ListaJogadores'
import { useUso } from './comandos'

// Servidor › Visão geral (Passo 58, ESPEC-UI seção 7 e o mockup): console resumido à esquerda;
// Jogando agora, Saúde e Atalhos à direita. Cabe em 1366 × 768 sem rolar a página: o console e a
// coluna da direita rolam por dentro.
export function VisaoGeral({
  info,
  estado,
  erroAoLigar,
  aoLigar
}: {
  info: InfoServidor
  estado: EstadoServidor
  erroAoLigar: ErroTela | null
  aoLigar: () => void
}): React.JSX.Element {
  const [erroDaTela, setErro] = useState<ErroTela | null>(null)
  // A falha de ligar (a tentativa atual) vem antes de um erro antigo desta tela.
  const erro = erroAoLigar ?? erroDaTela
  const ligado = estado === 'ligado'
  return (
    <div className="coluna-pagina flex min-h-0 flex-1 flex-col gap-4 py-6">
      {erro && <MensagemErro erro={erro} />}
      <AvisoQueda />
      <AvisoOnlineMode key={info.id} info={info} />
      <CardModsDesativados info={info} estado={estado} />
      <CardAtualizacoes info={info} estado={estado} />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(17rem,26rem)] grid-rows-[minmax(0,1fr)] gap-5">
        <CardPainel
          titulo={t('visaoGeral.console')}
          className="flex min-h-[16rem] flex-col"
          classeCorpo="flex min-h-0 flex-1 flex-col"
          acoes={
            <Botao tamanho="pequeno" onClick={() => irPara({ area: 'serv', pagina: 'Console' })}>
              {t('visaoGeral.abrirCompleto')}
            </Botao>
          }
        >
          {estado === 'desligado' ? (
            <EstadoVazio
              icone={<IconeConsole />}
              titulo={t('visaoGeral.servidorDesligado')}
              texto={t('visaoGeral.ligueParaVer')}
            >
              <Botao
                variante="primario"
                onClick={() => {
                  setErro(null)
                  aoLigar()
                }}
              >
                {t('barraLateral.ligarServidor')}
              </Botao>
            </EstadoVazio>
          ) : (
            <Console estado={estado} aoErro={setErro} />
          )}
        </CardPainel>
        <div className="flex min-h-0 flex-col gap-5 overflow-auto">
          <ListaJogadores aoErro={setErro} />
          <Saude ligado={ligado} familiaJava={info.javaDosMods ?? info.java} />
          <CardPainel titulo={t('visaoGeral.atalhos')}>
            <BotoesAtalhos ligado={ligado} />
          </CardPainel>
          <PastaDoServidor id={info.id} />
        </div>
      </div>
    </div>
  )
}

// Passo 75 (B3): o que era o fim da linha em Servidores (conteúdo, último backup e tamanho) mora
// aqui; a linha da lista ficou só com o estado e o tempo, como a referência.
function PastaDoServidor({ id }: { id: string }): React.JSX.Element {
  const [item, setItem] = useState<ItemServidor | null>(null)
  const [agora, setAgora] = useState(0)
  const [bytes, setBytes] = useState<number | null | undefined>(undefined) // undefined: somando
  useEffect(() => {
    void window.api.listarServidores().then((r) => {
      setAgora(Date.now())
      if (r.ok) setItem(r.valor.find((s) => s.id === id) ?? null)
    })
    // A soma espera a página ficar aberta um instante (quem só passa por aqui não paga a soma).
    // shortcut: soma a pasta de todos os servidores para ler um; trocar por um pedido só deste
    // se a lista de alguém ficar grande a ponto de demorar.
    const espera = setTimeout(() => {
      void window.api
        .tamanhosDosServidores()
        .then((r) => setBytes(r.ok ? (r.valor[id] ?? null) : null))
    }, 600)
    return () => clearTimeout(espera)
  }, [id])
  if (!item) return <></>
  const atrasado = backupAtrasado(item.ultimoBackup, agora)
  const linhas = [
    {
      coluna: 'conteudo',
      rotulo: t('visaoGeral.conteudo'),
      valor: oQueEServidor({
        modpack: item.modpack,
        extras: EXTRAS_TIPOS[item.tipo] ?? null,
        quantos: item.extras
      })
    },
    {
      coluna: 'backup',
      rotulo: t('visaoGeral.ultimoBackup'),
      valor: quandoFoi(item.ultimoBackup, agora),
      tom: atrasado ? 'text-aviso' : undefined
    },
    {
      coluna: 'tamanho',
      rotulo: t('visaoGeral.tamanho'),
      valor: bytes === undefined ? '…' : bytes === null ? '-' : tamanho(bytes)
    }
  ]
  return (
    <CardPainel titulo={t('visaoGeral.pastaDoServidor')}>
      <dl data-testid="pasta-do-servidor" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        {linhas.map((l) => (
          <div key={l.coluna} data-coluna={l.coluna} className="contents">
            <dt className="text-secundario text-texto-suave">{l.rotulo}</dt>
            <dd className={`text-corpo tabular-nums ${l.tom ?? ''}`}>{l.valor}</dd>
          </div>
        ))}
      </dl>
    </CardPainel>
  )
}

const NOTA_VELOCIDADE: Record<Velocidade, string> = {
  normal: t('visaoGeral.velocidadeNormal'),
  lento: t('visaoGeral.velocidadeLento'),
  muitoLento: t('visaoGeral.velocidadeMuitoLento'),
  semDado: t('visaoGeral.velocidadeSemDado')
}

const umaCasa = (v: number): string => v.toLocaleString(idiomaAtual(), { maximumFractionDigits: 1 })

// Velocidade (TPS), Processador e Memória, cada um com uma linha que explica o número.
function Saude({
  ligado,
  familiaJava
}: {
  ligado: boolean
  familiaJava: number
}): React.JSX.Element {
  const uso = useUso()
  const [tps, setTps] = useState<number | null>(null)
  useEffect(() => {
    if (!ligado) return
    const ler = (): void => {
      window.api.visaoDesempenho().then((r) => r.ok && setTps(r.valor.tps))
    }
    ler()
    const id = setInterval(ler, 10_000)
    return () => {
      clearInterval(id)
      setTps(null) // a próxima execução começa sem a leitura da anterior
    }
  }, [ligado])

  if (!ligado) {
    return (
      <CardPainel titulo={t('visaoGeral.saude')}>
        <p className="text-secundario text-texto-suave">{t('visaoGeral.aguardandoLigar')}</p>
        <div className="mt-3 empty:hidden">
          <AvisoJavaDoServidor familia={familiaJava} />
        </div>
      </CardPainel>
    )
  }
  const velocidade = velocidadeDoServidor(tps)
  const itens: { rotulo: string; valor: string; nota: string; tom?: string }[] = [
    {
      rotulo: t('visaoGeral.velocidade'),
      valor: tps === null ? '…' : t('visaoGeral.tps', { v: umaCasa(tps) }),
      nota: NOTA_VELOCIDADE[velocidade],
      tom:
        velocidade === 'normal'
          ? 'text-destaque'
          : velocidade === 'semDado'
            ? undefined
            : velocidade === 'lento'
              ? 'text-aviso'
              : 'text-perigo'
    },
    {
      rotulo: t('visaoGeral.processador'),
      valor: uso ? `${Math.round(uso.cpu)}%` : '…',
      nota: t('visaoGeral.doPc')
    },
    {
      rotulo: t('visaoGeral.memoria'),
      valor: uso ? `${umaCasa(uso.ram / 1024 ** 3)} GB` : '…',
      nota: uso ? t('visaoGeral.deGb', { v: umaCasa(uso.ramMax / 1024 ** 3) }) : ''
    }
  ]
  return (
    <CardPainel titulo={t('visaoGeral.saude')} classeCorpo="grid grid-cols-3 gap-4">
      {itens.map((i) => (
        <div key={i.rotulo} className="flex min-w-0 flex-col">
          <span className="text-secundario text-texto-suave">{i.rotulo}</span>
          <span className="text-secao font-bold tabular-nums">{i.valor}</span>
          <span className={`text-meta ${i.tom ?? 'text-texto-suave'}`}>{i.nota}</span>
        </div>
      ))}
      <AvisoJavaDoServidor familia={familiaJava} />
    </CardPainel>
  )
}

// Convidar amigos (no cabeçalho, com o servidor ligado): o endereço com Copiar e o Testar tudo,
// que antes ficavam no cartão "Chame seus amigos" do banner.
export function ConvidarAmigos({ estado }: { estado: EstadoServidor }): React.JSX.Element {
  const { endereco, aviso } = useEnderecoAtivo(estado === 'ligado')
  const [copiado, setCopiado] = useState(false)

  async function copiar(): Promise<void> {
    if (!endereco) return
    await window.api.copiar(endereco)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <Menu
      rotulo={t('visaoGeral.convidarAmigos')}
      classeBotao={classesBotao('primario')}
      painel={
        <div className="flex w-[22rem] max-w-full flex-col gap-3 p-1">
          <p className="text-secundario text-texto-suave">
            {endereco ? t('banner.passeEsteEnderecoParaEles') : aviso}
          </p>
          {endereco && <code className="font-mono text-corpo font-bold break-all">{endereco}</code>}
          <Botao variante="primario" className="self-start" onClick={copiar} disabled={!endereco}>
            <IconeCopiar className="h-4 w-4" />
            {copiado ? t('banner.copiado') : t('banner.copiarEndereco')}
          </Botao>
          <BotaoDiagnostico
            rotulo={t('banner.testarTudo')}
            titulo={t('banner.testarAConexaoDoServidor')}
            tamanho="pequeno"
            rodar={window.api.diagnosticarDono}
            aoConsertar={consertoDoDono}
          />
        </div>
      }
    >
      {t('visaoGeral.convidarAmigos')}
    </Menu>
  )
}
