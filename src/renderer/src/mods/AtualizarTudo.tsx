import { useEffect, useState } from 'react'
import type { ErroTela, LoteAtualizacao, Progresso, ResultadoLote } from '../../../shared/tipos'
import { ficamSemDependencia, MINIMO_ATUALIZAR_TUDO } from '../../../shared/atualizarTudoRegras'
import { useApi } from '../componentes/api'
import { MensagemErro } from '../componentes/MensagemErro'
import { BarraProgresso } from '../componentes/movimento'
import { Botao, CaixaSelecao, Dialogo } from '../componentes/ui'
import { t } from '../../../shared/i18n'

// Passo 67 (A): botão "Atualizar tudo" e o diálogo dele. Serve ao servidor e à instalação: a
// `useApi` já aponta para a instância certa. O diálogo passa por quatro fases: escolher (com o
// que fica de fora e o motivo), atualizando (um por vez), pronto (resumo e Desfazer) e desfeito.

type Fase = 'escolher' | 'atualizando' | 'pronto' | 'desfazendo' | 'desfeito'

export function BotaoAtualizarTudo({
  quantas,
  ligado,
  aoTerminar
}: {
  quantas: number // atualizações que dá para fazer
  ligado: boolean // servidor ligado: só com ele desligado (A5)
  aoTerminar: () => void | Promise<void>
}): React.JSX.Element {
  const [aberto, setAberto] = useState(false)
  // Com o diálogo aberto, ele fica mesmo que sobrem menos de 2 atualizações (uma falhou): o resumo e
  // o Desfazer precisam continuar na tela. Só o botão some.
  return (
    <>
      {quantas >= MINIMO_ATUALIZAR_TUDO && (
        <Botao
          data-testid="atualizar-tudo"
          disabled={ligado}
          title={ligado ? t('atualizarTudo.desligueAntes') : undefined}
          onClick={() => setAberto(true)}
        >
          {t('atualizarTudo.botao')}
        </Botao>
      )}
      {aberto && (
        <DialogoAtualizarTudo
          aoFechar={() => {
            setAberto(false)
            void aoTerminar()
          }}
        />
      )}
    </>
  )
}

const MOTIVO: Record<LoteAtualizacao['fora'][number]['motivo'], Parameters<typeof t>[0]> = {
  travado: 'atualizarTudo.motivoTravado',
  modpack: 'atualizarTudo.motivoModpack',
  manual: 'atualizarTudo.motivoManual'
}

