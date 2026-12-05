import { useEffect, useState } from 'react'
import { LinhaFundoDoServidor } from '../servidor/FundoDoServidor'
import type { ErroTela, EstadoServidor, InfoServidor } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { PaginaAjustes } from '../componentes/ui'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { EditorIcone } from './EditorIcone'
import { OpcoesDoJogo } from './OpcoesDoJogo'
import { ListaDoServidor } from './Whitelist'
import { t } from '../../../shared/i18n'

function useServidorAtual(): {
  info: InfoServidor | null | undefined
  estado: EstadoServidor
  erro: ErroTela | null
} {
  const [info, setInfo] = useState<InfoServidor | null | undefined>(undefined)
  const [estado, setEstado] = useState<EstadoServidor>('desligado')
  const [erro, setErro] = useState<ErroTela | null>(null)
  useEffect(() => {
    window.api.servidorAtual().then((r) => (r.ok ? setInfo(r.valor) : setErro(r.erro)))
    window.api.lerConsole().then((c) => setEstado(c.estado))
    return window.api.aoMudarEstado((aviso) => setEstado(aviso.estado))
  }, [])
  return { info, estado, erro }
}

// Servidor › Configurações › Geral (Passo 57): ícone e as opções do jogo em lista. A verificação de
// atualizações, a conta e o relatório de erro ficaram nas Configurações do app.
export function ConfiguracoesGerais(): React.JSX.Element {
  const { info, estado, erro } = useServidorAtual()
  return (
    <CorpoDeConfiguracoes>
      {erro && <MensagemErro erro={erro} />}
      {info === undefined && !erro && <Esqueleto linhas={4} />}
      {info === null && <p>{t('telaConfiguracoes.nenhumServidorEncontradoCrieUm')}</p>}
      {info && (
        <>
          <GrupoConfig>
            <LinhaConfig
              testid="opcao-icone"
              rotulo={t('telaConfiguracoes.iconeDoServidor')}
              explicacao={t('configuracoes.iconeExplicacao')}
              largo
            >
              <EditorIcone nome={info.nome} />
            </LinhaConfig>
            <LinhaFundoDoServidor nome={info.nome} />
          </GrupoConfig>
          <OpcoesDoJogo estado={estado} nome={info.nome} />
        </>
      )}
    </CorpoDeConfiguracoes>
  )
}

// Jogadores › Whitelist (a lista do servidor, fora das Configurações).
export function TelaConfiguracoes({ aba }: { aba: string }): React.JSX.Element {
  const { info, erro } = useServidorAtual()
  return (
    <PaginaAjustes>
      {erro && <MensagemErro erro={erro} />}
      {info === undefined && !erro && <Esqueleto linhas={4} />}
      {info && aba === 'Whitelist' && <ListaDoServidor lista="whitelist" />}
    </PaginaAjustes>
  )
}
