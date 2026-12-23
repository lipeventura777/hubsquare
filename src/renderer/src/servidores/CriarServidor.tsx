import { useEffect, useRef, useState } from 'react'
import { ehForgeAntigo } from '../../../shared/forgeAntigoRegras'
import { portaValida } from '../../../shared/redeRegras'
import { nomeParaServidor } from '../../../shared/mundosJogoRegras'
import {
  NOMES_TIPOS,
  type AnaliseModpack,
  type Configuracoes,
  type ModDaInstalacao,
  type ErroTela,
  type LimitesRam,
  type Progresso,
  type TipoId
} from '../../../shared/tipos'
import { IconeSeta, IconeSubmenu } from '../icones'
import { t } from '../../../shared/i18n'
import { MensagemErro } from '../componentes/MensagemErro'
import { Logo } from '../componentes/Logo'
import { tamanho as emBytes } from '../componentes/formato'
import { classesBotao } from '../componentes/estilos'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { Botao, CaixaSelecao, Campo, Secao, Selecao } from '../componentes/ui'
import { CamposDoJogo } from '../configuracoes/CamposDoJogo'
import {
  abrirEscolhaDeMod,
  escolhaEmAndamento,
  guardarRascunho,
  lerRascunho,
  lerModRecebido,
  limparModRecebido,
  lerMundoATransformar,
  CHAVE_AVISO_CRIACAO,
  type ModEscolhido
} from '../estrutura/criacao'
import { useReceberServidor } from './PassarServidor'

const DESCRICOES: Record<TipoId, string> = {
  paper: t('criarServidor.descPaper'),
  vanilla: t('criarServidor.descVanilla'),
  fabric: t('criarServidor.descFabric'),
  forge: t('criarServidor.descForge'),
  neoforge: t('criarServidor.descNeoforge')
}

type ErrosDeCampo = Partial<Record<'maxJogadores' | 'porta' | 'meuNome', string>>

// Confere os campos de "Mais opções" antes de criar, com as mesmas regras que o processo principal
// usa ao salvar (porta e jogadores; a RAM e o MOTD já vêm limitados pelos próprios campos). Quem salva continua sendo o processo principal.
function conferirOpcoes(c: Configuracoes): ErrosDeCampo {
  const e: ErrosDeCampo = {}
  if (!portaValida(c.porta)) e.porta = t('criarServidor.erroPorta')
  if (!Number.isInteger(c.maxJogadores) || c.maxJogadores < 1 || c.maxJogadores > 1000) {
    e.maxJogadores = t('criarServidor.erroJogadores')
  }
  return e
}

