import { useEffect, useState } from 'react'
import type { Amigo, ErroTela, ListaId, Resultado } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { Botao, CaixaSelecao, Campo, Dialogo, Interruptor, Secao } from '../componentes/ui'
import { useEstadoServidor } from '../servidor/comandos'
import { t } from '../../../shared/i18n'

const TEXTOS: Record<
  ListaId,
  { explicacao: string; titulo: string; campo: string; maximo: number; remover: string }
> = {
  whitelist: {
    explicacao: t('whitelist.soQuemEstaNestaLista'),
    titulo: t('whitelist.naWhitelist'),
    campo: t('whitelist.nomeNoJogo'),
    maximo: 16,
    remover: t('whitelist.remover')
  },
  ops: {
    explicacao: t('whitelist.operadoresPodemUsarTodosOs'),
    titulo: t('whitelist.operadores'),
    campo: t('whitelist.nomeNoJogo'),
    maximo: 16,
    remover: t('whitelist.tirarOp')
  },
  banidos: {
    explicacao: t('whitelist.quemEstaNestaListaNao'),
    titulo: t('whitelist.jogadoresBanidos'),
    campo: t('whitelist.nomeNoJogo'),
    maximo: 16,
    remover: t('whitelist.desbanir')
  },
  ipsBanidos: {
    explicacao: t('whitelist.ninguemConsegueEntrarNoServidor'),
    titulo: t('whitelist.ipsBanidos'),
    campo: t('whitelist.enderecoIpEx12345'),
    maximo: 15,
    remover: t('whitelist.desbanir')
  }
}

// Jogadores › Whitelist: o interruptor em cima da lista. Depois de adicionar quem já entrou, a
// lista mostra o que o processo principal devolveu: ligado, o servidor demora a gravar o arquivo.
export function Whitelist(): React.JSX.Element {
  const [nova, setNova] = useState<{ vez: number; itens?: Amigo[] }>({ vez: 0 })
  return (
    <>
      <InterruptorDaWhitelist
        aoAdicionar={(itens) => setNova((n) => ({ vez: n.vez + 1, itens }))}
      />
      <ListaDoServidor key={nova.vez} lista="whitelist" inicial={nova.itens} />
    </>
  )
}

function InterruptorDaWhitelist({
  aoAdicionar
}: {
  aoAdicionar: (lista: Amigo[]) => void
}): React.JSX.Element {
  const { estado } = useEstadoServidor()
  const [ligada, setLigada] = useState<boolean | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [candidatos, setCandidatos] = useState<Amigo[]>([])
  const [marcados, setMarcados] = useState<string[]>([])
  const parado = estado === 'ligado' || estado === 'desligado'

  useEffect(() => {
    window.api.whitelistLigada().then((r) => (r.ok ? setLigada(r.valor) : setErro(r.erro)))
  }, [])

  async function mudar(ligar: boolean): Promise<void> {
    setErro(null)
    setOcupado(true)
    const r = await window.api.ligarWhitelist(ligar)
    setOcupado(false)
    if (!r.ok) return setErro(r.erro)
    setLigada(r.valor)
    if (!r.valor) return
    const quem = await window.api.quemJaEntrou()
    if (!quem.ok) return setErro(quem.erro)
    setCandidatos(quem.valor)
    setMarcados(quem.valor.map((a) => a.name))
  }

  async function adicionarMarcados(): Promise<void> {
    setErro(null)
    setOcupado(true)
    const r = await window.api.adicionarQuemJaEntrou(marcados)
    setOcupado(false)
    if (!r.ok) return setErro(r.erro) // o diálogo fica aberto para tentar de novo
    setCandidatos([])
    aoAdicionar(r.valor)
  }

  return (
    <div data-testid="whitelist-interruptor" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-corpo font-bold">{t('whitelist.soQuemEstaNaLista')}</p>
          <p className="text-secundario text-texto-suave">
            {parado ? t('whitelist.soQuemEstaNaListaTexto') : t('whitelist.espereOServidor')}
          </p>
        </div>
        <Interruptor
          rotulo={t('whitelist.soQuemEstaNaLista')}
          ligado={ligada === true}
          disabled={ligada === null || ocupado || !parado}
          aoMudar={(v) => void mudar(v)}
        />
      </div>
      {erro && candidatos.length === 0 && <MensagemErro erro={erro} />}
      <Dialogo
        aberto={candidatos.length > 0}
        titulo={t('whitelist.quemJaEntrouTitulo')}
        aoCancelar={() => setCandidatos([])}
        rotuloCancelar={t('whitelist.agoraNao')}
        acao={{
          rotulo: t('whitelist.adicionarMarcados'),
          ocupado,
          desabilitado: marcados.length === 0,
          aoClicar: () => void adicionarMarcados()
        }}
      >
        <p>{t('whitelist.quemJaEntrouTexto')}</p>
        <ul className="mt-2">
          {candidatos.map((a) => (
            <li key={a.uuid}>
              <CaixaSelecao
                marcada={marcados.includes(a.name)}
                disabled={ocupado}
                aoMudar={(v) =>
                  setMarcados((m) => (v ? [...m, a.name] : m.filter((n) => n !== a.name)))
                }
              >
                {a.name}
              </CaixaSelecao>
            </li>
          ))}
        </ul>
        {erro && candidatos.length > 0 && <MensagemErro erro={erro} />}
      </Dialogo>
    </div>
  )
}

