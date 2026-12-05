import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArteHubSquare } from '../componentes/ArteHubSquare'
import type { AcaoApp, ArquivoLog, ErroTela, RelatorioTravamento } from '../../../shared/tipos'
import { NIVEIS, niveisDasLinhas, type NivelLog } from '../../../shared/logs'
import { MensagemErro } from '../componentes/MensagemErro'
import { dataHora, tamanho } from '../componentes/formato'
import { IconeRecarregar, IconeRegistro } from '../icones'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, CaixaSelecao, Campo, EstadoVazio } from '../componentes/ui'
import { corDaLinha } from '../servidor/comandos'
import { t, idiomaAtual } from '../../../shared/i18n'

type Tipo = 'logs' | 'travamentos'

// shortcut: mostra no máximo as últimas 5.000 linhas que passam no filtro, para a tela não
// travar com logs enormes; "Baixar" e "Copiar" levam tudo o que passou no filtro.
const MAX_LINHAS = 5000

// Registro de eventos: Logs (latest.log e .log.gz) e Relatórios de travamento. As Ações do app
// ficam em Configurações › Ajuda e problemas desde o Passo 57.
export function TelaRegistro({ aba }: { aba: string }): React.JSX.Element {
  return <ArquivosDoRegistro aba={aba} />
}

