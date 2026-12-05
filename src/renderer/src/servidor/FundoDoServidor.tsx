import { useEffect, useRef, useState } from 'react'
import type { ErroTela, FundoDoServidor } from '../../../shared/tipos'
import { fundoDoServidor, type FundoServidor } from '../../../shared/fundoRegras'
import { PainelFundo, useImagensFundo } from '../fundo/EscolherFundo'
import { classesBotao } from '../componentes/estilos'
import { MensagemErro } from '../componentes/MensagemErro'
import { LinhaConfig } from '../componentes/ListaConfiguracoes'
import { Menu } from '../componentes/ui'
import { EVENTO_FUNDO_SERVIDOR } from '../estrutura/navegar'
import { useAparencia } from '../aparencia/useAparencia'
import { t } from '../../../shared/i18n'

// Fase V10: fundo próprio do servidor no tema Minecraft. Até o Passo 57 o botão ficava no banner
// da Visão geral; o Passo 58 tirou o banner e a escolha veio para Configurações › Geral.
export function LinhaFundoDoServidor({ nome }: { nome: string }): React.JSX.Element | null {
  const { definirFundoTela } = useAparencia()
  const [fundo, setFundo] = useState<FundoDoServidor | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const imgs = useImagensFundo()
  const salvar = useRef<NodeJS.Timeout | undefined>(undefined)

  useEffect(() => {
    window.api.fundoDoServidor().then((r) => (r.ok ? setFundo(r.valor) : setErro(r.erro)))
    return () => clearTimeout(salvar.current)
  }, [])

  // Mostra na hora (o fundo da janela acompanha) e guarda: botão na hora, ajustes ao parar de mexer.
  function definir(escolha: FundoServidor | null, imediato = true): void {
    if (!fundo) return
    const instalacao = fundo.temInstalacao ? fundo.instalacao : undefined
    setFundo({ ...fundo, escolha, efetivo: fundoDoServidor(escolha, instalacao) })
    definirFundoTela(fundoDoServidor(escolha, instalacao))
    clearTimeout(salvar.current)
    salvar.current = setTimeout(
      async () => {
        const r = await window.api.definirFundoServidor(escolha)
        setErro(r.ok ? null : r.erro)
        window.dispatchEvent(new Event(EVENTO_FUNDO_SERVIDOR))
      },
      imediato ? 0 : 300
    )
  }

  if (!fundo) return erro ? <MensagemErro erro={erro} /> : null
  return (
    <LinhaConfig
      testid="opcao-fundo-servidor"
      rotulo={t('banner.fundoDoServidor')}
      explicacao={
        <>
          {t('configuracoes.fundoServidorExplicacao')}
          {erro && <MensagemErro erro={erro} />}
        </>
      }
    >
      <Menu
        rotulo={t('banner.trocarOFundo')}
        classeBotao={classesBotao('secundario')}
        painel={
          <PainelFundo
            titulo={t('banner.fundoDe', { nome })}
            rotulo={t('banner.fundoDoServidor')}
            atual={fundo.escolha}
            instalacao={fundo.temInstalacao ? fundo.instalacao : undefined}
            definir={definir}
            imgs={imgs}
          />
        }
      >
        {t('banner.fundo')}
      </Menu>
    </LinhaConfig>
  )
}
