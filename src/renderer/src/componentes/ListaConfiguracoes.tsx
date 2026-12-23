import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ListaDeSecoes } from '../estrutura/CabecalhoPagina'
import { IconeOk } from '../icones'
import type { NomeIcone } from '../icones/formas'
import { Janela } from './Janela'
import { t, tNome } from '../../../shared/i18n'
import { LinhaContexto, SalvoContexto } from './contextosConfiguracoes'

// Passo 57: a lista de configurações (ESPEC-UI seção 7, Configurações). Seções à esquerda (em
// janela pequena, uma linha de abas no topo) e, à direita, a seção escolhida: título, linha
// separadora e as opções em linhas. Usada nas Configurações do app, do servidor e da instalação.

export function PaginaDeConfiguracoes({
  rotulo,
  secoes,
  ativa,
  aoEscolher,
  marcas,
  divisoes,
  janela,
  children
}: {
  rotulo: string
  secoes: readonly string[]
  ativa: string | undefined
  aoEscolher: (s: string) => void
  marcas?: Partial<Record<string, React.ReactNode>>
  divisoes?: React.ReactNode // abas de dentro das seções que são fluxos (Conexão, Integrações)
  // Passo 74 (Bancada 95): numa janela, com "Título / Seção" e o Salvo na barra de título.
  janela?: {
    icone: React.ReactNode
    titulo: string
    icones?: Partial<Record<string, NomeIcone>>
    status?: React.ReactNode
  }
  children: React.ReactNode
}): React.JSX.Element {
  const titulo = useId()
  // O "Salvo" vale só para a seção onde aconteceu (trocar de seção apaga) e some em 2,5 s.
  const [salvoEm, setSalvoEm] = useState<string | null>(null)
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const avisar = useCallback(() => {
    clearTimeout(relogio.current)
    setSalvoEm(ativa ?? '')
    relogio.current = setTimeout(() => setSalvoEm(null), 2500)
  }, [ativa])
  useEffect(() => () => clearTimeout(relogio.current), [])
  const salvo = salvoEm !== null && salvoEm === (ativa ?? '')
  const aviso = (
    <span
      role="status"
      data-testid="salvo"
      className={`flex items-center gap-1 transition-opacity duration-(--dur-base) ${janela ? 'text-meta font-semibold' : 'text-secundario text-texto-suave'} ${salvo ? 'opacity-100' : 'opacity-0'}`}
    >
      {salvo && (
        <>
          <IconeOk className={`h-4 w-4 ${janela ? '' : 'text-sucesso'}`} />
          {t('configuracoes.salvo')}
        </>
      )}
    </span>
  )

  const pagina = (
    <div className="@container/config flex min-h-0 flex-1 flex-col">
      <div
        className={`flex min-h-0 flex-1 flex-col gap-4 @min-[56rem]/config:flex-row ${
          janela
            ? 'px-1 pt-1 @min-[56rem]/config:gap-[1.4667rem]'
            : 'coluna-pagina pt-6 @min-[56rem]/config:gap-8'
        }`}
      >
        <ListaDeSecoes
          rotulo={rotulo}
          secoes={secoes}
          ativa={ativa}
          aoEscolher={aoEscolher}
          marcas={marcas}
          icones={janela?.icones}
        />
        <section
          role="tabpanel"
          aria-labelledby={titulo}
          data-testid="coluna-formulario"
          className="flex min-h-0 min-w-0 flex-1 flex-col [--largura-pagina:var(--largura-formulario)] [--margem-pagina:0px]"
        >
          {janela ? (
            <div className="flex max-w-(--largura-formulario) flex-col gap-2.5 pb-1">
              <h2
                id={titulo}
                className="font-(family-name:--fonte-titulo) text-titulo leading-none font-normal"
              >
                {tNome(ativa ?? '')}
              </h2>
              <div className="sulco-95" />
            </div>
          ) : (
            <div className="flex max-w-(--largura-formulario) items-baseline gap-4 border-b border-borda pb-3">
              <h2 id={titulo} className="min-w-0 flex-1 text-secao font-bold">
                {tNome(ativa ?? '')}
              </h2>
              {aviso}
            </div>
          )}
          {divisoes && <div className="pt-4">{divisoes}</div>}
          <SalvoContexto.Provider value={avisar}>
            <div key={ativa} className="flex min-h-0 flex-1 flex-col">
              {children}
            </div>
          </SalvoContexto.Provider>
        </section>
      </div>
    </div>
  )
  if (!janela) return pagina
  return (
    <Janela
      icone={janela.icone}
      titulo={janela.titulo}
      trilha={tNome(ativa ?? '')}
      canto={aviso}
      status={janela.status}
      corpo="flex flex-col px-3.5 py-4"
    >
      {pagina}
    </Janela>
  )
}

