import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  LIMITE_DE_IDS,
  LIMITE_DO_CORPO,
  cabecalhosDaResposta,
  cabecalhosDoDownload as cabecalhoDoDownloadCom,
  cabecalhosParaCDN,
  destinoDoRedirecionamento,
  cabecalhosParaAPI,
  corpoValido,
  decidir,
  statusParaOApp,
  type PedidoRecebido
} from '../proxy/src/roteador'

const AGENTE = 'HubSquare/1.5.2 (github.com/lipeventura777/hubsquare)'
const pedido = (extra: Partial<PedidoRecebido>): PedidoRecebido => ({
  metodo: 'GET',
  caminho: '/v1/mods/search',
  consulta: '?gameId=432&classId=6',
  agente: AGENTE,
  tamanhoDoCorpo: null,
  ...extra
})

test('as rotas que o app usa passam, com a consulta', () => {
  const rotas: [string, string][] = [
    ['GET', '/v1/mods/search'],
    ['GET', '/v1/mods/238222'],
    ['POST', '/v1/mods'],
    ['GET', '/v1/mods/238222/description'],
    ['GET', '/v1/mods/238222/files'],
    ['POST', '/v1/mods/files'],
    ['GET', '/v1/mods/238222/files/6075301'],
    ['GET', '/v1/mods/238222/files/6075301/changelog'],
    ['GET', '/v1/categories']
  ]
  for (const [metodo, caminho] of rotas) {
    const d = decidir(
      pedido({
        metodo,
        caminho,
        consulta: metodo === 'GET' ? '?pageSize=50' : '',
        tamanhoDoCorpo: metodo === 'POST' ? 40 : null
      })
    )
    assert.equal(d.tipo, 'repassar', `${metodo} ${caminho}`)
    if (d.tipo === 'repassar')
      assert.equal(d.destino, caminho + (metodo === 'GET' ? '?pageSize=50' : ''))
  }
})

test('/status responde sem ir ao CurseForge', () => {
  assert.deepEqual(decidir(pedido({ caminho: '/status', consulta: '' })), { tipo: 'status' })
  assert.deepEqual(decidir(pedido({ metodo: 'POST', caminho: '/status', consulta: '' })), {
    tipo: 'recusar',
    status: 404
  })
})

test('qualquer outra rota ou método é 404', () => {
  const recusadas: [string, string][] = [
    ['GET', '/'],
    ['GET', '/v1/games'],
    ['GET', '/v1/mods/abc'],
    ['GET', '/v1/mods/1/files/2/download-url'],
    ['GET', '/v1/mods/1/files/2/extra'],
    ['GET', '/v1/fingerprints/432'],
    ['POST', '/v1/mods/featured'],
    ['POST', '/v1/mods/1'],
    ['GET', '/v2/games/432/versions'],
    ['GET', '/v1/mods/search/'],
    ['GET', '/v1/../v1/mods'],
    ['DELETE', '/v1/mods/1'],
    ['PUT', '/v1/mods'],
    ['GET', '/v1/mods']
  ]
  for (const [metodo, caminho] of recusadas)
    assert.deepEqual(
      decidir(pedido({ metodo, caminho, consulta: '', tamanhoDoCorpo: 10 })),
      { tipo: 'recusar', status: 404 },
      `${metodo} ${caminho}`
    )
})

test('sem o User-Agent do HubSquare, nada passa (nem o /status)', () => {
  for (const agente of [
    null,
    '',
    'curl/8.4',
    'Mozilla/5.0',
    'HubSquareFalso/1.0',
    'hubsquare/1.0'
  ]) {
    assert.deepEqual(decidir(pedido({ agente })), { tipo: 'recusar', status: 403 }, String(agente))
    assert.deepEqual(decidir(pedido({ agente, caminho: '/status', consulta: '' })), {
      tipo: 'recusar',
      status: 403
    })
  }
  assert.equal(decidir(pedido({ agente: 'HubSquare/1.5.2' })).tipo, 'repassar')
})

test('POST: corpo com tamanho conhecido e dentro do limite; sem consulta', () => {
  const post = (extra: Partial<PedidoRecebido>): PedidoRecebido =>
    pedido({ metodo: 'POST', caminho: '/v1/mods', consulta: '', tamanhoDoCorpo: 100, ...extra })
  assert.equal(decidir(post({})).tipo, 'repassar')
  assert.deepEqual(decidir(post({ tamanhoDoCorpo: null })), { tipo: 'recusar', status: 411 })
  assert.deepEqual(decidir(post({ tamanhoDoCorpo: LIMITE_DO_CORPO + 1 })), {
    tipo: 'recusar',
    status: 413
  })
  assert.equal(decidir(post({ tamanhoDoCorpo: LIMITE_DO_CORPO })).tipo, 'repassar')
  assert.deepEqual(decidir(post({ consulta: '?x=1' })), { tipo: 'recusar', status: 404 })
})

