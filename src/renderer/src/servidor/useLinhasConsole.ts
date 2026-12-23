import { useEffect, useRef, useState } from 'react'
import type { LinhaConsole } from '../../../shared/tipos'

const LIMITE = 5000

// Junta linhas novas sem repetir as que já estão na tela (cada linha tem um número).
function juntar(atuais: LinhaConsole[], novas: LinhaConsole[]): LinhaConsole[] {
  const ultima = atuais.at(-1)?.n ?? -1
  return [...atuais, ...novas.filter((l) => l.n > ultima)].slice(-LIMITE)
}

// As linhas do console: o histórico do processo principal e as que chegam. Só as linhas que
// chegam depois do histórico entram com fade (seção 8). "chegadas" guarda os horários do último
// segundo, para saber se estão chegando rápido demais.
// Passo 75: "ouvir" false quando outro componente já ouve (o console de TV passa as linhas dele).
export function useLinhasConsole(ouvir = true): {
  linhas: LinhaConsole[]
  ultimaDoHistorico: number
  chegadas: React.RefObject<number[]>
} {
  const [linhas, setLinhas] = useState<LinhaConsole[]>([])
  const [ultimaDoHistorico, setUltimaDoHistorico] = useState(Infinity)
  const chegadas = useRef<number[]>([])
  useEffect(() => {
    if (!ouvir) return
    const parar = window.api.aoReceberConsole((novas) => {
      const agora = performance.now()
      chegadas.current = [
        ...chegadas.current.filter((t) => agora - t < 1000),
        ...novas.map(() => agora)
      ]
      setLinhas((l) => juntar(l, novas))
    })
    window.api.lerConsole().then((c) => {
      setUltimaDoHistorico(c.historico.at(-1)?.n ?? -1)
      setLinhas((l) => juntar(c.historico, l))
    })
    return parar
  }, [ouvir])
  return { linhas, ultimaDoHistorico, chegadas }
}
