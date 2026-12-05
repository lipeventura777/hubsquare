import { useEffect, useState } from 'react'
import { LARGURA_DA_ARTE, linhasDaArte } from '../../../shared/arteMarcaRegras'
import { t } from '../../../shared/i18n'

const LINHAS = linhasDaArte()

// O nome HubSquare em arte de texto no topo dos consoles (console do servidor, Painel e Registro
// de eventos), como um terminal mostra o nome ao abrir. A arte é decoração (aria-hidden); a
// legenda embaixo diz o nome e a versão. A fonte encolhe para a arte caber na caixa sem quebrar.
export function ArteHubSquare({ onde }: { onde: 'console' | 'registro' }): React.JSX.Element {
  const [versao, setVersao] = useState('')
  useEffect(() => {
    void window.api.versaoDoApp().then(setVersao)
  }, [])

  return (
    <div className="@container mb-3 select-none">
      <div
        aria-hidden="true"
        className="overflow-hidden leading-none whitespace-pre"
        // Cada caractere da fonte monoespaçada tem uns 0,6 em de largura.
        style={{ fontSize: `min(13px, calc(100cqi / ${LARGURA_DA_ARTE * 0.6}))` }}
      >
        {LINHAS.map((linha, i) => (
          <div key={i}>
            {linha.map((p, j) => (
              <span
                key={j}
                style={{
                  color: `var(--arte-${p.cor})`,
                  background: p.fundo ? `var(--arte-${p.fundo})` : undefined
                }}
              >
                {p.texto}
              </span>
            ))}
          </div>
        ))}
      </div>
      {versao && (
        <p className="mt-2 whitespace-normal text-console-muted">
          {onde === 'console'
            ? t('arte.legendaConsole', { versao })
            : t('arte.legendaRegistro', { versao })}
        </p>
      )}
    </div>
  )
}
