import { stat } from 'fs/promises'
import { guardado, guardar } from './cacheJar'
import { tar } from './importarZip'
import { lerDoZip } from './lerZip'
import { lerMetaJar, type MetaJar } from './modsProblemas'

// Dados de dentro de cada .jar (id, dependências, versões aceitas...), para os problemas, o
// travamento e os configs (Fase 25). Fica guardado (cacheJar.ts) enquanto o arquivo não mudar.

const MEMBROS = {
  fabric: 'fabric.mod.json',
  neoToml: 'META-INF/neoforge.mods.toml',
  toml: 'META-INF/mods.toml',
  plugin: 'plugin.yml',
  paperPlugin: 'paper-plugin.yml'
} as const
type Membro = keyof typeof MEMBROS

// Até 6 .jar lidos ao mesmo tempo: uma lista de 150 mods não abre 150 arquivos de uma vez.
const LIMITE = 6
let lendo = 0
const fila: (() => void)[] = []
async function naVez<T>(tarefa: () => Promise<T>): Promise<T> {
  // A vaga de quem termina passa direto para o próximo da fila.
  if (lendo >= LIMITE) await new Promise<void>((r) => fila.push(r))
  else lendo++
  try {
    return await tarefa()
  } finally {
    const proximo = fila.shift()
    if (proximo) proximo()
    else lendo--
  }
}

// Só os metadados, pelo diretório central do zip. Se o .jar foge do formato comum (zip64, por
// exemplo), lista e extrai pelo tar.exe, como antes.
async function lerMembros(caminho: string): Promise<Partial<Record<Membro, string | null>>> {
  const pares = Object.entries(MEMBROS) as [Membro, string][]
  try {
    const lidos = await lerDoZip(caminho, Object.values(MEMBROS))
    return Object.fromEntries(pares.flatMap(([k, m]) => (lidos.has(m) ? [[k, lidos.get(m)!]] : [])))
  } catch {
    // formato que o leitor não conhece: o tar.exe resolve (mais lento)
  }
  const entradas = new Set((await tar(['-tf', caminho])).split(/\r?\n/))
  const lidos: Partial<Record<Membro, string | null>> = {}
  for (const [k, membro] of pares) {
    if (entradas.has(membro)) lidos[k] = await tar(['-xOf', caminho, membro]).catch(() => null)
  }
  return lidos
}

export async function metaDoJar(caminho: string): Promise<MetaJar | null> {
  const s = await stat(caminho).catch(() => null)
  if (!s) return null
  const atual = { tamanho: s.size, mtimeMs: s.mtimeMs }
  const g = await guardado(caminho, atual)
  if (g && 'meta' in g) return (g.meta as MetaJar | null) ?? null
  let meta: MetaJar | null
  try {
    meta = lerMetaJar(await naVez(() => lerMembros(caminho)))
  } catch {
    meta = null // .jar quebrado: fica sem dados
  }
  void guardar(caminho, atual, { meta })
  return meta
}