// Corpo rolável de uma seção em lista (as seções que são fluxos trazem a própria rolagem).
export function CorpoDeConfiguracoes({
  children
}: {
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="flex max-w-(--largura-formulario) flex-col pb-10">{children}</div>
    </div>
  )
}

// Grupo de opções: fieldset com o subtítulo (legend). "id" é o destino dos links antigos
// (Configurações › Aparência › Idioma rola até o grupo e põe o foco nele).
export function GrupoConfig({
  titulo,
  id,
  children,
  rodape,
  ocupado = false
}: {
  titulo?: string
  id?: string
  children: React.ReactNode
  rodape?: React.ReactNode // o Salvar dos grupos com campos
  ocupado?: boolean // salvando: trava os controles para nada digitado agora se perder
}): React.JSX.Element {
  return (
    <fieldset
      data-grupo={id}
      disabled={ocupado}
      aria-busy={ocupado || undefined}
      tabIndex={id ? -1 : undefined}
      className="min-w-0 pt-8 outline-none first:pt-4"
    >
      {titulo && (
        <legend className="float-left w-full pb-1 text-cartao font-semibold">{titulo}</legend>
      )}
      <div className="clear-both flex flex-col divide-y divide-linha">{children}</div>
      {rodape && <div className="flex flex-wrap items-center gap-3 pt-4">{rodape}</div>}
    </fieldset>
  )
}

// Linha de opção: rótulo (16 px) e explicação (14 px) à esquerda e o controle à direita. Controle
// largo (galeria, editor, lista, caminho) vai embaixo do rótulo. Os controles da casa (Interruptor,
// Selecao, Campo, Segmentado) pegam o rótulo e a explicação desta linha pelo LinhaContexto.
export function LinhaConfig({
  rotulo,
  explicacao,
  children,
  largo = false,
  testid,
  ancora
}: {
  rotulo: string
  explicacao?: React.ReactNode
  children?: React.ReactNode
  largo?: boolean
  testid?: string
  ancora?: string // destino de um endereço antigo (o sub da rota)
}): React.JSX.Element {
  const base = useId()
  const ids = { rotulo: `${base}-r`, explicacao: explicacao ? `${base}-e` : undefined }
  return (
    <LinhaContexto.Provider value={ids}>
      <div
        data-testid={testid}
        data-opcao={rotulo}
        data-grupo={ancora}
        tabIndex={ancora ? -1 : undefined}
        className={`flex gap-x-6 gap-y-3 py-4 outline-none ${largo ? 'flex-col' : 'flex-wrap items-center'}`}
      >
        <div className="min-w-[min(100%,16rem)] flex-1">
          <div id={ids.rotulo} className="text-[1.0667rem] font-semibold">
            {rotulo}
          </div>
          {explicacao && (
            <div
              id={ids.explicacao}
              className="mt-0.5 max-w-[60ch] text-secundario text-texto-suave"
            >
              {explicacao}
            </div>
          )}
        </div>
        {children && (
          <div className={largo ? 'min-w-0' : 'flex shrink-0 flex-wrap items-center gap-2'}>
            {children}
          </div>
        )}
      </div>
    </LinhaContexto.Provider>
  )
}
