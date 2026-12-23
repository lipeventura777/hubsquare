import { useEffect, useState } from 'react'
import type { ModoApp } from '../../../shared/modoRegras'
import { SecaoAparencia } from '../aparencia/TelaAparencia'
import { GrupoSobre } from '../aparencia/AbaSobre'
import { BotaoRelatar } from '../componentes/RelatarProblema'
import { GrupoJava } from '../componentes/Javas'
import { BotaoRelatorio } from '../componentes/RelatorioErro'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useIrAoGrupo } from '../componentes/contextosConfiguracoes'
import { SecaoJogo, SecaoPastas } from '../playsquare/ConteudoDoJogo'
import { AcoesDoApp } from '../registro/TelaRegistro'
import { AjusteAtualizacoes, AjusteVersaoApp } from './AjusteAtualizacoes'
import { ContaMicrosoft } from './OpcoesAvancadas'
import { Botao } from '../componentes/ui'
import { reverOTour } from '../estrutura/navegar'
import { t } from '../../../shared/i18n'

// Passo 57: o corpo de cada seção das Configurações do app (ESPEC-UI seção 2). "grupo" é o sub de
// um endereço antigo (Aparência › Idioma, Ajuda e problemas › Sobre): a seção rola até ele.
export function SecaoDoApp({ secao, grupo }: { secao: string; grupo?: string }): React.JSX.Element {
  switch (secao) {
    case 'Jogo':
      return <SecaoJogo />
    case 'Pastas e downloads':
      return <SecaoPastas />
    case 'Conta Microsoft':
      return <ContaMicrosoft />
    case 'Atualizações':
      return <SecaoAtualizacoes />
    case 'Ajuda e problemas':
      return <SecaoAjuda grupo={grupo} />
    default:
      return <SecaoAparencia key={grupo} grupo={grupo} />
  }
}

function SecaoAtualizacoes(): React.JSX.Element {
  const [modo, setModo] = useState<ModoApp | null>(null)
  useEffect(() => {
    window.api.estadoModo().then((r) => r.ok && setModo(r.valor.modo))
  }, [])
  return (
    <CorpoDeConfiguracoes>
      <GrupoConfig>
        <AjusteVersaoApp />
        {modo === 'completo' && <AjusteAtualizacoes />}
      </GrupoConfig>
      <GrupoJava />
    </CorpoDeConfiguracoes>
  )
}

function SecaoAjuda({ grupo }: { grupo?: string }): React.JSX.Element {
  useIrAoGrupo(grupo)
  return (
    <CorpoDeConfiguracoes>
      <GrupoConfig titulo={t('configuracoes.ajuda')} id="Ajuda">
        <LinhaConfig
          testid="opcao-relatar"
          rotulo={t('relatar.relatarProblema')}
          explicacao={t('relatar.sobreExplicacao')}
        >
          <BotaoRelatar />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-relatorio"
          rotulo={t('configuracoes.relatorioDeErro')}
          explicacao={t('conteudoDoJogo.algoDeuErradoORelatorio')}
        >
          <BotaoRelatorio />
        </LinhaConfig>
        <LinhaConfig testid="opcao-tour" rotulo={t('tour.rever')}>
          <Botao onClick={reverOTour}>{t('tour.comecar')}</Botao>
        </LinhaConfig>
      </GrupoConfig>
      <GrupoConfig titulo={t('configuracoes.acoesDoApp')} id="Ações do app">
        <LinhaConfig
          testid="opcao-acoes-do-app"
          rotulo={t('configuracoes.acoesDoAppRotulo')}
          explicacao={t('configuracoes.acoesDoAppExplicacao')}
          largo
        >
          <AcoesDoApp />
        </LinhaConfig>
      </GrupoConfig>
      <GrupoSobre />
    </CorpoDeConfiguracoes>
  )
}
