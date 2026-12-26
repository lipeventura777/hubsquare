import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  CapaTela,
  ErroTela,
  Instalacao,
  ResultadoMojang,
  VisualTela
} from '../../../shared/tipos'
import {
  CARTAO_DA_CONTA,
  cartaoEscolhido,
  nomeDeJogadorValido,
  type ModeloSkin
} from '../../../shared/skinsRegras'
import { ultimaInstalacao } from '../../../shared/inicioRegras'
import { t, tNome, type Chave } from '../../../shared/i18n'
import { Janela } from '../componentes/Janela'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, Campo, Dialogo, EstadoVazio, Segmentado, Selo } from '../componentes/ui'
import { avisarConta, irParaRota } from '../estrutura/navegar'
import { Icone } from '../icones'
import { useJogar } from '../playsquare/useJogar'
import { PreviaSkin } from './PreviaSkin'

// Passo 75: Visual › Skins (DESIGN.md 6.1.7). Biblioteca em grade com o rosto de cada skin, a
// prévia grande ao lado e, com a conta, Aplicar, capas e Voltar para a skin padrão. Escolher,
// Aplicar e JOGAR cabem na tela de 1264 × 721 sem rolar.

type Dialogos = 'copiar' | 'renomear' | 'apagar' | 'padrao' | 'entrar' | null
type Skin = VisualTela['skins'][number]

// "30 segundos", "2 minutos": o tempo que a Mojang pediu para esperar.
function tempoDoLimite(segundos: number): string {
  return segundos < 60
    ? t('visual.segundos', { count: segundos })
    : t('visual.minutos', { count: Math.ceil(segundos / 60) })
}

