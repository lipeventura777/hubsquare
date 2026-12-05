import { useCallback, useEffect, useState } from 'react'
import type { ErroTela, JogadorResumo } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { IconeJogadores, IconeSubmenu } from '../icones'
import { Esqueleto } from '../componentes/movimento'
import { CabecaJogador } from '../componentes/paineis'
import { Campo, EstadoVazio } from '../componentes/ui'
import { DetalhesJogador } from './DetalhesJogador'
import { PedidosParaEntrar } from './PedidosParaEntrar'
import { t } from '../../../shared/i18n'

// Jogadores › Todos e Online (DESIGN.md, 6.14 e 6.15): busca e a grade de cards. As listas
// (whitelist, operadores, banidos) ficam só nas subabas desde o Passo 58. Clicar num card abre os Detalhes do jogador.
export function TelaJogadores({ aba }: { aba: 'Todos' | 'Online' }): React.JSX.Element {
  const [jogadores, setJogadores] = useState<JogadorResumo[] | null>(null)
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  const carregar = useCallback((): void => {
    window.api.listarTodosJogadores().then((r) => {
      if (r.ok) setJogadores(r.valor)
      else setErro(r.erro)
    })
  }, [])

  useEffect(() => {
    carregar()
    const pararJogadores = window.api.aoMudarJogadores(() => carregar())
    const pararEstado = window.api.aoMudarEstado(() => carregar())
    return () => {
      pararJogadores()
      pararEstado()
    }
  }, [carregar])

  if (aberto) {
    return (
      <DetalhesJogador
        nome={aberto}
        aoVoltar={() => {
          setAberto(null)
          carregar()
        }}
      />
    )
  }

  const termo = busca.trim().toLowerCase()
  const visiveis = (jogadores ?? []).filter(
    (j) => (aba === 'Todos' || j.online) && j.nome.toLowerCase().includes(termo)
  )

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="coluna-pagina flex flex-col gap-4 py-8">
        <PedidosParaEntrar />
        <Campo
          type="search"
          value={busca}
          placeholder={t('telaJogadores.buscarPorNome')}
          aria-label={t('telaJogadores.buscarJogadorPorNome')}
          onChange={(e) => setBusca(e.target.value)}
        />

        {erro && <MensagemErro erro={erro} />}
        {jogadores === null && !erro ? (
          <Esqueleto linhas={4} forma="jogadores" />
        ) : visiveis.length === 0 ? (
          <EstadoVazio
            icone={<IconeJogadores />}
            titulo={
              termo
                ? t('telaJogadores.ninguemComEsseNome')
                : aba === 'Online'
                  ? t('telaJogadores.ninguemOnlineAgora')
                  : t('telaJogadores.ninguemEntrouNoServidorAinda')
            }
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-4">
            {visiveis.map((j) => (
              <li key={j.nome} className="anim-item">
                <button
                  type="button"
                  onClick={() => setAberto(j.nome)}
                  className="flex min-h-[4.8rem] w-full items-center gap-3 rounded-(--raio-item) border border-borda bg-superficie px-4 text-left transition-colors duration-(--dur-fast) passar:border-borda-campo"
                >
                  <CabecaJogador nome={j.nome} uuid={j.uuid} tamanho={40} online={j.online} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-corpo font-bold" title={j.nome}>
                      {j.nome}
                    </span>
                    <span className="text-meta text-texto-suave">
                      {j.online ? t('telaJogadores.online') : t('telaJogadores.offline')}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-texto-suave"
                  >
                    <IconeSubmenu className="h-4 w-4" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
