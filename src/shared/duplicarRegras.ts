// Passo 65 (D): regras de "Duplicar" um servidor, sem arquivos (testadas em
// tests/duplicarRegras.test.ts).

// "<nome> (teste)"; se já existe, "<nome> (teste 2)", "(teste 3)"... O sufixo vem do idioma (teste,
// test). Compara sem maiúsculas, como o Windows faz com nomes de pasta.
export function nomeDaCopia(nome: string, sufixo: string, existentes: string[]): string {
  const usados = new Set(existentes.map((n) => n.toLowerCase()))
  for (let i = 1; ; i++) {
    const candidato = i === 1 ? `${nome} (${sufixo})` : `${nome} (${sufixo} ${i})`
    if (!usados.has(candidato.toLowerCase())) return candidato
  }
}

// A próxima porta depois da do original que nenhum servidor usa. null se não sobrou nenhuma.
export function proximaPorta(base: number, usadas: number[]): number | null {
  const ocupadas = new Set(usadas)
  for (let p = Math.max(base, 1024) + 1; p <= 65535; p++) if (!ocupadas.has(p)) return p
  return null
}

// O que não vai para a cópia: registros, relatórios de travamento, caches e mundos guardados.
// Os backups ficam fora da pasta do servidor, então a cópia já nasce sem eles.
export const FORA_DA_COPIA = ['logs', 'crash-reports', 'cache', 'debug', 'mundos-antigos']

// O convite e os pedidos do original ficam com ele: a cópia nasce sem convite (o link e o token do
// original não passam a servir a cópia) e sem pedidos pendentes ou aprovações automáticas.
export const ARQUIVOS_FORA_DA_COPIA = ['hubsquare-convite.json', 'hubsquare-pedidos.json']

// `relativo`: caminho dentro da pasta do servidor, com / ou \.
export function vaiNaCopia(relativo: string): boolean {
  const partes = relativo.split(/[\\/]+/).filter(Boolean)
  if (!partes.length) return true
  if (partes.length === 1 && ARQUIVOS_FORA_DA_COPIA.includes(partes[0].toLowerCase())) return false
  if (FORA_DA_COPIA.includes(partes[0].toLowerCase())) return false
  return partes[partes.length - 1].toLowerCase() !== 'session.lock'
}
