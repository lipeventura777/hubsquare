import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTORIDADE_MICROSOFT,
  ESCOPOS_XBOX,
  ErroConta,
  MARGEM_PARA_JOGAR,
  URL_COMPRAR,
  URL_LICENCAS,
  URL_LOGIN_MINECRAFT,
  URL_PERFIL,
  URL_XBOX_USUARIO,
  URL_XSTS,
  concluirMinecraft,
  lerPerfil,
  loginMinecraft,
  nomesDosItens,
  precisaRenovar,
  temOJogo,
  trocarPorXsts,
  type Requisitar
} from '../src/shared/contaRegras'

const xbox = (token: string, uhs = 'uhs-1'): { status: number; corpo: unknown } => ({
  status: 200,
  corpo: { Token: token, NotAfter: '2026-12-02T00:00:00Z', DisplayClaims: { xui: [{ uhs }] } }
})

// HTTP simulado: guarda os pedidos e responde pela URL.
function simulado(respostas: Record<string, { status: number; corpo: unknown }>): {
  pedidos: { url: string; corpo: unknown; bearer?: string }[]
  requisitar: Requisitar
} {
  const pedidos: { url: string; corpo: unknown; bearer?: string }[] = []
  const requisitar: Requisitar = async (url, corpo, bearer) => {
    pedidos.push({ url, corpo, bearer })
    const r = respostas[url]
    if (!r) throw new Error(`pedido inesperado: ${url}`)
    return r
  }
  return { pedidos, requisitar }
}

test('conta: autoridade consumers e os escopos do Xbox', () => {
  assert.equal(AUTORIDADE_MICROSOFT, 'https://login.microsoftonline.com/consumers')
  assert.deepEqual(ESCOPOS_XBOX, ['XboxLive.signin', 'offline_access'])
})

test('conta: Microsoft → Xbox Live → XSTS no caminho feliz, com os corpos das fontes', async () => {
  const { pedidos, requisitar } = simulado({
    [URL_XBOX_USUARIO]: xbox('token-xbl'),
    [URL_XSTS]: xbox('token-xsts')
  })
  const r = await trocarPorXsts('token-ms', requisitar)
  assert.deepEqual(r, { uhs: 'uhs-1', xsts: 'token-xsts', expira: '2026-12-02T00:00:00Z' })
  assert.deepEqual(pedidos[0].corpo, {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: 'd=token-ms' },
    RelyingParty: 'http://auth.xboxlive.com',
    TokenType: 'JWT'
  })
  assert.deepEqual(pedidos[1].corpo, {
    Properties: { SandboxId: 'RETAIL', UserTokens: ['token-xbl'] },
    RelyingParty: 'rp://api.minecraftservices.com/',
    TokenType: 'JWT'
  })
})

test('conta: cada erro do XSTS vira um motivo com o link de ajuda', async () => {
  const casos: [number, string, string | null][] = [
    [2148916233, 'semXbox', 'https://www.minecraft.net/en-us/store/minecraft-java-edition'],
    [2148916235, 'regiao', 'https://www.xbox.com/regions'],
    [2148916236, 'idade', 'https://login.live.com/login.srf'],
    [2148916237, 'idade', 'https://login.live.com/login.srf'],
    [2148916238, 'menor', 'https://help.minecraft.net/hc/en-us/articles/4408968616077'],
    [2148916229, 'pais', 'https://account.microsoft.com/family/'],
    [2148916227, 'banida', null],
    [2148916262, 'xstsOutro', null]
  ]
  for (const [xerr, motivo, link] of casos) {
    const { requisitar } = simulado({
      [URL_XBOX_USUARIO]: xbox('token-xbl'),
      [URL_XSTS]: { status: 401, corpo: { XErr: xerr, Redirect: '' } }
    })
    await assert.rejects(trocarPorXsts('token-ms', requisitar), (e) => {
      assert.ok(e instanceof ErroConta)
      assert.equal(e.motivo, motivo, String(xerr))
      assert.equal(e.link, link, String(xerr))
      return true
    })
  }
})