test('consulta grande demais é recusada', () => {
  assert.deepEqual(decidir(pedido({ consulta: `?q=${'a'.repeat(2000)}` })), {
    tipo: 'recusar',
    status: 414
  })
})

test('corpo do POST: só a lista de ids do campo certo', () => {
  assert.equal(corpoValido('{"modIds":[1,2,3]}', 'modIds'), true)
  assert.equal(corpoValido('{"modIds":[1],"filterPcOnly":true}', 'modIds'), true)
  assert.equal(corpoValido('{"fileIds":[5002]}', 'fileIds'), true)
  assert.equal(corpoValido('{"fileIds":[5002]}', 'modIds'), false) // campo trocado
  assert.equal(corpoValido('{"modIds":[]}', 'modIds'), false)
  assert.equal(corpoValido('{"modIds":["1"]}', 'modIds'), false)
  assert.equal(corpoValido('{"modIds":[0]}', 'modIds'), false)
  assert.equal(corpoValido('{"modIds":[1.5]}', 'modIds'), false)
  assert.equal(corpoValido('{"modIds":[1],"gameId":432}', 'modIds'), false) // campo a mais
  assert.equal(corpoValido('{"modIds":[1],"filterPcOnly":"sim"}', 'modIds'), false)
  assert.equal(corpoValido('[1,2]', 'modIds'), false)
  assert.equal(corpoValido('não é json', 'modIds'), false)
  assert.equal(corpoValido('', 'modIds'), false)
  const muitos = JSON.stringify({
    modIds: Array.from({ length: LIMITE_DE_IDS + 1 }, (_, i) => i + 1)
  })
  assert.equal(corpoValido(muitos, 'modIds'), false)
  const nolimite = JSON.stringify({
    modIds: Array.from({ length: LIMITE_DE_IDS }, (_, i) => i + 1)
  })
  assert.equal(corpoValido(nolimite, 'modIds'), true)
})

test('cabeçalhos para o CurseForge: a chave do segredo e o User-Agent do app, nada do cliente', () => {
  const get = cabecalhosParaAPI(false, 'chave-do-segredo', AGENTE)
  assert.deepEqual(get, {
    accept: 'application/json',
    'user-agent': AGENTE,
    'x-api-key': 'chave-do-segredo'
  })
  const post = cabecalhosParaAPI(true, 'chave-do-segredo', AGENTE)
  assert.equal(post['content-type'], 'application/json')
  assert.equal(post['x-api-key'], 'chave-do-segredo')
  // A função nem recebe os cabeçalhos do cliente, então um x-api-key dele não tem como passar.
  assert.equal(cabecalhosParaAPI.length, 3)
})

test('cabeçalhos da resposta: sem cache e sem CORS', () => {
  const h = cabecalhosDaResposta('application/json; charset=utf-8')
  assert.equal(h['cache-control'], 'no-store')
  assert.equal(h['content-type'], 'application/json; charset=utf-8')
  assert.equal(
    Object.keys(h).some((k) => k.startsWith('access-control')),
    false
  )
  // Tipo estranho do CurseForge vira JSON; nenhum outro cabeçalho dele passa.
  assert.equal(cabecalhosDaResposta('text/html')['content-type'], 'application/json; charset=utf-8')
  assert.equal(cabecalhosDaResposta(null)['cache-control'], 'no-store')
  assert.deepEqual(Object.keys(cabecalhosDaResposta(null)).sort(), [
    'cache-control',
    'content-type',
    'x-content-type-options'
  ])
})

test('401 e 403 do CurseForge viram 502; o resto passa igual', () => {
  assert.equal(statusParaOApp(401), 502)
  assert.equal(statusParaOApp(403), 502)
  assert.equal(statusParaOApp(200), 200)
  assert.equal(statusParaOApp(404), 404)
  assert.equal(statusParaOApp(429), 429)
  assert.equal(statusParaOApp(500), 500)
})

const AGENTE_APP = 'HubSquare/1.5.2 (github.com/lipeventura777/hubsquare)'
const baixar = (caminho: string, extra: Partial<PedidoRecebido> = {}): PedidoRecebido => ({
  metodo: 'GET',
  caminho,
  consulta: '',
  agente: AGENTE_APP,
  tamanhoDoCorpo: null,
  ...extra
})