function DialogoAtualizarTudo({ aoFechar }: { aoFechar: () => void }): React.JSX.Element {
  const api = useApi()
  const [lote, setLote] = useState<LoteAtualizacao | null>(null)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [fase, setFase] = useState<Fase>('escolher')
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [resultado, setResultado] = useState<ResultadoLote | null>(null)
  const [desfeito, setDesfeito] = useState<ResultadoLote | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => api.aoProgredir(setProgresso), [api])
  useEffect(() => {
    let vivo = true
    api.planejarAtualizarTudo().then((r) => {
      if (!vivo) return
      if (!r.ok) return setErro(r.erro)
      setLote(r.valor)
      setMarcados(new Set(r.valor.itens.map((i) => i.arquivo)))
    })
    return () => {
      vivo = false
    }
  }, [api])

  const ocupado = fase === 'atualizando' || fase === 'desfazendo'
  const semDependencia = lote ? ficamSemDependencia(lote.itens, marcados) : []

  async function atualizar(): Promise<void> {
    if (!lote) return
    setErro(null)
    setFase('atualizando')
    // Na ordem do lote (dependências antes), só os marcados.
    const r = await api.atualizarTudo(
      lote.itens.filter((i) => marcados.has(i.arquivo)).map((i) => i.arquivo)
    )
    setProgresso(null)
    if (!r.ok) {
      setErro(r.erro)
      return setFase('escolher')
    }
    setResultado(r.valor)
    setFase('pronto')
  }

  async function desfazer(): Promise<void> {
    if (!resultado) return
    setErro(null)
    setFase('desfazendo')
    const r = await api.desfazerAtualizarTudo(
      resultado.atualizados.map((a) => a.arquivo),
      resultado.pendentes.map(({ arquivo, antigo }) => ({ arquivo, antigo }))
    )
    if (!r.ok) {
      setErro(r.erro)
      return setFase('pronto')
    }
    setDesfeito(r.valor)
    setFase('desfeito')
  }

  const fechar = (): void => {
    if (!ocupado) aoFechar()
  }

  const escolhendo = fase === 'escolher'
  const acao = escolhendo
    ? {
        rotulo: t('atualizarTudo.atualizarN', { n: marcados.size }),
        desabilitado: !lote || marcados.size === 0,
        aoClicar: () => void atualizar()
      }
    : fase === 'atualizando'
      ? { rotulo: t('atualizarTudo.atualizando'), ocupado: true, aoClicar: () => {} }
      : { rotulo: t('atualizarTudo.fechar'), aoClicar: fechar }

  return (
    <Dialogo
      aberto
      titulo={t('atualizarTudo.botao')}
      aoCancelar={fechar}
      rotuloCancelar={escolhendo ? undefined : null}
      acao={acao}
      extra={
        (fase === 'pronto' || fase === 'desfazendo') &&
        !!(resultado?.atualizados.length || resultado?.pendentes.length) && (
          <Botao
            data-testid="desfazer-lote"
            carregando={fase === 'desfazendo'}
            onClick={() => void desfazer()}
          >
            {fase === 'desfazendo' ? t('atualizarTudo.desfazendo') : t('atualizarTudo.desfazer')}
          </Botao>
        )
      }
    >
      <div className="flex flex-col gap-4 text-meta" data-testid="dialogo-atualizar-tudo">
        {erro && <MensagemErro erro={erro} />}
        {escolhendo && !lote && !erro && (
          <p className="text-muted">{t('atualizarTudo.procurando')}</p>
        )}
        {escolhendo && lote && (
          <>
            {lote.itens.length ? (
              <>
                <p className="text-muted">{t('atualizarTudo.explicacao')}</p>
                <ul className="flex flex-col">
                  {lote.itens.map((i) => (
                    <li key={i.arquivo}>
                      <CaixaSelecao
                        marcada={marcados.has(i.arquivo)}
                        aoMudar={(v) =>
                          setMarcados((m) => {
                            const novo = new Set(m)
                            if (v) novo.add(i.arquivo)
                            else novo.delete(i.arquivo)
                            return novo
                          })
                        }
                      >
                        <span className="min-w-0">
                          <span className="font-semibold">{i.titulo}</span>{' '}
                          <span className="text-muted tabular-nums">
                            {i.versaoAtual} → {i.versaoNova}
                          </span>
                        </span>
                      </CaixaSelecao>
                    </li>
                  ))}
                </ul>
                {semDependencia.length > 0 && (
                  <section aria-live="polite" data-testid="sem-dependencia" className="text-muted">
                    <p className="font-semibold text-texto">{t('atualizarTudo.semDependencia')}</p>
                    <ul className="mt-1 flex flex-col gap-1">
                      {semDependencia.map(({ item, dependencia }) => (
                        <li key={item.arquivo}>
                          <span className="text-texto">{item.titulo}</span>:{' '}
                          {t('atualizarTudo.dependeDe', { dep: dependencia.titulo })}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <p>{t('atualizarTudo.nada')}</p>
            )}
            {lote.fora.length > 0 && (
              <section aria-label={t('atualizarTudo.ficamDeFora')} data-testid="ficam-de-fora">
                <h3 className="font-semibold text-texto">{t('atualizarTudo.ficamDeFora')}</h3>
                <ul className="mt-1 flex flex-col gap-1 text-muted">
                  {lote.fora.map((f) => (
                    <li key={f.arquivo}>
                      <span className="text-texto">{f.titulo}</span>: {t(MOTIVO[f.motivo])}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        {fase === 'atualizando' && (
          <div className="flex flex-col gap-2" aria-live="polite">
            <span>{progresso?.etapa || t('atualizarTudo.atualizando')}</span>
            <BarraProgresso
              rotulo={t('atualizarTudo.atualizando')}
              valor={progresso?.recebido ?? 0}
              maximo={progresso?.total ?? marcados.size}
            />
          </div>
        )}
        {(fase === 'pronto' || fase === 'desfazendo') && resultado && (
          <div className="flex flex-col gap-2" aria-live="polite" data-testid="resumo-lote">
            <p className="text-texto">
              {t('atualizarTudo.resumo', {
                n: resultado.atualizados.length,
                total:
                  resultado.atualizados.length +
                  resultado.pendentes.length +
                  resultado.falhas.length
              })}
            </p>
            {resultado.atualizados.length > 0 && (
              <ul className="flex flex-col gap-1 text-muted">
                {resultado.atualizados.map((a) => (
                  <li key={a.arquivo}>
                    <span className="text-texto">{a.titulo}</span>{' '}
                    <span className="tabular-nums">
                      {a.de} → {a.para}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {resultado.pendentes.length > 0 && (
              <div data-testid="lote-pendentes">
                <p className="font-semibold text-texto">{t('atualizarTudo.ficaramNaFila')}</p>
                <ul className="mt-1 flex flex-col gap-1 text-muted">
                  {resultado.pendentes.map((a) => (
                    <li key={a.arquivo}>
                      <span className="text-texto">{a.titulo}</span>{' '}
                      <span className="tabular-nums">
                        {a.de} → {a.para}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-muted">{resultado.quandoEntram}</p>
              </div>
            )}
            <Falhas titulo={t('atualizarTudo.falharam')} falhas={resultado.falhas} />
          </div>
        )}
        {fase === 'desfeito' && desfeito && (
          <div className="flex flex-col gap-2" aria-live="polite" data-testid="lote-desfeito">
            <p className="text-texto">{t('atualizarTudo.desfeito')}</p>
            <Falhas titulo={t('atualizarTudo.naoVoltaram')} falhas={desfeito.falhas} />
          </div>
        )}
      </div>
    </Dialogo>
  )
}

function Falhas({
  titulo,
  falhas
}: {
  titulo: string
  falhas: ResultadoLote['falhas']
}): React.JSX.Element | null {
  if (!falhas.length) return null
  return (
    <div>
      <p className="font-semibold text-perigo">{titulo}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {falhas.map((f) => (
          <li key={f.titulo}>
            <span className="text-texto">{f.titulo}</span>:{' '}
            <span className="text-muted">{f.motivo}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