test('conta: resposta sem token ou com uhs diferente é recusada', async () => {
  const semToken = simulado({ [URL_XBOX_USUARIO]: { status: 200, corpo: {} } })
  await assert.rejects(trocarPorXsts('t', semToken.requisitar), /respostaEstranha/)
  const outroUhs = simulado({
    [URL_XBOX_USUARIO]: xbox('a', 'uhs-1'),
    [URL_XSTS]: xbox('b', 'uhs-2')
  })
  await assert.rejects(trocarPorXsts('t', outroUhs.requisitar), /respostaEstranha/)
  const caiu = simulado({ [URL_XBOX_USUARIO]: { status: 500, corpo: null } })
  await assert.rejects(trocarPorXsts('t', caiu.requisitar), /respostaEstranha/)
})

const TOKENS = { uhs: 'uhs-1', xsts: 'token-xsts', expira: '' }
const AGORA = Date.parse('2026-12-02T12:00:00Z')
const LICENCAS = `${URL_LICENCAS}?requestId=pedido-1`
const PERFIL = {
  id: '069A79F444E94726A5BEFCA90E38AAF5',
  name: 'Notch',
  skins: [
    { id: 'a', state: 'INACTIVE', url: 'http://textures.minecraft.net/texture/velha' },
    { id: 'b', state: 'ACTIVE', url: 'http://textures.minecraft.net/texture/nova' }
  ]
}
const mojang = (
  outras: Record<string, { status: number; corpo: unknown }> = {}
): ReturnType<typeof simulado> =>
  simulado({
    [URL_LOGIN_MINECRAFT]: { status: 200, corpo: { access_token: 'token-mc', expires_in: 86400 } },
    [LICENCAS]: { status: 200, corpo: { items: [{ name: 'product_minecraft' }] } },
    [URL_PERFIL]: { status: 200, corpo: PERFIL },
    ...outras
  })

test('conta: login na Mojang, posse do jogo e perfil com a skin ativa', async () => {
  const { pedidos, requisitar } = mojang()
  const r = await concluirMinecraft(TOKENS, requisitar, AGORA, 'pedido-1')
  assert.deepEqual(r.minecraft, { token: 'token-mc', expira: '2026-12-03T12:00:00.000Z' })
  assert.deepEqual(r.perfil, {
    nome: 'Notch',
    uuid: '069a79f444e94726a5befca90e38aaf5',
    skin: 'https://textures.minecraft.net/texture/nova',
    modelo: 'normal'
  })
  assert.deepEqual(pedidos[0].corpo, { identityToken: 'XBL3.0 x=uhs-1;token-xsts' })
  // Licenças e perfil são GET (sem corpo) com o token do Minecraft.
  assert.deepEqual(
    pedidos.slice(1).map((p) => [p.url, p.corpo, p.bearer]),
    [
      [LICENCAS, undefined, 'token-mc'],
      [URL_PERFIL, undefined, 'token-mc']
    ]
  )
})

test('conta: Game Pass (game_minecraft) também conta como ter o jogo', () => {
  assert.equal(temOJogo({ items: [{ name: 'game_minecraft' }] }), true)
  assert.equal(temOJogo({ items: [{ name: 'product_minecraft_bedrock' }] }), false)
  assert.equal(temOJogo({ items: [] }), false)
  assert.equal(temOJogo(null), false)
})

test('conta: sem o jogo, o erro traz a página oficial de compra', async () => {
  const { pedidos, requisitar } = mojang({ [LICENCAS]: { status: 200, corpo: { items: [] } } })
  await assert.rejects(concluirMinecraft(TOKENS, requisitar, AGORA, 'pedido-1'), (e) => {
    assert.ok(e instanceof ErroConta)
    assert.equal(e.motivo, 'semJogo')
    assert.equal(e.link, URL_COMPRAR)
    return true
  })
  assert.equal(pedidos.length, 2, 'sem o jogo, nem pede o perfil')
})

test('conta: com o jogo e perfil 404 = ainda sem nome no Minecraft', async () => {
  const { requisitar } = mojang({ [URL_PERFIL]: { status: 404, corpo: { error: 'NOT_FOUND' } } })
  await assert.rejects(concluirMinecraft(TOKENS, requisitar, AGORA, 'pedido-1'), /semPerfil/)
})

