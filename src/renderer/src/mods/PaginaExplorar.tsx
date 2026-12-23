import { useEffect, useRef, useState } from 'react'
import type {
  ErroTela,
  InfoServidor,
  Instalacao,
  ItemServidor,
  ProjetoExplorar,
  TipoConteudo
} from '../../../shared/tipos'
import { NOMES_TIPOS } from '../../../shared/tipos'
import type { Fonte } from '../../../shared/fontes'
import type { Rota } from '../../../shared/navegacaoRegras'
import {
  destinoInicial,
  lerDestino,
  textoDoDestino,
  type DestinoEscolhido
} from '../../../shared/destinoExplorarRegras'
import {
  CHAVE_DESTINO,
  CHAVE_INSTALACAO,
  pedirNovaInstalacao,
  recarregarEm
} from '../estrutura/navegar'
import { Janela } from '../componentes/Janela'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { useIconeAtivo } from '../componentes/useIconeAtivo'
import { Botao, EstadoVazio, PaginaAjustes } from '../componentes/ui'
import { IconeExplorar, IconeFechar } from '../icones'
import { TelaDoJogo } from '../playsquare/ConteudoDoJogo'
import { TelaMods } from './TelaMods'
import type { ExtrasExplorar } from './Explorar'
import {
  CartaoDestino,
  FaixaVoltar,
  SeletorDeDestino,
  chaveDe,
  type Instancia
} from './DestinoExplorar'
import { t, tNome } from '../../../shared/i18n'

// Passo 60: a página do Explorar. Travado (veio do "Adicionar conteúdo" de uma instância): sem
// seletor, com o Voltar. Pela barra lateral: o cartão "Instalando em" com o Trocar, o destino
// lembrado e, sem destino, o Instalar que pede a escolha antes.

function ler(chave: string, onde: Storage = localStorage): string | null {
  try {
    return onde.getItem(chave)
  } catch {
    return null
  }
}
function gravar(chave: string, valor: string | null, onde: Storage = localStorage): void {
  try {
    if (valor === null) onde.removeItem(chave)
    else onde.setItem(chave, valor)
  } catch {
    // sem armazenamento: só não lembra
  }
}

// O que atravessa a troca de destino: tipo, busca e fonte, e o projeto que esperava o destino.
// Fica na sessão porque trocar o servidor ativo recarrega o app.
const CHAVE_PASSAGEM = 'hubsquare:explorarPassagem'
interface Passagem {
  filtros?: { tipo: TipoConteudo; termo: string; fonte: Fonte }
  pendente?: ProjetoExplorar
}
function lerPassagem(): Passagem {
  try {
    return JSON.parse(ler(CHAVE_PASSAGEM, sessionStorage) ?? '{}') as Passagem
  } catch {
    return {}
  }
}

const doServidor = (s: ItemServidor): Instancia => ({
  destino: 'servidor',
  id: s.id,
  nome: s.nome,
  imagem: s.icone,
  tipo: s.tipo,
  versao: s.versao,
  ativo: s.ativo
})
const daInstalacao = (i: Instalacao): Instancia => ({
  destino: 'jogo',
  id: i.id,
  nome: i.nome,
  imagem: i.imagem,
  tipo: i.loader,
  versao: i.versao
})

