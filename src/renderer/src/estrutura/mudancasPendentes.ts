import { useEffect, useId } from 'react'

// Passo 57: grupos de configurações com campos que ainda não foram salvos. Ao sair do lugar, o app
// pergunta antes (Janela, em App.tsx). Cada grupo avisa se está "sujo" e sai da lista ao desmontar.
const sujos = new Set<string>()

export function useMudancasPendentes(sujo: boolean): void {
  const id = useId()
  useEffect(() => {
    if (sujo) sujos.add(id)
    else sujos.delete(id)
    return () => {
      sujos.delete(id)
    }
  }, [id, sujo])
}

export const temMudancasPendentes = (): boolean => sujos.size > 0
export const descartarMudancasPendentes = (): void => sujos.clear()
