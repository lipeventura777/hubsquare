import {
  cabecalhosDaResposta,
  cabecalhosDoDownload,
  cabecalhosParaAPI,
  cabecalhosParaCDN,
  corpoValido,
  decidir,
  destinoDoRedirecionamento,
  statusParaOApp
} from './roteador'

// Proxy do CurseForge do HubSquare (Cloudflare Workers). A chave da API fica como segredo
// (CURSEFORGE_API_KEY) e o app nunca a vê. O Worker não guarda nada, não registra a chave e só
// repassa as rotas que o app usa. O User-Agent do app vai junto para o CurseForge, que sabe
// quem está pedindo (termos 3.1). Veja o LEIA-ME.md.

interface Env {
  CURSEFORGE_API_KEY?: string
  // Os limites por IP (wrangler.toml › ratelimits): um para a API e um maior para os downloads.
  LIMITADOR?: Limitador
  LIMITADOR_DOWNLOADS?: Limitador
}

type Limitador = { limit: (opcoes: { key: string }) => Promise<{ success: boolean }> }

const API = 'https://api.curseforge.com'

function responder(status: number, corpo: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cabecalhosDaResposta(null), ...extra }
  })
}

// Só o tipo do evento e o status; nunca chave, IP, cabeçalho ou endereço.
function anotar(evento: string, status: number): void {
  console.log(JSON.stringify({ evento, status }))
}

// Busca o arquivo na CDN com a chave e repassa o corpo sem ler (stream). Os redirecionamentos são
// seguidos aqui, um a um, só para endereços da CDN: o fetch comum levaria o x-api-key junto para
// onde o redirecionamento mandasse.
async function baixarDaCDN(inicial: string, chave: string, agente: string): Promise<Response> {
  try {
    let alvo = inicial
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      const r = await fetch(alvo, {
        headers: cabecalhosParaCDN(chave, agente),
        redirect: 'manual'
      })
      if (r.status >= 300 && r.status < 400) {
        const proximo = destinoDoRedirecionamento(alvo, r.headers.get('location'))
        if (!proximo) break
        alvo = proximo
        continue
      }
      if (r.status === 200 && r.body) {
        return new Response(r.body, {
          status: 200,
          headers: cabecalhosDoDownload(r.headers.get('content-length'))
        })
      }
      anotar('cdn_erro', r.status)
      return responder(r.status === 404 ? 404 : 502, { erro: 'cdn' })
    }
    anotar('cdn_redirecionamento_recusado', 502)
    return responder(502, { erro: 'cdn' })
  } catch {
    anotar('cdn_sem_resposta', 502)
    return responder(502, { erro: 'sem_resposta' })
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const tamanho = request.headers.get('content-length')
    const decisao = decidir({
      metodo: request.method,
      caminho: url.pathname,
      consulta: url.search,
      agente: request.headers.get('user-agent'),
      tamanhoDoCorpo: tamanho !== null && /^\d{1,9}$/.test(tamanho) ? Number(tamanho) : null
    })
    if (decisao.tipo === 'recusar') {
      anotar('recusado', decisao.status)
      return responder(decisao.status, { erro: 'recusado' })
    }

    const limitador = decisao.tipo === 'baixar' ? env.LIMITADOR_DOWNLOADS : env.LIMITADOR
    if (limitador) {
      const ip = request.headers.get('cf-connecting-ip') ?? 'desconhecido'
      if (!(await limitador.limit({ key: ip })).success) {
        anotar('limite', 429)
        return responder(429, { erro: 'muitos_pedidos' }, { 'retry-after': '60' })
      }
    }

    const chave = env.CURSEFORGE_API_KEY
    if (decisao.tipo === 'status') return responder(200, { ativo: !!chave })
    if (!chave) {
      anotar('sem_chave', 503)
      return responder(503, { erro: 'sem_chave' })
    }

    if (decisao.tipo === 'baixar') {
      return baixarDaCDN(decisao.destino, chave, request.headers.get('user-agent') ?? '')
    }

    let corpo: string | undefined
    if (decisao.corpo) {
      corpo = await request.text()
      if (!decisao.campoDeIds || !corpoValido(corpo, decisao.campoDeIds)) {
        anotar('corpo_recusado', 400)
        return responder(400, { erro: 'corpo_invalido' })
      }
    }

    try {
      const r = await fetch(`${API}${decisao.destino}`, {
        method: request.method,
        headers: cabecalhosParaAPI(decisao.corpo, chave, request.headers.get('user-agent') ?? ''),
        body: corpo
      })
      const status = statusParaOApp(r.status)
      if (status >= 400) anotar('curseforge_erro', r.status)
      // Quando o CurseForge recusa a chave, o app só fica sabendo que o proxy está sem acesso.
      if (status !== r.status) return responder(status, { erro: 'sem_acesso' })
      // Só o tipo do conteúdo do CurseForge passa; o resto dos cabeçalhos dele fica para trás.
      return new Response(r.body, {
        status,
        headers: cabecalhosDaResposta(r.headers.get('content-type'))
      })
    } catch {
      anotar('curseforge_sem_resposta', 502)
      return responder(502, { erro: 'sem_resposta' })
    }
  }
}
