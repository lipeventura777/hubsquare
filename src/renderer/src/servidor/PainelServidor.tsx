import { useEffect, useState } from 'react'
import type { EstadoServidor, ErroTela, InfoServidor, Resultado } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { PaginaAjustes } from '../componentes/ui'
import { Backups } from './Backups'
import { Console } from './Console'
import { VisaoGeral } from './VisaoGeral'

// Página do servidor: Visão geral (Passo 58), Console (tela cheia) e Backups.
export function PainelServidor({
  info,
  aba
}: {
  info: InfoServidor
  aba: string
}): React.JSX.Element {
  const [estado, setEstado] = useState<EstadoServidor>('desligado')
  const [erro, setErro] = useState<ErroTela | null>(null)
  const ligarDesligar = (): Promise<void> =>
    executar(estado === 'desligado' ? window.api.ligar : window.api.desligar)

  useEffect(() => {
    window.api.lerConsole().then((c) => setEstado(c.estado))
    return window.api.aoMudarEstado((a) => {
      setEstado(a.estado)
      if (a.erro) setErro(a.erro)
    })
  }, [])

  async function executar(acao: () => Promise<Resultado<void>>): Promise<void> {
    setErro(null)
    const r = await acao()
    if (!r.ok) setErro(r.erro)
  }

  if (aba === 'Backups') {
    return (
      <PaginaAjustes largo>
        <Backups estado={estado} />
      </PaginaAjustes>
    )
  }

  if (aba === 'Console') {
    return (
      <div className="coluna-pagina flex min-h-0 flex-1 flex-col gap-3 py-6">
        {erro && <MensagemErro erro={erro} />}
        <Console estado={estado} aoErro={setErro} />
      </div>
    )
  }

  return (
    <VisaoGeral
      info={info}
      estado={estado}
      erroAoLigar={erro}
      aoLigar={() => void ligarDesligar()}
    />
  )
}
