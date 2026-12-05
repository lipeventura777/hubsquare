import { useEffect, useId, useRef } from 'react'
import {
  NOMES_CONTEUDO,
  NOMES_TIPOS,
  type InfoServidor,
  type TipoConteudo,
  type TipoId
} from '../../../shared/tipos'
import { NOMES_FONTES, type Fonte } from '../../../shared/fontes'
import { aceita } from '../../../shared/destinoExplorarRegras'
import { Flutuante } from '../componentes/Flutuante'
import { IconeDoServidor } from '../componentes/IconeDoServidor'
import { classesBotao } from '../componentes/estilos'
import { Selo } from '../componentes/ui'
import { IconeExplorar, IconeOk, IconeVoltar } from '../icones'
import { t, tNome } from '../../../shared/i18n'

// Passo 60: as peças do destino do Explorar. A faixa "Voltar para" (destino travado, vindo do
// Adicionar conteúdo), o cartão "Instalando em" com o Trocar (vindo da barra lateral), o seletor
// com Servidores e Instalações e a marca da fonte de cada resultado.

// Um servidor ou uma instalação, do jeito que o cartão e o seletor mostram.
export interface Instancia {
  destino: 'servidor' | 'jogo'
  id: string
  nome: string
  imagem: string | null
  tipo: TipoId // software do servidor ou loader da instalação
  versao: string
  ativo?: boolean // servidor: é o ativo (o Explorar só instala no ativo)
}

// eslint-disable-next-line react-refresh/only-export-components -- anda junto com o seletor
export const chaveDe = (i: Instancia): string => `${i.destino}:${i.id}`

export function IconeInstancia({
  i,
  tam = 40
}: {
  i: Pick<Instancia, 'imagem' | 'nome' | 'destino'>
  tam?: number
}): React.JSX.Element {
  if (i.imagem && i.destino === 'jogo') {
    return (
      <img
        src={i.imagem}
        alt=""
        width={tam}
        height={tam}
        style={{ width: tam, height: tam }}
        className="shrink-0 rounded-(--raio-pequeno) object-cover"
      />
    )
  }
  return <IconeDoServidor icone={i.imagem} nome={i.nome} tam={tam} />
}

const loaderEVersao = (i: Instancia): string => `${NOMES_TIPOS[i.tipo]} ${i.versao}`

// Faixa do destino travado: volta para a aba de onde a pessoa veio.
export function FaixaVoltar({
  i,
  aoVoltar
}: {
  i: Instancia
  aoVoltar: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={aoVoltar}
      className="-ml-2 flex min-h-(--alvo) max-w-full items-center gap-2.5 self-start rounded-(--raio-pequeno) px-2 text-sm font-semibold text-texto-suave transition-colors duration-(--dur-fast) passar:bg-superficie-2 passar:text-texto focus-visible:outline-2 focus-visible:outline-destaque"
    >
      <IconeVoltar aria-hidden="true" className="h-4 w-4 shrink-0" />
      <IconeInstancia i={i} tam={22} />
      <span className="truncate" title={i.nome}>
        {t('destino.voltarPara', { nome: i.nome })}
      </span>
    </button>
  )
}