export function TelaSkins(): React.JSX.Element {
  const [dados, setDados] = useState<VisualTela | null>(null)
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [dialogo, setDialogo] = useState<Dialogos>(null)
  // A Mojang pediu para esperar: { segundos } (null quando ela não disse quanto).
  const [limite, setLimite] = useState<{ segundos: number | null } | null>(null)
  const [aplicada, setAplicada] = useState<{ nome: string; conferida: boolean } | null>(null)
  // null: nada a mostrar; true ou false: voltou, conferido ou não no perfil.
  const [padraoFeito, setPadraoFeito] = useState<boolean | null>(null)
  const [ocupado, setOcupado] = useState<'aplicar' | 'padrao' | 'guardar' | null>(null)
  const [capa, setCapa] = useState<string | null>(null) // imagem da capa ativa, só na memória
  // Estável: um callback novo a cada render faria as Capas pedirem o perfil de novo sem parar.
  const avisarLimite = useCallback((segundos: number | null) => setLimite({ segundos }), [])

  // Número do último pedido feito e do último que chegou e valeu.
  const pedido = useRef(0)
  const valeu = useRef(0)
  const carregar = useCallback(function carregar(escolher?: string, reler = false): Promise<void> {
    const este = ++pedido.current
    return window.api.visualListar(reler).then((r) => {
      // Chegou depois de um pedido mais novo: não toma o lugar dele. A releitura do perfil
      // atrasada pode ter trazido uma troca feita no launcher: lê de novo o guardado.
      if (este !== pedido.current) {
        if (reler && valeu.current === pedido.current) return carregar()
        return
      }
      valeu.current = este
      if (!r.ok) return setErro(r.erro)
      setDados(r.valor)
      setEscolhida((atual) =>
        cartaoEscolhido({
          preferido: escolher ?? atual,
          ids: r.valor.skins.map((s) => s.id),
          temDaConta: !!r.valor.daConta,
          emUso: r.valor.emUso
        })
      )
    })
  }, [])

  useEffect(() => {
    void carregar(undefined, true)
  }, [carregar])

  const skin = dados?.skins.find((s) => s.id === escolhida) ?? null
  const conta = dados?.conta ?? null
  const daConta = dados?.daConta ?? null
  const naDaConta = !!daConta && escolhida === CARTAO_DA_CONTA
  // Botão desligado no cartão da conta: o motivo vai no nome dele.
  const motivo = (botao: Chave, porque: Chave): { 'aria-label'?: string; title?: string } => {
    if (!naDaConta) return {}
    // Sem skin própria não há o que guardar: esse é o motivo de tudo, menos do Aplicar.
    const qual =
      daConta.padrao && porque === 'visual.motivoGuardePrimeiro' ? 'visual.motivoSemSkin' : porque
    const nome = t('visual.botaoComMotivo', { botao: t(botao), motivo: t(qual) })
    return { 'aria-label': nome, title: nome }
  }

  // Resultado de uma chamada à Mojang: limite vira aviso (sem tentar de novo sozinho).
  function tratar<T>(
    r: { ok: true; valor: ResultadoMojang<T> } | { ok: false; erro: ErroTela }
  ): T | undefined {
    if (!r.ok) {
      setErro(r.erro)
      return undefined
    }
    if (!r.valor.ok) {
      setLimite({ segundos: r.valor.limite })
      return undefined
    }
    return r.valor.valor
  }

  function limpar(): void {
    setErro(null)
    setLimite(null)
    setAplicada(null)
    setPadraoFeito(null)
  }

  async function aplicar(): Promise<void> {
    if (!skin) return
    if (!conta) return setDialogo('entrar')
    limpar()
    setOcupado('aplicar')
    const r = await window.api.visualAplicar(skin.id)
    setOcupado(null)
    if (r.ok && r.valor.ok) {
      setAplicada({ nome: skin.nome, conferida: r.valor.valor.conferida })
      avisarConta()
      await carregar()
    } else tratar(r)
  }

  async function voltarPadrao(): Promise<void> {
    setDialogo(null)
    limpar()
    setOcupado('padrao')
    const r = await window.api.visualPadrao()
    setOcupado(null)
    if (r.ok && r.valor.ok) {
      setPadraoFeito(r.valor.valor.conferida)
      avisarConta()
      await carregar()
    } else tratar(r)
  }

  async function adicionar(): Promise<void> {
    limpar()
    const r = await window.api.visualAdicionarArquivo()
    if (!r.ok) return setErro(r.erro)
    if (r.valor) await carregar(r.valor)
  }

  async function guardar(): Promise<void> {
    limpar()
    setOcupado('guardar')
    const r = await window.api.visualGuardarDaConta()
    setOcupado(null)
    if (!r.ok) return setErro(r.erro)
    await carregar(r.valor)
  }

  async function mudarModelo(modelo: ModeloSkin): Promise<void> {
    if (!skin) return
    const r = await window.api.visualModelo(skin.id, modelo)
    if (!r.ok) return setErro(r.erro)
    await carregar()
  }

  const emUso = dados?.skins.find((s) => s.id === dados.emUso)
  const n = dados?.skins.length ?? 0
  const status = !dados
    ? ''
    : !conta
      ? t('visual.statusSemConta', { count: n })
      : emUso
        ? t('visual.statusComConta', { count: n, nome: emUso.nome })
        : // O cartão da conta conta como a pessoa vê: sem "0 skins" quando só ele está na grade.
          daConta
          ? n === 0
            ? t('visual.statusSoDaConta', { conta: conta.nome })
            : t('visual.statusComDaConta', { count: n, conta: conta.nome })
          : t('visual.statusContaSemSkin', { count: n, conta: conta.nome })

  return (
    <Janela
      icone={<Icone nome="visual" />}
      titulo={tNome('Visual')}
      trilha={tNome('Skins')}
      canto={conta?.nome}
      rola={false}
      corpo="grid min-h-0 grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] gap-3 p-3"
      ferramentas={
        <>
          <Botao
            variante="primario"
            disabled={!skin || !!ocupado}
            carregando={ocupado === 'aplicar'}
            onClick={() => void aplicar()}
            {...motivo('visual.aplicar', 'visual.motivoJaNaConta')}
          >
            {t('visual.aplicar')}
          </Botao>
          <span aria-hidden="true" className="sepv-95" />
          <Botao onClick={() => void adicionar()}>{t('visual.adicionar')}</Botao>
          <Botao onClick={() => setDialogo('copiar')}>{t('visual.copiarJogador')}</Botao>
          <span aria-hidden="true" className="sepv-95" />
          <Botao
            disabled={!skin}
            onClick={() => setDialogo('renomear')}
            {...motivo('visual.renomear', 'visual.motivoGuardePrimeiro')}
          >
            {t('visual.renomear')}
          </Botao>
          <Botao
            variante="perigo"
            disabled={!skin}
            onClick={() => setDialogo('apagar')}
            {...motivo('visual.apagar', 'visual.motivoGuardePrimeiro')}
          >
            {t('visual.apagar')}
          </Botao>
        </>
      }
      status={
        <span className="flex-1" data-testid="status-visual">
          {status}
        </span>
      }
    >
      <section aria-label={t('visual.biblioteca')} className="poco flex min-h-0 flex-col">
        <div className="cab-95" aria-hidden="true">
          <span>{t('visual.biblioteca')}</span>
        </div>
        {!dados ? (
          <div className="p-3">{!erro && <Esqueleto linhas={3} />}</div>
        ) : n === 0 && !daConta ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <EstadoVazio
              icone={<Icone nome="visual" />}
              titulo={t('visual.vazioTitulo')}
              texto={t('visual.vazioTexto')}
            >
              <div className="flex flex-wrap justify-center gap-2">
                <Botao variante="primario" onClick={() => void adicionar()}>
                  {t('visual.adicionar')}
                </Botao>
                <Botao onClick={() => setDialogo('copiar')}>{t('visual.copiarJogador')}</Botao>
              </div>
            </EstadoVazio>
          </div>
        ) : (
          <ul className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] content-start gap-2 overflow-auto p-2">
            {daConta && conta && (
              <CartaoSkin
                skin={{ nome: conta.nome, imagem: daConta.imagem }}
                daConta={daConta.padrao ? 'visual.skinPadraoDoJogo' : 'visual.skinDaConta'}
                escolhida={naDaConta}
                naConta={false}
                aoEscolher={() => setEscolhida(CARTAO_DA_CONTA)}
              />
            )}
            {dados.skins.map((s) => (
              <CartaoSkin
                key={s.id}
                skin={s}
                escolhida={s.id === escolhida}
                naConta={s.id === dados.emUso}
                aoEscolher={() => setEscolhida(s.id)}
              />
            ))}
          </ul>
        )}
      </section>

      <div className="flex min-h-0 flex-col gap-3">
        {erro && <MensagemErro erro={erro} />}
        {limite && (
          <div data-testid="aviso-limite">
            <Aviso tipo="atencao">
              {limite.segundos === null
                ? t('visual.limiteSemTempo')
                : t('visual.limiteComTempo', { tempo: tempoDoLimite(limite.segundos) })}
            </Aviso>
          </div>
        )}
        {aplicada && <Aplicada nome={aplicada.nome} conferida={aplicada.conferida} />}
        {padraoFeito !== null && (
          <Aviso tipo="sucesso">
            {t(padraoFeito ? 'visual.padraoFeito' : 'visual.padraoSemConferir')}
          </Aviso>
        )}
        {naDaConta && conta ? (
          <>
            {daConta.imagem ? (
              <PreviaSkin
                imagem={daConta.imagem}
                modelo={daConta.modelo}
                nome={conta.nome}
                capa={capa}
              />
            ) : (
              <div className="poco flex min-h-0 flex-1 items-center justify-center p-4">
                <p className="text-meta text-texto-suave" data-testid="skin-padrao">
                  {t('visual.skinPadraoDoJogo')}
                </p>
              </div>
            )}
            <Botao
              className="self-start"
              disabled={!daConta.imagem || !!ocupado}
              carregando={ocupado === 'guardar'}
              onClick={() => void guardar()}
              {...(!daConta.imagem && motivo('visual.guardar', 'visual.motivoSemSkin'))}
            >
              {t('visual.guardar')}
            </Botao>
          </>
        ) : skin ? (
          <>
            <PreviaSkin
              imagem={skin.imagem}
              modelo={skin.modelo}
              nome={skin.nome}
              capa={conta ? capa : null}
            />
            <Segmentado
              rotulo={t('visual.modelo')}
              valor={skin.modelo}
              aoMudar={(m) => void mudarModelo(m)}
              opcoes={[
                { valor: 'normal', nome: t('visual.bracoNormal') },
                { valor: 'fino', nome: t('visual.bracoFino') }
              ]}
            />
          </>
        ) : (
          <div className="poco min-h-0 flex-1" />
        )}
        {conta ? (
          <Capas aoLimite={avisarLimite} aoErro={setErro} aoMudarCapa={setCapa} />
        ) : (
          <p className="text-meta text-texto-suave">{t('visual.capasSemConta')}</p>
        )}
        {conta && (
          <Botao
            variante="fantasma"
            className="self-start"
            disabled={!!ocupado}
            carregando={ocupado === 'padrao'}
            onClick={() => setDialogo('padrao')}
          >
            {t('visual.padrao')}
          </Botao>
        )}
      </div>

      {dialogo === 'copiar' && (
        <DialogoCopiar
          aoFechar={() => setDialogo(null)}
          aoCopiar={async (id) => {
            setDialogo(null)
            limpar()
            await carregar(id)
          }}
        />
      )}
      {dialogo === 'renomear' && skin && (
        <DialogoRenomear
          skin={skin}
          aoFechar={() => setDialogo(null)}
          aoSalvar={async () => {
            setDialogo(null)
            await carregar()
          }}
        />
      )}
      <Dialogo
        aberto={dialogo === 'apagar' && !!skin}
        titulo={t('visual.apagarTitulo', { nome: skin?.nome ?? '' })}
        aoCancelar={() => setDialogo(null)}
        acao={{
          rotulo: t('visual.apagar'),
          variante: 'perigo',
          aoClicar: async () => {
            if (!skin) return
            setDialogo(null)
            const r = await window.api.visualApagar(skin.id)
            if (!r.ok) return setErro(r.erro)
            await carregar()
          }
        }}
      >
        <p>{t('visual.apagarTexto')}</p>
        {skin?.id === dados?.emUso && <p className="mt-2">{t('visual.apagarEmUso')}</p>}
      </Dialogo>
      <Dialogo
        aberto={dialogo === 'padrao'}
        titulo={t('visual.padraoTitulo')}
        aoCancelar={() => setDialogo(null)}
        acao={{ rotulo: t('visual.padrao'), aoClicar: () => void voltarPadrao() }}
      >
        <p>{t('visual.padraoTexto')}</p>
      </Dialogo>
      <Dialogo
        aberto={dialogo === 'entrar'}
        titulo={t('visual.entrarTitulo')}
        aoCancelar={() => setDialogo(null)}
        acao={{
          rotulo: t('visual.entrar'),
          variante: 'primario',
          aoClicar: () => {
            setDialogo(null)
            irParaRota({ pagina: 'Configurações', secao: 'Conta Microsoft' })
          }
        }}
      >
        <p>{t('visual.entrarTexto')}</p>
      </Dialogo>
    </Janela>
  )
}