export function PaginaExplorar({
  rota,
  ir,
  info,
  amigo
}: {
  rota: Rota
  ir: (r: Rota) => void
  info: InfoServidor | null // o servidor ativo
  amigo: boolean
}): React.JSX.Element {
  const travado = rota.secao === 'travado'
  const comServidor = !amigo && !!info
  const [instalacoes, setInstalacoes] = useState<Instalacao[] | null>(null)
  const [servidores, setServidores] = useState<ItemServidor[] | null>(amigo ? [] : null)
  const [lembrado, setLembrado] = useState(() => lerDestino(ler(CHAVE_DESTINO)))
  const [passagem] = useState(lerPassagem)
  const [aberto, setAberto] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [erroLista, setErroLista] = useState<ErroTela | null>(null) // não some com a próxima ação
  const [instalado, setInstalado] = useState<Instancia | null>(null)
  const ancora = useRef<HTMLButtonElement>(null)
  const filtros = useRef(passagem.filtros)
  // O tipo escolhido no Explorar: o seletor apaga quem não aceita.
  const [tipo, setTipo] = useState<TipoConteudo>(passagem.filtros?.tipo ?? 'mod')
  const pendente = useRef<ProjetoExplorar | null>(null)
  // O que o Explorar do destino escolhido recebe: tipo, busca e fonte, e o projeto que esperava.
  const [inicio, setInicio] = useState(passagem.filtros)
  const [pendenteEscolhido, setPendenteEscolhido] = useState(passagem.pendente ?? null)
  const iconeAtivo = useIconeAtivo(info?.id)

  useEffect(() => {
    gravar(CHAVE_PASSAGEM, null, sessionStorage) // usada uma vez só
    // Lista que falhou: segue vazia, mas o erro aparece (não é o mesmo que não ter nenhuma).
    window.api.listarInstalacoes().then((r) => {
      if (!r.ok) setErroLista(r.erro)
      setInstalacoes(r.ok ? r.valor : [])
    })
    if (!amigo) {
      window.api.listarServidores().then((r) => {
        if (!r.ok) setErroLista(r.erro)
        setServidores(r.ok ? r.valor : [])
      })
    }
  }, [amigo])

  // O aviso "Instalado em" some sozinho.
  useEffect(() => {
    if (!instalado) return
    const espera = setTimeout(() => setInstalado(null), 6000)
    return () => clearTimeout(espera)
  }, [instalado])

  const listas = instalacoes !== null && servidores !== null
  const idsInstalacoes = (instalacoes ?? []).map((i) => i.id)
  // Destino: travado, o da instância de onde veio; pela barra, o lembrado (ou a única instância).
  // undefined: ainda lendo as listas.
  const destino: DestinoEscolhido | null | undefined = travado
    ? rota.aba === 'servidor'
      ? { tipo: 'servidor' }
      : instalacoes
        ? { tipo: 'jogo', id: ler(CHAVE_INSTALACAO) ?? instalacoes[0]?.id ?? '' }
        : undefined
    : listas
      ? destinoInicial(
          comServidor ? lembrado : lembrado?.tipo === 'jogo' ? lembrado : null,
          comServidor ? Math.max(1, servidores!.length) : 0,
          idsInstalacoes
        )
      : lembrado && (lembrado.tipo === 'jogo' || comServidor)
        ? lembrado
        : undefined

  // A instância do destino, como o cartão e a faixa mostram.
  const ativo: Instancia | null = info
    ? {
        ...(servidores?.find((s) => s.ativo)
          ? doServidor(servidores.find((s) => s.ativo)!)
          : {
              destino: 'servidor',
              id: info.id,
              nome: info.nome,
              tipo: info.tipo,
              versao: info.versao,
              ativo: true
            }),
        imagem: iconeAtivo
      }
    : null
  const instancia: Instancia | null =
    destino?.tipo === 'servidor'
      ? ativo
      : destino?.tipo === 'jogo'
        ? ((instalacoes ?? []).map(daInstalacao).find((i) => i.id === destino.id) ?? null)
        : null

  // Onde a busca roda: o destino ou, sem ele, o servidor ativo ou a primeira instalação.
  const alvo: DestinoEscolhido | null =
    destino ??
    (comServidor
      ? { tipo: 'servidor' }
      : instalacoes?.[0]
        ? { tipo: 'jogo', id: instalacoes[0].id }
        : null)

  function abrirSeletor(): void {
    ancora.current?.scrollIntoView({ block: 'nearest' })
    setAberto(true)
  }

  // Guarda o que atravessa e vai para o destino novo (o corpo monta de novo com ele).
  async function escolher(i: Instancia): Promise<void> {
    setErro(null)
    const novo: DestinoEscolhido =
      i.destino === 'servidor' ? { tipo: 'servidor' } : { tipo: 'jogo', id: i.id }
    gravar(CHAVE_DESTINO, textoDoDestino(novo))
    setInicio(filtros.current)
    const esperando = pendente.current
    setPendenteEscolhido(esperando)
    const rotaNova: Rota = {
      pagina: 'Explorar',
      aba: i.destino === 'servidor' ? 'servidor' : 'jogo'
    }
    if (i.destino === 'servidor' && !i.ativo) {
      // O Explorar instala no servidor ativo: escolher outro servidor o torna o ativo.
      const r = await window.api.ativarServidor(i.id)
      if (!r.ok) return setErro(r.erro)
      // O app recarrega: a passagem vai pela sessão e é lida (e apagada) ao montar.
      gravar(
        CHAVE_PASSAGEM,
        JSON.stringify({ filtros: filtros.current, pendente: esperando ?? undefined }),
        sessionStorage
      )
      return recarregarEm(rotaNova)
    }
    setLembrado(novo)
    ir(rotaNova)
  }

  // Atalho para a Versão e loader da instância que não aceita o tipo.
  async function ajustar(i: Instancia): Promise<void> {
    if (i.destino === 'jogo') {
      gravar(CHAVE_INSTALACAO, i.id)
      return ir({ pagina: 'Instalação', aba: 'Configurações' })
    }
    const rotaNova: Rota = { pagina: 'Servidor', aba: 'Configurações', secao: 'Versão e loader' }
    if (i.ativo) return ir(rotaNova)
    const r = await window.api.ativarServidor(i.id)
    if (!r.ok) return setErro(r.erro)
    recarregarEm(rotaNova)
  }

  function abrirConteudo(i: Instancia): void {
    setInstalado(null)
    if (i.destino === 'servidor') return ir({ pagina: 'Servidor', aba: 'Conteúdo' })
    gravar(CHAVE_INSTALACAO, i.id)
    ir({ pagina: 'Instalação', aba: 'Conteúdo' })
  }

  const extras: ExtrasExplorar = {
    travado,
    inicio,
    pendente: destino ? (pendenteEscolhido ?? undefined) : undefined,
    aoMudarFiltros: (f) => {
      filtros.current = f
      setTipo(f.tipo)
    },
    aoInstalado: () => instancia && setInstalado(instancia),
    aoTrocarDestino: travado ? undefined : abrirSeletor,
    aoSemDestino: destino
      ? undefined
      : (p) => {
          pendente.current = p
          abrirSeletor()
        },
    topo: travado ? undefined : listas || destino ? (
      <CartaoDestino i={instancia} aberto={aberto} ancora={ancora} aoTrocar={abrirSeletor} />
    ) : (
      <div
        aria-hidden="true"
        className="anim-esqueleto h-[4.6rem] rounded-(--raio-item) bg-superficie-2"
      />
    )
  }

  const ligado = servidores?.find((s) => s.estado !== 'desligado')?.nome ?? null
  const corpo =
    destino === undefined ? (
      <PaginaAjustes>
        <Esqueleto linhas={4} />
      </PaginaAjustes>
    ) : !alvo ? (
      <PaginaAjustes>
        <EstadoVazio
          icone={<IconeExplorar />}
          titulo={t('destino.nadaParaInstalar')}
          texto={t('destino.crieUmaInstalacao')}
        >
          <Botao variante="primario" onClick={pedirNovaInstalacao}>
            {t('destino.novaInstalacao')}
          </Botao>
        </EstadoVazio>
      </PaginaAjustes>
    ) : alvo.tipo === 'servidor' ? (
      <TelaMods key={`servidor|${!destino}`} aba="Explorar" explorar={extras} />
    ) : (
      <TelaDoJogo
        key={`${alvo.id}|${!destino}`}
        tela="Explorar"
        instalacaoId={alvo.id}
        explorar={extras}
      />
    )

  return (
    <>
      {/* Passo 74b (Bancada 95): o Explorar numa janela. Travado numa instância, o canto diz onde
          instala e a faixa Voltar fica no topo do corpo. */}
      <Janela
        icone={<IconeExplorar />}
        titulo={tNome('Explorar')}
        canto={
          travado &&
          instancia && (
            <>
              <span className="truncate">
                {t('destino.instalandoEmNome', { nome: instancia.nome })}
              </span>
              <span>· {`${NOMES_TIPOS[instancia.tipo]} ${instancia.versao}`}</span>
            </>
          )
        }
        corpo="flex min-h-0 flex-col"
        rola={false}
      >
        {travado && instancia && (
          <div className="shrink-0 px-3 pt-3">
            <FaixaVoltar
              i={instancia}
              aoVoltar={() =>
                ir({
                  pagina: instancia.destino === 'servidor' ? 'Servidor' : 'Instalação',
                  aba: 'Conteúdo'
                })
              }
            />
          </div>
        )}
        {(erro ?? erroLista) && (
          <div className="shrink-0 px-3 pt-3">
            <MensagemErro erro={(erro ?? erroLista)!} />
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col">{corpo}</div>
      </Janela>
      {!travado && (
        <SeletorDeDestino
          ancora={ancora}
          aberto={aberto}
          aoFechar={() => {
            setAberto(false)
            pendente.current = null
          }}
          servidores={amigo ? null : (servidores ?? []).map(doServidor)}
          instalacoes={(instalacoes ?? []).map(daInstalacao)}
          escolhida={instancia && chaveDe(instancia)}
          tipo={tipo}
          ligado={ligado}
          aoEscolher={(i) => void escolher(i)}
          aoAjustar={(i) => void ajustar(i)}
          aoNova={pedirNovaInstalacao}
        />
      )}
      {/* Aviso curto depois de instalar, sem tirar o foco de onde a pessoa está. */}
      <div aria-live="polite" className="fixed right-4 bottom-4 z-10">
        {instalado && (
          <div
            data-testid="aviso-instalado"
            className="anim-aviso flex items-center gap-3 rounded-(--raio-item) border border-borda bg-flutuante py-2 pr-2 pl-4 text-corpo shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]"
          >
            <span className="max-w-[22rem] truncate">
              {t('destino.instaladoEm', { nome: instalado.nome })}
            </span>
            <button
              type="button"
              onClick={() => abrirConteudo(instalado)}
              className="min-h-(--alvo) rounded-(--raio-pequeno) px-3 font-semibold text-play underline-offset-2 passar:underline focus-visible:outline-2 focus-visible:outline-destaque"
            >
              {t('destino.abrir')}
            </button>
            <button
              type="button"
              aria-label={t('destino.fecharAviso')}
              onClick={() => setInstalado(null)}
              className="flex h-(--alvo) w-(--alvo) items-center justify-center rounded-(--raio-pequeno) text-texto-suave passar:text-texto focus-visible:outline-2 focus-visible:outline-destaque"
            >
              <IconeFechar className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