// Uma das listas .json do servidor, com adicionar e remover. Ligado, o app manda o comando;
// desligado, edita o arquivo.
export function ListaDoServidor({
  lista,
  inicial
}: {
  lista: ListaId
  inicial?: Amigo[] // já veio pronta: não relê o arquivo
}): React.JSX.Element {
  const textos = TEXTOS[lista]
  const [itens, setItens] = useState<Amigo[]>(inicial ?? [])
  const [valor, setValor] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => {
    if (inicial) return
    window.api.listarLista(lista).then((r) => (r.ok ? setItens(r.valor) : setErro(r.erro)))
  }, [lista, inicial])

  async function executar(acao: () => Promise<Resultado<Amigo[]>>): Promise<boolean> {
    setErro(null)
    setOcupado(true)
    const r = await acao()
    setOcupado(false)
    if (r.ok) setItens(r.valor)
    else setErro(r.erro)
    return r.ok
  }

  async function adicionar(evento: React.FormEvent): Promise<void> {
    evento.preventDefault()
    if (valor.trim() && (await executar(() => window.api.adicionarNaLista(lista, valor)))) {
      setValor('')
    }
  }

  return (
    <>
      <Secao titulo={t('whitelist.adicionar')}>
        <p className="text-meta text-muted">{textos.explicacao}</p>
        <form onSubmit={adicionar} className="flex gap-2">
          <Campo
            value={valor}
            maxLength={textos.maximo}
            placeholder={textos.campo}
            aria-label={textos.campo}
            onChange={(e) => setValor(e.target.value)}
          />
          <Botao type="submit" variante="primario" disabled={ocupado || !valor.trim()}>
            {t('whitelist.adicionar')}
          </Botao>
        </form>
        {erro && <MensagemErro erro={erro} />}
      </Secao>

      <Secao titulo={`${textos.titulo} (${itens.length})`}>
        {itens.length === 0 ? (
          <p className="text-meta text-muted">{t('whitelist.ninguemNaListaAinda')}</p>
        ) : (
          <ul className="divide-y divide-linha border border-linha bg-panel">
            {itens.map((a) => (
              <li
                key={a.uuid || a.name}
                className="anim-item flex h-11 items-center justify-between px-3"
              >
                <span className="text-meta">{a.name}</span>
                <Botao
                  variante="perigo"
                  tamanho="pequeno"
                  onClick={() => executar(() => window.api.removerDaLista(lista, a.name))}
                  disabled={ocupado}
                >
                  {textos.remover}
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </>
  )
}
