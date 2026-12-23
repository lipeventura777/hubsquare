// Passo 73: diz se há um Java mais novo da mesma família. O local vem do JAVA_VERSION do arquivo
// release; o novo, de version.openjdk_version da API da Adoptium. Texto estranho: sem aviso.

/** [família, ...números] de "21.0.13", "21.0.13.1+2-LTS", "1.8.0_514" ou "1.8.0_514-b01". */
function partes(texto: unknown): number[] | null {
  if (typeof texto !== 'string') return null
  const v = texto
    .trim()
    .replace(/(\+\d+)?(-LTS)?$/, '')
    .replace(/-b\d+$/, '')
  const oito = /^1\.8\.0_(\d{1,6})$/.exec(v)
  if (oito) return [8, 0, Number(oito[1])]
  if (!/^\d{1,4}(\.\d{1,6}){0,5}$/.test(v)) return null
  return v.split('.').map(Number)
}

export function familiaDaVersao(texto: unknown): number | null {
  return partes(texto)?.[0] ?? null
}

export function temVersaoNova(local: unknown, nova: unknown): boolean {
  const a = partes(local)
  const b = partes(nova)
  if (!a || !b || a[0] !== b[0]) return false
  for (let i = 1; i < Math.max(a.length, b.length); i++) {
    const dif = (b[i] ?? 0) - (a[i] ?? 0)
    if (dif) return dif > 0
  }
  return false
}

export function versaoDoRelease(release: string): string | null {
  return /^JAVA_VERSION="([^"]*)"/m.exec(release)?.[1] ?? null
}
