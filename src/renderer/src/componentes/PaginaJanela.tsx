import { Abas } from './ui'

// Passo 74b (Bancada 95): página com abas dentro de uma janela, como na referência. Barra de
// título com o caminho ("Servidores / Mundo da galera") e um recado no canto; embaixo, o
// cabeçalho com a capa, o nome (h1), a linha de detalhe e as ações; as abas em ficha; a folha com
// o conteúdo da aba (que rola sozinho); e a barra de status. O data-testid="cabecalho-pagina" é o
// mesmo do CabecalhoPagina, então os e2e acham o título e as abas do mesmo jeito.

export interface PassoDaTrilha {
  nome: string
  aoClicar: () => void
}

export function PaginaJanela({
  icone,
  caminho,
  titulo,
  canto,
  capa,
  detalhe,
  acoes,
  abas,
  aba,
  aoEscolherAba,
  status,
  children
}: {
  icone: React.ReactNode
  caminho: PassoDaTrilha[]
  titulo: string
  canto?: React.ReactNode
  capa?: React.ReactNode
  detalhe?: React.ReactNode
  acoes?: React.ReactNode
  abas: { id: string; nome: string; marca?: React.ReactNode }[]
  aba: string | undefined
  aoEscolherAba: (aba: string) => void
  status?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="janela-pagina flex min-h-0 min-w-0 flex-1 p-3.5">
      {/* div com role region: a mesma região para o leitor de tela, sem virar a section de fora dos cartões. */}
      <div role="region" className="janela" data-testid="janela" aria-label={titulo}>
        <div className="janela-titulo">
          <span aria-hidden="true" className="flex shrink-0 [&>svg]:h-[1.2rem] [&>svg]:w-[1.2rem]">
            {icone}
          </span>
          <nav aria-label={titulo} className="min-w-0">
            <ol className="flex min-w-0 items-center gap-1.5 text-corpo font-bold">
              {caminho.map((p) => (
                <li key={p.nome} className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={p.aoClicar}
                    className="passar:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                  >
                    {p.nome}
                  </button>
                  <span aria-hidden="true">/</span>
                </li>
              ))}
              <li aria-current="page" className="min-w-0 truncate">
                {titulo}
              </li>
            </ol>
          </nav>
          {canto && (
            <span className="ml-auto flex shrink-0 items-center gap-1.5 text-meta font-semibold opacity-90">
              {canto}
            </span>
          )}
        </div>
        <div data-testid="cabecalho-pagina" className="flex shrink-0 flex-col">
          <div className="flex min-w-0 items-center gap-3.5 px-2.5 py-2.5">
            {capa && <span className="flex shrink-0">{capa}</span>}
            <div className="min-w-0 flex-1">
              <h1
                title={titulo}
                className="truncate font-(family-name:--fonte-titulo) text-[2rem] leading-none text-texto"
              >
                {titulo}
              </h1>
              {detalhe && (
                <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-meta text-texto-suave">
                  {detalhe}
                </div>
              )}
            </div>
            {acoes && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{acoes}</div>}
          </div>
          {abas.length > 0 && aba && (
            <Abas rotulo={titulo} abas={abas} ativa={aba} aoEscolher={aoEscolherAba} ficha />
          )}
        </div>
        <div className="folha min-w-0 overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col overflow-auto">{children}</div>
        </div>
        {status && <div className="janela-status">{status}</div>}
      </div>
    </div>
  )
}
