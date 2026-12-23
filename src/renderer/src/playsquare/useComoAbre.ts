import { useEffect, useState } from 'react'
import type { ContaTela } from '../../../shared/tipos'
import { comoOJogoAbre } from '../../../shared/instanciasRegras'

// A conta e a opção "Abrir o jogo pelo launcher oficial": as mesmas entradas do jogar() do
// processo principal, para a frase de como o JOGAR vai abrir.
export function useComoAbre(): { conta: ContaTela | null; abre: 'direto' | 'launcher' } {
  const [conta, setConta] = useState<ContaTela | null>(null)
  const [sempreLauncher, setSempreLauncher] = useState(false)
  useEffect(() => {
    window.api.contaEstado().then((r) => r.ok && setConta(r.valor))
    window.api
      .lerAjustesJogo()
      .then((r) => r.ok && setSempreLauncher(r.valor.sempreLauncherOficial))
  }, [])
  return { conta, abre: comoOJogoAbre(conta?.estado ?? null, sempreLauncher) }
}