// Cartão da biblioteca: o rosto (com o chapéu por cima), o nome e "Na conta".
function CartaoSkin({
  skin,
  daConta,
  escolhida,
  naConta,
  aoEscolher
}: {
  skin: { nome: string; imagem: string | null }
  daConta?: Chave // o cartão da skin da conta, com esta linha no lugar do "Na conta"
  escolhida: boolean
  naConta: boolean
  aoEscolher: () => void
}): React.JSX.Element {
  return (
    <li className="list-none">
      <button
        type="button"
        data-skin={daConta ? undefined : skin.nome}
        data-skin-conta={daConta ? '' : undefined}
        aria-pressed={escolhida}
        onClick={aoEscolher}
        title={skin.nome}
        className={`relevo flex w-full flex-col items-center gap-1.5 px-2 pt-2.5 pb-2 text-corpo font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--foco) ${
          escolhida
            ? 'bg-(--sel) text-(--sel-texto)'
            : 'bg-superficie-2 text-texto passar:bg-superficie'
        }`}
      >
        <span
          aria-hidden="true"
          className="h-10 w-10 shadow-[0_0_0_1px_var(--contorno)] [image-rendering:pixelated]"
          style={
            skin.imagem
              ? {
                  backgroundImage: `url(${skin.imagem}), url(${skin.imagem})`,
                  backgroundSize: '320px auto, 320px auto',
                  backgroundPosition: '-200px -40px, -40px -40px',
                  backgroundRepeat: 'no-repeat'
                }
              : undefined
          }
        />
        <span className="w-full truncate text-center">{skin.nome}</span>
        <span className="flex min-h-5 items-center text-center">
          {daConta && (
            <Selo tom="destaque" className="h-auto! min-h-[1.6rem] py-0.5 leading-tight">
              {t(daConta)}
            </Selo>
          )}
          {naConta && <Selo tom="destaque">{t('visual.naConta')}</Selo>}
        </span>
      </button>
    </li>
  )
}

