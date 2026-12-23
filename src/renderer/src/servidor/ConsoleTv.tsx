import { useEffect, useState } from 'react'
import type { EstadoServidor, ErroTela, InfoServidor } from '../../../shared/tipos'
import {
  estadoDoPainel,
  luzesDoPainel,
  tempoNoAr,
  type EstadoPainel,
  type Luz
} from '../../../shared/painelServidorRegras'
import {
  CHAVE_FONTE,
  fonteGuardada,
  linhasDaTela,
  porQueVazia,
  mudarFonte,
  textoParaCopiar
} from '../../../shared/consoleTelaRegras'
import { NOMES_TIPOS } from '../../../shared/tipos'
import { t, tNome } from '../../../shared/i18n'
import { Logo } from '../componentes/Logo'
import { Botao, Dialogo } from '../componentes/ui'
import { irParaRota } from '../estrutura/navegar'
import { Console } from './Console'
import { useLinhasConsole } from './useLinhasConsole'
import { useJogadores, useSalvando } from './comandos'

// Console de TV (Passo 74b; DESIGN.md 6.3.1): a tela do console dentro de um gabinete, com o
// painel à direita. O visor diz o estado em texto, na cor da luz acesa; as três luzes também
// têm nome para o leitor de tela. "Salvando" é só do painel (estadoDoPainel): o resto do app vê
// "ligado".

const PALAVRA: Record<EstadoPainel, string> = {
  desligado: t('consoleTv.visorDesligado'),
  ligando: t('consoleTv.visorLigando'),
  ligado: t('consoleTv.visorLigado'),
  salvando: t('consoleTv.visorSalvando'),
  desligando: t('consoleTv.visorDesligando')
}
const COR: Record<EstadoPainel, 'vermelha' | 'laranja' | 'verde' | 'azul'> = {
  desligado: 'vermelha',
  ligando: 'laranja',
  ligado: 'verde',
  salvando: 'azul',
  desligando: 'laranja'
}
const ESTADO_DA_LUZ: Record<Luz, string> = {
  apagada: t('consoleTv.luzApagada'),
  acesa: t('consoleTv.luzAcesa'),
  piscando: t('consoleTv.luzPiscando'),
  salvando: t('consoleTv.luzSalvando')
}

// Os canais levam às divisões do Console que já existem.
const CANAIS = [
  { secao: 'Ao vivo', curto: t('consoleTv.canalVivo') },
  { secao: 'Comandos', curto: t('consoleTv.canalCmd') },
  { secao: 'Logs', curto: t('consoleTv.canalLogs') },
  { secao: 'Relatórios de travamento', curto: t('consoleTv.canalFalha') }
] as const

// O tamanho da letra fica no localStorage (sem armazenamento, só não lembra na próxima vez).
function lerFonte(): number {
  try {
    return fonteGuardada(localStorage.getItem(CHAVE_FONTE))
  } catch {
    return fonteGuardada(null)
  }
}
function guardarFonte(n: number): void {
  try {
    localStorage.setItem(CHAVE_FONTE, String(n))
  } catch {
    // segue sem lembrar
  }
}

// TPS a cada 10 s, só com o servidor ligado e só se o software informa.
function useTps(ligado: boolean): number | null {
  const [tps, setTps] = useState<number | null>(null)
  useEffect(() => {
    if (!ligado) return
    let vivo = true
    const ler = (): void => {
      void window.api.visaoDesempenho().then((r) => {
        if (vivo) setTps(r.ok && r.valor.tpsDisponivel ? r.valor.tps : null)
      })
    }
    ler()
    const relogio = setInterval(ler, 10_000)
    return () => {
      vivo = false
      clearInterval(relogio)
      setTps(null) // Passo 75: a próxima vez que ligar começa sem a leitura desta
    }
  }, [ligado])
  return ligado ? tps : null
}

// Hora em que ficou ligado (do processo principal) e um relógio de 1 s para o tempo no ar.
function useNoAr(estado: EstadoServidor): string | null {
  const [desde, setDesde] = useState<number | null>(null)
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    void window.api.lerConsole().then((c) => setDesde(c.ligadoDesde))
  }, [estado])
  useEffect(() => {
    if (estado !== 'ligado') return
    const relogio = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(relogio)
  }, [estado])
  return estado === 'ligado' && desde !== null ? tempoNoAr(agora - desde) : null
}

