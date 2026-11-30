// Regras do proxy do CurseForge, sem nada do Cloudflare: o que entra, o que sai e o que é recusado.
// O Worker (index.ts) só aplica o que este arquivo decide. Testado em tests/proxyRoteador.test.ts,
// dentro do próprio app, com `npm test`.

export const LIMITE_DO_CORPO = 16 * 1024 // bytes (os POST do app têm poucas centenas)
export const LIMITE_DA_CONSULTA = 1024 // caracteres
export const LIMITE_DE_IDS = 200

// O que o app manda no User-Agent (src/main/rede.ts): "HubSquare/<versão> (github.com/...)".
const AGENTE_DO_APP = /^HubSquare\/[\w.+-]{1,32}( .{0,200})?$/

interface Rota {
  metodo: 'GET' | 'POST'
  caminho: RegExp
  // Só os POST: o campo que leva a lista de ids.
  campoDeIds?: 'modIds' | 'fileIds'
}

// Só o que src/main/curseforge.ts chama, e nada além disso.
const ROTAS: Rota[] = [
  { metodo: 'GET', caminho: /^\/v1\/mods\/search$/ },
  { metodo: 'GET', caminho: /^\/v1\/mods\/\d{1,12}$/ },
  { metodo: 'POST', caminho: /^\/v1\/mods$/, campoDeIds: 'modIds' },
  { metodo: 'GET', caminho: /^\/v1\/mods\/\d{1,12}\/description$/ },
  { metodo: 'GET', caminho: /^\/v1\/mods\/\d{1,12}\/files$/ },
  { metodo: 'POST', caminho: /^\/v1\/mods\/files$/, campoDeIds: 'fileIds' },
  { metodo: 'GET', caminho: /^\/v1\/mods\/\d{1,12}\/files\/\d{1,12}$/ },
  { metodo: 'GET', caminho: /^\/v1\/mods\/\d{1,12}\/files\/\d{1,12}\/changelog$/ },
  { metodo: 'GET', caminho: /^\/v1\/categories$/ }
]

export interface PedidoRecebido {
  metodo: string
  caminho: string // sem a consulta
  consulta: string // com o "?" na frente, ou vazio
  agente: string | null // o User-Agent
  tamanhoDoCorpo: number | null // o Content-Length, se veio
}

// Downloads de arquivos (passo 38): a CDN do CurseForge passou a exigir a chave (x-api-key). O app
// pede ao proxy `/download/<servidor da CDN>/files/<id>/<id>/<nome>` e o proxy busca na CDN com a
// chave e repassa o arquivo. Só estes dois servidores e só este formato de caminho.
const SERVIDORES_DA_CDN = ['edge.forgecdn.net', 'mediafilez.forgecdn.net']
const CAMINHO_NA_CDN = /^\/files\/\d{1,12}\/\d{1,12}\/[\w.+()%~-]{1,200}\.(?:jar|zip)$/i
const ROTA_DE_DOWNLOAD = /^\/download\/([a-z.]+)(\/files\/.*)$/

// O endereço na CDN para um caminho `/download/...`, ou null se não for um que o proxy aceita.
export function destinoDoDownload(caminho: string): string | null {
  const m = ROTA_DE_DOWNLOAD.exec(caminho)
  if (!m || !SERVIDORES_DA_CDN.includes(m[1]) || !CAMINHO_NA_CDN.test(m[2])) return null
  if (m[2].includes('..')) return null
  return `https://${m[1]}${m[2]}`
}

// Para onde um redirecionamento da CDN pode levar: só para outro endereço aceito pela regra acima.
// Sem isso o proxy não segue (a chave nunca vai para fora da CDN do CurseForge).
export function destinoDoRedirecionamento(atual: string, location: string | null): string | null {
  if (!location) return null
  try {
    const u = new URL(location, atual)
    if (u.protocol !== 'https:' || u.search || u.hash || u.username || u.password || u.port)
      return null
    return destinoDoDownload(`/download/${u.hostname}${u.pathname}`)
  } catch {
    return null
  }
}

export type Decisao =
  | { tipo: 'status' }
  | { tipo: 'baixar'; destino: string }
  | { tipo: 'repassar'; destino: string; corpo: boolean; campoDeIds?: 'modIds' | 'fileIds' }
  | { tipo: 'recusar'; status: 403 | 404 | 411 | 413 | 414 }

