import { useCallback, useEffect, useRef, useState } from 'react'
import {
  NOMES_LOADER,
  NOMES_TIPOS,
  type AtualizacoesDeInstalacoes,
  type ErroTela,
  type Instalacao,
  type ItemServidor,
  type Resultado
} from '../../../shared/tipos'
import {
  estadoNoCartao,
  itensDeAtencao,
  MAXIMO_DE_ATENCAO,
  passosDoComeco,
  ultimaInstalacao,
  type ItemDeAtencao,
  type PassoDoComeco
} from '../../../shared/inicioRegras'
import { quandoFoi } from '../../../shared/instanciasRegras'
import { data, t } from '../../../shared/i18n'
import { Botao, Cartao, Selo } from '../componentes/ui'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeDoServidor } from '../componentes/IconeDoServidor'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { IconeAtencao, IconeCopiar } from '../icones'
import { useEstadoServidor } from '../servidor/comandos'
import { useEnderecoAtivo } from '../conexao/useEnderecoAtivo'
import { useJogar } from '../playsquare/useJogar'
import { precisaInstalar, rotuloInstalar } from '../playsquare/Instalar'
import { Capa } from '../componentes/CapaInstalacao'
import { CabecalhoPagina } from './CabecalhoPagina'
import { irPara, irParaRota } from './navegar'

// Passo 61: o Início diz o que fazer agora: continuar jogando, o seu servidor, o que precisa de
// atenção e, na primeira vez, por onde começar. Só dados que as outras telas já calculam.

// Uma fonte de dados: carregando (undefined), pronta ou com erro. Erro não é o mesmo que vazio.
function useFonte<T>(
  pedir: () => Promise<Resultado<T>>,
  ligada = true
): { dado: T | undefined; erro: ErroTela | null; recarregar: () => void } {
  const [dado, setDado] = useState<T | undefined>(undefined)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const ultimo = useRef(0)
  const recarregar = useCallback((): void => {
    if (!ligada) return
    const este = ++ultimo.current
    void pedir().then((r) => {
      if (este !== ultimo.current) return // resposta de um pedido antigo
      if (r.ok) setDado(() => r.valor)
      setErro(r.ok ? null : r.erro)
    })
  }, [pedir, ligada])
  useEffect(recarregar, [recarregar])
  return { dado, erro, recarregar }
}

const pedirInstalacoes = (): Promise<Resultado<Instalacao[]>> => window.api.listarInstalacoes()
const pedirServidores = (): Promise<Resultado<ItemServidor[]>> => window.api.listarServidores()
const pedirConta = (): ReturnType<typeof window.api.contaEstado> => window.api.contaEstado()