// Passo 71b: criar um servidor numa página só (DESIGN.md, seção 6.10). Só monta os pedidos; quem
// cria e valida é o processo principal, com as mesmas funções de sempre, na mesma ordem:
// criarServidor, salvarConfiguracoes, whitelist e, se começou por um mod, planejarMod e instalarMods.
// Passo 77: vinda de "Transformar em servidor" (aba Mundos da instalação), tipo e versão são os da
// instalação e o mundo vai junto como cópia. Instalação de modpack: o servidor sai do mesmo modpack
// (criarDeModpack). Sem modpack: a pessoa marca quais mods da instalação vão para o servidor.
export function CriarServidor({
  aoConcluir,
  aoCancelar
}: {
  aoConcluir: () => void
  aoCancelar: () => void
}): React.JSX.Element {
  const [mundo] = useState(lerMundoATransformar)
  const [inicial] = useState(() => (mundo ? null : lerRascunho()))
  const [recebido] = useState(() => (mundo ? null : lerModRecebido()))
  const nomePadrao = t('criarServidor.nomePadrao')
  const modpack = mundo?.modpack ?? null

  const [tipo, setTipo] = useState<TipoId>(
    mundo?.tipo ?? recebido?.tipo ?? inicial?.tipo ?? 'paper'
  )
  const [versoes, setVersoes] = useState<string[] | null>(null)
  const [versao, setVersao] = useState(mundo?.versao ?? recebido?.versao ?? inicial?.versao ?? '')
  const [nome, setNome] = useState(() => {
    if (mundo) return nomeParaServidor(mundo.nome)
    const dela = inicial?.nome ?? nomePadrao
    // Se a pessoa já tinha escrito um nome, fica o nome dela; senão, o do mod.
    return recebido && dela === nomePadrao ? recebido.mod.titulo.slice(0, 32) : dela
  })
  const [meuNome, setMeuNome] = useState(inicial?.meuNome ?? '')
  const [ram, setRam] = useState<LimitesRam | null>(null)
  const [config, setConfig] = useState<Configuracoes | null>(inicial?.config ?? null)
  const [mod, setMod] = useState<ModEscolhido | null>(recebido?.mod ?? inicial?.mod ?? null)
  const [opcoesAbertas, setOpcoesAbertas] = useState(inicial?.opcoesAbertas ?? false)
  const [mexeu, setMexeu] = useState(!!inicial?.mexeu || !!recebido)
  const [eula, setEula] = useState(false) // nunca lembrada: a pessoa marca a cada vez
  const [criando, setCriando] = useState(false)
  const trava = useRef(false)
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [erroVersoes, setErroVersoes] = useState<ErroTela | null>(null)
  const [erroSemVersao, setErroSemVersao] = useState<ErroTela | null>(null)
  const [errosDeCampo, setErrosDeCampo] = useState<ErrosDeCampo>({})
  const [tentativa, setTentativa] = useState(0)
  const versaoPedida = useRef<string | null>(null)
  const receber = useReceberServidor()
  const campoFocar = useRef<string | null>(null)
  // Passo 77 (mundo): a análise do modpack, os mods da instalação e, se o tipo da instalação não
  // tem a versão, os tipos que têm (aí a pessoa escolhe; o app não troca sozinho).
  const [analise, setAnalise] = useState<AnaliseModpack | null>(null)
  const [erroAnalise, setErroAnalise] = useState<ErroTela | null>(null)
  const [tentativaAnalise, setTentativaAnalise] = useState(0)
  const [mods, setMods] = useState<(ModDaInstalacao & { marcado: boolean })[] | null>(null)
  const [tiposComVersao, setTiposComVersao] = useState<TipoId[] | null>(null)
  const tipoTravado = !!mod || (!!mundo && !tiposComVersao)

  useEffect(() => window.api.aoProgredir(setProgresso), [])

  // O mod que voltou do Explorar vale uma vez: pede a versão dele e some do módulo.
  useEffect(() => {
    versaoPedida.current = recebido?.versao ?? null
    limparModRecebido()
  }, [recebido])

  useEffect(() => {
    window.api.limitesRam().then((limites) => {
      setRam(limites)
      setConfig(
        (c) =>
          c ?? {
            modoDeJogo: 'survival',
            dificuldade: 'easy',
            maxJogadores: 10,
            motd: t('criarServidor.motdPadrao'),
            pvp: true,
            ramGb: limites.sugerida,
            porta: 25565
          }
      )
    })
  }, [])

  // As versões do tipo. Uma resposta atrasada de outro tipo (ou de outra tentativa) é ignorada.
  useEffect(() => {
    if (modpack) return // o modpack já diz tipo e versão
    let ativo = true
    window.api.listarVersoes(tipo).then((r) => {
      if (!ativo) return
      if (!r.ok) return setErroVersoes(r.erro)
      setVersoes(r.valor)
      const pedida = mundo?.versao ?? versaoPedida.current
      versaoPedida.current = null
      if (pedida && !r.valor.includes(pedida) && mundo) {
        setErroSemVersao({
          mensagem: t('criarServidor.semVersaoDoMundo', {
            tipo: NOMES_TIPOS[tipo],
            versao: pedida
          }),
          detalhes: pedida
        })
        void tiposQueTem(pedida, tipo).then((tipos) => ativo && setTiposComVersao(tipos))
      } else if (pedida && !r.valor.includes(pedida)) {
        // o mod pede uma versão que esse tipo não oferece: não cai calado em outra
        setVersao('')
        setErroSemVersao({ mensagem: t('p.criarDeMod.semVersao'), detalhes: pedida })
      } else {
        setErroSemVersao(null)
        setVersao(
          (atual) => pedida ?? (atual && r.valor.includes(atual) ? atual : (r.valor[0] ?? ''))
        )
      }
    })
    return () => {
      ativo = false
    }
  }, [tipo, tentativa, modpack, mundo])

  // Instalação de modpack: o mesmo modpack, na versão da instalação.
  useEffect(() => {
    if (!mundo || !modpack) return
    let ativo = true
    window.api.analisarModpackDaInstalacao(mundo.instalacaoId).then((r) => {
      if (!ativo) return
      setProgresso(null)
      if (!r.ok) return setErroAnalise(r.erro)
      setAnalise(r.valor)
      setTipo(r.valor.tipo)
      setVersao(r.valor.versaoJogo)
      setConfig((c) => c && { ...c, ramGb: r.valor.ram.gb })
    })
    return () => {
      ativo = false
    }
  }, [mundo, modpack, tentativaAnalise])

  // Sem modpack: os mods da pasta mods da instalação. Só do jogador começa desmarcado.
  useEffect(() => {
    if (!mundo || modpack) return
    window.api.modsDaInstalacao(mundo.instalacaoId).then((r) => {
      if (r.ok) setMods(r.valor.map((m) => ({ ...m, marcado: m.lado !== 'jogador' })))
      else setErro(r.erro)
    })
  }, [mundo, modpack])

  // O rascunho fica guardado para a ida ao Explorar e a volta; sai junto com a página, a não ser
  // que a página tenha saído justamente para escolher um mod.
  useEffect(() => {
    guardarRascunho({ tipo, versao, nome, meuNome, config, mod, opcoesAbertas, mexeu })
  }, [tipo, versao, nome, meuNome, config, mod, opcoesAbertas, mexeu])
  useEffect(
    () => () => {
      if (!escolhaEmAndamento()) guardarRascunho(null)
    },
    []
  )

  // Depois de abrir "Mais opções" por causa de um erro, o foco vai para o campo.
  useEffect(() => {
    if (opcoesAbertas && campoFocar.current) {
      document.getElementById(campoFocar.current)?.focus()
      campoFocar.current = null
    }
  }, [opcoesAbertas, errosDeCampo])

  function trocarTipo(novo: TipoId): void {
    if (novo === tipo || tipoTravado || criando) return
    setMexeu(true)
    setTipo(novo)
    setVersoes(null)
    setErroVersoes(null)
    setErroSemVersao(null)
  }

  function tentarVersoesDeNovo(): void {
    setVersoes(null)
    setErroVersoes(null)
    setTentativa((n) => n + 1)
  }

  function mudar<K extends keyof Configuracoes>(chave: K, valor: Configuracoes[K]): void {
    setMexeu(true)
    setConfig((c) => c && { ...c, [chave]: valor })
  }

  function escolherMod(): void {
    guardarRascunho({ tipo, versao, nome, meuNome, config, mod, opcoesAbertas, mexeu })
    abrirEscolhaDeMod({ alvo: 'servidor', tipoInicial: 'mod' })
  }

  const podeCriar =
    (modpack ? !!analise : !!versao && !!versoes?.includes(versao) && !!mods !== !mundo) &&
    !!nome.trim() &&
    eula &&
    !criando &&
    !!config
  const dicaEula = !eula ? t('criarServidor.marqueOEula') : undefined

  async function criar(): Promise<void> {
    if (trava.current || !podeCriar || !config) return
    setErro(null)
    const erros = conferirOpcoes(config)
    if (meuNome.length > 16) erros.meuNome = t('criarServidor.erroMeuNome')
    setErrosDeCampo(erros)
    const primeiro = (['porta', 'maxJogadores', 'meuNome'] as const).find((k) => erros[k])
    if (primeiro) {
      campoFocar.current = `campo-${primeiro}`
      setOpcoesAbertas(true)
      return
    }
    trava.current = true
    setCriando(true)
    try {
      const alvo = mundo && { instalacaoId: mundo.instalacaoId, pasta: mundo.pasta }
      const r =
        alvo && analise
          ? await window.api.criarDeModpack({
              token: analise.token,
              nome,
              aceitouEula: eula,
              mundo: alvo
            })
          : await window.api.criarServidor({
              tipo,
              versao,
              nome,
              aceitouEula: eula,
              ...(alvo && {
                mundo: alvo,
                mods: (mods ?? []).filter((m) => m.marcado).map((m) => m.arquivo)
              })
            })
      if (!r.ok) return setErro(r.erro)
      // O servidor já existe; o que falhar daqui para a frente vira aviso na página dele.
      const falhas: ErroTela[] = []
      const salvar = await window.api.salvarConfiguracoes(config)
      if (!salvar.ok) {
        falhas.push({
          mensagem: t('criarServidor.faltouConfiguracao', { motivo: salvar.erro.mensagem }),
          detalhes: salvar.erro.detalhes
        })
      }
      if (meuNome.trim()) {
        const lista = await window.api.adicionarNaLista('whitelist', meuNome.trim())
        if (!lista.ok) {
          falhas.push({
            mensagem: t('criarServidor.faltouWhitelist', {
              nome: meuNome.trim(),
              motivo: lista.erro.mensagem
            }),
            detalhes: lista.erro.detalhes
          })
        }
      }
      if (mod) {
        const plano = await window.api.planejarMod(mod.id, 'modrinth')
        let motivo = ''
        let detalhes = ''
        if (!plano.ok) ({ mensagem: motivo, detalhes } = plano.erro)
        else if (plano.valor.problemas.length > 0) motivo = plano.valor.problemas.join(' ')
        else {
          const feito = await window.api.instalarMods(plano.valor.token)
          if (!feito.ok) ({ mensagem: motivo, detalhes } = feito.erro)
        }
        if (motivo) {
          falhas.push({
            mensagem: t('criarServidor.faltouMod', { nome: mod.titulo, motivo }),
            detalhes
          })
        }
      }
      try {
        if (falhas.length > 0) sessionStorage.setItem(CHAVE_AVISO_CRIACAO, JSON.stringify(falhas))
      } catch {
        // sem armazenamento: o aviso não atravessa o recarregar
      }
      guardarRascunho(null)
      aoConcluir()
    } finally {
      trava.current = false
      setCriando(false)
      setProgresso(null)
    }
  }

  return (
    <>
      <form
        data-testid="criar-servidor"
        className="relative flex min-h-0 flex-1 flex-col"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void criar()
        }}
      >
        <header className="m-2.5 mb-0 flex shrink-0 items-center gap-3 bg-panel px-10 py-5">
          <Logo tamanho={32} />
          <div className="min-w-0 flex-1">
            <h1 className="texto-pixel text-secao">{t('criarServidor.titulo')}</h1>
            <p className="text-meta text-muted">{t('criarServidor.subtitulo')}</p>
          </div>
        </header>

        <div className="vidro-painel m-2.5 min-h-0 flex-1 overflow-auto">
          <fieldset
            disabled={criando}
            className="mx-auto flex w-full max-w-[48rem] min-w-0 flex-col gap-10 p-10"
          >
            {mundo && (
              <Secao titulo={t('criarServidor.mundo')}>
                <p className="text-meta" data-testid="criar-do-mundo">
                  {t('criarServidor.mundoVem', {
                    mundo: mundo.nome,
                    instalacao: mundo.nomeInstalacao
                  })}
                </p>
                {!modpack && (
                  <p className="text-xs text-muted">{t('criarServidor.travadoPeloMundo')}</p>
                )}
              </Secao>
            )}
            {modpack && (
              <Secao titulo={t('criarServidor.modpack')}>
                <p className="text-meta text-muted">
                  {t('criarServidor.modpackVem', { nome: modpack })}
                </p>
                {analise ? (
                  <p className="text-meta font-bold" data-testid="resumo-modpack">
                    {t('criarServidor.modpackResumo', {
                      tipo: NOMES_TIPOS[analise.tipo],
                      versao: analise.versaoJogo,
                      mods: analise.mods,
                      tamanho: emBytes(analise.tamanho)
                    })}
                  </p>
                ) : erroAnalise ? (
                  <MensagemErro
                    erro={erroAnalise}
                    aoTentarDeNovo={() => {
                      setErroAnalise(null)
                      setTentativaAnalise((n) => n + 1)
                    }}
                  />
                ) : (
                  <div className="flex flex-col gap-1 text-meta">
                    <span className="pontos">{t('criarServidor.lendoModpack')}</span>
                    {progresso && (
                      <BarraProgresso
                        rotulo={progresso.etapa}
                        valor={progresso.recebido}
                        maximo={progresso.total}
                      />
                    )}
                  </div>
                )}
              </Secao>
            )}
            {!mundo && (
              <Secao titulo={t('criarServidor.comecarPorMod')}>
                {mod ? (
                  <div className="flex flex-wrap items-center gap-3 border-2 border-linha bg-panel p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-meta font-bold" title={mod.titulo}>
                        {t('criarServidor.comecandoPor', { nome: mod.titulo })}
                      </p>
                      <p className="text-xs text-muted">
                        {t('criarDeMod.vaiInstalar', { nome: mod.titulo })}
                      </p>
                      <p className="text-xs text-muted">{t('criarServidor.travadoPeloMod')}</p>
                    </div>
                    <Botao
                      type="button"
                      onClick={() => {
                        setMod(null)
                        setMexeu(true)
                      }}
                    >
                      {t('criarServidor.tirarMod')}
                    </Botao>
                  </div>
                ) : (
                  <>
                    <p className="text-meta text-muted">{t('criarServidor.dicaMod')}</p>
                    <div>
                      <Botao type="button" variante="secundario" onClick={escolherMod}>
                        {t('criarServidor.escolherMod')}
                      </Botao>
                    </div>
                  </>
                )}
              </Secao>
            )}

            {!modpack && (
              <Secao titulo={t('criarServidor.tipo')}>
                <div
                  role="group"
                  aria-label={t('criarServidor.tipo')}
                  className="grid grid-cols-2 gap-3"
                >
                  {(Object.keys(NOMES_TIPOS) as TipoId[]).map((x) => (
                    <button
                      key={x}
                      type="button"
                      onClick={() => trocarTipo(x)}
                      aria-pressed={tipo === x}
                      disabled={
                        tipo !== x && (tiposComVersao ? !tiposComVersao.includes(x) : tipoTravado)
                      }
                      className={`flex flex-col gap-1 border-2 bg-panel p-4 text-left transition-colors duration-(--dur-fast) disabled:opacity-55 ${
                        tipo === x ? 'border-accent' : 'border-linha enabled:hover:border-muted'
                      }`}
                    >
                      <span className="text-meta font-bold">
                        {NOMES_TIPOS[x]}
                        {x === 'paper' && (
                          <span className="ml-2 bg-accent px-1.5 py-0.5 text-xs text-accent-text">
                            {t('criarServidor.recomendado')}
                          </span>
                        )}
                      </span>
                      <span className="text-meta text-muted">{DESCRICOES[x]}</span>
                    </button>
                  ))}
                </div>
              </Secao>
            )}

            {!modpack && (
              <Secao titulo={t('criarServidor.versao')}>
                <p className="text-meta text-muted">{t('criarServidor.dicaVersao')}</p>
                <Selecao
                  value={versao}
                  disabled={!versoes || !!mod || !!mundo}
                  onChange={(e) => {
                    setMexeu(true)
                    setVersao(e.target.value)
                  }}
                  aria-label={t('criarServidor.versaoDoJogo')}
                  aria-invalid={!!erroVersoes || !!erroSemVersao}
                  aria-describedby={erroVersoes || erroSemVersao ? 'erro-versao' : undefined}
                >
                  {!versoes && (
                    <option>
                      {erroVersoes
                        ? t('criarServidor.semLista')
                        : t('criarServidor.carregandoVersoes')}
                    </option>
                  )}
                  {versoes && !versao && (
                    <option value="">{t('criarServidor.escolhaAVersao')}</option>
                  )}
                  {versoes?.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </Selecao>
                {(erroVersoes || erroSemVersao) && (
                  <div id="erro-versao">
                    <MensagemErro
                      erro={(erroVersoes ?? erroSemVersao)!}
                      aoTentarDeNovo={erroVersoes ? tentarVersoesDeNovo : undefined}
                    />
                    {erroSemVersao && tiposComVersao && (
                      <p className="text-meta" data-testid="tipos-com-versao">
                        {tiposComVersao.length
                          ? t('criarServidor.tiposComAVersao', {
                              tipos: tiposComVersao.map((x) => NOMES_TIPOS[x]).join(', ')
                            })
                          : t('criarServidor.nenhumTipoTem')}
                      </p>
                    )}
                  </div>
                )}
                {/* Fase F1: Forge de 1.7.10 a 1.12.1 */}
                {tipo === 'forge' && ehForgeAntigo(versao) && (
                  <p className="text-xs text-muted">{t('tipos.forge.estaVersaoUsaJava8')}</p>
                )}
              </Secao>
            )}

            {mundo && !modpack && (
              <Secao titulo={t('criarServidor.mods')}>
                {mods === null ? (
                  <Esqueleto linhas={2} />
                ) : !mods.length ? (
                  <p className="text-meta text-muted">
                    {t('criarServidor.semMods', { tipo: NOMES_TIPOS[tipo], versao })}
                  </p>
                ) : (
                  <>
                    <p className="text-meta text-muted">{t('criarServidor.modsDica')}</p>
                    {(['servidor', 'jogador', 'incerto'] as const).map((lado) => {
                      const doLado = mods.filter((m) => m.lado === lado)
                      if (!doLado.length) return null
                      return (
                        <fieldset
                          key={lado}
                          data-testid={`mods-${lado}`}
                          className="flex flex-col gap-2 border-2 border-linha bg-panel p-3"
                        >
                          <legend className="px-1 text-meta font-bold">
                            {t(
                              lado === 'servidor'
                                ? 'criarServidor.modsServidor'
                                : lado === 'jogador'
                                  ? 'criarServidor.modsJogador'
                                  : 'criarServidor.modsIncerto'
                            )}
                          </legend>
                          {lado === 'incerto' && (
                            <p className="text-xs text-muted">
                              {t('criarServidor.modsIncertoDica')}
                            </p>
                          )}
                          {doLado.map((m) => (
                            <CaixaSelecao
                              key={m.arquivo}
                              marcada={m.marcado}
                              disabled={criando}
                              aoMudar={(marcado) =>
                                setMods(
                                  (lista) =>
                                    lista &&
                                    lista.map((x) =>
                                      x.arquivo === m.arquivo ? { ...x, marcado } : x
                                    )
                                )
                              }
                            >
                              {m.arquivo}
                            </CaixaSelecao>
                          ))}
                        </fieldset>
                      )
                    })}
                  </>
                )}
              </Secao>
            )}

            <Secao titulo={t('criarServidor.nome')}>
              <Campo
                value={nome}
                maxLength={32}
                onChange={(e) => {
                  setMexeu(true)
                  setNome(e.target.value)
                }}
                aria-label={t('criarServidor.nomeDoServidor')}
                aria-invalid={!nome.trim()}
                aria-describedby="dica-nome"
              />
              <p id="dica-nome" className={`text-xs ${nome.trim() ? 'text-muted' : 'text-perigo'}`}>
                {nome.trim() ? t('criarServidor.dicaNome') : t('criarServidor.erroNome')}
              </p>
            </Secao>

            <section className="flex flex-col gap-3">
              <button
                type="button"
                aria-expanded={opcoesAbertas}
                aria-controls="mais-opcoes"
                onClick={() => setOpcoesAbertas((a) => !a)}
                className="flex items-center gap-2 self-start text-cartao font-bold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque"
              >
                {opcoesAbertas ? (
                  <IconeSeta className="h-3.5 w-3.5" />
                ) : (
                  <IconeSubmenu className="h-3.5 w-3.5" />
                )}
                {t('criarServidor.maisOpcoes')}
              </button>
              {!opcoesAbertas && config && (
                <p className="text-meta text-muted">
                  {t('criarServidor.resumo', {
                    ram: config.ramGb,
                    porta: config.porta,
                    jogadores: config.maxJogadores
                  })}
                </p>
              )}
              <div id="mais-opcoes" hidden={!opcoesAbertas} className="flex flex-col gap-10 pt-3">
                {config && ram && (
                  <>
                    <CamposDoJogo
                      config={config}
                      ram={ram}
                      mudar={mudar}
                      nome={nome.trim() || nomePadrao}
                      erros={errosDeCampo}
                    />
                    <Secao titulo={t('criarServidor.whitelist')}>
                      <label className="flex flex-col gap-1 text-meta">
                        {t('criarServidor.seuNome')}
                        <Campo
                          id="campo-meuNome"
                          value={meuNome}
                          maxLength={16}
                          placeholder={t('criarServidor.paraVoceJaEntrar')}
                          aria-invalid={!!errosDeCampo.meuNome}
                          aria-describedby={errosDeCampo.meuNome ? 'erro-meuNome' : undefined}
                          onChange={(e) => {
                            setMexeu(true)
                            setMeuNome(e.target.value)
                          }}
                        />
                      </label>
                      {errosDeCampo.meuNome && (
                        <span id="erro-meuNome" role="alert" className="text-xs text-perigo">
                          {errosDeCampo.meuNome}
                        </span>
                      )}
                      <p className="text-xs text-muted">{t('criarServidor.dicaWhitelist')}</p>
                    </Secao>
                  </>
                )}
              </div>
            </section>

            <Secao titulo={t('criarServidor.eula')}>
              <p className="text-meta text-muted">{t('criarServidor.dicaEula')}</p>
              <CaixaSelecao marcada={eula} disabled={criando} aoMudar={setEula}>
                {t('criarServidor.liEAceito')}{' '}
                <a
                  href="https://aka.ms/MinecraftEULA"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  {t('criarServidor.eulaDoMinecraft')}
                </a>
              </CaixaSelecao>
            </Secao>

            {!mundo && (
              <p className="text-meta text-muted">
                <button
                  type="button"
                  onClick={() => void receber.escolher()}
                  disabled={receber.abrindo}
                  className="underline underline-offset-4 hover:text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque"
                >
                  {receber.abrindo ? t('passarServidor.abrindo') : t('criarServidor.recebi')}
                </button>
              </p>
            )}

            {erro && <MensagemErro erro={erro} />}
          </fieldset>
        </div>

        <footer className="m-2.5 mt-0 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 bg-panel px-10 py-2">
          <Botao
            type="button"
            onClick={() => {
              guardarRascunho(null)
              aoCancelar()
            }}
            disabled={criando}
          >
            {t('criarServidor.cancelar')}
          </Botao>
          <div className="flex min-w-0 flex-1 flex-col items-end gap-1">
            {criando && progresso && (
              <div className="flex w-full max-w-md flex-col gap-1 text-meta">
                <span className="truncate">{progresso.etapa}</span>
                <BarraProgresso
                  rotulo={progresso.etapa}
                  valor={progresso.recebido}
                  maximo={progresso.total}
                />
              </div>
            )}
            {dicaEula && !criando && (
              <span id="dica-criar" className="text-xs text-muted">
                {dicaEula}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={!podeCriar}
            aria-describedby={dicaEula && !criando ? 'dica-criar' : undefined}
            className={classesBotao('primario', 'grande')}
          >
            <span className={criando ? 'pontos' : ''}>
              {criando ? t('criarServidor.criando') : t('criarServidor.criar')}
            </span>
          </button>
        </footer>
      </form>
      {receber.elementos}
    </>
  )
}

// Os tipos de servidor (fora o que já falhou) que têm a versão pedida.
async function tiposQueTem(versao: string, fora: TipoId): Promise<TipoId[]> {
  const tipos = (Object.keys(NOMES_TIPOS) as TipoId[]).filter((x) => x !== fora)
  const listas = await Promise.all(tipos.map((x) => window.api.listarVersoes(x)))
  return tipos.filter((_, i) => {
    const r = listas[i]
    return r.ok && r.valor.includes(versao)
  })
}
