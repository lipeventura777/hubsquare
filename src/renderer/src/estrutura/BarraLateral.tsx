import { useEffect, useState } from 'react'
import type { ContaTela, EstadoServidor } from '../../../shared/tipos'
import {
  itemAtivo,
  itensDaBarra,
  type ItemDaBarra,
  type PaginaApp,
  type Rota
} from '../../../shared/navegacaoRegras'
import { Logo, Wordmark } from '../componentes/Logo'
import { useAparencia } from '../aparencia/useAparencia'
import {
  Icone,
  IconeConfiguracoes,
  IconeExplorar,
  IconeInstalacoes,
  IconeRecolher
} from '../icones'
import { IconeServidor } from '../icones'
import { t, tNome } from '../../../shared/i18n'

// Passo 54: barra lateral única, com grupos (docs/ui/ESPEC-UI.md, seções 2 e 5, e o mockup
// "Componente barra lateral"). Aberta: 232 px, ícone de 22 px e rótulo. Recolhida: 72 px, só os
// ícones no centro, divisórias no lugar dos nomes de grupo e a dica com o nome ao passar o mouse
// ou focar pelo teclado.

type Desenho = (p: { className?: string }) => React.JSX.Element

const ICONES: Record<PaginaApp, Desenho> = {
  Início: (p) => <Icone nome="inicio" {...p} />,
  Servidores: IconeServidor,
  Servidor: IconeServidor,
  Jogar: (p) => <Icone nome="jogar" {...p} />,
  Instalações: IconeInstalacoes,
  Instalação: IconeInstalacoes,
  Explorar: IconeExplorar,
  Configurações: IconeConfiguracoes
}

// Cor do ícone ativo: a do grupo (PlaySquare em --play, o resto em --destaque).
const COR_ATIVA: Record<ItemDaBarra['grupo'], string> = {
  geral: 'text-destaque',
  serv: 'text-destaque',
  play: 'text-play',
  rodape: 'text-destaque'
}

export function BarraLateral({
  rota,
  aoIr,
  recolhida,
  aoRecolher,
  amigo,
  estado
}: {
  rota: Rota
  aoIr: (pagina: PaginaApp) => void
  recolhida: boolean
  aoRecolher: () => void
  amigo: boolean
  estado: EstadoServidor
}): React.JSX.Element {
  const ativo = itemAtivo(rota)
  const itens = itensDaBarra(amigo)
  const conta = useConta(rota)
  // Aparência › Tema › Logo: escondida, a linha da marca sai inteira (Sobre sempre mostra).
  const logoNaBarra = useAparencia().aparencia?.logoNaBarra !== false
  const ligado = estado === 'ligado'

  const item = (i: ItemDaBarra): React.JSX.Element => (
    <ItemNav
      key={i.pagina}
      item={i}
      ativo={i.pagina === ativo}
      recolhida={recolhida}
      aoClicar={() => aoIr(i.pagina)}
      ponto={i.pagina === 'Servidores' && ligado ? t('barraLateral.servidorLigado') : undefined}
    />
  )
  const grupo = (g: ItemDaBarra['grupo']): ItemDaBarra[] => itens.filter((i) => i.grupo === g)
  const [inicio, explorar] = grupo('geral')

  return (
    <nav
      aria-label={t('barraLateral.navegacao')}
      data-testid="barra-lateral"
      data-recolhida={recolhida || undefined}
      className={`relative z-20 flex h-screen shrink-0 flex-col border-r border-borda bg-(--barra) py-5 ${
        recolhida ? 'w-(--barra-recolhida) px-3' : 'w-(--barra-aberta) px-3'
      }`}
    >
      {logoNaBarra && (
        <div
          data-marca-barra
          className={`mb-4 flex h-11 shrink-0 items-center gap-2.5 ${recolhida ? 'justify-center' : 'px-3'}`}
        >
          <Logo tamanho={32} />
          {!recolhida && <Wordmark className="text-cartao" />}
        </div>
      )}

      <ul className="flex flex-col gap-1">
        {item(inicio)}
        {grupo('serv').length > 0 && (
          <TituloGrupo nome="ServSquare" cor="bg-destaque" recolhida={recolhida} />
        )}
        {grupo('serv').map(item)}
        <TituloGrupo nome="PlaySquare" cor="bg-play" recolhida={recolhida} />
        {grupo('play').map(item)}
        <li aria-hidden="true" className={recolhida ? 'my-2 border-t border-borda' : 'h-4'} />
        {item(explorar)}
      </ul>

      <div className="mt-auto flex flex-col gap-1">
        <ul className="flex flex-col">{grupo('rodape').map(item)}</ul>
        <div className="my-2 border-t border-borda" />
        <RodapeConta conta={conta} recolhida={recolhida} aoAbrir={() => aoIr('Configurações')} />
        <BotaoRecolher recolhida={recolhida} aoRecolher={aoRecolher} />
      </div>
    </nav>
  )
}

function TituloGrupo({
  nome,
  cor,
  recolhida
}: {
  nome: string
  cor: string
  recolhida: boolean
}): React.JSX.Element {
  // Recolhida, o nome do grupo vira uma divisória (o leitor de tela ouve os itens pelo nome).
  if (recolhida) return <li aria-hidden="true" className="my-2 border-t border-borda" />
  return (
    <li
      aria-hidden="true"
      className="mt-4 mb-1 flex items-center gap-2 px-3 text-sm font-semibold text-texto-suave"
    >
      <span className={`h-2 w-2 shrink-0 rounded-[2px] ${cor}`} />
      {nome}
    </li>
  )
}

