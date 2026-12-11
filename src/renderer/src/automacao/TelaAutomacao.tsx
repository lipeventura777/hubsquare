import { useCallback, useEffect, useState } from 'react'
import type { Automacao, ErroTela, EstadoAutomacao } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, CaixaSelecao, Campo, Interruptor, Slider } from '../componentes/ui'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { useMudancasPendentes } from '../estrutura/mudancasPendentes'
import { rascunhoMudou } from '../../../shared/configuracoesRegras'
import { useEstadoServidor } from '../servidor/comandos'
import { hora, t } from '../../../shared/i18n'
import { AvisosDiscord } from './AvisosDiscord'

const DIAS = [
  t('telaAutomacao.dom'),
  t('telaAutomacao.seg'),
  t('telaAutomacao.ter'),
  t('telaAutomacao.qua'),
  t('telaAutomacao.qui'),
  t('telaAutomacao.sex'),
  t('telaAutomacao.sab')
]
const DIAS_LONGOS = [
  t('telaAutomacao.domingo'),
  t('telaAutomacao.segunda'),
  t('telaAutomacao.terca'),
  t('telaAutomacao.quarta'),
  t('telaAutomacao.quinta'),
  t('telaAutomacao.sexta'),
  t('telaAutomacao.sabado')
]

function daquiA(ms: number, agora: number): string {
  const min = Math.max(0, Math.round((ms - agora) / 60000))
  if (min < 1) return t('telaAutomacao.menosDe1Minuto')
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return `${h} h${min % 60 ? t('telaAutomacao.min', { v: min % 60 }) : ''}`
}

function quando(ms: number): string {
  const d = new Date(ms)
  return `${DIAS_LONGOS[d.getDay()]}, ${hora(d)}`
}

