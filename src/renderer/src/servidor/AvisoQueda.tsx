import { useEffect, useState } from 'react'
import type { QuedaServidor } from '../../../shared/tipos'
import { hora, t } from '../../../shared/i18n'
import { Aviso, Botao } from '../componentes/ui'
import { irParaRota } from '../estrutura/navegar'

// Passo 64, B5: na Visão geral, o que aconteceu na última queda. "Ver o motivo" abre o relatório
// de travamento quando o Java escreveu um; se não, o console. Some quando a pessoa liga.
export function AvisoQueda(): React.JSX.Element | null {
  const [queda, setQueda] = useState<QuedaServidor | null>(null)
  useEffect(() => {
    window.api.lerQueda().then((r) => r.ok && setQueda(r.valor))
    return window.api.aoMudarQueda(setQueda)
  }, [])
  if (!queda) return null
  const h = hora(queda.quando)
  const texto = {
    esperando: t('religar.esperando', { hora: h }),
    religou: t('religar.religou', { hora: h }),
    parou: t('religar.parou', { hora: h }),
    naoReligou: t('religar.naoReligou', { hora: h })
  }[queda.resultado]
  return (
    <div data-testid="aviso-queda">
      <Aviso tipo={queda.resultado === 'religou' ? 'sucesso' : 'atencao'}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span>{texto}</span>
          {queda.motivo && <span className="text-texto-suave">{queda.motivo}</span>}
        </span>
        <Botao
          tamanho="pequeno"
          onClick={() =>
            irParaRota({
              pagina: 'Servidor',
              aba: 'Console',
              secao: queda.relatorio ? 'Relatórios de travamento' : 'Ao vivo'
            })
          }
        >
          {t('religar.verMotivo')}
        </Botao>
        {queda.resultado !== 'esperando' && (
          <Botao tamanho="pequeno" onClick={() => void window.api.dispensarQueda()}>
            {t('religar.entendi')}
          </Botao>
        )}
      </Aviso>
    </div>
  )
}