test('/download: só a CDN do CurseForge, só neste formato de caminho', () => {
  const certos = [
    '/download/edge.forgecdn.net/files/6075/301/jei-1.21.1-19.0.0.jar',
    '/download/edge.forgecdn.net/files/5/1/Mod%20Com%20Espa%C3%A7o%20%5B1.21%5D.jar',
    '/download/mediafilez.forgecdn.net/files/6075/301/pack-1.0.zip',
    '/download/edge.forgecdn.net/files/6075/301/mod+nome_(1).JAR'
  ]
  for (const c of certos) {
    const d = decidir(baixar(c))
    assert.equal(d.tipo, 'baixar', c)
    if (d.tipo === 'baixar') assert.equal(d.destino, `https://${c.slice('/download/'.length)}`, c)
  }
})

test('/download: outro servidor, caminho estranho, consulta ou método são recusados', () => {
  const errados = [
    '/download/exemplo.com/files/1/2/a.jar',
    '/download/api.curseforge.com/files/1/2/a.jar',
    '/download/edge.forgecdn.net.exemplo.com/files/1/2/a.jar',
    '/download/edge.forgecdn.net/files/1/2/a.exe',
    '/download/edge.forgecdn.net/files/1/2/a.jar/outro',
    '/download/edge.forgecdn.net/files/1/a.jar',
    '/download/edge.forgecdn.net/files/abc/2/a.jar',
    '/download/edge.forgecdn.net/files/1/2/../../x.jar',
    '/download/edge.forgecdn.net/outra/1/2/a.jar',
    '/download/edge.forgecdn.net/files/1/2/a b.jar',
    '/download//edge.forgecdn.net/files/1/2/a.jar',
    '/download/'
  ]
  for (const c of errados) assert.deepEqual(decidir(baixar(c)), { tipo: 'recusar', status: 404 }, c)
  const certo = '/download/edge.forgecdn.net/files/6075/301/a.jar'
  assert.deepEqual(decidir(baixar(certo, { consulta: '?api-key=x' })), {
    tipo: 'recusar',
    status: 404
  })
  assert.deepEqual(decidir(baixar(certo, { metodo: 'POST', tamanhoDoCorpo: 2 })), {
    tipo: 'recusar',
    status: 404
  })
  assert.deepEqual(decidir(baixar(certo, { agente: 'curl/8' })), { tipo: 'recusar', status: 403 })
})

test('redirecionamento da CDN: só para outro endereço da CDN, nunca para fora', () => {
  const atual = 'https://edge.forgecdn.net/files/6075/301/a.jar'
  assert.equal(
    destinoDoRedirecionamento(atual, 'https://mediafilez.forgecdn.net/files/6075/301/a.jar'),
    'https://mediafilez.forgecdn.net/files/6075/301/a.jar'
  )
  assert.equal(
    destinoDoRedirecionamento(atual, '/files/6075/302/b.jar'),
    'https://edge.forgecdn.net/files/6075/302/b.jar'
  )
  for (const l of [
    null,
    '',
    'https://exemplo.com/files/6075/301/a.jar',
    'http://edge.forgecdn.net/files/6075/301/a.jar',
    'https://edge.forgecdn.net:8443/files/6075/301/a.jar',
    'https://usuario@edge.forgecdn.net/files/6075/301/a.jar',
    'https://edge.forgecdn.net/files/6075/301/a.jar?x=1',
    'https://edge.forgecdn.net/outra/6075/301/a.jar',
    'https://edge.forgecdn.net.exemplo.com/files/6075/301/a.jar',
    'javascript:alert(1)'
  ])
    assert.equal(destinoDoRedirecionamento(atual, l), null, String(l))
})

test('cabeçalhos do download: a chave e o User-Agent do app; tamanho só se for número', () => {
  assert.deepEqual(cabecalhosParaCDN('chave-do-segredo', AGENTE_APP), {
    accept: '*/*',
    'user-agent': AGENTE_APP,
    'x-api-key': 'chave-do-segredo'
  })
  const h = cabecalhoDoDownloadCom('2048')
  assert.equal(h['content-length'], '2048')
  assert.equal(h['cache-control'], 'no-store')
  assert.equal(h['content-type'], 'application/octet-stream')
  assert.equal(
    Object.keys(h).some((k) => k.startsWith('access-control')),
    false
  )
  assert.equal(cabecalhoDoDownloadCom('abc')['content-length'], undefined)
  assert.equal(cabecalhoDoDownloadCom(null)['content-length'], undefined)
})