// Depois de Aplicar: o aviso e o JOGAR da última instalação, para ver a skin no jogo.
function Aplicada({ nome, conferida }: { nome: string; conferida: boolean }): React.JSX.Element {
  const [ultima, setUltima] = useState<Instalacao | null>(null)
  const fluxo = useJogar(async () => {})
  useEffect(() => {
    void window.api.listarInstalacoes().then((r) => r.ok && setUltima(ultimaInstalacao(r.valor)))
  }, [])
  return (
    <div data-testid="skin-aplicada">
      <Aviso tipo="sucesso">
        <span className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1">
            {t(conferida ? 'visual.aplicada' : 'visual.aplicadaSemConferir', { nome })}
          </span>
          {ultima && (
            <Botao
              variante="primario"
              carregando={fluxo.ocupado === ultima.id}
              onClick={() => void fluxo.jogar(ultima)}
            >
              {t('inicio.jogar')}
            </Botao>
          )}
        </span>
      </Aviso>
      {fluxo.erro && <MensagemErro erro={fluxo.erro} />}
      {fluxo.dialogo}
    </div>
  )
}

// Capas da conta: escolher uma ou ficar sem. A imagem vem na hora (nunca vai para o disco).
function Capas({
  aoLimite,
  aoErro,
  aoMudarCapa
}: {
  aoLimite: (segundos: number | null) => void
  aoErro: (e: ErroTela) => void
  aoMudarCapa: (imagem: string | null) => void // a capa ativa vai para a prévia 3D
}): React.JSX.Element {
  const [capas, setCapas] = useState<CapaTela[] | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)

  const receber = useCallback(
    (r: { ok: true; valor: ResultadoMojang<CapaTela[]> } | { ok: false; erro: ErroTela }): void => {
      if (!r.ok) return aoErro(r.erro)
      if (!r.valor.ok) return aoLimite(r.valor.limite)
      setCapas(r.valor.valor)
      aoMudarCapa(r.valor.valor.find((c) => c.ativa)?.imagem ?? null)
    },
    [aoErro, aoLimite, aoMudarCapa]
  )

  useEffect(() => {
    void window.api.visualCapas().then(receber)
  }, [receber])

  async function escolher(id: string | null): Promise<void> {
    setOcupada(id ?? 'nenhuma')
    const r = await window.api.visualCapa(id)
    setOcupada(null)
    // A Mojang aceitou mas não deu para reler: marca a escolhida sem pedir de novo.
    if (r.ok && r.valor.ok && r.valor.valor === null) {
      setCapas((cs) => cs && cs.map((c) => ({ ...c, ativa: c.id === id })))
      aoMudarCapa(capas?.find((c) => c.id === id)?.imagem ?? null)
    } else receber(r as Parameters<typeof receber>[0])
  }

  const nenhumaAtiva = !!capas && !capas.some((c) => c.ativa)
  return (
    <section aria-labelledby="titulo-capas" data-testid="capas">
      <h2 id="titulo-capas" className="mb-1.5 text-meta font-bold text-texto-suave">
        {t('visual.capa')}
      </h2>
      {capas === null ? (
        <p className="text-meta text-texto-suave">{t('visual.lendoCapas')}</p>
      ) : capas.length === 0 ? (
        <p className="text-meta text-texto-suave">{t('visual.semCapa')}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {capas.map((c) => (
            <Botao
              key={c.id}
              tamanho="pequeno"
              aria-pressed={c.ativa}
              disabled={!!ocupada}
              carregando={ocupada === c.id}
              onClick={() => void escolher(c.id)}
            >
              {c.imagem && (
                <span
                  aria-hidden="true"
                  className="mr-1.5 inline-block h-4 w-2.5 [image-rendering:pixelated]"
                  style={{
                    backgroundImage: `url(${c.imagem})`,
                    backgroundSize: '160px auto',
                    backgroundPosition: '-2.5px -2.5px',
                    backgroundRepeat: 'no-repeat'
                  }}
                />
              )}
              {c.nome}
            </Botao>
          ))}
          <Botao
            tamanho="pequeno"
            aria-pressed={nenhumaAtiva}
            disabled={!!ocupada}
            carregando={ocupada === 'nenhuma'}
            onClick={() => void escolher(null)}
          >
            {t('visual.esconderCapa')}
          </Botao>
        </div>
      )}
    </section>
  )
}