// A versão nova do app e os mods com atualização: o que o app já sabe, sem esperar por isso.
function useNovidades(
  amigo: boolean,
  temInstalacoes: boolean
): {
  versaoDoApp: string | null
  modsDoServidor: { servidorId: string; mods: number } | null
  instalacoes: AtualizacoesDeInstalacoes | null
  conferirDeNovo: () => void
} {
  const [versaoDoApp, setVersao] = useState<string | null>(null)
  const [modsDoServidor, setMods] = useState<{ servidorId: string; mods: number } | null>(null)
  const [instalacoes, setInstalacoes] = useState<AtualizacoesDeInstalacoes | null>(null)
  const [vez, setVez] = useState(0)

  useEffect(() => {
    void window.api.avisoVersaoApp().then((r) => r.ok && setVersao(r.valor?.versao ?? null))
    return window.api.aoMudarVersaoApp((a) => setVersao(a?.versao ?? null))
  }, [])
  useEffect(() => {
    if (amigo) return
    void window.api.lerAtualizacoes().then((r) => r.ok && setMods(r.valor))
    return window.api.aoMudarAtualizacoes(setMods)
  }, [amigo])
  // Confere na internet: espera a tela aparecer.
  useEffect(() => {
    if (!temInstalacoes) return
    let valendo = true
    const depois = setTimeout(() => {
      void window.api.atualizacoesDasInstalacoes().then((r) => {
        if (valendo) setInstalacoes(r.ok ? r.valor : { itens: [], falhou: true })
      })
    }, 800)
    return () => {
      valendo = false
      clearTimeout(depois)
    }
  }, [temInstalacoes, vez])

  return {
    versaoDoApp,
    modsDoServidor,
    instalacoes,
    conferirDeNovo: () => {
      setInstalacoes(null)
      setVez((v) => v + 1)
    }
  }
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
  const instalacoes = useFonte(pedirInstalacoes)
  const servidores = useFonte(pedirServidores, !amigo)
  const conta = useFonte(pedirConta)
  const { estado } = useEstadoServidor()
  const novidades = useNovidades(amigo, !!instalacoes.dado?.some((i) => i.instalada))
  const [agora, setAgora] = useState(() => Date.now())

  const recarregarServidores = servidores.recarregar
  useEffect(() => {
    const reler = (): void => {
      setAgora(Date.now())
      recarregarServidores()
    }
    const parar = [window.api.aoMudarJogadores(reler), window.api.aoMudarBackups(reler)]
    return () => parar.forEach((p) => p())
  }, [recarregarServidores])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- o estado do servidor muda a linha dele
  useEffect(() => recarregarServidores(), [estado])

  const ativo = servidores.dado?.find((s) => s.ativo) ?? null
  const ultima = instalacoes.dado ? ultimaInstalacao(instalacoes.dado) : null
  const passos = passosDoComeco({
    amigo,
    temServidor: servidores.dado ? servidores.dado.length > 0 : null,
    temInstalacao: instalacoes.dado ? instalacoes.dado.length > 0 : null,
    conectado: conta.dado ? conta.dado.estado === 'conectado' : null
  })
  const atencao = itensDeAtencao({
    versaoDoApp: novidades.versaoDoApp,
    servidores: amigo ? [] : (servidores.dado ?? []),
    modsDoServidor: novidades.modsDoServidor,
    instalacoes: novidades.instalacoes?.itens ?? [],
    agora
  })
  // Sem servidor ou sem instalação, começar vem primeiro; faltando só a conta, vai para o fim.
  const comecoNoTopo = passos.includes('servidor') || passos.includes('instalacao')
  const comeco = passos.length > 0 && <Comece passos={passos} aoCriarServidor={aoCriarServidor} />
  const falhas = [
    { erro: instalacoes.erro, texto: t('inicio.falhaInstalacoes'), de: instalacoes },
    { erro: servidores.erro, texto: t('inicio.falhaServidor'), de: servidores },
    { erro: conta.erro, texto: t('inicio.falhaConta'), de: conta }
  ].filter((f) => f.erro)

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="coluna-pagina flex flex-col gap-8 pb-8">
        <CabecalhoPagina titulo={t('inicio.titulo')} detalhe={t('inicio.frase')} />
        {falhas.map((f) => (
          <Falha key={f.texto} texto={f.texto} erro={f.erro!} aoTentar={f.de.recarregar} />
        ))}
        {comecoNoTopo && comeco}
        {instalacoes.dado === undefined && !instalacoes.erro && <Esqueleto linhas={3} />}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] gap-6 empty:hidden">
          {ultima && <Continuar instalacao={ultima} aoMudar={instalacoes.recarregar} />}
          {ativo && <SeuServidor servidor={ativo} aoAbrir={aoAbrirServidor} />}
        </div>
        {(atencao.length > 0 || novidades.instalacoes?.falhou) && (
          <Atencao
            // O aviso de "não deu para conferir" também conta nas 5 linhas.
            itens={
              novidades.instalacoes?.falhou ? atencao.slice(0, MAXIMO_DE_ATENCAO - 1) : atencao
            }
            agora={agora}
            estadoDoAtivo={estado}
            semConferir={!!novidades.instalacoes?.falhou}
            aoConferir={novidades.conferirDeNovo}
          />
        )}
        {!comecoNoTopo && comeco}
      </div>
    </div>
  )
}

function Falha({
  texto,
  erro,
  aoTentar
}: {
  texto: string
  erro: ErroTela
  aoTentar: () => void
}): React.JSX.Element {
  return (
    <div data-testid="inicio-erro" className="flex flex-col items-start gap-3">
      <p className="text-corpo font-bold">{texto}</p>
      <MensagemErro erro={erro} />
      <Botao onClick={aoTentar}>{t('inicio.tentarDeNovo')}</Botao>
    </div>
  )
}

