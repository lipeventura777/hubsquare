import { useEffect, useState } from 'react'
import type { ContaTela, ErroTela, Resultado } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { CabecaJogador } from '../componentes/paineis'
import { Aviso, Botao } from '../componentes/ui'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { t } from '../../../shared/i18n'

// Configurações › Conta Microsoft (antes em Opções › Avançado e em Ajustes do jogo).

// Login opcional: mostra a conta (nome e skin) e deixa o JOGAR abrir o jogo direto (passo 51).
export function ContaMicrosoft(): React.JSX.Element {
  const [conta, setConta] = useState<ContaTela | null>(null)
  const [entrando, setEntrando] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const avisar = useAvisarSalvo()

  useEffect(() => {
    window.api.contaEstado().then((r) => (r.ok ? setConta(r.valor) : setErro(r.erro)))
  }, [])

  const usar = async (pedido: Promise<Resultado<ContaTela>>): Promise<void> => {
    const r = await pedido
    if (r.ok) {
      setConta(r.valor)
      setErro(null)
      avisar()
    } else setErro(r.erro)
  }

  return (
    <CorpoDeConfiguracoes>
      <GrupoConfig>
        <LinhaConfig
          testid="opcao-conta"
          rotulo={t('configuracoes.suaConta')}
          explicacao={t('conta.explicacao')}
        >
          {conta && (
            <span className="flex items-center gap-2 text-corpo">
              {conta.perfil && (
                <CabecaJogador nome={conta.perfil.nome} imagem={conta.perfil.cabeca} tamanho={28} />
              )}
              <b data-estado-conta={conta.estado}>
                {conta.perfil
                  ? t('conta.estadoConectado', { nome: conta.perfil.nome })
                  : t('conta.estadoSemConta')}
              </b>
            </span>
          )}
          {conta?.estado === 'semConta' ? (
            <Botao
              variante="primario"
              onClick={async () => {
                setEntrando(true)
                await usar(window.api.contaEntrar())
                setEntrando(false)
              }}
            >
              {entrando ? t('conta.entrando') : t('conta.entrar')}
            </Botao>
          ) : (
            conta && (
              <Botao variante="perigo" onClick={() => usar(window.api.contaSair())}>
                {t('conta.sair')}
              </Botao>
            )
          )}
        </LinhaConfig>
        {(conta?.problema || erro) && (
          <div className="py-4">
            {conta?.problema && (
              <Aviso tipo="atencao">
                <p className="flex-1">{conta.problema.texto}</p>
                {conta.problema.link && (
                  <a
                    href={conta.problema.link}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-texto underline"
                  >
                    {conta.problema.link.includes('/store/')
                      ? t('conta.comprar')
                      : t('conta.abrirAjuda')}
                  </a>
                )}
              </Aviso>
            )}
            {erro && <MensagemErro erro={erro} />}
          </div>
        )}
        {/* Só quando o Windows não deixa cifrar: aí o login não sobrevive ao fechar o app. */}
        {conta && !conta.guardaNoDisco && (
          <LinhaConfig rotulo={t('conta.ondeFicaTitulo')} explicacao={t('conta.semCifra')} />
        )}
      </GrupoConfig>
    </CorpoDeConfiguracoes>
  )
}
