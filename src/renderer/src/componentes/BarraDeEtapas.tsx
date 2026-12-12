import { IconeOk } from '../icones'
import { t as tx } from '../../../shared/i18n'

// Quadrados numerados ligados por uma linha (seção 6.10): atual e concluídas em --accent.
export function BarraDeEtapas({
  etapa,
  etapas
}: {
  etapa: number
  etapas: readonly string[]
}): React.JSX.Element {
  return (
    <ol className="flex items-start" aria-label={tx('barraDeEtapas.etapas')}>
      {etapas.map((nome, i) => {
        const feita = i < etapa
        const atual = i === etapa
        return (
          <li key={nome} className="flex flex-1 items-start last:flex-none">
            <div className="flex w-20 flex-col items-center gap-1">
              <span
                aria-current={atual ? 'step' : undefined}
                className={`flex h-8 w-8 items-center justify-center text-meta font-bold ${
                  feita || atual ? 'bg-accent text-accent-text' : 'bg-panel-2 text-muted'
                }`}
              >
                {feita ? <IconeOk className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`text-xs ${atual ? 'font-bold' : 'text-muted'}`}>{nome}</span>
            </div>
            {i < etapas.length - 1 && (
              <span
                aria-hidden="true"
                className={`mt-4 h-0.5 flex-1 ${feita ? 'bg-accent' : 'bg-panel-2'}`}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
