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
import { Botao } from '../componentes/ui'
import { MensagemErro } from '../componentes/MensagemErro'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { Icone, IconeAtencao, IconeCopiar, IconeInstalacoes, IconeServidor } from '../icones'
import { useEstadoServidor } from '../servidor/comandos'
import { useEnderecoAtivo } from '../conexao/useEnderecoAtivo'
import { useJogar } from '../playsquare/useJogar'
import { precisaInstalar, rotuloInstalar } from '../playsquare/Instalar'
import { Capa } from '../componentes/CapaInstalacao'
import { Janela } from '../componentes/Janela'
import { irPara, irParaRota } from './navegar'

// Passo 61: o Início diz o que fazer agora: continuar jogando, o seu servidor, o que precisa de
// atenção e, na primeira vez, por onde começar. Só dados que as outras telas já calculam.
// Passo 74 (Bancada 95): numa janela; à esquerda o Continuar jogando com a cena e o JOGAR, à
// direita os servidores em lista, o que precisa de atenção e o Começar algo novo.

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
  const comeco = passos.length > 0 && <Comece passos={passos} aoCriarServidor={aoCriarServidor} />
  const falhas = [
    { erro: instalacoes.erro, texto: t('inicio.falhaInstalacoes'), de: instalacoes },
    { erro: servidores.erro, texto: t('inicio.falhaServidor'), de: servidores },
    { erro: conta.erro, texto: t('inicio.falhaConta'), de: conta }
  ].filter((f) => f.erro)
  const ligados = servidores.dado?.filter((s) => s.ativo && estado === 'ligado').length ?? 0

  return (
    <Janela
      icone={<Icone nome="inicio" />}
      titulo={t('inicio.titulo')}
      canto={t('inicio.frase')}
      corpo="flex flex-col gap-3 px-3 py-3.5"
      status={
        <>
          <span className="flex-1">
            {amigo
              ? t('inicio.statusInstalacoes', { count: instalacoes.dado?.length ?? 0 })
              : t(ligados ? 'inicio.status' : 'inicio.statusNenhum', {
                  count: ligados,
                  instalacoes: t('inicio.statusInstalacoes', {
                    count: instalacoes.dado?.length ?? 0
                  })
                })}
          </span>
          <span>
            {novidades.versaoDoApp
              ? t('inicio.versaoNovaDoApp', { versao: novidades.versaoDoApp })
              : t('inicio.appEmDia')}
          </span>
        </>
      }
    >
      {falhas.map((f) => (
        <Falha key={f.texto} texto={f.texto} erro={f.erro!} aoTentar={f.de.recarregar} />
      ))}
      {instalacoes.dado === undefined && !instalacoes.erro && <Esqueleto linhas={3} />}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-3">
        <div className="flex min-h-0 flex-col gap-2.5">
          {ultima ? <Continuar instalacao={ultima} aoMudar={instalacoes.recarregar} /> : comeco}
        </div>
        <div className="flex min-h-0 flex-col gap-2.5">
          {!amigo && servidores.dado && servidores.dado.length > 0 && (
            <SeusServidores lista={servidores.dado} ativo={ativo} aoAbrir={aoAbrirServidor} />
          )}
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
          {ultima && comeco}
        </div>
      </div>
    </Janela>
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
  cheio,
  children
}: {
  titulo: string
  testid: string
  extra?: React.ReactNode
  cheio?: boolean // ocupa a altura que sobra na coluna
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section
      data-testid={testid}
      aria-label={titulo}
      className={`flex min-w-0 flex-col gap-2.5 ${cheio ? 'min-h-0 flex-1' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-secundario font-bold text-texto-suave">{titulo}</h2>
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
    <Bloco titulo={t('inicio.continuar')} testid="inicio-continuar" cheio>
      {/* A cena da instalação com o nome e o JOGAR embaixo, sobre um degradê escuro. */}
      <div className="relative flex min-h-[14rem] flex-1 items-end overflow-hidden shadow-[inset_0_0_0_1px_var(--contorno)]">
        <div aria-hidden="true" className="absolute inset-0">
          <Capa i={i} />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,color-mix(in_srgb,var(--text-on-light)_75%,transparent))]"
        />
        <div className="relative flex w-full flex-col gap-3 p-4 text-on-dark">
          {fluxo.erro && <MensagemErro erro={fluxo.erro} />}
          {ocupado && fluxo.progresso && (
            <BarraProgresso
              rotulo={fluxo.progresso.etapa}
              valor={fluxo.progresso.recebido}
              maximo={fluxo.progresso.total}
            />
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[12rem] flex-1">
              <p className="text-meta opacity-90">
                {i.ultimoUso
                  ? t('inicio.jogadaEm', { data: data(i.ultimoUso) })
                  : t('inicio.nuncaJogada')}
                {`. ${NOMES_LOADER[i.loader]} ${i.versao}`}
              </p>
              <h3
                title={i.nome}
                className="line-clamp-2 font-(family-name:--fonte-titulo) text-[2.6667rem] leading-none font-normal break-words"
              >
                {i.nome}
              </h3>
            </div>
            <Botao onClick={() => irPara({ area: 'play', pagina: 'Instalações' })}>
              {t('inicio.trocar')}
            </Botao>
            <Botao
              variante="primario"
              tamanho="grande"
              disabled={!!fluxo.ocupado && !ocupado}
              carregando={ocupado}
              onClick={() => void fluxo.jogar(i, undefined, instalar ? 'instalar' : 'jogar')}
            >
              {instalar ? rotuloInstalar(i, ocupado) : t('inicio.jogar')}
            </Botao>
          </div>
        </div>
      </div>
      {fluxo.dialogo}
    </Bloco>
  )
}

// Os servidores em lista (Bancada 95): luz de estado, nome e o que é, jogadores e a ação. O ativo
// liga e desliga daqui e, ligado, mostra o endereço para os amigos com o Copiar.
function SeusServidores({
  lista,
  ativo,
  aoAbrir
}: {
  lista: ItemServidor[]
  ativo: ItemServidor | null
  aoAbrir: () => void
}): React.JSX.Element {
  const { estado } = useEstadoServidor()
  const { endereco, aviso } = useEnderecoAtivo(estado === 'ligado')
  const [copiado, setCopiado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const { titulo, chip } = estadoNoCartao(estado)
  const ligado = estado === 'ligado'
  const ocupado = estado === 'ligando' || estado === 'desligando'
  const colunas = 'grid-cols-[1.4667rem_minmax(0,1fr)_6.1333rem_auto]'

  async function copiar(): Promise<void> {
    if (!endereco) return
    await window.api.copiar(endereco)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <Bloco
      titulo={t('inicio.seusServidores')}
      testid={ativo ? 'inicio-servidor' : 'inicio-servidores'}
    >
      <div className="poco">
        <div aria-hidden="true" className={`cab-95 ${colunas}`}>
          <span />
          <span>{t('inicio.colunaServidor')}</span>
          <span>{t('inicio.colunaJogadores')}</span>
          <span />
        </div>
        {lista.map((s) => {
          const este = s.id === ativo?.id
          const aceso = este && ligado
          return (
            <div key={s.id} className={`linha-95 py-1.5 ${colunas}`}>
              <span>
                <span
                  className={`block h-2.5 w-2.5 shadow-[inset_1px_1px_0_rgb(255_255_255/0.35),0_0_0_1px_var(--contorno)] ${aceso ? 'bg-sucesso' : 'bg-borda-campo'}`}
                />
              </span>
              <span className="min-w-0">
                <b className="block truncate" title={s.nome}>
                  {s.nome}
                </b>
                <span className="block truncate text-meta text-texto-suave">
                  {`${NOMES_TIPOS[s.tipo]} ${s.versao}, `}
                  {este ? (
                    <span data-testid="inicio-chip">{chip}</span>
                  ) : (
                    t('barraLateral.desligado')
                  )}
                </span>
              </span>
              <span className="text-secundario">
                {aceso && s.jogadores
                  ? t('inicio.jogadoresDe', { online: s.jogadores.online, max: s.jogadores.max })
                  : '-'}
              </span>
              <span className="flex justify-end gap-1.5">
                {este ? (
                  <Botao
                    tamanho="pequeno"
                    carregando={ocupado}
                    onClick={async () => {
                      setErro(null)
                      const r = await (ligado ? window.api.desligar() : window.api.ligar())
                      if (!r.ok) setErro(r.erro)
                    }}
                  >
                    {ligado ? t('inicio.desligar') : t('inicio.ligar')}
                  </Botao>
                ) : null}
                <Botao
                  tamanho="pequeno"
                  onClick={este ? aoAbrir : () => irParaRota({ pagina: 'Servidores' })}
                >
                  {t('inicio.abrir')}
                </Botao>
              </span>
            </div>
          )
        })}
      </div>
      {ativo && (
        <div className="flex flex-col gap-1">
          {/* O estado do servidor em palavras, para o leitor de tela (a luz só mostra a cor). */}
          <h3 className="sr-only">{titulo}</h3>
          <p className="text-secundario text-texto-suave">
            {ligado && ativo.jogadores
              ? t('inicio.jogadoresAgora', {
                  online: ativo.jogadores.online,
                  max: ativo.jogadores.max
                })
              : t('inicio.ninguemAgora')}
          </p>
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
      )}
      {erro && <MensagemErro erro={erro} />}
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
      <div className="poco">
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
      </div>
      {recado && (
        <p role="status" className="text-secundario">
          {recado}
        </p>
      )}
      {erro && <MensagemErro erro={erro} />}
    </Bloco>
  )
}

const ICONE_DO_PASSO: Record<PassoDoComeco, React.ReactNode> = {
  servidor: <IconeServidor />,
  instalacao: <IconeInstalacoes />,
  conta: (
    <span className="block h-[1.2rem] w-[1.2rem] bg-superficie-2 shadow-[inset_1px_1px_0_var(--luz),inset_-1px_-1px_0_var(--sombra)]" />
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
      <ul className="poco divide-y divide-borda">
        {passos.map((p) => (
          <li key={p} data-passo={p}>
            <button
              type="button"
              aria-label={PASSOS[p].titulo}
              onClick={PASSOS[p].ir}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left passar:bg-superficie-2"
            >
              <span aria-hidden="true" className="shrink-0 [&>svg]:h-[1.2rem] [&>svg]:w-[1.2rem]">
                {ICONE_DO_PASSO[p]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-corpo font-bold">{PASSOS[p].titulo}</span>
                <span className="block text-meta text-texto-suave">{PASSOS[p].texto}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Bloco>
  )
}
