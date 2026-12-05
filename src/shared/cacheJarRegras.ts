// Cache da análise dos .jar (passo 50): o que o app tira do próprio arquivo (o SHA-1 e os
// metadados de dentro dele) fica guardado pelo caminho, pelo tamanho e pela data de modificação.
// Se um dos dois mudou, o arquivo é lido de novo. Nunca guarda resposta de API.

export interface GuardadoJar {
  tamanho: number
  mtimeMs: number
  sha1?: string
  meta?: unknown // null = o .jar não tem metadados que o app entenda
}

export const MAXIMO_GUARDADOS = 5000

// O guardado ainda vale para o arquivo como ele está agora?
export const guardadoServe = (
  g: GuardadoJar | undefined,
  atual: { tamanho: number; mtimeMs: number }
): g is GuardadoJar => !!g && g.tamanho === atual.tamanho && g.mtimeMs === atual.mtimeMs

// Lê o arquivo do disco: só entradas no formato certo; o resto é ignorado.
export function lerGuardados(texto: string): Map<string, GuardadoJar> {
  const lidos = new Map<string, GuardadoJar>()
  let dados: unknown
  try {
    dados = JSON.parse(texto)
  } catch {
    return lidos // arquivo estragado: começa vazio
  }
  if (!dados || typeof dados !== 'object') return lidos
  for (const [caminho, v] of Object.entries(dados as Record<string, unknown>)) {
    const g = v as Partial<GuardadoJar> | null
    if (!g || typeof g.tamanho !== 'number' || typeof g.mtimeMs !== 'number') continue
    if (g.sha1 !== undefined && !/^[0-9a-f]{40}$/.test(String(g.sha1))) continue
    lidos.set(caminho, {
      tamanho: g.tamanho,
      mtimeMs: g.mtimeMs,
      ...(g.sha1 !== undefined && { sha1: g.sha1 }),
      ...('meta' in g && { meta: g.meta })
    })
  }
  return lidos
}

// Para gravar: no máximo os MAXIMO_GUARDADOS usados por último (a Map guarda a ordem de uso).
export function paraGravar(guardados: Map<string, GuardadoJar>): Record<string, GuardadoJar> {
  return Object.fromEntries([...guardados].slice(-MAXIMO_GUARDADOS))
}
