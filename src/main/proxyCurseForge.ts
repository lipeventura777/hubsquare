import { buscarJson } from './rede'
import { ENDERECO_PROXY_CURSEFORGE } from '../shared/proxyCurseForge'

// O CurseForge só aparece no app quando o proxy diz que tem a chave (GET /status → {"ativo": true}).
// Sem resposta ou com "ativo": false, ele fica "em breve". A consulta é feita toda vez que o
// Explorar pergunta e a resposta não é guardada. Quando a chave chegar, basta pô-la no proxy.
export async function proxyAtivo(): Promise<boolean> {
  try {
    const r = await buscarJson<{ ativo?: unknown }>(`${ENDERECO_PROXY_CURSEFORGE}/status`)
    return r.ativo === true
  } catch {
    return false // sem internet ou proxy fora do ar: continua "em breve"
  }
}
