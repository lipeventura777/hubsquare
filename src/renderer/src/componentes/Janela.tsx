// Passo 74 (Bancada 95): a janela das telas principais. Barra de título em --sel com o ícone, o nome
// e um recado no canto; barra de ferramentas opcional; o corpo rola; barra de status embaixo, com as
// caixinhas afundadas. A moldura em volta (14 px) deixa ver o fundo do app.

export function Janela({
  icone,
  titulo,
  trilha,
  canto,
  ferramentas,
  status,
  corpo = 'flex flex-col gap-3 px-3 py-3.5',
  rola = true,
  children
}: {
  icone: React.ReactNode
  titulo: React.ReactNode
  trilha?: string // depois do título, com a barra: "Configurações / Aparência"
  canto?: React.ReactNode
  ferramentas?: React.ReactNode
  status?: React.ReactNode
  corpo?: string // classes do corpo (a área que rola)
  rola?: boolean // false quando o conteúdo tem a própria área que rola (Explorar)
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="janela-pagina flex min-h-0 min-w-0 flex-1 p-3.5">
      <section className="janela" data-testid="janela">
        <div className="janela-titulo">
          <span aria-hidden="true" className="flex shrink-0 [&>svg]:h-[1.2rem] [&>svg]:w-[1.2rem]">
            {icone}
          </span>
          <h1 className="shrink-0 text-corpo font-bold">{titulo}</h1>
          {trilha && <span className="min-w-0 truncate text-corpo font-bold">/ {trilha}</span>}
          {canto && (
            <span className="ml-auto flex shrink-0 items-center gap-1.5 text-meta font-semibold opacity-90">
              {canto}
            </span>
          )}
        </div>
        {ferramentas && <div className="janela-ferramentas">{ferramentas}</div>}
        <div className={`min-h-0 flex-1 ${rola ? 'overflow-auto' : 'overflow-hidden'} ${corpo}`}>
          {children}
        </div>
        {status && <div className="janela-status">{status}</div>}
      </section>
    </div>
  )
}