// O cartão acima da busca. Sem destino, pede a escolha.
export function CartaoDestino({
  i,
  aberto,
  ancora,
  aoTrocar
}: {
  i: Instancia | null
  aberto: boolean
  ancora: React.RefObject<HTMLButtonElement | null>
  aoTrocar: () => void
}): React.JSX.Element {
  return (
    <section
      aria-label={t('explorar.instalandoEm')}
      data-testid="cartao-destino"
      className="flex min-w-0 items-center gap-4 rounded-(--raio-item) border border-borda bg-superficie px-4 py-3"
    >
      {i ? (
        <IconeInstancia i={i} tam={44} />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-(--raio-pequeno) border border-dashed border-borda text-texto-suave"
        >
          <IconeExplorar className="h-5 w-5" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-meta text-texto-suave">{t('explorar.instalandoEm')}</p>
        {i ? (
          <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 truncate text-cartao font-bold" title={i.nome}>
              {i.nome}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <Selo tom={i.destino === 'servidor' ? 'destaque' : 'play'}>
                {i.destino === 'servidor' ? t('destino.servidor') : t('destino.instalacao')}
              </Selo>
              <Selo>{loaderEVersao(i)}</Selo>
            </span>
          </p>
        ) : (
          <p className="text-cartao font-bold">{t('destino.escolhaOndeInstalar')}</p>
        )}
      </div>
      <button
        ref={ancora}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        onClick={aoTrocar}
        className={`${classesBotao(i ? 'secundario' : 'primario')} shrink-0`}
      >
        {i ? t('destino.trocar') : t('destino.escolher')}
      </button>
    </section>
  )
}

// Por que a instância não serve para o tipo escolhido (null: serve).
function motivoDoTipo(i: Instancia, tipo: TipoConteudo): string | null {
  if (tipo === 'modpack' || aceita(tipo, { tipo: i.tipo, jogador: i.destino === 'jogo' }))
    return null
  const conteudo = NOMES_CONTEUDO[tipo].toLowerCase()
  // Instalação nunca recebe plugins nem datapacks, com qualquer loader.
  if (i.destino === 'jogo' && (tipo === 'plugin' || tipo === 'datapack'))
    return t('destino.instalacoesNaoAceitam', { conteudo })
  return t('destino.naoAceita', { loader: NOMES_TIPOS[i.tipo], conteudo })
}

// A frase do estado vazio quando o destino aberto não aceita o tipo escolhido.
// eslint-disable-next-line react-refresh/only-export-components -- anda junto com o seletor
export function fraseNaoAceita(info: InfoServidor, tipo: TipoConteudo): string {
  const conteudo = NOMES_CONTEUDO[tipo].toLowerCase()
  if (info.jogador && (tipo === 'plugin' || tipo === 'datapack'))
    return t('destino.instalacoesNaoAceitamFrase', { conteudo })
  return t('destino.naoAceitaFrase', { nome: info.nome, loader: NOMES_TIPOS[info.tipo], conteudo })
}

// Trocar o loader resolve? (mods e shaders pedem um loader de mods; plugins, o Paper).
const loaderResolve = (i: Instancia, tipo: TipoConteudo): boolean =>
  tipo === 'mod' || (i.destino === 'jogo' ? tipo === 'shader' : tipo === 'plugin')

export function SeletorDeDestino({
  ancora,
  aberto,
  aoFechar,
  servidores,
  instalacoes,
  escolhida,
  tipo,
  ligado,
  aoEscolher,
  aoAjustar,
  aoNova
}: {
  ancora: React.RefObject<HTMLElement | null>
  aberto: boolean
  aoFechar: () => void
  servidores: Instancia[] | null // null: modo amigo (sem o grupo Servidores)
  instalacoes: Instancia[]
  escolhida: string | null // chaveDe da escolhida
  tipo: TipoConteudo
  ligado: string | null // nome do servidor ligado (os outros não viram o ativo agora)
  aoEscolher: (i: Instancia) => void
  aoAjustar: (i: Instancia) => void // atalho para Versão e loader
  aoNova: () => void
}): React.JSX.Element {
  const painel = useRef<HTMLDivElement>(null)
  const id = useId()

  // Ao abrir, o foco vai para a escolhida (ou a primeira linha). O Flutuante põe o conteúdo na
  // camada do topo um quadro depois: tenta por alguns quadros.
  useEffect(() => {
    if (!aberto) return
    let quadro = 0
    let tentativas = 0
    const focar = (): void => {
      const p = painel.current
      const alvo =
        p?.querySelector<HTMLElement>('[data-linha][aria-current=true]') ??
        p?.querySelector<HTMLElement>('[data-linha]')
      alvo?.focus({ preventScroll: true })
      alvo?.scrollIntoView({ block: 'nearest' })
      if (document.activeElement !== alvo && tentativas++ < 10)
        quadro = requestAnimationFrame(focar)
    }
    quadro = requestAnimationFrame(focar)
    return () => cancelAnimationFrame(quadro)
  }, [aberto])

  function fechar(): void {
    aoFechar()
    ancora.current?.focus({ preventScroll: true })
  }

  // Setas entre os botões (linhas apagadas também: o leitor de tela lê o motivo). Tab fecha.
  function teclas(e: React.KeyboardEvent): void {
    const botoes = [...(painel.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    const i = botoes.indexOf(document.activeElement as HTMLButtonElement)
    const ir = (n: number): void => {
      e.preventDefault()
      const alvo = botoes[(n + botoes.length) % botoes.length]
      alvo?.focus({ preventScroll: true })
      alvo?.scrollIntoView({ block: 'nearest' }) // o seletor rola sozinho quando há muitas
    }
    if (e.key === 'ArrowDown') ir(i + 1)
    else if (e.key === 'ArrowUp') ir(i - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(botoes.length - 1)
    else if (e.key === 'Tab') {
      e.preventDefault()
      fechar()
    }
  }

  const linha = (i: Instancia): React.JSX.Element => {
    const motivo =
      motivoDoTipo(i, tipo) ??
      (i.destino === 'servidor' && !i.ativo && ligado
        ? t('destino.desligueParaTrocar', { nome: ligado })
        : null)
    const marcada = escolhida === chaveDe(i)
    const idMotivo = `${id}-${chaveDe(i)}`
    return (
      <li key={chaveDe(i)} className="flex items-center gap-1">
        <button
          type="button"
          data-linha
          aria-current={marcada || undefined}
          aria-disabled={motivo ? true : undefined}
          aria-describedby={motivo ? idMotivo : undefined}
          onClick={() => {
            if (motivo) return
            aoEscolher(i) // antes de fechar: fechar esquece o projeto que esperava o destino
            aoFechar()
          }}
          className={`flex min-h-(--alvo) min-w-0 flex-1 items-center gap-3 rounded-(--raio-controle-pequeno) px-2.5 py-2 text-left outline-none focus-visible:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-destaque ${
            motivo ? 'cursor-not-allowed' : 'passar:bg-superficie-2'
          }`}
        >
          <span className={`flex min-w-0 flex-1 items-center gap-3 ${motivo ? 'opacity-55' : ''}`}>
            <IconeInstancia i={i} tam={32} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold" title={i.nome}>
                {i.nome}
              </span>
              <span className="text-meta text-texto-suave">{loaderEVersao(i)}</span>
            </span>
          </span>
          {marcada && <IconeOk aria-hidden="true" className="h-4 w-4 shrink-0 text-destaque" />}
        </button>
        {motivo && (
          <span className="flex max-w-[11rem] shrink-0 flex-col items-end gap-0.5 pr-1 text-right">
            <span id={idMotivo} className="text-meta text-texto-suave">
              {motivo}
            </span>
            {motivoDoTipo(i, tipo) && loaderResolve(i, tipo) && (
              <button
                type="button"
                onClick={() => {
                  aoFechar()
                  aoAjustar(i)
                }}
                className="rounded-(--raio-controle-pequeno) text-meta font-semibold text-play underline underline-offset-2 outline-none focus-visible:outline-2 focus-visible:outline-destaque"
              >
                {tNome('Versão e loader')}
              </button>
            )}
          </span>
        )}
      </li>
    )
  }

  const grupo = (titulo: string, itens: Instancia[]): React.JSX.Element => (
    <div className="flex flex-col gap-1">
      <h3 className="px-2.5 pt-1 text-meta font-semibold text-texto-suave">{titulo}</h3>
      <ul className="flex flex-col">{itens.map(linha)}</ul>
    </div>
  )

  return (
    <Flutuante
      ancora={ancora}
      aberto={aberto}
      aoFechar={fechar}
      alinhar="fim"
      role="dialog"
      rotulo={t('destino.escolherDestino')}
    >
      <div
        ref={painel}
        onKeyDown={teclas}
        data-testid="seletor-destino"
        className="flex max-h-[calc(100vh-11rem)] w-[min(28rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto overscroll-contain rounded-(--raio-item) border border-borda bg-flutuante p-2 text-corpo text-texto shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]"
      >
        {servidores && servidores.length > 0 && grupo(tNome('Servidores'), servidores)}
        {grupo(tNome('Instalações'), instalacoes)}
        <button
          type="button"
          onClick={() => {
            aoFechar()
            aoNova()
          }}
          className="flex min-h-(--alvo) items-center gap-2 rounded-(--raio-controle-pequeno) border-t border-borda px-2.5 text-left font-semibold text-play outline-none passar:bg-superficie-2 focus-visible:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-destaque"
        >
          <span aria-hidden="true" className="text-lg leading-none">
            +
          </span>
          {t('destino.novaInstalacao')}
        </button>
      </div>
    </Flutuante>
  )
}

// A fonte de um resultado: uma marca pequena com a inicial (sem logo de terceiros) e o nome.
const COR_FONTE: Record<Fonte, string> = {
  modrinth: 'bg-destaque text-texto-no-destaque',
  curseforge: 'bg-aviso text-fundo',
  hangar: 'bg-play text-fundo'
}

export function MarcaDaFonte({ fonte }: { fonte: Fonte }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`texto-pixel inline-flex h-[1.1em] w-[1.1em] shrink-0 items-center justify-center rounded-[0.25em] text-[0.75em] leading-none ${COR_FONTE[fonte]}`}
    >
      {NOMES_FONTES[fonte].charAt(0)}
    </span>
  )
}

export function NomeDaFonte({ fonte }: { fonte: Fonte }): React.JSX.Element {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-meta text-texto-suave">
      <MarcaDaFonte fonte={fonte} />
      {NOMES_FONTES[fonte]}
    </span>
  )
}
