import { useEffect, useState } from 'react'
import type { ErroTela, MotivoTravou } from '../../../shared/tipos'
import { Dialogo } from '../componentes/ui'
import { MensagemErro } from '../componentes/MensagemErro'
import { t } from '../../../shared/i18n'

// Passo 64: o Java não fechou 60 s depois do "stop" e alguém parou de esperar por ele (sair do
// app ou a automação). Aparece em qualquer tela, com o mesmo Forçar do cabeçalho. Continuar
// esperando só fecha o aviso; ele volta se a pessoa tentar sair de novo.
export function JavaTravado(): React.JSX.Element {
  const [motivo, setMotivo] = useState<MotivoTravou | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  useEffect(() => {
    // Janela aberta de novo enquanto o app espera para sair: lê o que já aconteceu.
    window.api.lerConsole().then((c) => {
      if (c.estado === 'desligando' && c.travou) setMotivo(c.travou)
    })
    return window.api.aoMudarEstado((a) => {
      setMotivo(a.estado === 'desligando' && a.travou ? a.travou : null)
      if (a.estado !== 'desligando') setErro(null)
    })
  }, [])
  const sair = motivo === 'sair'
  return (
    <Dialogo
      aberto={motivo !== null}
      titulo={sair ? t('javaTravado.tituloSair') : t('javaTravado.tituloAutomacao')}
      rotuloCancelar={t('javaTravado.esperar')}
      aoCancelar={() => setMotivo(null)}
      acao={{
        rotulo: t('barraDeAcao.forcar'),
        variante: 'perigo',
        aoClicar: async () => {
          const r = await window.api.forcarDesligamento()
          if (r.ok) setMotivo(null)
          else setErro(r.erro)
        }
      }}
    >
      <div data-testid="java-travado" className="flex flex-col gap-3">
        <p className="text-corpo">
          {sair ? t('javaTravado.textoSair') : t('javaTravado.textoAutomacao')}
        </p>
        <p className="text-corpo">{t('barraDeAcao.forcarAviso')}</p>
        {erro && <MensagemErro erro={erro} />}
      </div>
    </Dialogo>
  )
}
