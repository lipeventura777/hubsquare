import { createContext, useContext, useEffect } from 'react'

// Passo 57: contextos e ganchos da lista de configurações (ListaConfiguracoes.tsx).

// Ids do rótulo e da explicação da LinhaConfig em volta. Os controles da casa (ui.tsx) usam para
// aria-labelledby (quando não têm rótulo próprio) e aria-describedby.
export const LinhaContexto = createContext<{ rotulo: string; explicacao?: string } | null>(null)

// "Salvo" discreto ao lado do título da seção, depois de uma opção que salva na hora.
export const SalvoContexto = createContext<() => void>(() => {})
export const useAvisarSalvo = (): (() => void) => useContext(SalvoContexto)

// Rola até o grupo pedido pela rota antiga (sub) e põe o foco nele.
export function useIrAoGrupo(grupo: string | undefined, pronto = true): void {
  useEffect(() => {
    if (!grupo || !pronto) return
    const alvo = document.querySelector<HTMLElement>(`[data-grupo="${CSS.escape(grupo)}"]`)
    alvo?.scrollIntoView({ block: 'start' })
    alvo?.focus({ preventScroll: true })
  }, [grupo, pronto])
}