export function ConsoleTv({
  info,
  estado,
  aoErro
}: {
  info: InfoServidor
  estado: EstadoServidor
  aoErro: (erro: ErroTela | null) => void
}): React.JSX.Element {
  const salvando = useSalvando()
  const painel = estadoDoPainel(estado, salvando)
  const origem = useLinhasConsole()
  const [fonte, setFonte] = useState(lerFonte)
  const [rolarSozinho, setRolarSozinho] = useState(true)
  const [soAvisos, setSoAvisos] = useState(false)
  const [limpaAte, setLimpaAte] = useState(-1)
  const [copiado, setCopiado] = useState(false)
  const linhas = linhasDaTela(origem.linhas, { limpaAte, soAvisos })
  const vazia = porQueVazia(origem.linhas, { limpaAte, soAvisos })

  function trocarFonte(passo: 1 | -1): void {
    const nova = mudarFonte(fonte, passo)
    setFonte(nova)
    guardarFonte(nova)
  }

  async function copiar(): Promise<void> {
    await window.api.copiar(textoParaCopiar(linhas))
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  const versao = `${NOMES_TIPOS[info.tipo]} ${info.versao}`
  const topo = (
    <div className="crt-abertura">
      <Logo tamanho={46} />
      <div className="min-w-0">
        <div className="crt-nome" aria-hidden="true">
          Hub<span>Square</span>
        </div>
        <div className="truncate">
          <span className="crt-suave">{t('consoleTv.consoleDoServidor')}</span>{' '}
          <span className="crt-claro">{info.nome}</span> <span className="crt-suave">{versao}</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="gabinete" data-testid="console-tv" data-estado-painel={painel}>
      <div className="moldura-tv">
        <Console
          estado={estado}
          aoErro={aoErro}
          origem={origem}
          tv={{
            topo,
            fonte,
            linhas,
            rolarSozinho,
            vazia: vazia && (
              <p className="crt-suave">
                {vazia === 'semAvisos' ? t('consoleTv.semAvisos') : t('consoleTv.telaLimpa')}
              </p>
            )
          }}
        />
      </div>
      <aside className="painel-tv" aria-label={t('consoleTv.painel')}>
        <Visor estado={estado} painel={painel} />
        <div>
          <div className="rotulo-tv" id="rotulo-estado-tv">
            {t('consoleTv.estado')}
          </div>
          <Luzes painel={painel} />
        </div>
        <div>
          <div className="rotulo-tv">{t('consoleTv.canal')}</div>
          <div className="canais-tv mt-1.5">
            {CANAIS.map((c) => (
              <button
                key={c.secao}
                type="button"
                data-secao={c.secao}
                aria-label={tNome(c.secao)}
                title={tNome(c.secao)}
                aria-current={c.secao === 'Ao vivo' ? 'true' : undefined}
                onClick={() => irParaRota({ pagina: 'Servidor', aba: 'Console', secao: c.secao })}
              >
                {c.curto}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="rotulo-tv">{t('consoleTv.console')}</div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <Botao
              tamanho="pequeno"
              className="!h-7 !min-h-0 px-1.5 !text-selo"
              aria-label={t('consoleTv.diminuirFonte')}
              title={t('consoleTv.diminuirFonte')}
              onClick={() => trocarFonte(-1)}
            >
              {t('consoleTv.fonteMenos')}
            </Botao>
            <Botao
              tamanho="pequeno"
              className="!h-7 !min-h-0 px-1.5 !text-selo"
              aria-label={t('consoleTv.aumentarFonte')}
              title={t('consoleTv.aumentarFonte')}
              onClick={() => trocarFonte(1)}
            >
              {t('consoleTv.fonteMais')}
            </Botao>
            <Botao
              tamanho="pequeno"
              className="!h-7 !min-h-0 px-1.5 !text-selo"
              aria-pressed={rolarSozinho}
              onClick={() => setRolarSozinho(!rolarSozinho)}
            >
              {t('consoleTv.rolarSozinho')}
            </Botao>
            <Botao
              tamanho="pequeno"
              className="!h-7 !min-h-0 px-1.5 !text-selo"
              aria-pressed={soAvisos}
              onClick={() => setSoAvisos(!soAvisos)}
            >
              {t('consoleTv.soAvisos')}
            </Botao>
            <Botao
              tamanho="pequeno"
              className="!h-7 !min-h-0 px-1.5 !text-selo"
              title={t('consoleTv.copiarDica')}
              onClick={() => void copiar()}
            >
              {copiado ? t('consoleTv.copiado') : t('consoleTv.copiar')}
            </Botao>
            <Botao
              tamanho="pequeno"
              className="!h-7 !min-h-0 px-1.5 !text-selo"
              title={t('consoleTv.limparDica')}
              onClick={() => setLimpaAte(origem.linhas.at(-1)?.n ?? -1)}
            >
              {t('consoleTv.limpar')}
            </Botao>
          </div>
        </div>
        <div className="grade-som" aria-hidden="true" />
        <LigaDesliga estado={estado} aoErro={aoErro} />
      </aside>
    </div>
  )
}

function Visor({
  estado,
  painel
}: {
  estado: EstadoServidor
  painel: EstadoPainel
}): React.JSX.Element {
  const noAr = useNoAr(estado)
  const tps = useTps(estado === 'ligado')
  const jogadores = useJogadores().length
  const detalhe = (): [string, string] => {
    const resumo = [
      noAr && t('consoleTv.noAr', { tempo: noAr }),
      tps !== null && t('consoleTv.tps', { tps: tps.toFixed(1) }),
      t('consoleTv.jogadores', { n: jogadores })
    ].filter((x): x is string => !!x)
    if (painel === 'salvando') return [t('consoleTv.salvandoLinha1'), resumo.join(', ')]
    if (painel === 'ligado') return [resumo[0] ?? '', resumo.slice(1).join(', ')]
    if (painel === 'ligando') return [t('consoleTv.abrindoLinha1'), t('consoleTv.abrindoLinha2')]
    if (painel === 'desligando')
      return [t('consoleTv.fechandoLinha1'), t('consoleTv.fechandoLinha2')]
    return [t('consoleTv.paradoLinha1'), t('consoleTv.paradoLinha2')]
  }
  const [linha1, linha2] = detalhe()
  return (
    <div className="visor" data-testid="visor-tv">
      {/* Só a palavra do estado é anunciada; o tempo no ar muda a cada segundo e ficaria falando. */}
      <b
        role="status"
        className={`visor-palavra ${painel === 'ligando' || painel === 'desligando' || painel === 'salvando' ? 'pisca-tv' : ''}`}
        data-cor={COR[painel]}
      >
        {PALAVRA[painel]}
      </b>
      <div className="truncate">{linha1}</div>
      <div className="truncate">{linha2}</div>
    </div>
  )
}

function Luzes({ painel }: { painel: EstadoPainel }): React.JSX.Element {
  const luzes = luzesDoPainel(painel)
  const cor = (l: Luz, acesa: string): string | undefined =>
    l === 'apagada' ? undefined : l === 'salvando' ? 'azul' : acesa
  const lista = [
    { id: 'desligado', nome: t('consoleTv.luzDesligado'), luz: luzes.desligado, cor: 'vermelha' },
    { id: 'transicao', nome: t('consoleTv.luzTransicao'), luz: luzes.transicao, cor: 'laranja' },
    { id: 'ligado', nome: t('consoleTv.luzLigado'), luz: luzes.ligado, cor: 'verde' }
  ]
  return (
    <ul className="tira-luzes mt-1.5" aria-labelledby="rotulo-estado-tv">
      {lista.map((l) => (
        <li key={l.id} className="flex">
          <span
            role="img"
            aria-label={`${l.nome}: ${ESTADO_DA_LUZ[l.luz]}`}
            data-testid={`luz-${l.id}`}
            data-estado={l.luz}
            data-luz={cor(l.luz, l.cor)}
            className={`lampada ${l.luz === 'piscando' || l.luz === 'salvando' ? 'pisca-tv' : ''}`}
          />
        </li>
      ))}
    </ul>
  )
}

// Reiniciar e Desligar (com a confirmação do painel do celular); desligado, Ligar no lugar.
function LigaDesliga({
  estado,
  aoErro
}: {
  estado: EstadoServidor
  aoErro: (erro: ErroTela | null) => void
}): React.JSX.Element {
  const [confirmar, setConfirmar] = useState<'desligar' | 'reiniciar' | null>(null)
  const jogadores = useJogadores().length
  const ligado = estado === 'ligado'
  const ocupado = estado === 'ligando' || estado === 'desligando'

  async function executar(acao: () => Promise<{ ok: boolean; erro?: ErroTela }>): Promise<void> {
    aoErro(null)
    const r = await acao()
    if (!r.ok && r.erro) aoErro(r.erro)
  }

  return (
    <div className="flex gap-1.5">
      <Botao
        className="!h-[34px] flex-1 px-2"
        disabled={!ligado}
        onClick={() => setConfirmar('reiniciar')}
      >
        {t('consoleTv.reiniciar')}
      </Botao>
      {estado === 'desligado' ? (
        <Botao
          variante="primario"
          className="!h-[34px] flex-1 px-2"
          onClick={() => void executar(window.api.ligar)}
        >
          {t('consoleTv.ligar')}
        </Botao>
      ) : (
        <Botao
          className="perigo-tv !h-[34px] flex-1 px-2"
          disabled={!ligado}
          carregando={ocupado}
          onClick={() => setConfirmar('desligar')}
        >
          {t('consoleTv.desligar')}
        </Botao>
      )}
      <Dialogo
        aberto={confirmar !== null}
        titulo={
          confirmar === 'reiniciar' ? t('consoleTv.reiniciarTitulo') : t('consoleTv.desligarTitulo')
        }
        aoCancelar={() => setConfirmar(null)}
        acao={{
          rotulo: confirmar === 'reiniciar' ? t('consoleTv.reiniciar') : t('consoleTv.desligar'),
          variante: confirmar === 'reiniciar' ? 'primario' : 'perigo',
          aoClicar: () => {
            const qual = confirmar
            setConfirmar(null)
            void executar(qual === 'reiniciar' ? window.api.reiniciar : window.api.desligar)
          }
        }}
      >
        <p className="text-corpo">
          {confirmar === 'reiniciar'
            ? t('consoleTv.desligaELiga')
            : jogadores > 0
              ? t('consoleTv.temJogadores', { n: jogadores })
              : t('consoleTv.backupAoDesligar')}
        </p>
      </Dialogo>
    </div>
  )
}
