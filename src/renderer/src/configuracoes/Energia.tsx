import { useCallback, useEffect, useState } from 'react'
import type { EnergiaEstado, ErroTela } from '../../../shared/tipos'
import { GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { MensagemErro } from '../componentes/MensagemErro'
import { Aviso, Botao, Dialogo, Interruptor } from '../componentes/ui'
import { useEstadoServidor } from '../servidor/comandos'
import { t } from '../../../shared/i18n'

// Passo 63, parte B: o servidor no ar com a tela apagada (B1) ou a tampa fechada (B2).

// Passo 65: a leitura que falhou volta como erro, para a tela mostrar e deixar tentar de novo.
function useEnergia(comNotebook: boolean): [EnergiaEstado | null, () => void, ErroTela | null] {
  const [energia, setEnergia] = useState<EnergiaEstado | null>(null)
  const [erroLeitura, setErroLeitura] = useState<ErroTela | null>(null)
  const ler = useCallback((): void => {
    window.api.estadoEnergia(comNotebook).then((r) => {
      setErroLeitura(r.ok ? null : r.erro)
      if (r.ok) setEnergia(r.valor)
    })
  }, [comNotebook])
  useEffect(() => {
    ler()
    return window.api.aoMudarEnergia(ler)
  }, [ler])
  return [energia, ler, erroLeitura]
}

// Grupo "Servidor ligado" em Configurações do app › Jogo (só no modo completo).
export function GrupoEnergia(): React.JSX.Element | null {
  const [energia, lerDeNovo, erroLeitura] = useEnergia(true)
  const [modoCompleto, setModoCompleto] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const avisar = useAvisarSalvo()
  useEffect(() => {
    window.api.estadoModo().then((r) => r.ok && setModoCompleto(r.valor.modo === 'completo'))
  }, [])
  if (!modoCompleto) return null
  if (!energia)
    return erroLeitura ? (
      <GrupoConfig titulo={t('energia.titulo')}>
        <MensagemErro erro={erroLeitura} aoTentarDeNovo={lerDeNovo} />
      </GrupoConfig>
    ) : null

  const mudar = async (opcoes: {
    naoSuspender?: boolean
    tampaFechada?: boolean
  }): Promise<void> => {
    const r = await window.api.mudarEnergia(opcoes)
    if (!r.ok) return setErro(r.erro)
    setErro(null)
    avisar()
  }
  return (
    <GrupoConfig titulo={t('energia.titulo')}>
      {erro && <MensagemErro erro={erro} />}
      {erroLeitura && <MensagemErro erro={erroLeitura} aoTentarDeNovo={lerDeNovo} />}
      <LinhaConfig
        testid="opcao-nao-suspender"
        rotulo={t('energia.naoSuspender')}
        explicacao={t('energia.naoSuspenderDica')}
      >
        <Interruptor
          rotulo={t('energia.naoSuspender')}
          ligado={energia.naoSuspender}
          aoMudar={(v) => void mudar({ naoSuspender: v })}
        />
      </LinhaConfig>
      {energia.notebook && (
        <LinhaConfig
          testid="opcao-tampa-fechada"
          rotulo={t('energia.tampa')}
          explicacao={
            <>
              {t('energia.tampaDica')}
              <br />
              {t('energia.tampaManual')}
            </>
          }
        >
          {/* Ligar pede confirmação (calor e tomada); desligar é na hora. */}
          <Interruptor
            rotulo={t('energia.tampa')}
            ligado={energia.tampaFechada}
            aoMudar={(v) => (v ? setConfirmar(true) : void mudar({ tampaFechada: false }))}
          />
        </LinhaConfig>
      )}
      <Dialogo
        aberto={confirmar}
        titulo={t('energia.tampaConfirmarTitulo')}
        aoCancelar={() => setConfirmar(false)}
        rotuloCancelar={t('energia.cancelar')}
        acao={{
          rotulo: t('energia.tampaConfirmar'),
          aoClicar: () => {
            setConfirmar(false)
            void mudar({ tampaFechada: true })
          }
        }}
      >
        <p className="text-corpo">{t('energia.tampaConfirmarTexto')}</p>
      </Dialogo>
    </GrupoConfig>
  )
}

// Avisos de energia na página do servidor.
// B3: com um servidor no ar e o notebook na bateria, avisa que ele cai quando a bateria acabar.
// Passo 64: o valor antigo da tampa se perdeu (arquivo estragado). Fica até a pessoa conferir.
export function AvisosDeEnergia(): React.JSX.Element | null {
  const [energia] = useEnergia(false)
  const { estado } = useEstadoServidor()
  const bateria = energia?.naBateria && estado !== 'desligado'
  if (!bateria && !energia?.tampaEstragada) return null
  return (
    <>
      {bateria && (
        <div data-testid="aviso-bateria" className="mt-4">
          <Aviso tipo="atencao">{t('energia.naBateria')}</Aviso>
        </div>
      )}
      {energia?.tampaEstragada && (
        <div data-testid="aviso-tampa" className="mt-4">
          <Aviso tipo="atencao">
            <span className="flex-1">{t('energia.tampaEstragada')}</span>
            <Botao tamanho="pequeno" onClick={() => void window.api.conferiTampa()}>
              {t('energia.entendi')}
            </Botao>
          </Aviso>
        </div>
      )}
    </>
  )
}
