// Passo 35: decide se um endereço é a página do próprio app. Vale para a janela navegar
// (will-navigate, will-redirect) e para o IPC (de qual página veio a chamada).

export interface PaginaDoApp {
  // O servidor do Vite (só em desenvolvimento), ex.: http://localhost:5173. Sem ele, vale a produção.
  dev: string | null
  // O file:// do index.html empacotado.
  producao: string
}

function lerUrl(texto: string): URL | null {
  try {
    return new URL(texto)
  } catch {
    return null
  }
}

// Caminho sem a codificação do %, em minúsculas (o Windows não diferencia).
function caminhoDe(u: URL): string | null {
  try {
    return decodeURIComponent(u.pathname).toLowerCase()
  } catch {
    return null
  }
}

export function ehEnderecoDoApp(endereco: string, pagina: PaginaDoApp): boolean {
  const u = lerUrl(endereco)
  if (!u) return false
  if (pagina.dev) {
    const d = lerUrl(pagina.dev)
    if (!d || (d.protocol !== 'http:' && d.protocol !== 'https:')) return false
    return u.protocol === d.protocol && u.origin === d.origin
  }
  const p = lerUrl(pagina.producao)
  if (!p || p.protocol !== 'file:' || u.protocol !== 'file:') return false
  // file://servidor/... (host de rede) nunca é o app.
  if (u.host !== '' || p.host !== '') return false
  const caminho = caminhoDe(u)
  return caminho !== null && caminho === caminhoDe(p)
}