function Bloco({
  titulo,
  testid,
  extra,
  children
}: {
  titulo: string
  testid: string
  extra?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section data-testid={testid} aria-label={titulo} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-cartao font-bold">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  )
}

function Continuar({
  instalacao: i,
  aoMudar
}: {
  instalacao: Instalacao
  aoMudar: () => void
}): React.JSX.Element {
  const fluxo = useJogar(async () => aoMudar())
  const ocupado = fluxo.ocupado === i.id
  const instalar = precisaInstalar(i)
  return (
    <Bloco
      titulo={t('inicio.continuar')}
      testid="inicio-continuar"
      extra={
        <Botao
          variante="fantasma"
          tamanho="pequeno"
          onClick={() => irPara({ area: 'play', pagina: 'Jogar' })}
        >
          {t('inicio.trocar')}
        </Botao>
      }
    >
      <Cartao className="flex flex-1 flex-col gap-5">
        <div className="flex min-w-0 flex-wrap items-center gap-5">
          <div className="h-32 w-32 shrink-0 overflow-hidden rounded-(--raio-item)">
            <Capa i={i} />
          </div>
          <div className="min-w-[12rem] flex-1">
            <h3 title={i.nome} className="line-clamp-2 text-secao font-bold break-words">
              {i.nome}
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Selo>{`${NOMES_LOADER[i.loader]} ${i.versao}`}</Selo>
            </div>
            <p className="mt-2 text-secundario text-texto-suave">
              {i.ultimoUso
                ? t('inicio.jogadaEm', { data: data(i.ultimoUso) })
                : t('inicio.nuncaJogada')}
            </p>
          </div>
        </div>
        {fluxo.erro && <MensagemErro erro={fluxo.erro} />}
        {ocupado && fluxo.progresso && (
          <BarraProgresso
            rotulo={fluxo.progresso.etapa}
            valor={fluxo.progresso.recebido}
            maximo={fluxo.progresso.total}
          />
        )}
        <Botao
          variante="primario"
          tamanho="grande"
          className="mt-auto w-full font-(family-name:--fonte-titulo) uppercase"
          disabled={!!fluxo.ocupado && !ocupado}
          carregando={ocupado}
          onClick={() => void fluxo.jogar(i, undefined, instalar ? 'instalar' : 'jogar')}
        >
          {instalar ? rotuloInstalar(i, ocupado) : t('inicio.jogar')}
        </Botao>
      </Cartao>
      {fluxo.dialogo}
    </Bloco>
  )
}

function SeuServidor({
  servidor: s,
  aoAbrir
}: {
  servidor: ItemServidor
  aoAbrir: () => void
}): React.JSX.Element {
  const { estado } = useEstadoServidor()
  const { endereco, aviso } = useEnderecoAtivo(estado === 'ligado')
  const [copiado, setCopiado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const { titulo, chip } = estadoNoCartao(estado)
  const ligado = estado === 'ligado'
  const ocupado = estado === 'ligando' || estado === 'desligando'

  async function copiar(): Promise<void> {
    if (!endereco) return
    await window.api.copiar(endereco)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <Bloco
      titulo={titulo}
      testid="inicio-servidor"
      extra={
        <Botao variante="fantasma" tamanho="pequeno" onClick={aoAbrir}>
          {t('inicio.abrirServidor')}
        </Botao>
      }
    >
      <Cartao className="flex flex-1 flex-col gap-4" escolhido={ligado}>
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <IconeDoServidor icone={s.icone} nome={s.nome} tam={64} />
          <div className="min-w-[10rem] flex-1">
            <h3 title={s.nome} className="line-clamp-2 text-secao font-bold break-words">
              {s.nome}
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Selo>{`${NOMES_TIPOS[s.tipo]} ${s.versao}`}</Selo>
              <span data-testid="inicio-chip">
                <Selo tom={ligado ? 'destaque' : 'neutro'}>{chip}</Selo>
              </span>
            </div>
          </div>
        </div>
        <p className="text-secundario text-texto-suave">
          {ligado && s.jogadores
            ? t('inicio.jogadoresAgora', { online: s.jogadores.online, max: s.jogadores.max })
            : t('inicio.ninguemAgora')}
        </p>
        <div className="flex flex-col gap-1">
          <span className="text-secundario font-bold">{t('inicio.endereco')}</span>
          <div className="flex flex-wrap items-center gap-3">
            {endereco ? (
              <code className="min-w-0 flex-1 font-mono text-corpo break-all">{endereco}</code>
            ) : (
              <span className="min-w-0 flex-1 text-secundario text-texto-suave">{aviso}</span>
            )}
            <Botao tamanho="pequeno" onClick={() => void copiar()} disabled={!endereco}>
              <IconeCopiar className="h-4 w-4" />
              {copiado ? t('banner.copiado') : t('banner.copiarEndereco')}
            </Botao>
          </div>
        </div>
        {erro && <MensagemErro erro={erro} />}
        <Botao
          variante={ligado ? 'secundario' : 'primario'}
          tamanho="grande"
          className="mt-auto w-full"
          carregando={ocupado}
          onClick={async () => {
            setErro(null)
            const r = await (ligado ? window.api.desligar() : window.api.ligar())
            if (!r.ok) setErro(r.erro)
          }}
        >
          {ligado ? t('inicio.desligar') : t('inicio.ligar')}
        </Botao>
      </Cartao>
    </Bloco>
  )
}

function fraseDoItem(i: ItemDeAtencao, agora: number): string {
  switch (i.tipo) {
    case 'app':
      return t('inicio.versaoNovaDoApp', { versao: i.versao })
    case 'backup':
      return i.ultimo
        ? t('inicio.backupAntigo', {
            nome: i.nome,
            quando: quandoFoi(i.ultimo, agora).toLowerCase()
          })
        : t('inicio.semBackup', { nome: i.nome })
    case 'modsServidor':
      return t('inicio.modsServidor', { nome: i.nome, count: i.mods })
    case 'modsInstalacao':
      return t('inicio.modsServidor', { nome: i.nome, count: i.mods })
  }
}

function ver(i: ItemDeAtencao): void {
  if (i.tipo === 'app') irParaRota({ pagina: 'Configurações', secao: 'Atualizações' })
  else if (i.tipo === 'backup') irParaRota({ pagina: 'Servidores' })
  else if (i.tipo === 'modsServidor') irParaRota({ pagina: 'Servidor', aba: 'Conteúdo' })
  else irPara({ area: 'play', pagina: 'Conteúdo', instalacaoId: i.instalacaoId })
}

function Atencao({
  itens,
  agora,
  estadoDoAtivo,
  semConferir,
  aoConferir
}: {
  itens: ItemDeAtencao[]
  agora: number
  estadoDoAtivo: string
  semConferir: boolean
  aoConferir: () => void
}): React.JSX.Element {
  const [fazendo, setFazendo] = useState(false)
  const [recado, setRecado] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  async function backup(): Promise<void> {
    setFazendo(true)
    setErro(null)
    setRecado(null)
    const r = await window.api.fazerBackup()
    setFazendo(false)
    if (!r.ok) return setErro(r.erro)
    setRecado(r.valor ? t('inicio.backupFeito') : t('inicio.semMundo'))
  }

  const linha = 'flex flex-wrap items-center gap-3 px-4 py-3'
  return (
    <Bloco titulo={t('inicio.atencao')} testid="inicio-atencao">
      <Cartao className="p-0">
        <ul className="divide-y divide-borda">
          {itens.map((i) => (
            <li key={fraseDoItem(i, agora) + i.tipo} data-tipo={i.tipo} className={linha}>
              <IconeAtencao className="h-5 w-5 shrink-0 text-aviso" />
              <span className="min-w-[12rem] flex-1 text-corpo break-words">
                {fraseDoItem(i, agora)}
              </span>
              {i.tipo === 'backup' && i.ativo && estadoDoAtivo === 'desligado' ? (
                <Botao tamanho="pequeno" carregando={fazendo} onClick={() => void backup()}>
                  {fazendo ? t('inicio.fazendoBackup') : t('inicio.fazerBackup')}
                </Botao>
              ) : (
                <Botao tamanho="pequeno" onClick={() => ver(i)}>
                  {t('inicio.ver')}
                </Botao>
              )}
            </li>
          ))}
          {semConferir && (
            <li className={linha}>
              <span className="min-w-[12rem] flex-1 text-corpo">{t('inicio.semConferir')}</span>
              <Botao tamanho="pequeno" onClick={aoConferir}>
                {t('inicio.tentarDeNovo')}
              </Botao>
            </li>
          )}
        </ul>
      </Cartao>
      {recado && (
        <p role="status" className="text-secundario">
          {recado}
        </p>
      )}
      {erro && <MensagemErro erro={erro} />}
    </Bloco>
  )
}

function Comece({
  passos,
  aoCriarServidor
}: {
  passos: PassoDoComeco[]
  aoCriarServidor: () => void
}): React.JSX.Element {
  const PASSOS: Record<
    PassoDoComeco,
    { titulo: string; texto: string; acao: string; ir: () => void }
  > = {
    servidor: {
      titulo: t('inicio.passoServidor'),
      texto: t('inicio.passoServidorTexto'),
      acao: t('inicio.criar'),
      ir: aoCriarServidor
    },
    instalacao: {
      titulo: t('inicio.passoInstalacao'),
      texto: t('inicio.passoInstalacaoTexto'),
      acao: t('inicio.criar'),
      ir: () => irPara({ area: 'play', pagina: 'Instalações' })
    },
    conta: {
      titulo: t('inicio.passoConta'),
      texto: t('inicio.passoContaTexto'),
      acao: t('inicio.entrar'),
      ir: () => irParaRota({ pagina: 'Configurações', secao: 'Conta Microsoft' })
    }
  }
  return (
    <Bloco titulo={t('inicio.comece')} testid="inicio-comece">
      <Cartao className="p-0">
        <ul className="divide-y divide-borda">
          {passos.map((p, n) => (
            <li key={p} data-passo={p} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-[12rem] flex-1">
                <span className="block text-corpo font-bold">{PASSOS[p].titulo}</span>
                <span className="block text-secundario text-texto-suave">{PASSOS[p].texto}</span>
              </span>
              <Botao
                tamanho="pequeno"
                variante={n === 0 ? 'primario' : 'secundario'}
                aria-label={PASSOS[p].titulo}
                onClick={PASSOS[p].ir}
              >
                {PASSOS[p].acao}
              </Botao>
            </li>
          ))}
        </ul>
      </Cartao>
    </Bloco>
  )
}
