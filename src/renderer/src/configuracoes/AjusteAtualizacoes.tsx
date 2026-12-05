import { useEffect, useState } from 'react'
import type { AjustesApp } from '../../../shared/tipos'
import { Interruptor } from '../componentes/ui'
import { Esqueleto } from '../componentes/movimento'
import { LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { t } from '../../../shared/i18n'

// Configurações › Atualizações (Passo 57). "Verificar atualizações automaticamente" (ligado por
// padrão) confere o software do servidor, os mods e o modpack: só no modo completo, como antes
// (ficava em Opções › Gerais, que o modo amigo não tem).
export function AjusteAtualizacoes(): React.JSX.Element {
  const [ajustes, setAjustes] = useState<AjustesApp | null>(null)
  const avisar = useAvisarSalvo()

  useEffect(() => {
    window.api.lerAjustes().then((r) => r.ok && setAjustes(r.valor))
  }, [])

  if (!ajustes) return <Esqueleto linhas={1} />
  return (
    <LinhaConfig
      testid="opcao-verificar-atualizacoes"
      rotulo={t('ajusteAtualizacoes.verificarAtualizacoesAutomaticamente')}
      explicacao={t('ajusteAtualizacoes.aoAbrirOAppE')}
    >
      <Interruptor
        rotulo={t('ajusteAtualizacoes.verificarAtualizacoesAutomaticamente')}
        ligado={ajustes.verificarAtualizacoes}
        aoMudar={async (v) => {
          const r = await window.api.salvarAjustes({ verificarAtualizacoes: v })
          if (r.ok) {
            setAjustes(r.valor)
            avisar()
          }
        }}
      />
    </LinhaConfig>
  )
}

// "Atualizar o HubSquare automaticamente" (Fase M2, ligado por padrão). Vale para o app todo.
export function AjusteVersaoApp(): React.JSX.Element {
  const [ligado, setLigado] = useState<boolean | null>(null)
  const avisar = useAvisarSalvo()
  useEffect(() => {
    window.api.avisoVersaoLigado().then((r) => r.ok && setLigado(r.valor))
  }, [])
  if (ligado === null) return <Esqueleto linhas={1} />
  return (
    <LinhaConfig
      testid="opcao-atualizar-app"
      rotulo={t('ajusteAtualizacoes.avisarQuandoSairVersaoNova')}
      explicacao={t('ajusteAtualizacoes.aoAbrirOAppE2')}
    >
      <Interruptor
        rotulo={t('ajusteAtualizacoes.avisarQuandoSairVersaoNova')}
        ligado={ligado}
        aoMudar={async (v) => {
          const r = await window.api.ligarAvisoVersao(v)
          if (r.ok) {
            setLigado(r.valor)
            avisar()
          }
        }}
      />
    </LinhaConfig>
  )
}
