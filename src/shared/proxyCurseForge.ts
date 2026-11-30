// Passo 38: o app fala com o CurseForge só por este proxy (pasta proxy/), que guarda a chave da API
// como segredo. O endereço não é segredo. Enquanto a chave não estiver no proxy, o /status dele
// responde {"ativo": false} e o CurseForge aparece como "em breve".
export const ENDERECO_PROXY_CURSEFORGE =
  'https://hubsquare-curseforge.hubsquare-curseforge-proxy.workers.dev'

const SERVIDORES_DA_CDN = ['edge.forgecdn.net', 'mediafilez.forgecdn.net']

// A CDN do CurseForge exige a chave da API para baixar arquivos. O app não a tem, então um
// download de edge.forgecdn.net ou mediafilez.forgecdn.net vai pelo proxy (/download/<servidor>/...),
// que busca com a chave e repassa o arquivo. O hash continua sendo conferido aqui. Qualquer outro
// endereço volta igual. A conferência de "site permitido" é feita antes, com o endereço original.
export function urlDoDownloadViaProxy(url: string): string {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !SERVIDORES_DA_CDN.includes(u.hostname) || u.search || u.port)
      return url
    return `${ENDERECO_PROXY_CURSEFORGE}/download/${u.hostname}${u.pathname}`
  } catch {
    return url
  }
}