// Dica ao lado do ícone na barra recolhida: aparece ao passar o mouse e ao focar pelo teclado.
function Dica({ texto }: { texto: string }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="dica-barra pointer-events-none absolute top-1/2 left-full z-(--z-flutuante) ml-3 -translate-y-1/2 rounded-(--raio-controle-pequeno) border border-borda bg-flutuante px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-texto opacity-0 shadow-lg transition-opacity duration-(--dur-fast) grupo-passar:opacity-100 group-focus-visible:opacity-100"
    >
      {texto}
    </span>
  )
}

function ItemNav({
  item,
  ativo,
  recolhida,
  aoClicar,
  ponto
}: {
  item: ItemDaBarra
  ativo: boolean
  recolhida: boolean
  aoClicar: () => void
  ponto?: string
}): React.JSX.Element {
  const Desenho = ICONES[item.pagina]
  const nome = tNome(item.pagina)
  return (
    <li className="list-none">
      <button
        type="button"
        data-nav={item.pagina}
        aria-current={ativo ? 'page' : undefined}
        aria-label={recolhida ? (ponto ? `${nome}, ${ponto}` : nome) : undefined}
        onClick={aoClicar}
        className={`group relative flex h-(--item-barra) w-full items-center rounded-(--raio-item) text-corpo transition-colors duration-(--dur-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque ${
          recolhida ? 'justify-center' : 'gap-3 px-3'
        } ${
          ativo
            ? 'bg-(--superficie-2) font-bold text-texto'
            : 'text-texto-suave passar:bg-superficie-2/60 passar:text-texto'
        }`}
      >
        <Desenho
          className={`h-(--icone-barra) w-(--icone-barra) shrink-0 ${ativo ? COR_ATIVA[item.grupo] : ''}`}
        />
        {!recolhida && <span className="min-w-0 flex-1 truncate text-left">{nome}</span>}
        {ponto && (
          <span
            title={ponto}
            className={`h-2 w-2 shrink-0 rounded-full bg-destaque ${recolhida ? 'absolute top-2.5 right-2.5' : ''}`}
          >
            {!recolhida && <span className="sr-only">{ponto}</span>}
          </span>
        )}
        {recolhida && <Dica texto={nome} />}
      </button>
    </li>
  )
}

// Conta: lida de novo a cada troca de tela (entrar ou sair em Configurações muda o rodapé).
function useConta(rota: Rota): ContaTela | null {
  const [conta, setConta] = useState<ContaTela | null>(null)
  useEffect(() => {
    let vivo = true
    window.api.contaEstado().then((r) => vivo && setConta(r.ok ? r.valor : null))
    return () => {
      vivo = false
    }
  }, [rota.pagina, rota.secao])
  return conta
}

function RodapeConta({
  conta,
  recolhida,
  aoAbrir
}: {
  conta: ContaTela | null
  recolhida: boolean
  aoAbrir: () => void
}): React.JSX.Element {
  const perfil = conta?.perfil
  const nome = perfil?.nome ?? t('barraLateral.entrarComConta')
  return (
    <button
      type="button"
      data-testid="barra-conta"
      onClick={aoAbrir}
      aria-label={recolhida ? nome : undefined}
      className={`group relative flex min-h-(--item-barra) w-full items-center rounded-(--raio-item) py-1.5 text-left transition-colors duration-(--dur-fast) passar:bg-superficie-2/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque ${
        recolhida ? 'justify-center' : 'gap-3 px-3'
      }`}
    >
      {perfil?.cabeca ? (
        <img
          src={perfil.cabeca}
          alt=""
          className="h-8 w-8 [image-rendering:pixelated] shrink-0 rounded-(--raio-controle-pequeno)"
        />
      ) : (
        <span
          aria-hidden="true"
          className="h-8 w-8 shrink-0 rounded-(--raio-controle-pequeno) border border-borda bg-(--superficie-2)"
        />
      )}
      {!recolhida && (
        <span className="min-w-0 flex-1">
          <span title={nome} className="block truncate text-corpo font-bold text-texto">
            {nome}
          </span>
          {perfil && (
            <span className="block truncate text-sm text-texto-suave">
              {t('barraLateral.contaMicrosoft')}
            </span>
          )}
        </span>
      )}
      {recolhida && <Dica texto={nome} />}
    </button>
  )
}

function BotaoRecolher({
  recolhida,
  aoRecolher
}: {
  recolhida: boolean
  aoRecolher: () => void
}): React.JSX.Element {
  const nome = recolhida ? t('barraLateral.expandirBarra') : t('barraLateral.recolherBarra')
  return (
    <button
      type="button"
      data-testid="recolher-barra"
      onClick={aoRecolher}
      aria-expanded={!recolhida}
      aria-keyshortcuts="Control+B"
      aria-label={recolhida ? nome : undefined}
      className={`group relative flex h-(--alvo) w-full items-center rounded-(--raio-item) text-sm text-texto-suave transition-colors duration-(--dur-fast) passar:text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque ${
        recolhida ? 'justify-center' : 'gap-3 px-3'
      }`}
    >
      <IconeRecolher className={`h-4 w-4 shrink-0 ${recolhida ? 'rotate-180' : ''}`} />
      {!recolhida && <span className="flex-1 text-left">{nome}</span>}
      {!recolhida && (
        <kbd className="font-sans text-xs text-texto-suave">{t('barraLateral.atalho')}</kbd>
      )}
      {recolhida && <Dica texto={`${nome} (${t('barraLateral.atalho')})`} />}
    </button>
  )
}
