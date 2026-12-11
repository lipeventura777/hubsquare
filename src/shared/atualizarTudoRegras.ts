// Passo 67 (A): "Atualizar tudo". Monta o lote a partir das atualizações achadas: o que entra,
// na ordem certa, e o que fica de fora com o motivo.

export type MotivoForaDoLote = 'travado' | 'modpack' | 'manual'

export interface CandidatoLote {
  arquivo: string
  projetoId: string
  travado: boolean // "Travar versão": a pessoa pediu para não atualizar
  doModpack: boolean // o modpack põe a versão dele quando atualiza
  soPeloSite: boolean // o autor não deixa outros apps baixarem
  precisa: string[] // projetos que a versão nova exige (dependências obrigatórias)
}

// O botão só aparece com 2 ou mais atualizações que dá para fazer.
export const MINIMO_ATUALIZAR_TUDO = 2

export function montarLote<T extends CandidatoLote>(
  candidatos: T[]
): { entram: T[]; fora: (T & { motivo: MotivoForaDoLote })[] } {
  const fora: (T & { motivo: MotivoForaDoLote })[] = []
  const entram: T[] = []
  for (const c of candidatos) {
    const motivo: MotivoForaDoLote | null = c.travado
      ? 'travado'
      : c.doModpack
        ? 'modpack'
        : c.soPeloSite
          ? 'manual'
          : null
    if (motivo) fora.push({ ...c, motivo })
    else entram.push(c)
  }
  return { entram: dependenciasPrimeiro(entram), fora }
}

// Quem é exigido por outro item do lote atualiza antes dele. Ciclo: fica na ordem que veio.
function dependenciasPrimeiro<T extends CandidatoLote>(itens: T[]): T[] {
  const porProjeto = new Map(itens.map((i) => [i.projetoId, i]))
  const feitos = new Set<T>()
  const visitando = new Set<T>()
  const ordem: T[] = []
  const visitar = (i: T): void => {
    if (feitos.has(i) || visitando.has(i)) return
    visitando.add(i)
    for (const p of i.precisa) {
      const dep = porProjeto.get(p)
      if (dep && dep !== i) visitar(dep)
    }
    visitando.delete(i)
    feitos.add(i)
    ordem.push(i)
  }
  for (const i of itens) visitar(i)
  return ordem
}

// Só os arquivos que a pessoa deixou marcados, na ordem do lote.
export function escolhidosDoLote<T extends { arquivo: string }>(
  entram: T[],
  marcados: unknown
): T[] {
  if (!Array.isArray(marcados)) return []
  const quer = new Set(marcados.filter((m): m is string => typeof m === 'string'))
  return entram.filter((i) => quer.has(i.arquivo))
}
