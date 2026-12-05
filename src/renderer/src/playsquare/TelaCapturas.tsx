import { useCallback, useEffect, useState } from 'react'
import type { Captura, ErroTela } from '../../../shared/tipos'
import { IconeCaptura } from '../icones'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, Dialogo, EstadoVazio } from '../componentes/ui'
import { t, idiomaAtual } from '../../../shared/i18n'

// Página da instalação › Capturas (Fase P5, DESIGN.md seção 6.1.6): os prints (F2) da pasta
// screenshots da instalação aberta, com visualização grande, copiar, abrir pasta, apagar (com
// confirmação; vai para a Lixeira) e "Usar como fundo" da instalação.

const dataHora = new Intl.DateTimeFormat(idiomaAtual(), { dateStyle: 'short', timeStyle: 'short' })

export function TelaCapturas({ instalacaoId }: { instalacaoId?: string }): React.JSX.Element {
  const [lista, setLista] = useState<Captura[] | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [aberta, setAberta] = useState<Captura | null>(null)

  // Sem instalação aberta não há prints para mostrar (null no processo principal é "todas").
  const carregar = useCallback(async (): Promise<void> => {
    if (!instalacaoId) return setLista([])
    const r = await window.api.listarCapturas(instalacaoId)
    if (r.ok) setLista(r.valor)
    else setErro(r.erro)
  }, [instalacaoId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura dos prints
    void carregar()
  }, [carregar])

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="coluna-pagina flex flex-col gap-4 py-8">
        <p className="text-meta text-muted">{t('telaCapturas.osPrintsQueVoceTira')}</p>
        {erro && <MensagemErro erro={erro} />}
        {lista === null ? (
          <Esqueleto linhas={4} />
        ) : !lista.length ? (
          <EstadoVazio
            icone={<IconeCaptura />}
            titulo={t('telaCapturas.nenhumPrintAinda')}
            texto={t('telaCapturas.noJogoAperteF2Para')}
          />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
            {lista.map((c) => (
              <button
                key={`${c.instalacaoId}/${c.nome}`}
                type="button"
                onClick={() => setAberta(c)}
                className="group anim-item isolate flex flex-col overflow-hidden border-2 border-linha bg-panel text-left transition-[transform,border-color] duration-(--dur-fast) ease-(--ease-entrada) hover:-translate-y-0.5 hover:border-muted active:translate-y-px"
              >
                <span className="aspect-video overflow-hidden">
                  <img
                    src={c.miniatura}
                    alt={t('telaCapturas.printDe', { instalacao: c.instalacao })}
                    className="h-full w-full object-cover transition-transform duration-(--dur-fast) group-hover:scale-[1.03]"
                  />
                </span>
                <span className="flex flex-col p-2 text-xs">
                  <b className="truncate" title={c.instalacao}>
                    {c.instalacao}
                  </b>
                  <span className="text-muted">{dataHora.format(new Date(c.data))}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {aberta && (
        <VerCaptura
          c={aberta}
          aoFechar={() => setAberta(null)}
          aoMudar={async () => {
            setAberta(null)
            await carregar()
          }}
        />
      )}
    </div>
  )
}

function VerCaptura({
  c,
  aoFechar,
  aoMudar
}: {
  c: Captura
  aoFechar: () => void
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  const [grande, setGrande] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [apagar, setApagar] = useState(false)

  useEffect(() => {
    window.api
      .capturaGrande(c.instalacaoId, c.nome)
      .then((r) => (r.ok ? setGrande(r.valor) : setErro(r.erro)))
  }, [c])

  async function rodar(
    acao: () => Promise<{ ok: true } | { ok: false; erro: ErroTela }>,
    feito: string
  ): Promise<boolean> {
    const r = await acao()
    if (!r.ok) {
      setErro(r.erro)
      return false
    }
    setErro(null)
    setAviso(feito)
    return true
  }

  if (apagar) {
    return (
      <Dialogo
        aberto
        titulo={t('telaCapturas.apagarEstePrint')}
        aoCancelar={() => setApagar(false)}
        acao={{
          rotulo: t('telaCapturas.apagar'),
          variante: 'perigo',
          aoClicar: async () => {
            if (
              await rodar(
                () => window.api.apagarCaptura(c.instalacaoId, c.nome),
                t('telaCapturas.apagado')
              )
            )
              await aoMudar()
          }
        }}
      >
        <p className="text-meta">{t('telaCapturas.oPrintVaiParaA', { nome: c.nome })}</p>
        {erro && <MensagemErro erro={erro} />}
      </Dialogo>
    )
  }

  return (
    <Dialogo
      aberto
      titulo={`${c.instalacao} · ${dataHora.format(new Date(c.data))}`}
      aoCancelar={aoFechar}
      acao={{ rotulo: t('telaCapturas.fechar'), aoClicar: aoFechar }}
    >
      <div className="flex flex-col gap-3">
        <div className="flex min-h-[13.3333rem] items-center justify-center bg-console">
          {grande ? (
            <img
              src={grande}
              alt={t('telaCapturas.printDe', { instalacao: c.instalacao })}
              className="max-h-[60vh] w-full object-contain"
            />
          ) : (
            <img
              src={c.miniatura}
              alt=""
              className="max-h-[60vh] w-full object-contain opacity-60"
            />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Botao
            onClick={() =>
              void rodar(
                () => window.api.copiarCaptura(c.instalacaoId, c.nome),
                t('telaCapturas.copiadoESoColarOnde')
              )
            }
          >
            {t('telaCapturas.copiar')}
          </Botao>
          <Botao
            onClick={() => void rodar(() => window.api.mostrarCaptura(c.instalacaoId, c.nome), '')}
          >
            {t('telaCapturas.abrirPasta')}
          </Botao>
          <Botao
            variante="primario"
            onClick={() =>
              void rodar(
                () => window.api.usarCapturaComoFundo(c.instalacaoId, c.nome),
                t('telaCapturas.agoraEOFundoDa', { instalacao: c.instalacao })
              )
            }
          >
            {t('telaCapturas.usarComoFundo')}
          </Botao>
          <Botao variante="perigo" onClick={() => setApagar(true)}>
            {t('telaCapturas.apagar2')}
          </Botao>
        </div>
        {aviso && <Aviso tipo="sucesso">{aviso}</Aviso>}
        {erro && <MensagemErro erro={erro} />}
      </div>
    </Dialogo>
  )
}