// Servidor › Configurações › Automação (Fase 19; lista desde o Passo 57). Cada grupo tem o seu
// Salvar e salva só a parte dele, como as abas de antes. Sair com mudanças pede confirmação.
export function TelaAutomacao(): React.JSX.Element {
  const { estado } = useEstadoServidor()
  const [dados, setDados] = useState<EstadoAutomacao | null>(null)
  const [rascunho, setRascunho] = useState<Automacao | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [agora, setAgora] = useState(() => Date.now())
  const avisar = useAvisarSalvo()
  const mudou = !!dados && !!rascunho && rascunhoMudou(dados.config, rascunho)
  useMudancasPendentes(mudou)

  const ler = useCallback(async (): Promise<void> => {
    const r = await window.api.lerAutomacao()
    if (!r.ok) return setErro(r.erro)
    setDados(r.valor)
    setRascunho((atual) => atual ?? r.valor.config)
    setAgora(Date.now())
  }, [])

  // Os contadores ("desliga em 12 min") se atualizam sozinhos.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura
    void ler()
    const id = setInterval(() => void ler(), 10_000)
    return () => clearInterval(id)
  }, [ler])

  if (!dados || !rascunho) {
    return (
      <CorpoDeConfiguracoes>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={4} />}
      </CorpoDeConfiguracoes>
    )
  }

  const ligado = estado === 'ligado'

  // Salva só a parte do grupo; as outras continuam como estão no rascunho.
  async function salvar(parte: keyof Automacao): Promise<void> {
    if (!rascunho || !dados) return
    setSalvando(true)
    setErro(null)
    const r = await window.api.salvarAutomacao({ ...dados.config, [parte]: rascunho[parte] })
    setSalvando(false)
    if (!r.ok) return setErro(r.erro)
    setDados(r.valor)
    setRascunho((atual) => atual && { ...atual, [parte]: r.valor.config[parte] })
    avisar()
  }
  const rodape = (parte: keyof Automacao): React.ReactNode => {
    const sujo = rascunhoMudou(dados.config[parte], rascunho[parte])
    return (
      <>
        <Botao variante="primario" disabled={!sujo || salvando} onClick={() => void salvar(parte)}>
          {salvando ? t('telaAutomacao.salvando') : t('telaAutomacao.salvar')}
        </Botao>
        {sujo && (
          <Botao
            onClick={() => setRascunho({ ...rascunho, [parte]: dados.config[parte] })}
            disabled={salvando}
          >
            {t('telaAutomacao.desfazer')}
          </Botao>
        )}
      </>
    )
  }

  const mudar = <K extends keyof Automacao>(parte: K, valor: Partial<Automacao[K]>): void =>
    setRascunho((r) => (r ? { ...r, [parte]: { ...r[parte], ...valor } } : r))

  return (
    <CorpoDeConfiguracoes>
      <p className="pt-4 text-secundario text-texto-suave">
        {t('telaAutomacao.asAutomacoesSoFuncionamCom')}
      </p>

      <GrupoConfig
        titulo={t('telaAutomacao.desligarQuandoVazio')}
        id="vazio"
        ocupado={salvando}
        rodape={rodape('vazio')}
      >
        <LinhaConfig
          testid="opcao-desligar-vazio"
          rotulo={t('telaAutomacao.desligarQuandoNinguemEstiverJogando')}
          explicacao={
            dados.config.vazio.ligado && ligado
              ? dados.vazioDesligaEm
                ? t('telaAutomacao.desligaEmSeNinguemEntrar', {
                    daquiA: daquiA(dados.vazioDesligaEm, agora)
                  })
                : t('telaAutomacao.temGenteOnlineAContagem')
              : t('telaAutomacao.oTempoSoContaCom')
          }
        >
          <Interruptor
            rotulo={t('telaAutomacao.desligarQuandoNinguemEstiverJogando')}
            ligado={rascunho.vazio.ligado}
            aoMudar={(v) => mudar('vazio', { ligado: v })}
          />
        </LinhaConfig>
        <LinhaConfig rotulo={t('telaAutomacao.depoisDeQuantoTempoVazio')} largo>
          <Slider
            rotulo={t('telaAutomacao.depoisDeQuantoTempoVazio')}
            rotuloOculto
            valor={rascunho.vazio.minutos}
            min={5}
            max={120}
            passo={5}
            aoMudar={(v) => mudar('vazio', { minutos: v })}
            formatar={(v) => `${v} min`}
          />
        </LinhaConfig>
      </GrupoConfig>

      <GrupoConfig
        titulo={t('telaAutomacao.reinicioAgendado')}
        id="reinicio"
        ocupado={salvando}
        rodape={rodape('reinicio')}
      >
        <LinhaConfig
          testid="opcao-reinicio"
          rotulo={t('telaAutomacao.reiniciarEmDiasEHorario')}
          explicacao={
            dados.proximoReinicio
              ? `${t('telaAutomacao.proximoReinicio', { quando: quando(dados.proximoReinicio) })}${!ligado ? t('telaAutomacao.soAconteceSeOServidor') : ''}.`
              : t('telaAutomacao.osJogadoresRecebemUmAviso')
          }
        >
          <Interruptor
            rotulo={t('telaAutomacao.reiniciarEmDiasEHorario')}
            ligado={rascunho.reinicio.ligado}
            aoMudar={(v) => mudar('reinicio', { ligado: v })}
          />
        </LinhaConfig>
        <LinhaConfig rotulo={t('telaAutomacao.dias')} largo>
          <div className="flex flex-wrap gap-3">
            {DIAS.map((d, i) => (
              <CaixaSelecao
                key={d}
                marcada={rascunho.reinicio.dias.includes(i)}
                aoMudar={(m) =>
                  mudar('reinicio', {
                    dias: m
                      ? [...rascunho.reinicio.dias, i].sort()
                      : rascunho.reinicio.dias.filter((x) => x !== i)
                  })
                }
              >
                {d}
              </CaixaSelecao>
            ))}
          </div>
          {rascunho.reinicio.ligado && !rascunho.reinicio.dias.length && (
            <div className="pt-3">
              <Aviso tipo="atencao">{t('telaAutomacao.escolhaPeloMenosUmDia')}</Aviso>
            </div>
          )}
        </LinhaConfig>
        <LinhaConfig rotulo={t('telaAutomacao.horario')}>
          <Campo
            type="time"
            aria-label={t('telaAutomacao.horario')}
            value={rascunho.reinicio.hora}
            onChange={(e) => e.target.value && mudar('reinicio', { hora: e.target.value })}
            className="w-32"
          />
        </LinhaConfig>
      </GrupoConfig>

      <GrupoConfig
        titulo={t('telaAutomacao.horarioTitulo')}
        id="horario"
        ocupado={salvando}
        rodape={rodape('horario')}
      >
        <LinhaConfig
          testid="opcao-horario"
          rotulo={t('telaAutomacao.horarioLigarDesligar')}
          explicacao={
            <>
              <span className="block">
                {dados.proximoHorario
                  ? t(
                      dados.proximoHorario.acao === 'liga'
                        ? 'telaAutomacao.horarioProximoLiga'
                        : 'telaAutomacao.horarioProximoDesliga',
                      { quando: quando(dados.proximoHorario.quando) }
                    )
                  : t('telaAutomacao.horarioDica')}
              </span>
              <span className="block">{t('telaAutomacao.horarioSoComOApp')}</span>
            </>
          }
        >
          <Interruptor
            rotulo={t('telaAutomacao.horarioLigarDesligar')}
            ligado={rascunho.horario.ligado}
            aoMudar={(v) => mudar('horario', { ligado: v })}
          />
        </LinhaConfig>
        <LinhaConfig rotulo={t('telaAutomacao.dias')} largo>
          <div className="flex flex-wrap gap-3">
            {DIAS.map((d, i) => (
              <CaixaSelecao
                key={d}
                marcada={rascunho.horario.dias.includes(i)}
                aoMudar={(m) =>
                  mudar('horario', {
                    dias: m
                      ? [...rascunho.horario.dias, i].sort()
                      : rascunho.horario.dias.filter((x) => x !== i)
                  })
                }
              >
                {d}
              </CaixaSelecao>
            ))}
          </div>
          {rascunho.horario.ligado && !rascunho.horario.dias.length && (
            <div className="pt-3">
              <Aviso tipo="atencao">{t('telaAutomacao.escolhaPeloMenosUmDia')}</Aviso>
            </div>
          )}
        </LinhaConfig>
        <LinhaConfig rotulo={t('telaAutomacao.horarioLiga')}>
          <Campo
            type="time"
            aria-label={t('telaAutomacao.horarioLiga')}
            value={rascunho.horario.liga}
            onChange={(e) => e.target.value && mudar('horario', { liga: e.target.value })}
            className="w-32"
          />
        </LinhaConfig>
        <LinhaConfig
          rotulo={t('telaAutomacao.horarioDesliga')}
          explicacao={
            rascunho.horario.desliga < rascunho.horario.liga
              ? t('telaAutomacao.horarioDiaSeguinte')
              : undefined
          }
        >
          <Campo
            type="time"
            aria-label={t('telaAutomacao.horarioDesliga')}
            value={rascunho.horario.desliga}
            onChange={(e) => e.target.value && mudar('horario', { desliga: e.target.value })}
            className="w-32"
          />
        </LinhaConfig>
        {rascunho.horario.liga === rascunho.horario.desliga && (
          <div className="py-3">
            <Aviso tipo="atencao">{t('telaAutomacao.horarioIguais')}</Aviso>
          </div>
        )}
      </GrupoConfig>

      <GrupoConfig
        titulo={t('telaAutomacao.backupAgendado')}
        id="backup"
        ocupado={salvando}
        rodape={rodape('backup')}
      >
        <LinhaConfig
          testid="opcao-backup-agendado"
          rotulo={t('telaAutomacao.fazerBackupComOServidor')}
          explicacao={
            dados.config.backup.ligado
              ? dados.backupRodando
                ? t('telaAutomacao.fazendoOBackupAgora')
                : dados.proximoBackup
                  ? t('telaAutomacao.proximoBackupEm', {
                      daquiA: daquiA(dados.proximoBackup, agora)
                    })
                  : t('telaAutomacao.oPrimeiroBackupAconteceDepois')
              : t('telaAutomacao.semDesligarOAppPausa')
          }
        >
          <Interruptor
            rotulo={t('telaAutomacao.fazerBackupComOServidor')}
            ligado={rascunho.backup.ligado}
            aoMudar={(v) => mudar('backup', { ligado: v })}
          />
        </LinhaConfig>
        <LinhaConfig rotulo={t('telaAutomacao.aCada')} largo>
          <Slider
            rotulo={t('telaAutomacao.aCada')}
            rotuloOculto
            valor={rascunho.backup.horas}
            min={1}
            max={48}
            aoMudar={(v) => mudar('backup', { horas: v })}
            formatar={(v) => `${v} ${v === 1 ? t('telaAutomacao.hora') : t('telaAutomacao.horas')}`}
          />
        </LinhaConfig>
      </GrupoConfig>
      <GrupoConfig
        titulo={t('telaAutomacao.quandoCair')}
        id="religar"
        ocupado={salvando}
        rodape={rodape('religar')}
      >
        <LinhaConfig
          testid="opcao-religar"
          rotulo={t('telaAutomacao.religar')}
          explicacao={t('telaAutomacao.religarDica')}
        >
          <Interruptor
            rotulo={t('telaAutomacao.religar')}
            ligado={rascunho.religar.ligado}
            aoMudar={(v) => mudar('religar', { ligado: v })}
          />
        </LinhaConfig>
      </GrupoConfig>
      <AvisosDiscord />
      {erro && <MensagemErro erro={erro} />}
    </CorpoDeConfiguracoes>
  )
}
