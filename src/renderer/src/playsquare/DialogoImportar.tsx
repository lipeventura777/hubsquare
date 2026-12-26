import { useEffect, useState } from 'react'
import { NOMES_LOADER, type ErroTela, type Progresso } from '../../../shared/tipos'
import {
  NOMES_LAUNCHER,
  textoDoMotivo,
  type InstanciaDeFora,
  type LauncherAchado,
  type ListaDeFora,
  type ResultadoDaImportacao
} from '../../../shared/importarLauncherRegras'
import { t, tamanho } from '../../../shared/i18n'
import { MensagemErro } from '../componentes/MensagemErro'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, CaixaSelecao, Dialogo, Selo } from '../componentes/ui'
import { irPara } from '../estrutura/navegar'

// Passo 78: "Nova instalação" › "De outro launcher". Lista, cópia e resumo no mesmo diálogo.

export function ComoCriar({
  atual,
  aoDoZero,
  aoExplorar,
  aoImportar
}: {
  atual: 'zero' | 'importar'
  aoDoZero?: () => void
  aoExplorar: () => void
  aoImportar?: () => void
}): React.JSX.Element {
  const opcao = (marcada: boolean, rotulo: string, aoClicar?: () => void): React.JSX.Element => (
    <Botao
      role="radio"
      aria-checked={marcada}
      variante={marcada ? 'primario' : 'secundario'}
      onClick={aoClicar}
    >
      {rotulo}
    </Botao>
  )
  return (
    <div
      role="radiogroup"
      aria-label={t('telaInstalacoes.comoCriar')}
      className="mb-3 flex flex-wrap gap-2"
    >
      {opcao(atual === 'zero', t('telaInstalacoes.doZero'), aoDoZero)}
      {opcao(false, t('criarDeMod.deUmModOuModpackRotulo'), aoExplorar)}
      {opcao(atual === 'importar', t('importarDeFora.launchers'), aoImportar)}
    </div>
  )
}

const descricao = (i: InstanciaDeFora): string =>
  [
    i.versao && `${NOMES_LOADER[i.loader]} ${i.versao}`,
    i.mods ? t('importarDeFora.mods', { count: i.mods }) : t('importarDeFora.semMods'),
    tamanho(i.tamanho)
  ]
    .filter(Boolean)
    .join(' · ')

function Instancia({
  i,
  marcada,
  aoMudar
}: {
  i: InstanciaDeFora
  marcada: boolean
  aoMudar: (marcada: boolean) => void
}): React.JSX.Element {
  return (
    <li>
      <CaixaSelecao
        marcada={marcada}
        aoMudar={aoMudar}
        disabled={!!i.motivo}
        motivo={i.motivo ? textoDoMotivo(i.motivo) : undefined}
      >
        <span className="flex flex-wrap items-center gap-x-2 py-1">
          <span className="font-semibold break-words">{i.nome}</span>
          {i.jaImportada && <Selo>{t('importarDeFora.jaImportada')}</Selo>}
          {i.motivo ? (
            <span className="sr-only">{textoDoMotivo(i.motivo)}</span>
          ) : (
            <span className="basis-full text-meta tabular-nums">{descricao(i)}</span>
          )}
        </span>
      </CaixaSelecao>
      {/* Fora da caixa desligada, que fica apagada: o motivo precisa dar para ler. */}
      {i.motivo && (
        <p aria-hidden="true" className="-mt-1 pb-2 pl-[1.95rem] text-meta">
          {textoDoMotivo(i.motivo)}
        </p>
      )}
    </li>
  )
}

function Launcher({
  l,
  marcadas,
  aoMarcar
}: {
  l: LauncherAchado
  marcadas: Set<string>
  aoMarcar: (id: string, marcada: boolean) => void
}): React.JSX.Element {
  return (
    <section aria-label={NOMES_LAUNCHER[l.launcher]} className="mb-3">
      <h3 className="font-bold">{NOMES_LAUNCHER[l.launcher]}</h3>
      <p className="truncate text-meta text-muted" title={l.pasta}>
        {l.pasta}
      </p>
      {l.erro && <Aviso tipo="atencao">{t(`importarDeFora.erro.${l.erro}`)}</Aviso>}
      <ul>
        {l.instancias.map((i) => (
          <Instancia
            key={i.id}
            i={i}
            marcada={marcadas.has(i.id)}
            aoMudar={(m) => aoMarcar(i.id, m)}
          />
        ))}
      </ul>
    </section>
  )
}

