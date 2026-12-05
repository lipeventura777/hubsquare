import { useEffect, useState } from 'react'
import {
  DIFICULDADES,
  MODOS,
  NOMES_DIFICULDADES,
  NOMES_MODOS,
  type Configuracoes,
  type Dificuldade,
  type ErroTela,
  type EstadoServidor,
  type LimitesRam,
  type ModoDeJogo
} from '../../../shared/tipos'
import { rascunhoMudou } from '../../../shared/configuracoesRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, Campo, Interruptor, Selecao, Slider } from '../componentes/ui'
import { GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useIconeAtivo } from '../componentes/useIconeAtivo'
import { useMudancasPendentes } from '../estrutura/mudancasPendentes'
import { EditorMotd } from './EditorMotd'
import { t } from '../../../shared/i18n'

// Servidor › Configurações › Geral (Passo 57): o server.properties e a RAM em linhas. É um grupo
// com campos: tudo salva junto no Salvar do fim, e sair com mudanças pede confirmação. Mudança que
// só vale ao reiniciar mostra "Reiniciar agora", como antes.
export function OpcoesDoJogo({
  estado,
  nome
}: {
  estado: EstadoServidor
  nome: string
}): React.JSX.Element {
  const icone = useIconeAtivo()
  const [salvoCfg, setSalvoCfg] = useState<Configuracoes | null>(null)
  const [config, setConfig] = useState<Configuracoes | null>(null)
  const [ram, setRam] = useState<LimitesRam | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [reiniciarPendente, setReiniciarPendente] = useState(false)
  const [reiniciando, setReiniciando] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const sujo = !!config && !!salvoCfg && rascunhoMudou(salvoCfg, config)
  useMudancasPendentes(sujo)

  useEffect(() => {
    window.api.lerConfiguracoes().then((r) => {
      if (!r.ok) return setErro(r.erro)
      setConfig(r.valor.configuracoes)
      setSalvoCfg(r.valor.configuracoes)
      setRam(r.valor.ram)
    })
  }, [])

  if (!config || !ram) return erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={5} />

  function mudar<K extends keyof Configuracoes>(chave: K, valor: Configuracoes[K]): void {
    setConfig((c) => c && { ...c, [chave]: valor })
    setSalvo(false)
  }

  async function salvar(evento: React.FormEvent): Promise<void> {
    evento.preventDefault()
    if (!config) return
    setErro(null)
    setSalvando(true)
    const r = await window.api.salvarConfiguracoes(config)
    setSalvando(false)
    if (!r.ok) return setErro(r.erro)
    setSalvoCfg(config)
    setSalvo(true)
    setReiniciarPendente(r.valor.precisaReiniciar)
  }

  async function reiniciar(): Promise<void> {
    setErro(null)
    setReiniciando(true)
    const r = await window.api.reiniciar()
    setReiniciando(false)
    if (r.ok) setReiniciarPendente(false)
    else setErro(r.erro)
  }

  return (
    <form onSubmit={salvar} data-testid="opcoes-do-servidor">
      <GrupoConfig titulo={t('camposDoJogo.jogo')} ocupado={salvando}>
        <LinhaConfig testid="opcao-modo-de-jogo" rotulo={t('camposDoJogo.modoDeJogo')}>
          <Selecao
            className="w-56"
            value={config.modoDeJogo}
            onChange={(e) => mudar('modoDeJogo', e.target.value as ModoDeJogo)}
          >
            {MODOS.map((m) => (
              <option key={m} value={m}>
                {NOMES_MODOS[m]}
              </option>
            ))}
          </Selecao>
        </LinhaConfig>
        <LinhaConfig testid="opcao-dificuldade" rotulo={t('camposDoJogo.dificuldade')}>
          <Selecao
            className="w-56"
            value={config.dificuldade}
            onChange={(e) => mudar('dificuldade', e.target.value as Dificuldade)}
          >
            {DIFICULDADES.map((d) => (
              <option key={d} value={d}>
                {NOMES_DIFICULDADES[d]}
              </option>
            ))}
          </Selecao>
        </LinhaConfig>
        <LinhaConfig testid="opcao-max-jogadores" rotulo={t('camposDoJogo.maximoDeJogadores')}>
          <Campo
            type="number"
            min={1}
            max={1000}
            value={config.maxJogadores}
            onChange={(e) => mudar('maxJogadores', e.target.valueAsNumber)}
            className="w-32"
          />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-porta"
          rotulo={t('camposDoJogo.portaDoServidor')}
          explicacao={t('camposDoJogo.portaPadrao25565')}
        >
          <Campo
            type="number"
            min={1}
            max={65535}
            value={config.porta}
            onChange={(e) => mudar('porta', e.target.valueAsNumber)}
            className="w-32"
          />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-pvp"
          rotulo={t('configuracoes.pvp')}
          explicacao={t('configuracoes.pvpExplicacao')}
        >
          <Interruptor
            rotulo={t('configuracoes.pvp')}
            ligado={config.pvp}
            aoMudar={(v) => mudar('pvp', v)}
          />
        </LinhaConfig>
      </GrupoConfig>

      <GrupoConfig titulo={t('camposDoJogo.mensagemNaListaDeServidores')} ocupado={salvando}>
        <LinhaConfig
          testid="opcao-motd"
          rotulo={t('configuracoes.motd')}
          explicacao={t('configuracoes.motdExplicacao')}
          largo
        >
          <EditorMotd
            valor={config.motd}
            aoMudar={(m) => mudar('motd', m)}
            nome={nome}
            icone={icone}
            maxJogadores={config.maxJogadores || 20}
          />
        </LinhaConfig>
      </GrupoConfig>

      <GrupoConfig
        ocupado={salvando}
        titulo={t('camposDoJogo.desempenho')}
        rodape={
          <>
            <Botao type="submit" variante="primario" disabled={salvando || !sujo}>
              {salvando ? t('opcoesDoJogo.salvando') : t('opcoesDoJogo.salvar')}
            </Botao>
            {sujo && (
              <Botao onClick={() => salvoCfg && setConfig(salvoCfg)} disabled={salvando}>
                {t('telaAutomacao.desfazer')}
              </Botao>
            )}
          </>
        }
      >
        <LinhaConfig
          testid="opcao-ram-servidor"
          rotulo={t('configuracoes.ramDoServidor')}
          explicacao={t('configuracoes.ramDoServidorExplicacao', { sugerida: ram.sugerida })}
          largo
        >
          <Slider
            rotulo={t('camposDoJogo.ramDoServidorSugeridoPara', { sugerida: ram.sugerida })}
            valor={config.ramGb}
            min={ram.min}
            max={ram.max}
            aoMudar={(v) => mudar('ramGb', v)}
            formatar={(v) => `${v} GB`}
          />
        </LinhaConfig>
      </GrupoConfig>
      <div className="flex flex-col gap-3 pt-4">
        {salvo && !reiniciarPendente && (
          <Aviso tipo="sucesso">{t('opcoesDoJogo.configuracoesSalvas')}</Aviso>
        )}
        {reiniciarPendente && (estado !== 'desligado' || reiniciando) && (
          <Aviso tipo="atencao">
            <span className="flex-1">{t('opcoesDoJogo.asMudancasValemQuandoVoce')}</span>
            <Botao variante="secundario" onClick={reiniciar} disabled={reiniciando}>
              {reiniciando ? t('opcoesDoJogo.reiniciando') : t('opcoesDoJogo.reiniciarAgora')}
            </Botao>
          </Aviso>
        )}
        {erro && <MensagemErro erro={erro} />}
      </div>
    </form>
  )
}