function DialogoCopiar({
  aoFechar,
  aoCopiar
}: {
  aoFechar: () => void
  aoCopiar: (id: string) => Promise<void>
}): React.JSX.Element {
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const invalido = nome.trim() !== '' && !nomeDeJogadorValido(nome.trim())
  async function copiar(): Promise<void> {
    setErro(null)
    setOcupado(true)
    const r = await window.api.visualCopiarJogador(nome.trim())
    setOcupado(false)
    if (!r.ok) return setErro(r.erro)
    await aoCopiar(r.valor)
  }
  return (
    <Dialogo
      aberto
      titulo={t('visual.copiarTitulo')}
      aoCancelar={aoFechar}
      acao={{
        rotulo: t('visual.copiar'),
        variante: 'primario',
        ocupado,
        desabilitado: !nomeDeJogadorValido(nome.trim()),
        aoClicar: () => void copiar()
      }}
    >
      <p className="text-meta">{t('visual.copiarTexto')}</p>
      <label className="mt-3 flex flex-col gap-1 text-meta font-semibold">
        {t('visual.nomeDoJogador')}
        <Campo
          value={nome}
          maxLength={16}
          autoFocus
          spellCheck={false}
          aria-invalid={invalido}
          aria-errormessage={invalido ? 'erro-nome-jogador' : undefined}
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && nomeDeJogadorValido(nome.trim()) && !ocupado) void copiar()
          }}
        />
      </label>
      {invalido && (
        <p id="erro-nome-jogador" className="mt-1 text-meta text-perigo">
          {t('visual.nomeJogadorInvalido')}
        </p>
      )}
      {erro && <MensagemErro erro={erro} />}
    </Dialogo>
  )
}

function DialogoRenomear({
  skin,
  aoFechar,
  aoSalvar
}: {
  skin: Skin
  aoFechar: () => void
  aoSalvar: () => Promise<void>
}): React.JSX.Element {
  const [nome, setNome] = useState(skin.nome)
  const [erro, setErro] = useState<ErroTela | null>(null)
  async function salvar(): Promise<void> {
    const r = await window.api.visualRenomear(skin.id, nome)
    if (!r.ok) return setErro(r.erro)
    await aoSalvar()
  }
  return (
    <Dialogo
      aberto
      titulo={t('visual.renomearTitulo')}
      aoCancelar={aoFechar}
      acao={{
        rotulo: t('visual.salvar'),
        variante: 'primario',
        desabilitado: !nome.trim(),
        aoClicar: () => void salvar()
      }}
    >
      <label className="flex flex-col gap-1 text-meta font-semibold">
        {t('visual.nomeDaSkin')}
        <Campo value={nome} maxLength={32} autoFocus onChange={(e) => setNome(e.target.value)} />
      </label>
      {erro && <MensagemErro erro={erro} />}
    </Dialogo>
  )
}