function NadaAchado({ lista }: { lista: ListaDeFora }): React.JSX.Element {
  return (
    <div data-testid="importar-vazio">
      <p className="font-bold">{t('importarDeFora.nadaAchado')}</p>
      <p className="mt-2 text-secundario">{t('importarDeFora.ondeProcurou')}</p>
      <ul className="my-2 flex flex-col gap-1 text-meta">
        {lista.procuradas.map((p) => (
          <li key={p.pasta} className="break-all">
            {NOMES_LAUNCHER[p.launcher]}: {p.pasta}
          </li>
        ))}
      </ul>
      <p className="text-secundario">{t('importarDeFora.multimcSemLugar')}</p>
    </div>
  )
}

function Resumo({ r }: { r: ResultadoDaImportacao }): React.JSX.Element {
  return (
    <div role="status" className="flex flex-col gap-3" data-testid="importar-resumo">
      {r.cancelada && (
        <p>
          {r.importadas.length
            ? t('importarDeFora.canceladaComAlgumas')
            : t('importarDeFora.canceladaSemNada')}
        </p>
      )}
      {r.importadas.length > 0 && (
        <section>
          <h3 className="font-bold">
            {t('importarDeFora.entraram', { count: r.importadas.length })}
          </h3>
          <ul>
            {r.importadas.map((i) => (
              <li key={i.id} className="py-1 break-words">
                {i.nome}
                {i.links.length > 0 && (
                  <details className="text-meta">
                    <summary className="cursor-pointer">
                      {t('importarDeFora.linksFora', { count: i.links.length })}
                    </summary>
                    <ul className="font-mono break-all">
                      {i.links.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.importadas.length > 0 && <p className="text-meta">{t('importarDeFora.naoVem')}</p>}
      {r.falhas.length > 0 && (
        <section>
          <h3 className="font-bold">{t('importarDeFora.ficaramDeFora')}</h3>
          <ul>
            {r.falhas.map((f, n) => (
              <li key={n} className="py-1 break-words">
                {f.nome}
                <span className="block text-meta">{f.motivo}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export function DialogoImportar({
  aoFechar,
  aoDoZero,
  aoExplorar,
  aoMudar
}: {
  aoFechar: () => void
  aoDoZero: () => void
  aoExplorar: () => void
  aoMudar: () => Promise<void> // a lista de instalações da tela
}): React.JSX.Element {
  const [lista, setLista] = useState<ListaDeFora | null>(null)
  const [procurando, setProcurando] = useState(true)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [fase, setFase] = useState<'lista' | 'copiando' | 'cancelando'>('lista')
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [resumo, setResumo] = useState<ResultadoDaImportacao | null>(null)

  useEffect(() => window.api.aoProgredir(setProgresso), [])
  useEffect(() => {
    void window.api.listarDeFora(false).then((r) => {
      if (r.ok) setLista(r.valor)
      else setErro(r.erro)
      setProcurando(false)
    })
  }, [])

  async function escolherPasta(): Promise<void> {
    setErro(null)
    setProcurando(true)
    const r = await window.api.listarDeFora(true)
    setProcurando(false)
    if (!r.ok) return setErro(r.erro)
    const nova = r.valor
    if (!nova) return // fechou a janela sem escolher
    // A pasta escolhida soma ao que já estava na lista, sem repetir.
    const ids = new Set(nova.achados.flatMap((l) => l.instancias.map((i) => i.id)))
    const antes = (lista?.achados ?? [])
      .filter((l) => !nova.achados.some((n) => n.pasta === l.pasta))
      .map((l) => ({ ...l, instancias: l.instancias.filter((i) => !ids.has(i.id)) }))
      .filter((l) => l.erro || l.instancias.length)
    setLista({ ...nova, achados: [...nova.achados, ...antes] })
  }

  async function importar(): Promise<void> {
    setErro(null)
    setProgresso(null)
    setFase('copiando')
    const r = await window.api.importarDeFora([...marcadas])
    await aoMudar()
    if (!r.ok) {
      setFase('lista')
      return setErro(r.erro)
    }
    const { importadas, falhas, cancelada } = r.valor
    if (importadas.length === 1 && !falhas.length && !cancelada && !importadas[0].links.length)
      return abrir(importadas[0].id)
    setResumo(r.valor)
  }

  function abrir(id: string): void {
    aoFechar()
    irPara({ area: 'play', pagina: 'Servidores', instalacaoId: id })
  }

  if (resumo) {
    const uma = resumo.importadas.length === 1 ? resumo.importadas[0] : null
    return (
      <Dialogo
        aberto
        titulo={resumo.cancelada ? t('importarDeFora.cancelada') : t('importarDeFora.pronto')}
        aoCancelar={aoFechar}
        rotuloCancelar={uma ? t('importarDeFora.fechar') : null}
        acao={
          uma
            ? { rotulo: t('importarDeFora.abrir'), aoClicar: () => abrir(uma.id) }
            : { rotulo: t('importarDeFora.fechar'), aoClicar: aoFechar }
        }
      >
        <Resumo r={resumo} />
      </Dialogo>
    )
  }

  if (fase !== 'lista') {
    const cancelar = (): void => {
      setFase('cancelando')
      void window.api.cancelarModpack()
    }
    const etapa = progresso?.etapa ?? t('andamentoModpack.preparando')
    return (
      <Dialogo
        aberto
        titulo={t('importarDeFora.importando')}
        aoCancelar={cancelar}
        rotuloCancelar={fase === 'cancelando' ? t('importarDeFora.cancelando') : undefined}
        // Desligado no lugar do Importar: um clique duplo não vira Cancelar.
        acao={{ rotulo: t('importarDeFora.importar'), desabilitado: true, aoClicar: () => {} }}
      >
        <div className="flex flex-col gap-2 text-meta">
          <p role="status" className="break-words">
            {etapa}
          </p>
          <BarraProgresso
            rotulo={etapa}
            valor={progresso?.recebido ?? 0}
            maximo={progresso?.total ?? 0}
          />
          <p className="tabular-nums">
            {progresso?.total
              ? `${tamanho(progresso.recebido)} / ${tamanho(progresso.total)}`
              : '\u00a0'}
          </p>
        </div>
      </Dialogo>
    )
  }

  const escolhidas = (lista?.achados ?? [])
    .flatMap((l) => l.instancias)
    .filter((i) => marcadas.has(i.id))
  const total = escolhidas.reduce((s, i) => s + i.tamanho, 0)
  const naoCabe = !!lista && total > lista.livre
  return (
    <Dialogo
      aberto
      titulo={t('telaInstalacoes.novaInstalacao2')}
      aoCancelar={aoFechar}
      extra={
        <Botao disabled={procurando} onClick={() => void escolherPasta()}>
          {t('importarDeFora.escolherPasta')}
        </Botao>
      }
      acao={{
        rotulo: t('importarDeFora.importar'),
        desabilitado: procurando || !escolhidas.length || naoCabe,
        aoClicar: () => void importar()
      }}
    >
      <ComoCriar atual="importar" aoDoZero={aoDoZero} aoExplorar={aoExplorar} />
      <p className="mb-3 text-secundario">
        {t('importarDeFora.explica')} {t('importarDeFora.naoVem')}
      </p>
      {erro && (
        <div className="mb-3">
          <MensagemErro erro={erro} />
        </div>
      )}
      {procurando ? (
        <div role="status" aria-label={t('importarDeFora.procurando')}>
          <Esqueleto linhas={3} />
        </div>
      ) : (
        lista &&
        (lista.achados.length ? (
          <>
            {lista.achados.map((l) => (
              <Launcher
                key={l.pasta}
                l={l}
                marcadas={marcadas}
                aoMarcar={(id, m) =>
                  setMarcadas((antes) => {
                    const novas = new Set(antes)
                    if (m) novas.add(id)
                    else novas.delete(id)
                    return novas
                  })
                }
              />
            ))}
            {/* Preso embaixo: o total fica à vista com a lista rolando. */}
            <div className="sticky bottom-0 bg-flutuante pt-2">
              <p
                role="status"
                className="text-secundario tabular-nums"
                data-testid="importar-total"
              >
                {t('importarDeFora.total', {
                  count: escolhidas.length,
                  tamanho: tamanho(total),
                  livre: tamanho(lista.livre)
                })}
              </p>
              {naoCabe && <Aviso tipo="atencao">{t('importarDeFora.semEspaco')}</Aviso>}
            </div>
          </>
        ) : (
          <NadaAchado lista={lista} />
        ))
      )}
    </Dialogo>
  )
}
