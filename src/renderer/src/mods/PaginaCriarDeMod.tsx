import { useState } from 'react'
import type {
  ErroTela,
  InfoServidor,
  ProjetoExplorar,
  TipoConteudo,
  TipoId
} from '../../../shared/tipos'
import { t, tNome } from '../../../shared/i18n'
import {
  avisarInstalacaoCriada,
  cancelarEscolhaDeMod,
  devolverModEscolhido,
  lerRascunho,
  type PedidoDeEscolha
} from '../estrutura/criacao'
import { criarComModpack } from '../estrutura/navegar'
import { useMudancasPendentes } from '../estrutura/mudancasPendentes'
import { CabecalhoPagina } from '../estrutura/CabecalhoPagina'
import { ApiComPartes } from '../componentes/api'
import { MensagemErro } from '../componentes/MensagemErro'
import { Botao } from '../componentes/ui'
import { Explorar } from './Explorar'
import { PainelConferirCriar, type ProjetoParaCriar } from './PainelConferirCriar'

// Sem alvo, a busca e os detalhes vão pelos canais próprios do Passo 71.
const PARTES = {
  buscarExplorar: (f: Parameters<Window['api']['buscarExplorar']>[0]) =>
    window.api.buscarExplorarParaCriar(f),
  detalhesProjeto: (...a: Parameters<Window['api']['detalhesProjeto']>) =>
    window.api.detalhesParaCriar(...a)
}

// Só o Explorar lê isto, e sem destino ele não usa versão nem loader.
const INFO_VAZIA = {
  id: 'criar',
  nome: '',
  tipo: 'paper',
  versao: '',
  java: 21,
  pasta: ''
} as unknown as InfoServidor

// Passo 71b: o Explorar normal (barra lateral e fundo do app) usado para escolher o mod ou modpack
// de uma instalação ou de um servidor novo. Escolher nunca cria nada: na instalação abre o painel
// "Conferir e criar"; no servidor volta para a página Criar servidor.
export function PaginaCriarDeMod({ pedido }: { pedido: PedidoDeEscolha }): React.JSX.Element {
  const { alvo } = pedido
  const [escolhido, setEscolhido] = useState<ProjetoParaCriar | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [versaoDoFiltro, setVersaoDoFiltro] = useState<string | null>(null)
  // Sair pela barra lateral desiste da criação: pergunta se já havia algo preenchido.
  useMudancasPendentes(alvo === 'servidor' ? !!lerRascunho()?.mexeu : !!escolhido)

  async function escolher(p: ProjetoExplorar, tipo: TipoConteudo): Promise<void> {
    if (p.fonte !== 'modrinth') return
    setErro(null)
    const ehPack = tipo === 'modpack'
    if (alvo === 'jogo')
      return setEscolhido({ id: p.id, titulo: p.titulo, tipo: ehPack ? 'modpack' : 'mod' })
    if (ehPack) {
      cancelarEscolhaDeMod()
      return criarComModpack(p.id, 'modrinth')
    }
    const r = await window.api.escolhaParaServidor(p.id)
    if (!r.ok) return setErro(r.erro)
    devolverModEscolhido(
      { id: p.id, titulo: r.valor.titulo },
      r.valor.tipo as TipoId,
      r.valor.versao
    )
  }

  return (
    <>
      <div className="coluna-pagina shrink-0">
        <CabecalhoPagina titulo={tNome('Explorar')} />
        <div className="pt-4">
          <section
            aria-label={t('criarDeMod.criandoRotulo')}
            data-testid="cartao-criando"
            className="flex min-w-0 items-center gap-4 rounded-(--raio-item) border border-borda bg-superficie px-4 py-3"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-cartao font-bold">
                {alvo === 'jogo'
                  ? t('criarDeMod.criandoInstalacao')
                  : t('criarDeMod.criandoServidor')}
              </p>
              <p className="text-meta text-texto-suave">
                {alvo === 'jogo' ? t('criarDeMod.dicaInstalacao') : t('criarDeMod.dicaServidor')}
              </p>
            </div>
            <Botao onClick={cancelarEscolhaDeMod}>{t('criarDeMod.cancelar')}</Botao>
          </section>
        </div>
        {erro && (
          <div className="pt-4">
            <MensagemErro erro={erro} />
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="coluna-pagina flex items-start gap-6 pt-5 pb-6">
          <div className="min-w-0 flex-1">
            <ApiComPartes partes={PARTES}>
              <Explorar
                info={INFO_VAZIA}
                aoInstalar={async () => {}}
                modoEscolha={{ alvo, escolhidoId: escolhido?.id ?? null }}
                inicio={{ tipo: pedido.tipoInicial, termo: '', fonte: 'modrinth' }}
                aoMudarFiltros={(f) => {
                  setVersaoDoFiltro(f.versao ?? null)
                }}
                aoSemDestino={(p, tipo) => void escolher(p, tipo)}
              />
            </ApiComPartes>
          </div>
          {escolhido && (
            <PainelConferirCriar
              projeto={escolhido}
              versaoDoFiltro={versaoDoFiltro}
              aoFechar={() => setEscolhido(null)}
              aoCriada={(id) => avisarInstalacaoCriada(id ?? '')}
            />
          )}
        </div>
      </div>
    </>
  )
}
