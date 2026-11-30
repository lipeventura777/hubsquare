import { useCallback, useEffect, useState } from 'react'
import type {
  AvisoOnline,
  ErroTela,
  EstadoServidor,
  InfoServidor,
  ModDesativado
} from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { CardPainel } from '../componentes/paineis'
import { Aviso, Botao } from '../componentes/ui'
import { t } from '../../../shared/i18n'

// Avisos do Painel (passo 41): os mods do modpack que o app pôs de lado e o online-mode=false.
// Os dois só aparecem quando há o que mostrar e nenhum liga, desliga ou apaga nada sozinho.

const MOTIVOS: Record<ModDesativado['motivo'], () => string> = {
  classeDeCliente: () => t('p.quarentena.motivoClasseDeCliente'),
  travou: () => t('p.quarentena.motivoTravou')
}

export function CardModsDesativados({
  estado,
  info
}: {
  estado: EstadoServidor
  info: InfoServidor
}): React.JSX.Element | null {
  const [itens, setItens] = useState<ModDesativado[]>([])
  const [erro, setErro] = useState<ErroTela | null>(null)
  const desligado = estado === 'desligado'

  const ler = useCallback(
    () => window.api.modsDesativados().then((r) => r.ok && setItens(r.valor)),
    []
  )
  // Lê de novo quando o estado muda (o app pode ter posto um mod de lado enquanto tentava ligar).
  useEffect(() => {
    window.api.modsDesativados().then((r) => r.ok && setItens(r.valor))
  }, [estado, info.id])

  if (!itens.length) return null
  return (
    <CardPainel titulo={t('avisosDoServidor.modsDesativadosTitulo')} className="anim-item">
      <p className="mb-3 max-w-[65ch] text-[13px] text-muted">
        {t('avisosDoServidor.modsDesativadosTexto')}
      </p>
      {erro && (
        <div className="mb-3">
          <MensagemErro erro={erro} />
        </div>
      )}
      <ul className="flex flex-col divide-y divide-linha text-[13px]">
        {itens.map((m) => (
          <li key={m.arquivo} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <b className="break-all">{m.arquivo}</b>
              <span className="block text-muted">{MOTIVOS[m.motivo]()}</span>
              {m.linha && <code className="block break-all text-xs text-muted">{m.linha}</code>}
            </span>
            <Botao
              tamanho="pequeno"
              disabled={!desligado}
              title={desligado ? undefined : t('avisosDoServidor.desligueParaDevolver')}
              aria-label={t('avisosDoServidor.devolverArquivo', { arquivo: m.arquivo })}
              onClick={async () => {
                const r = await window.api.devolverMod(m.arquivo)
                if (!r.ok) setErro(r.erro)
                else setErro(null)
                await ler()
              }}
            >
              {t('avisosDoServidor.devolver')}
            </Botao>
          </li>
        ))}
      </ul>
    </CardPainel>
  )
}

export function AvisoOnlineMode({
  estado,
  info
}: {
  estado: EstadoServidor
  info: InfoServidor
}): React.JSX.Element | null {
  const [aviso, setAviso] = useState<AvisoOnline | null>(null)
  const [fechado, setFechado] = useState(false)
  const [feito, setFeito] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => {
    window.api.avisoOnline().then((r) => r.ok && setAviso(r.valor))
  }, [info.id, estado])

  if (feito) return <Aviso tipo="sucesso">{feito}</Aviso>
  if (!aviso?.mostrar || fechado) return null
  return (
    <div className="flex flex-col gap-2">
      {erro && <MensagemErro erro={erro} />}
      <Aviso tipo="atencao">
        <p className="flex-1">{t('avisosDoServidor.onlineTexto')}</p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Botao
            tamanho="pequeno"
            variante="primario"
            onClick={async () => {
              const r = await window.api.ligarVerificacaoDeConta()
              if (!r.ok) return setErro(r.erro)
              setErro(null)
              setFeito(
                aviso.ligado
                  ? t('avisosDoServidor.verificacaoLigadaReinicie')
                  : t('avisosDoServidor.verificacaoLigada')
              )
            }}
          >
            {t('avisosDoServidor.ligarVerificacao')}
          </Botao>
          <Botao
            tamanho="pequeno"
            onClick={async () => {
              const r = await window.api.esconderAvisoOnline()
              if (!r.ok) return setErro(r.erro)
              setFechado(true)
            }}
          >
            {t('avisosDoServidor.naoVerDeNovo')}
          </Botao>
          <Botao tamanho="pequeno" onClick={() => setFechado(true)}>
            {t('avisosDoServidor.fechar')}
          </Botao>
        </div>
      </Aviso>
    </div>
  )
}
