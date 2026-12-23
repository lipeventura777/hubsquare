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

// Passo 72 (A1): a dependência do lote que não entrou (falhou, ficou pendente ou foi desmarcada).
// Só conta quem também está no lote: a dependência travada ou sem atualização fica como está.
type ComDependencias = Pick<CandidatoLote, 'arquivo' | 'projetoId' | 'precisa'>

export function dependenciaQueFicouFora<T extends ComDependencias>(
  item: T,
  entram: T[],
  naoEntraram: Set<string>
): T | undefined {
  const porProjeto = new Map(entram.map((i) => [i.projetoId, i]))
  for (const p of item.precisa) {
    const dep = porProjeto.get(p)
    if (dep && dep !== item && naoEntraram.has(p)) return dep
  }
  return undefined
}

// Para a tela: os marcados que ficam de fora porque uma dependência foi desmarcada, em cadeia.
export function ficamSemDependencia<T extends ComDependencias>(
  entram: T[],
  marcados: Set<string>
): { item: T; dependencia: T }[] {
  const naoEntram = new Set(entram.filter((i) => !marcados.has(i.arquivo)).map((i) => i.projetoId))
  const fora: { item: T; dependencia: T }[] = []
  // Em ciclo não há ordem certa: repete a passada até ninguém novo ficar de fora.
  let mudou = true
  while (mudou) {
    mudou = false
    for (const item of entram) {
      if (!marcados.has(item.arquivo) || naoEntram.has(item.projetoId)) continue
      const dependencia = dependenciaQueFicouFora(item, entram, naoEntram)
      if (!dependencia) continue
      fora.push({ item, dependencia })
      naoEntram.add(item.projetoId)
      mudou = true
    }
  }
  return fora
}
