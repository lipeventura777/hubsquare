import { useEffect, useState } from 'react'
import type { ErroTela } from '../../../shared/tipos'
import type { ModoApp } from '../../../shared/modoRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { Botao } from '../componentes/ui'
import { Esqueleto } from '../componentes/movimento'
import { LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { avisarModo } from '../estrutura/navegar'
import { t } from '../../../shared/i18n'

// Configurações › Avançado › Modo do app (Fase M6; linha desde o Passo 57). Trocar só muda a tela e os serviços do ServSquare:
// nenhum servidor, backup ou configuração é apagado. Voltar ao amigo só com o servidor desligado.
export function ModoDoApp(): React.JSX.Element {
  const [modo, setModo] = useState<ModoApp | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const avisar = useAvisarSalvo()
  useEffect(() => {
    window.api.estadoModo().then((r) => r.ok && setModo(r.valor.modo))
  }, [])
  if (!modo) return <Esqueleto linhas={1} />

  async function trocar(novo: ModoApp): Promise<void> {
    setOcupado(true)
    const r = await window.api.escolherModoApp(novo)
    setOcupado(false)
    if (!r.ok) return setErro(r.erro)
    setErro(null)
    setModo(novo)
    avisar()
    avisarModo(r.valor)
  }

  return (
    <LinhaConfig
      testid="opcao-modo-do-app"
      rotulo={t('modoDoApp.modoDoApp')}
      explicacao={
        <>
          {modo === 'amigo' ? t('modoDoApp.voceEstaUsandoSoO') : t('modoDoApp.voceEstaUsandoOApp')}{' '}
          {t('modoDoApp.trocarNaoApagaNadaSeus')}
          {erro && <MensagemErro erro={erro} />}
        </>
      }
    >
      {modo === 'amigo' ? (
        <Botao variante="primario" disabled={ocupado} onClick={() => void trocar('completo')}>
          {t('modoDoApp.tambemQueroHospedarServidores')}
        </Botao>
      ) : (
        <Botao disabled={ocupado} onClick={() => void trocar('amigo')}>
          {t('modoDoApp.usarSoOPlaysquareModo')}
        </Botao>
      )}
    </LinhaConfig>
  )
}
