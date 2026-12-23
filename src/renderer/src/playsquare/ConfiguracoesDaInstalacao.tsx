import { useCallback, useState } from 'react'
import type { ErroTela, Instalacao, LoaderCliente } from '../../../shared/tipos'
import { rascunhoMudou } from '../../../shared/configuracoesRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { Botao, Campo, Slider } from '../componentes/ui'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { useMudancasPendentes } from '../estrutura/mudancasPendentes'
import { irPara } from '../estrutura/navegar'
import { CamposVersao, useLimites } from './TelaInstalacoes'
import { PcFraco } from './PcFraco'
import { t } from '../../../shared/i18n'

// Instalação › Configurações (Passo 57): os campos do diálogo Editar (nome, versão e loader só na
// instalação criada do zero, e memória), salvos pelo mesmo editarInstalacao. O diálogo Editar do
// menu continua. Os ajustes que valem para todas as instalações ficam em Configurações › Jogo.
export function ConfiguracoesDaInstalacao({
  instalacao,
  aoMudar
}: {
  instalacao: Instalacao | null
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  if (!instalacao) {
    return (
      <CorpoDeConfiguracoes>
        <Esqueleto linhas={3} />
      </CorpoDeConfiguracoes>
    )
  }
  return <Campos key={instalacao.id} i={instalacao} aoMudar={aoMudar} />
}

function Campos({
  i,
  aoMudar
}: {
  i: Instalacao
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  const limites = useLimites()
  const avisar = useAvisarSalvo()
  const livre = i.origem.tipo === 'zero'
  const inicial = { nome: i.nome, ram: i.ram, loader: i.loader, versao: i.versao }
  const [salvo, setSalvo] = useState(inicial)
  const [rascunho, setRascunho] = useState(inicial)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const sujo = rascunhoMudou(salvo, rascunho)
  useMudancasPendentes(sujo)
  const mudarVersao = useCallback(
    (loader: LoaderCliente, versao: string) => setRascunho((r) => ({ ...r, loader, versao })),
    []
  )

  async function salvar(): Promise<void> {
    const nome = rascunho.nome.trim()
    if (!nome) return
    setSalvando(true)
    setErro(null)
    const r = await window.api.editarInstalacao(
      i.id,
      livre
        ? { nome, ram: rascunho.ram, loader: rascunho.loader, versao: rascunho.versao }
        : { nome, ram: rascunho.ram }
    )
    setSalvando(false)
    if (!r.ok) return setErro(r.erro.cancelado ? null : r.erro)
    const novo = { ...rascunho, nome }
    setSalvo(novo)
    setRascunho(novo)
    avisar()
    await aoMudar()
  }

  return (
    <CorpoDeConfiguracoes>
      <GrupoConfig
        titulo={t('configuracoes.estaInstalacao')}
        ocupado={salvando}
        rodape={
          <>
            <Botao
              variante="primario"
              disabled={!sujo || salvando || !rascunho.nome.trim()}
              onClick={() => void salvar()}
            >
              {salvando ? t('opcoesDoJogo.salvando') : t('telaInstalacoes.salvar')}
            </Botao>
            {sujo && (
              <Botao onClick={() => setRascunho(salvo)} disabled={salvando}>
                {t('telaAutomacao.desfazer')}
              </Botao>
            )}
          </>
        }
      >
        <LinhaConfig testid="opcao-nome-instalacao" rotulo={t('telaInstalacoes.nome')}>
          <Campo
            value={rascunho.nome}
            maxLength={48}
            className="w-72"
            onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })}
          />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-versao-instalacao"
          rotulo={t('configuracoes.versaoELoader')}
          explicacao={
            livre
              ? t('configuracoes.versaoELoaderExplicacao')
              : i.origem.tipo === 'servidor'
                ? t('telaInstalacoes.aVersaoEOLoader')
                : t('telaInstalacoes.aVersaoEOLoader2')
          }
          largo={livre}
        >
          {livre && (
            <CamposVersao
              loader={rascunho.loader}
              versao={rascunho.versao}
              aoMudar={mudarVersao}
              salva={salvo}
            />
          )}
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-ram-instalacao"
          rotulo={t('telaInstalacoes.memoriaRam')}
          explicacao={t('configuracoes.ramInstalacaoExplicacao')}
          largo
        >
          {limites && (
            <Slider
              rotulo={t('telaInstalacoes.memoriaRam')}
              valor={rascunho.ram}
              min={limites.min}
              max={limites.max}
              aoMudar={(ram) => setRascunho({ ...rascunho, ram })}
              formatar={(v) => `${v} GB`}
            />
          )}
        </LinhaConfig>
      </GrupoConfig>
      {erro && <MensagemErro erro={erro} />}
      <PcFraco id={i.id} />
      <GrupoConfig titulo={t('configuracoes.todasAsInstalacoes')}>
        <LinhaConfig
          rotulo={t('configuracoes.ajustesDoJogo')}
          explicacao={t('configuracoes.ajustesDoJogoExplicacao')}
        >
          <Botao onClick={() => irPara({ area: 'play', pagina: 'Ajustes do jogo' })}>
            {t('configuracoes.abrirAjustesDoJogo')}
          </Botao>
        </LinhaConfig>
      </GrupoConfig>
    </CorpoDeConfiguracoes>
  )
}
