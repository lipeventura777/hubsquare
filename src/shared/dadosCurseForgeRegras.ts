import type { ArquivoManual, Manifesto, ManualPorId } from './tipos'

// Passo 37: dos dados do CurseForge o app guarda em disco só os ids (projeto e arquivo). Nome,
// tamanho, hash, página, descrição e ícone vêm da API na hora e ficam só na memória. Estas regras
// limpam o que seria gravado e leem os formatos antigos. Todas podem rodar de novo sem mudar nada.

const ID = /^\d{1,12}$/

// Campos de um registro que vêm da API quando a fonte é o CurseForge, e o valor vazio de cada um.
const CAMPOS_DA_API: [string, unknown][] = [
  ['titulo', ''],
  ['versao', ''],
  ['icone', null],
  ['sha1', ''],
  ['data', '']
]

// Registro (de mod, datapack ou "versão anterior") do CurseForge sem o que veio da API. O nome
// do arquivo (`arquivo`) fica: é o nome do .jar que está na pasta e liga os ids a ele.
export function semDadosDaApi<T extends { fonte?: string | null }>(registro: T): T {
  if (registro?.fonte !== 'curseforge') return registro
  const r = registro as Record<string, unknown>
  if (CAMPOS_DA_API.every(([campo, vazio]) => !(campo in r) || r[campo] === vazio)) return registro
  const limpo = { ...r }
  for (const [campo, vazio] of CAMPOS_DA_API) if (campo in limpo) limpo[campo] = vazio
  return limpo as T
}

// "…/mc-mods/jei/files/6075301" → "6075301" (as páginas de arquivo do CurseForge).
export function idDoArquivoNaUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null
  const m = url.match(/\/files\/(\d{1,12})(?:[/?#]|$)/)
  return m ? m[1] : null
}

// Um manual vindo de fora (manifesto, .hubserver ou arquivo salvo), nos dois formatos:
// o novo, só com os ids, e o antigo, com nome, tamanho, hash e página. Do antigo sai o id do
// arquivo (campo versaoId ou o fim da página) e os dados completos ficam em `extras`, só na
// memória. `extrasValidos` confere o que o formato antigo trazia (nome seguro, hash, página).
export function manualPorId(
  dado: unknown,
  extrasValidos: (m: ArquivoManual) => boolean
): ManualPorId | null {
  if (!dado || typeof dado !== 'object') return null
  const d = dado as Record<string, unknown>
  const versaoId = typeof d.versaoId === 'string' && ID.test(d.versaoId) ? d.versaoId : null
  const projetoId = typeof d.projetoId === 'string' && ID.test(d.projetoId) ? d.projetoId : ''
  if ('url' in d || 'sha1' in d || 'md5' in d) {
    // Formato antigo.
    const id = versaoId ?? idDoArquivoNaUrl(d.url)
    if (!id) return null
    const completo = extrasValidos(d as unknown as ArquivoManual)
    return { projetoId, versaoId: id, ...(completo && { extras: d as unknown as ArquivoManual }) }
  }
  return versaoId ? { projetoId, versaoId } : null
}

// O manifesto como vai para o disco: os manuais só com os ids, sem os `extras` da leitura antiga.
export function manifestoParaDisco(m: Manifesto): Manifesto {
  if (!m.manuais) return m
  return { ...m, manuais: m.manuais.map(({ projetoId, versaoId }) => ({ projetoId, versaoId })) }
}

// Uma pendência de download manual como vai para o disco. Do CurseForge ficam só os ids (e o
// que é do próprio app: servidor de destino e se já está pronto). A do Modrinth (mod que faltou
// ao ligar o servidor) segue completa: o Modrinth não proíbe guardar.
export function pendenciaParaDisco<T extends { fonte?: string }>(p: T): T {
  if (p.fonte === 'modrinth') return p
  const r = p as Record<string, unknown>
  if (!CAMPOS_DA_PENDENCIA.some((c) => c in r)) return p
  const resto = { ...r }
  for (const c of CAMPOS_DA_PENDENCIA) delete resto[c]
  return resto as T
}

const CAMPOS_DA_PENDENCIA = [
  'titulo',
  'arquivo',
  'tamanho',
  'sha1',
  'md5',
  'url',
  'icone',
  'versao'
]
