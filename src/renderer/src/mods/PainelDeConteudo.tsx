import { Abas, PainelLateral } from '../componentes/ui'
import { IconeProjeto } from './TelaMods'
import { t } from '../../../shared/i18n'

// Passo 56: a moldura do painel de detalhes, a mesma em toda lista que mostra conteúdo (Conteúdo,
// Atualizações e Explorar). Painel lateral de 460 px em --flutuante com o véu atrás, foco preso,
// Esc fecha e o foco volta ao item (PainelLateral). Cabeçalho com ícone, nome e a linha de autor e
// fonte; abas Visão geral, Versões e Configuração; as ações principais ficam no rodapé, fixas.

export type AbaDoPainel = 'geral' | 'versoes' | 'config'

export function PainelDeConteudo({
  rotulo,
  icone,
  titulo,
  linha,
  aba,
  aoMudarAba,
  aoFechar,
  rodape,
  children
}: {
  rotulo: string
  icone: string | null
  titulo: string
  linha: string
  aba: AbaDoPainel
  aoMudarAba: (a: AbaDoPainel) => void
  aoFechar: () => void
  rodape?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <PainelLateral
      rotulo={rotulo}
      aoFechar={aoFechar}
      rodape={rodape && <div className="flex w-full flex-wrap items-center gap-2">{rodape}</div>}
      cabecalho={
        <div className="flex flex-col gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <IconeProjeto url={icone} titulo={titulo} tam={56} />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-titulo text-cartao font-bold" title={titulo}>
                {titulo}
              </h2>
              <p className="truncate text-secundario text-texto-suave" title={linha}>
                {linha}
              </p>
            </div>
          </div>
          <Abas<AbaDoPainel>
            rotulo={t('painelMod.partesDoMod')}
            abas={[
              { id: 'geral', nome: t('painelMod.visaoGeral') },
              { id: 'versoes', nome: t('painelMod.versoes') },
              { id: 'config', nome: t('painelMod.configuracao') }
            ]}
            ativa={aba}
            aoEscolher={aoMudarAba}
          />
        </div>
      }
    >
      <div data-testid="painel-conteudo" data-aba={aba} className="flex flex-col gap-5">
        {children}
      </div>
    </PainelLateral>
  )
}

// Dados em lista (veio de, onde roda, tamanho, ativo...): rótulo à esquerda, valor à direita.
export function DadosDoItem({ itens }: { itens: [string, React.ReactNode][] }): React.JSX.Element {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-corpo">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo} className="contents">
          <dt className="text-texto-suave">{rotulo}</dt>
          <dd className="min-w-0 break-words">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}