test('conta: skin fora da Mojang ou sem skin ativa fica sem skin', () => {
  const base = { id: PERFIL.id, name: 'Notch' }
  const fora = lerPerfil({
    ...base,
    skins: [{ state: 'ACTIVE', url: 'https://exemplo.com/s.png' }]
  })
  assert.equal(fora.skin, null)
  assert.equal(lerPerfil(base).skin, null)
  assert.throws(() => lerPerfil({ ...base, id: '../x' }), /minecraftFalhou/)
  assert.throws(() => lerPerfil({ ...base, name: '<b>' }), /minecraftFalhou/)
})

test('conta: o modelo da skin ativa vem do variant (SLIM é fino, o resto é normal)', () => {
  const com = (variant?: string): ReturnType<typeof lerPerfil> =>
    lerPerfil({
      id: PERFIL.id,
      name: 'Notch',
      skins: [
        {
          state: 'ACTIVE',
          url: 'http://textures.minecraft.net/texture/a',
          ...(variant && { variant })
        }
      ]
    })
  assert.equal(com('SLIM').modelo, 'fino')
  assert.equal(com('CLASSIC').modelo, 'normal')
  assert.equal(com().modelo, 'normal')
  assert.equal(lerPerfil({ id: PERFIL.id, name: 'Notch' }).modelo, 'normal')
})

test('conta: 403 da Mojang vira a mensagem de espera, com uma tentativa só', async () => {
  const { pedidos, requisitar } = mojang({
    [URL_LOGIN_MINECRAFT]: { status: 403, corpo: { error: 'Forbidden' } }
  })
  await assert.rejects(concluirMinecraft(TOKENS, requisitar, AGORA, 'pedido-1'), /aguardando/)
  assert.equal(pedidos.length, 1)
  const caiu = mojang({ [URL_LOGIN_MINECRAFT]: { status: 500, corpo: null } })
  await assert.rejects(loginMinecraft(TOKENS, caiu.requisitar, AGORA), /minecraftFalhou/)
})

test('conta: renova um minuto antes de vencer, e de novo com outro token', async () => {
  const { minecraft } = await concluirMinecraft(TOKENS, mojang().requisitar, AGORA, 'pedido-1')
  assert.equal(precisaRenovar(minecraft.expira, AGORA), false)
  assert.equal(precisaRenovar(minecraft.expira, AGORA + 86_400_000 - 30_000), true)
  assert.equal(precisaRenovar('', AGORA), true)
  const depois = AGORA + 86_400_000
  const renovado = mojang({
    [URL_LOGIN_MINECRAFT]: { status: 200, corpo: { access_token: 'token-mc-2', expires_in: 86400 } }
  })
  const r = await concluirMinecraft(TOKENS, renovado.requisitar, depois, 'pedido-1')
  assert.equal(r.minecraft.token, 'token-mc-2')
  assert.equal(precisaRenovar(r.minecraft.expira, depois), false)
})

test('conta: para jogar, renova com folga de 4 h (o servidor confere o token no meio da sessão)', () => {
  const agora = Date.parse('2026-12-02T12:00:00Z')
  const daquiA = (h: number): string => new Date(agora + h * 3600_000).toISOString()
  assert.equal(precisaRenovar(daquiA(3), agora), false)
  assert.equal(precisaRenovar(daquiA(3), agora, MARGEM_PARA_JOGAR), true)
  assert.equal(precisaRenovar(daquiA(5), agora, MARGEM_PARA_JOGAR), false)
})

test('conta: sem a posse, o erros.log leva só os nomes dos itens (nunca a assinatura)', () => {
  const assinatura = 'eyJhbGciOiJSUzI1NiJ9.assinatura-secreta.xyz'
  assert.equal(
    nomesDosItens({
      items: [
        { name: 'product_minecraft_bedrock', signature: assinatura },
        { name: 'game_minecraft_bedrock', signature: assinatura },
        { name: '<script>', signature: assinatura }
      ],
      signature: assinatura
    }),
    'itens: product_minecraft_bedrock, game_minecraft_bedrock'
  )
  assert.equal(nomesDosItens({ items: [], keyId: '1' }), 'lista de itens vazia')
  assert.equal(nomesDosItens({ errorMessage: 'x' }), 'sem lista de itens; chaves: errorMessage')
  assert.equal(nomesDosItens(null), 'sem lista de itens; chaves: nenhuma')
})
