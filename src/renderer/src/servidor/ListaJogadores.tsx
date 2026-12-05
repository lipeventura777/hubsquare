import { IconeMaisAcoes } from '../icones'
import { useEffect, useState } from 'react'
import { MODOS, NOMES_MODOS, type ErroTela } from '../../../shared/tipos'
import { CabecaJogador } from '../componentes/paineis'
import { Campo, Dialogo, Menu } from '../componentes/ui'
import { botaoIcone } from '../componentes/estilos'
import { comandos, enviar, useJogadores } from './comandos'
import { t } from '../../../shared/i18n'

// Jogando agora (Visão geral, Passo 58): cabeça, nome e menu ⋯ de cada jogador online.
export function ListaJogadores({
  aoErro
}: {
  aoErro: (erro: ErroTela | null) => void
}): React.JSX.Element {
  const jogadores = useJogadores()
  const [expulsando, setExpulsando] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [maximo, setMaximo] = useState<number | null>(null)
  useEffect(() => {
    window.api.lerConfiguracoes().then((r) => r.ok && setMaximo(r.valor.configuracoes.maxJogadores))
  }, [])

  async function executar(comando: string): Promise<boolean> {
    aoErro(null)
    const r = await enviar(comando)
    if (!r.ok) aoErro(r.erro)
    return r.ok
  }

  async function expulsar(): Promise<void> {
    if (expulsando && (await executar(comandos.expulsar(expulsando, motivo)))) {
      setExpulsando(null)
      setMotivo('')
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-(--raio-item) border border-borda bg-superficie p-5">
      <h2 className="text-cartao font-bold">
        {t('visaoGeral.jogandoAgora')}{' '}
        {maximo !== null && (
          <span className="font-normal text-texto-suave tabular-nums">
            {t('visaoGeral.deMaximo', { n: jogadores.length, max: maximo })}
          </span>
        )}
      </h2>
      {jogadores.length === 0 ? (
        <p className="text-secundario text-texto-suave">{t('listaJogadores.ninguemOnlineAgora')}</p>
      ) : (
        <ul className="flex flex-col">
          {jogadores.map((nome) => (
            <li key={nome} className="anim-item flex min-h-(--alvo) items-center gap-3">
              <CabecaJogador nome={nome} tamanho={28} online />
              <span className="min-w-0 flex-1 truncate text-corpo font-semibold" title={nome}>
                {nome}
              </span>
              <Menu
                rotulo={t('listaJogadores.acoesPara', { nome })}
                classeBotao={botaoIcone}
                itens={[
                  {
                    rotulo: t('listaJogadores.darOp'),
                    aoClicar: () => executar(comandos.darOp(nome))
                  },
                  {
                    rotulo: t('listaJogadores.tirarOp'),
                    aoClicar: () => executar(comandos.tirarOp(nome))
                  },
                  ...MODOS.map((m) => ({
                    rotulo: t('listaJogadores.modo', { v: NOMES_MODOS[m] }),
                    aoClicar: () => executar(comandos.mudarModo(nome, m))
                  })),
                  { rotulo: t('listaJogadores.expulsar'), aoClicar: () => setExpulsando(nome) }
                ]}
              >
                <IconeMaisAcoes />
              </Menu>
            </li>
          ))}
        </ul>
      )}

      <Dialogo
        aberto={expulsando !== null}
        titulo={t('listaJogadores.expulsar2', { v: expulsando ?? '' })}
        aoCancelar={() => setExpulsando(null)}
        acao={{ rotulo: t('listaJogadores.expulsar3'), variante: 'perigo', aoClicar: expulsar }}
      >
        <label className="flex flex-col gap-1 text-meta">
          {t('listaJogadores.motivoOpcionalApareceParaO')}
          <Campo value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
        </label>
      </Dialogo>
    </section>
  )
}
