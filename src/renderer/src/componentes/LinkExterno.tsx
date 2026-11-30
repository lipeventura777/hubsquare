import { useEffect, useState } from 'react'
import { Dialogo } from './ui'
import { t } from '../../../shared/i18n'

// Passo 35: link para um domínio que o app não conhece. O processo principal guarda o endereço e
// manda só o domínio; aqui a pessoa escolhe Abrir ou Cancelar. Fica montado uma vez (main.tsx).
export function LinkExternoGlobal(): React.JSX.Element | null {
  const [dominio, setDominio] = useState<string | null>(null)
  useEffect(() => window.api.aoLinkExterno(setDominio), [])

  function responder(abrir: boolean): void {
    setDominio(null)
    void (abrir ? window.api.abrirLinkExterno() : window.api.cancelarLinkExterno())
  }

  if (dominio === null) return null
  return (
    <Dialogo
      aberto
      titulo={t('linkExterno.titulo')}
      aoCancelar={() => responder(false)}
      acao={{ rotulo: t('linkExterno.abrir'), aoClicar: () => responder(true) }}
    >
      <div className="flex flex-col gap-3 text-[13px]">
        <p>{t('linkExterno.explicacao')}</p>
        <p>
          {t('linkExterno.dominio')}:{' '}
          <code className="break-all font-mono font-bold">{dominio}</code>
        </p>
      </div>
    </Dialogo>
  )
}
