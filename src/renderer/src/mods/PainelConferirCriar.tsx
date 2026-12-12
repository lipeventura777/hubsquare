import { useEffect, useRef, useState } from 'react'
import {
  loaderParaVersao,
  versaoParaLoader,
  type LoaderDaCriacao,
  type OpcoesDaCriacao
} from '../../../shared/criarDeModRegras'
import { NOMES_TIPOS, type ErroTela, type Progresso, type TipoId } from '../../../shared/tipos'
import { t } from '../../../shared/i18n'
import { ehForgeAntigo } from '../../../shared/forgeAntigoRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { BarraProgresso } from '../componentes/movimento'
import { Aviso, Botao, Campo, Selecao, Slider } from '../componentes/ui'

export interface ProjetoParaCriar {
  id: string
  titulo: string
  tipo: 'mod' | 'modpack'
}

// Passo 71b: "Conferir e criar". Mostra nome, versão do Minecraft, loader e memória já preenchidos,
// e só cria quando a pessoa clica em "Criar instalação". Versão e loader são só as combinações que
// o projeto publicou; a que o app indica vem marcada. Modpack: versão e loader só de leitura.
export function PainelConferirCriar({
  projeto,
  versaoDoFiltro,
  aoFechar,
  aoCriada
}: {
  projeto: ProjetoParaCriar
  versaoDoFiltro: string | null
  aoFechar: () => void
  aoCriada: (instalacaoId: string | null) => void
}): React.JSX.Element {
  // Cada resposta leva o id do projeto: a de outro projeto não vale (a lista "carrega" de novo).
  const [dados, setDados] = useState<{
    id: string
    opcoes: OpcoesDaCriacao | null
    erro: ErroTela | null
  } | null>(null)
  const opcoes = dados?.id === projeto.id ? dados.opcoes : null
  const erroOpcoes = dados?.id === projeto.id ? dados.erro : null
  const [nome, setNome] = useState('')
  const [mc, setMc] = useState('')
  const [loader, setLoader] = useState<LoaderDaCriacao>('fabric')
  const [ram, setRam] = useState(4)
  // Trocar de projeto troca versão e loader, mas guarda o que a pessoa mudou.
  const nomeMudou = useRef(false)
  const ramMudou = useRef(false)
  const [criando, setCriando] = useState(false)
  const trava = useRef(false)
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [recemCriadaDe, setRecemCriada] = useState<{
    id: string
    projetoId: string
    falha: { mensagem: string; detalhes: string }
  } | null>(null)
  // A falha de A não vale para B: só vale para o projeto em que nasceu.
  const recemCriada = recemCriadaDe?.projetoId === projeto.id ? recemCriadaDe : null
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => window.api.aoProgredir(setProgresso), [])

  useEffect(() => {
    let vivo = true
    window.api.opcoesDaCriacao(projeto.id, projeto.tipo).then((r) => {
      if (!vivo) return
      setErro(null)
      if (!r.ok) return setDados({ id: projeto.id, opcoes: null, erro: r.erro })
      const o = r.valor
      setDados({ id: projeto.id, opcoes: o, erro: null })
      if (!nomeMudou.current) setNome(o.titulo.slice(0, 48))
      if (!ramMudou.current) setRam(o.ram.inicial)
      else setRam((v) => Math.min(Math.max(v, o.ram.min), o.ram.max))
      // O filtro de versão da busca vale primeiro; sem par nele, vale a que o app indica.
      const doFiltro = versaoDoFiltro ? o.combinacoes.find((c) => c.mc === versaoDoFiltro) : null
      const partida = doFiltro
        ? {
            mc: doFiltro.mc,
            loader: loaderParaVersao(
              o.combinacoes,
              doFiltro.mc,
              o.sugerida?.loader ?? doFiltro.loader
            )
          }
        : o.sugerida
      if (partida?.loader) {
        setMc(partida.mc)
        setLoader(partida.loader)
      }
    })
    return () => {
      vivo = false
    }
    // O filtro só decide a partida; mudar o filtro com o painel aberto não troca o que ela conferiu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projeto.id, projeto.tipo])

  useEffect(() => {
    titulo.current?.focus()
  }, [projeto.id])

  const ehPack = projeto.tipo === 'modpack'
  const versoes = [...new Set((opcoes?.combinacoes ?? []).map((c) => c.mc))]
  const loaders = (opcoes?.combinacoes ?? []).filter((c) => c.mc === mc).map((c) => c.loader)
  const indicada = opcoes?.sugerida
  const nomeVazio = !nome.trim()
  const pronto = !!opcoes && !nomeVazio && (ehPack || (!!mc && loaders.includes(loader)))

  async function criar(): Promise<void> {
    if (trava.current || !opcoes || !pronto) return
    trava.current = true
    setCriando(true)
    setErro(null)
    try {
      if (ehPack) {
        const antes = await window.api.listarInstalacoes()
        if (!antes.ok) return setErro(antes.erro)
        const r = await window.api.criarInstalacaoDeModpack(projeto.id, {
          nome: nome.trim(),
          ram
        })
        if (!r.ok) return setErro(r.erro)
        const depois = await window.api.listarInstalacoes()
        const ids = new Set(antes.valor.map((i) => i.id))
        const nova = depois.ok ? depois.valor.find((i) => !ids.has(i.id)) : undefined
        return aoCriada(nova?.id ?? null)
      }
      const r = await window.api.criarInstalacaoDeMod({
        id: projeto.id,
        nome: nome.trim(),
        versao: mc,
        loader,
        ram
      })
      if (!r.ok) return setErro(r.erro)
      if (r.valor.falhaDoMod) {
        return setRecemCriada({
          id: r.valor.instalacaoId,
          projetoId: projeto.id,
          falha: r.valor.falhaDoMod
        })
      }
      aoCriada(r.valor.instalacaoId)
    } finally {
      trava.current = false
      setCriando(false)
      setProgresso(null)
    }
  }

  async function tentarOMod(): Promise<void> {
    if (trava.current || !recemCriada) return
    trava.current = true
    setCriando(true)
    setErro(null)
    try {
      const r = await window.api.instalarModNaInstalacao(recemCriada.id, projeto.id)
      if (!r.ok) return setErro(r.erro)
      if (r.valor) return setRecemCriada({ ...recemCriada, falha: r.valor })
      aoCriada(recemCriada.id)
    } finally {
      trava.current = false
      setCriando(false)
      setProgresso(null)
    }
  }

  return (
    <aside
      aria-label={t('criarDeMod.painelTitulo')}
      data-testid="painel-conferir-criar"
      className="anim-item fixed inset-y-0 right-0 z-40 flex w-[min(26rem,100vw)] flex-col gap-4 overflow-auto border-l border-borda bg-flutuante p-5 shadow-[0_0_40px_-8px_rgb(0_0_0/0.5)] min-[60rem]:sticky min-[60rem]:top-0 min-[60rem]:z-auto min-[60rem]:max-h-[calc(100vh-10rem)] min-[60rem]:w-[24rem] min-[60rem]:shrink-0 min-[60rem]:rounded-(--raio-item) min-[60rem]:border min-[60rem]:bg-superficie min-[60rem]:shadow-none"
    >
      <div className="flex flex-col gap-1">
        <h2
          ref={titulo}
          tabIndex={-1}
          className="text-cartao font-bold outline-none focus-visible:outline-2 focus-visible:outline-destaque"
        >
          {t('criarDeMod.painelTitulo')}
        </h2>
        <p className="truncate text-secundario text-texto-suave" title={projeto.titulo}>
          {t('criarDeMod.doProjeto', { nome: projeto.titulo })}
        </p>
      </div>

      {erroOpcoes ? (
        <div className="flex flex-col gap-3">
          <MensagemErro erro={erroOpcoes} />
          <Botao className="self-start" onClick={aoFechar}>
            {t('criarDeMod.fecharPainel')}
          </Botao>
        </div>
      ) : !opcoes ? (
        <p className="text-meta text-texto-suave">{t('criarDeMod.carregandoOpcoes')}</p>
      ) : recemCriada ? (
        <div className="flex flex-col gap-3">
          <Aviso tipo="atencao">
            {t('criarDeMod.instalacaoNasceuModFalhou', {
              nome: nome.trim(),
              motivo: recemCriada.falha.mensagem
            })}
          </Aviso>
          {erro && <MensagemErro erro={erro} />}
          {criando && progresso && (
            <BarraProgresso
              rotulo={progresso.etapa}
              valor={progresso.recebido}
              maximo={progresso.total}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" disabled={criando} onClick={() => void tentarOMod()}>
              {t('criarDeMod.tentarOModDeNovo')}
            </Botao>
            <Botao disabled={criando} onClick={() => aoCriada(recemCriada.id)}>
              {t('criarDeMod.abrirAInstalacao')}
            </Botao>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void criar()
          }}
        >
          <label className="flex flex-col gap-1 text-meta">
            {t('criarDeMod.nome')}
            <Campo
              value={nome}
              maxLength={48}
              disabled={criando}
              aria-invalid={nomeVazio}
              aria-describedby={nomeVazio ? 'erro-nome-criar' : undefined}
              onChange={(e) => {
                nomeMudou.current = true
                setNome(e.target.value)
              }}
            />
            {nomeVazio && (
              <span id="erro-nome-criar" role="alert" className="text-xs text-perigo">
                {t('criarDeMod.deUmNome')}
              </span>
            )}
          </label>

          {ehPack ? (
            <div className="flex flex-col gap-1 text-meta">
              <span>{t('criarDeMod.versaoELoader')}</span>
              <p className="text-texto-suave">
                {opcoes.pack
                  ? `${opcoes.pack.mc} · ${opcoes.pack.loader}`
                  : t('criarDeMod.oPackEscolhe')}
              </p>
              <p className="text-xs text-texto-suave">{t('criarDeMod.doPack')}</p>
            </div>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-meta">
                {t('explorar.versaoDoMinecraft')}
                <Selecao
                  aria-label={t('explorar.versaoDoMinecraft')}
                  value={mc}
                  disabled={criando}
                  onChange={(e) => {
                    const novo = e.target.value
                    setMc(novo)
                    const l = loaderParaVersao(opcoes.combinacoes, novo, loader)
                    if (l) setLoader(l)
                  }}
                >
                  {versoes.map((v) => (
                    <option key={v} value={v}>
                      {v}
                      {indicada?.mc === v ? ` · ${t('criarDeMod.indicada')}` : ''}
                    </option>
                  ))}
                </Selecao>
              </label>
              {versaoDoFiltro && !versoes.includes(versaoDoFiltro) && (
                <p className="text-xs text-texto-suave">
                  {t('criarDeMod.filtroSemPar', { versao: versaoDoFiltro })}
                </p>
              )}
              <label className="flex flex-col gap-1 text-meta">
                {t('explorar.loader')}
                <Selecao
                  aria-label={t('explorar.loader')}
                  value={loader}
                  disabled={criando}
                  onChange={(e) => {
                    const novo = e.target.value as LoaderDaCriacao
                    setLoader(novo)
                    const v = versaoParaLoader(opcoes.combinacoes, novo, mc)
                    if (v) setMc(v)
                  }}
                >
                  {[...new Set(opcoes.combinacoes.map((c) => c.loader))].map((l) => (
                    <option key={l} value={l}>
                      {NOMES_TIPOS[l as TipoId]}
                      {indicada?.loader === l && indicada.mc === mc
                        ? ` · ${t('criarDeMod.indicada')}`
                        : ''}
                    </option>
                  ))}
                </Selecao>
              </label>
              {loader === 'forge' && ehForgeAntigo(mc) && (
                <p className="text-xs text-texto-suave">{t('tipos.forge.estaVersaoUsaJava8')}</p>
              )}
            </>
          )}

          <Slider
            rotulo={t('criarDeMod.memoria')}
            valor={ram}
            min={opcoes.ram.min}
            max={opcoes.ram.max}
            aoMudar={(v) => {
              ramMudou.current = true
              setRam(v)
            }}
            formatar={(v) => `${v} GB`}
          />

          {erro && <MensagemErro erro={erro} />}
          {criando && progresso && (
            <BarraProgresso
              rotulo={progresso.etapa}
              valor={progresso.recebido}
              maximo={progresso.total}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" type="submit" disabled={!pronto || criando}>
              <span className={criando ? 'pontos' : ''}>
                {criando ? t('criarDeMod.criando') : t('criarDeMod.criarInstalacao')}
              </span>
            </Botao>
            <Botao type="button" disabled={criando} onClick={aoFechar}>
              {t('criarDeMod.fecharPainel')}
            </Botao>
          </div>
        </form>
      )}
      {recemCriada && (
        <Botao className="self-start" disabled={criando} onClick={aoFechar}>
          {t('criarDeMod.fecharPainel')}
        </Botao>
      )}
    </aside>
  )
}