export function decidir(p: PedidoRecebido): Decisao {
  if (!p.agente || !AGENTE_DO_APP.test(p.agente)) return { tipo: 'recusar', status: 403 }
  if (p.metodo === 'GET' && p.caminho === '/status') return { tipo: 'status' }
  if (p.metodo === 'GET' && p.caminho.startsWith('/download/')) {
    const destino = destinoDoDownload(p.caminho)
    if (!destino || p.consulta) return { tipo: 'recusar', status: 404 }
    return { tipo: 'baixar', destino }
  }
  const rota = ROTAS.find((r) => r.metodo === p.metodo && r.caminho.test(p.caminho))
  if (!rota) return { tipo: 'recusar', status: 404 }
  if (p.consulta.length > LIMITE_DA_CONSULTA) return { tipo: 'recusar', status: 414 }
  if (rota.metodo === 'POST') {
    if (p.consulta) return { tipo: 'recusar', status: 404 } // os POST do app não têm consulta
    if (p.tamanhoDoCorpo === null) return { tipo: 'recusar', status: 411 }
    if (p.tamanhoDoCorpo > LIMITE_DO_CORPO) return { tipo: 'recusar', status: 413 }
  }
  return {
    tipo: 'repassar',
    destino: `${p.caminho}${p.consulta}`,
    corpo: rota.metodo === 'POST',
    campoDeIds: rota.campoDeIds
  }
}

// O corpo de um POST: um objeto só com a lista de ids (e o filtro opcional filterPcOnly).
export function corpoValido(texto: string, campo: 'modIds' | 'fileIds'): boolean {
  if (texto.length > LIMITE_DO_CORPO) return false
  let dado: unknown
  try {
    dado = JSON.parse(texto)
  } catch {
    return false
  }
  if (!dado || typeof dado !== 'object' || Array.isArray(dado)) return false
  const d = dado as Record<string, unknown>
  if (Object.keys(d).some((k) => k !== campo && k !== 'filterPcOnly')) return false
  if (d.filterPcOnly !== undefined && typeof d.filterPcOnly !== 'boolean') return false
  const ids = d[campo]
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= LIMITE_DE_IDS &&
    ids.every((i) => Number.isInteger(i) && (i as number) > 0 && (i as number) < 2 ** 31)
  )
}

// Os cabeçalhos do pedido ao CurseForge. Nada do que o cliente mandou passa (inclusive um
// x-api-key dele): só o que está aqui, com a chave do segredo e o User-Agent do app.
export function cabecalhosParaAPI(
  comCorpo: boolean,
  chave: string,
  agente: string
): Record<string, string> {
  return {
    accept: 'application/json',
    ...(comCorpo && { 'content-type': 'application/json' }),
    'user-agent': agente,
    'x-api-key': chave
  }
}

// Os cabeçalhos do pedido à CDN: a chave e o User-Agent do app, nada do cliente.
export function cabecalhosParaCDN(chave: string, agente: string): Record<string, string> {
  return { accept: '*/*', 'user-agent': agente, 'x-api-key': chave }
}

// Os cabeçalhos da resposta de um download: o arquivo e o tamanho (para a barra de progresso).
export function cabecalhosDoDownload(tamanho: string | null): Record<string, string> {
  return {
    'content-type': 'application/octet-stream',
    ...(tamanho && /^\d{1,12}$/.test(tamanho) && { 'content-length': tamanho }),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  }
}

// Os cabeçalhos da resposta ao app: nunca guarda nada e nunca libera CORS (quem chama é o
// processo principal do Electron, não um navegador). Do CurseForge só passa o tipo do conteúdo.
export function cabecalhosDaResposta(tipoDoConteudo: string | null): Record<string, string> {
  return {
    'content-type': tipoDoConteudo?.startsWith('application/json')
      ? tipoDoConteudo
      : 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  }
}

// 401 e 403 do CurseForge são problema da chave do proxy, não do app: viram 502, sem repetir o
// que o CurseForge disse.
export function statusParaOApp(statusDoCurseForge: number): number {
  return statusDoCurseForge === 401 || statusDoCurseForge === 403 ? 502 : statusDoCurseForge
}