// O que o app fez sozinho (automação), as mais recentes primeiro.
export function AcoesDoApp(): React.JSX.Element {
  const [acoes, setAcoes] = useState<AcaoApp[] | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => {
    const ler = (): void => {
      window.api.listarAcoes().then((r) => (r.ok ? setAcoes(r.valor) : setErro(r.erro)))
    }
    ler()
    const id = setInterval(ler, 10_000)
    return () => clearInterval(id)
  }, [])

  return (
    <div data-testid="acoes-do-app">
      {erro ? (
        <MensagemErro erro={erro} />
      ) : !acoes ? (
        <Esqueleto linhas={6} />
      ) : !acoes.length ? (
        <p className="text-secundario text-texto-suave">
          {t('telaRegistro.nadaPorAquiAinda')}. {t('telaRegistro.quandoATelaAutomacaoDesligar')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-linha">
          {acoes.map((a, i) => (
            <li key={`${a.data}-${i}`} className="flex gap-4 py-2 text-meta">
              <span className="w-36 shrink-0 font-mono text-xs text-muted">{dataHora(a.data)}</span>
              <span>{a.texto}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ArquivosDoRegistro({ aba }: { aba: string }): React.JSX.Element {
  const tipo: Tipo = aba === 'Logs' ? 'logs' : 'travamentos'
  const [arquivos, setArquivos] = useState<ArquivoLog[] | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  const carregar = useCallback(async (): Promise<void> => {
    const r = tipo === 'logs' ? await window.api.listarLogs() : await window.api.listarTravamentos()
    if (!r.ok) return setErro(r.erro)
    setErro(null)
    setArquivos(r.valor)
    setAberto((a) => (a && r.valor.some((x) => x.nome === a) ? a : (r.valor[0]?.nome ?? null)))
  }, [tipo])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura da lista
    void carregar()
  }, [carregar])

  return (
    <div className="flex min-h-0 flex-1 gap-4 p-10">
      <aside className="flex w-60 shrink-0 flex-col border border-linha bg-panel">
        <header className="flex h-12 items-center justify-between border-b border-linha px-4">
          <h2 className="text-sm font-bold">
            {tipo === 'logs' ? t('telaRegistro.arquivosDeLog') : t('telaRegistro.relatorios')}
          </h2>
          <Botao
            tamanho="pequeno"
            title={t('telaRegistro.atualizar')}
            aria-label={t('telaRegistro.atualizar')}
            onClick={() => void carregar()}
          >
            <IconeRecarregar />
          </Botao>
        </header>
        <ul className="min-h-0 flex-1 overflow-auto">
          {arquivos?.map((a) => (
            <li key={a.nome}>
              <button
                type="button"
                aria-current={a.nome === aberto ? 'true' : undefined}
                onClick={() => setAberto(a.nome)}
                className={`flex w-full flex-col px-4 py-2 text-left text-meta hover:bg-tile-active ${
                  a.nome === aberto ? 'bg-tile-active font-bold' : ''
                }`}
              >
                <span className="break-all">{a.nome}</span>
                <span className="text-xs font-normal text-muted">
                  {dataHora(a.data)} · {tamanho(a.tamanho)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {erro && <MensagemErro erro={erro} />}
        {!arquivos ? (
          !erro && <Esqueleto linhas={6} />
        ) : !aberto ? (
          <EstadoVazio
            icone={<IconeRegistro />}
            titulo={
              tipo === 'logs'
                ? t('telaRegistro.nenhumLogAinda')
                : t('telaRegistro.nenhumTravamento')
            }
            texto={
              tipo === 'logs'
                ? t('telaRegistro.osLogsAparecemDepoisQue')
                : t('telaRegistro.queBomOServidorNunca')
            }
          />
        ) : tipo === 'logs' ? (
          <VisualizadorLog key={aberto} nome={aberto} />
        ) : (
          <Travamento key={aberto} nome={aberto} />
        )}
      </div>
    </div>
  )
}

function useBaixar(tipo: Tipo, nome: string): { baixar: () => void; erro: ErroTela | null } {
  const [erro, setErro] = useState<ErroTela | null>(null)
  return {
    erro,
    baixar: () => {
      window.api.baixarLog(tipo, nome).then((r) => setErro(r.ok ? null : r.erro))
    }
  }
}

// Visualizador com as cores do console, busca e filtro por nível.
function VisualizadorLog({ nome }: { nome: string }): React.JSX.Element {
  const [texto, setTexto] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [busca, setBusca] = useState('')
  const [niveis, setNiveis] = useState<NivelLog[]>([...NIVEIS])
  const [copiado, setCopiado] = useState(false)
  const download = useBaixar('logs', nome)

  useEffect(() => {
    window.api.lerLog(nome).then((r) => (r.ok ? setTexto(r.valor) : setErro(r.erro)))
  }, [nome])

  const filtradas = useMemo(() => {
    if (texto === null) return []
    const linhas = texto.split(/\r?\n/)
    const nivelDe = niveisDasLinhas(linhas)
    const termo = busca.trim().toLowerCase()
    return linhas.filter(
      (l, i) => niveis.includes(nivelDe[i]) && (!termo || l.toLowerCase().includes(termo))
    )
  }, [texto, busca, niveis])

  if (texto === null) return erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={6} />

  const visiveis = filtradas.slice(-MAX_LINHAS)
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Campo
          type="search"
          aria-label={t('telaRegistro.buscarNoLog')}
          placeholder={t('telaRegistro.buscar')}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-64"
        />
        {NIVEIS.map((n) => (
          <CaixaSelecao
            key={n}
            marcada={niveis.includes(n)}
            aoMudar={(sim) => setNiveis((v) => (sim ? [...v, n] : v.filter((x) => x !== n)))}
          >
            {n}
          </CaixaSelecao>
        ))}
        <div className="ml-auto flex gap-2">
          <Botao
            tamanho="pequeno"
            variante="primario"
            onClick={() => {
              void window.api.copiar(filtradas.join('\n'))
              setCopiado(true)
              setTimeout(() => setCopiado(false), 1500)
            }}
          >
            {copiado ? t('telaRegistro.copiado') : t('telaRegistro.copiar')}
          </Botao>
          <Botao tamanho="pequeno" onClick={download.baixar}>
            {t('telaRegistro.baixar')}
          </Botao>
        </div>
      </div>
      {download.erro && <MensagemErro erro={download.erro} />}
      <p className="text-xs text-muted">
        {filtradas.length.toLocaleString(idiomaAtual())} {t('telaRegistro.linhas')}
        {filtradas.length > MAX_LINHAS &&
          t('telaRegistro.mostrandoAsUltimas', {
            toLocaleString: MAX_LINHAS.toLocaleString(idiomaAtual())
          })}
      </p>
      <pre className="min-h-0 flex-1 overflow-auto bg-console p-3 font-mono text-meta leading-5 whitespace-pre-wrap break-all">
        <ArteHubSquare onde="registro" />
        {visiveis.map((l, i) => (
          <div key={i} className={corDaLinha(l)}>
            {l || ' '}
          </div>
        ))}
      </pre>
    </>
  )
}

function Travamento({ nome }: { nome: string }): React.JSX.Element {
  const [relatorio, setRelatorio] = useState<RelatorioTravamento | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const download = useBaixar('travamentos', nome)

  useEffect(() => {
    window.api.lerTravamento(nome).then((r) => (r.ok ? setRelatorio(r.valor) : setErro(r.erro)))
  }, [nome])

  if (!relatorio) return erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={6} />
  return (
    <>
      {relatorio.causa ? (
        <Aviso tipo="atencao">
          <span>
            <strong>{t('telaRegistro.causaProvavel')}</strong> {relatorio.causa}
          </span>
        </Aviso>
      ) : (
        <p className="text-meta text-muted">{t('telaRegistro.naoDeuParaIdentificarA')}</p>
      )}
      <div className="flex justify-end gap-2">
        <Botao
          tamanho="pequeno"
          variante="primario"
          onClick={() => void window.api.copiar(relatorio.texto)}
        >
          {t('telaRegistro.copiar')}
        </Botao>
        <Botao tamanho="pequeno" onClick={download.baixar}>
          {t('telaRegistro.baixar')}
        </Botao>
      </div>
      {download.erro && <MensagemErro erro={download.erro} />}
      <pre className="min-h-0 flex-1 overflow-auto bg-console p-3 font-mono text-meta leading-5 whitespace-pre-wrap break-all text-console-muted">
        {relatorio.texto}
      </pre>
    </>
  )
}
