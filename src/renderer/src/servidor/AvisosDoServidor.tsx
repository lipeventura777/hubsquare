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
      <p className="mb-3 max-w-[65ch] text-meta text-muted">
        {t('avisosDoServidor.modsDesativadosTexto')}
      </p>
      {erro && (
        <div className="mb-3">
          <MensagemErro erro={erro} />
        </div>
      )}
      <ul className="flex flex-col divide-y divide-linha text-meta">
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

export function AvisoOnlineMode({ info }: { info: InfoServidor }): React.JSX.Element | null {
  const [aviso, setAviso] = useState<AvisoOnline | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => {
    window.api.avisoOnline().then((r) => r.ok && setAviso(r.valor))
  }, [info.id])

  if (!aviso?.mostrar) return null
  return (
    <div className="flex flex-col gap-2">
      {erro && <MensagemErro erro={erro} />}
      <Aviso tipo="atencao">
        <p className="flex-1">{t('avisosDoServidor.onlineTexto')}</p>
        <Botao
          tamanho="pequeno"
          onClick={async () => {
            const r = await window.api.esconderAvisoOnline()
            if (!r.ok) return setErro(r.erro)
            setAviso({ mostrar: false })
          }}
        >
          {t('avisosDoServidor.entendi')}
        </Botao>
      </Aviso>
    </div>
  )
}
