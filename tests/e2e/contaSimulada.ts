import { expect, pagina, pngDeTeste, type AppDeTeste } from './apoio'
import type { Simulado } from './simulado'

// Conta Microsoft simulada (login da Microsoft, Xbox e Mojang respondidos pelo servidor simulado),
// para os testes que precisam de uma conta conectada (passo 51: JOGAR direto).

const MS = 'login.microsoftonline.com'
export const TOKEN_MC = 'TokenMinecraftFalsoDoJogo-a1b2c3d4e5f6'
export const NOME = 'JogadorDireto'
export const UUID = '0123456789abcdef0123456789abcdef'
export const SEGREDOS = [
  'AccessTokenMicrosoftFalso-jogo-0123456789',
  'RefreshTokenFalso-jogo-abcdefghijklmnop',
  'TokenXstsFalso-jogo-fedcba9876543210',
  TOKEN_MC
]

const b64 = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url')

export function simularConta(s: Simulado, temOJogo = true): void {
  const tenant = '9188040d-6c67-4c5b-b112-36a304b66dad'
  const agora = Math.floor(Date.now() / 1000)
  s.responder(MS, (_q, caminho) => {
    if (caminho.endsWith('/discovery/instance'))
      return {
        json: {
          tenant_discovery_endpoint: `https://${MS}/consumers/v2.0/.well-known/openid-configuration`,
          'api-version': '1.1',
          metadata: [{ preferred_network: MS, preferred_cache: 'login.windows.net', aliases: [MS] }]
        }
      }
    if (caminho.endsWith('/.well-known/openid-configuration'))
      return {
        json: {
          token_endpoint: `https://${MS}/consumers/oauth2/v2.0/token`,
          authorization_endpoint: `https://${MS}/consumers/oauth2/v2.0/authorize`,
          end_session_endpoint: `https://${MS}/consumers/oauth2/v2.0/logout`,
          issuer: `https://${MS}/${tenant}/v2.0`,
          jwks_uri: `https://${MS}/consumers/discovery/v2.0/keys`
        }
      }
    if (caminho.endsWith('/oauth2/v2.0/token'))
      return {
        json: {
          token_type: 'Bearer',
          scope: 'XboxLive.signin offline_access openid profile',
          expires_in: 3600,
          ext_expires_in: 3600,
          access_token: SEGREDOS[0],
          refresh_token: SEGREDOS[1],
          client_info: b64({ uid: '00000000-0000-0000-1234-567890abcdef', utid: tenant }),
          id_token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
            aud: 'c57469dc-65c8-49d2-97cd-a1a42b644a4d',
            iss: `https://${MS}/${tenant}/v2.0`,
            tid: tenant,
            oid: '00000000-0000-0000-1234-567890abcdef',
            sub: 'sub-falso',
            preferred_username: 'jogador.direto@exemplo.com',
            name: 'Jogador Direto',
            iat: agora,
            nbf: agora,
            exp: agora + 3600
          })}.`
        }
      }
    return { status: 404, json: {} }
  })
  const xbox = (token: string): { json: unknown } => ({
    json: {
      Token: token,
      NotAfter: new Date(Date.now() + 16 * 3600_000).toISOString(),
      DisplayClaims: { xui: [{ uhs: '1112223334445556667' }] }
    }
  })
  s.responder('user.auth.xboxlive.com/user/authenticate', () => xbox('TokenXboxLiveFalso-jogo'))
  s.responder('xsts.auth.xboxlive.com/xsts/authorize', () => xbox(SEGREDOS[2]))
  s.responder('api.minecraftservices.com/authentication/login_with_xbox', () => ({
    json: { access_token: TOKEN_MC, token_type: 'Bearer', expires_in: 86400 }
  }))
  s.responder('api.minecraftservices.com/entitlements/license', () => ({
    json: { items: temOJogo ? [{ name: 'product_minecraft' }, { name: 'game_minecraft' }] : [] }
  }))
  s.responder('api.minecraftservices.com/minecraft/profile', () => ({
    json: {
      id: UUID,
      name: NOME,
      skins: [
        {
          id: 's',
          state: 'ACTIVE',
          url: 'http://textures.minecraft.net/texture/jogo',
          variant: 'CLASSIC'
        }
      ]
    }
  }))
  s.responder('textures.minecraft.net/texture/jogo', () => ({ bytes: pngDeTeste(64, 64) }))
}

// Entra pela seção Conta Microsoft das Configurações (o "navegador" devolve o código ao app).
export async function entrarNaConta(a: AppDeTeste): Promise<void> {
  const j = a.janela
  await pagina(j, 'Opções', 'Avançado')
  await j.getByRole('button', { name: 'Entrar', exact: true }).click()
  let url = ''
  await expect
    .poll(async () => {
      url = (await a.aberturas()).find((x) => x.startsWith(`openExternal https://${MS}/`)) ?? ''
      return url
    })
    .not.toBe('')
  const pedido = new URL(url.slice('openExternal '.length))
  const volta = new URL(pedido.searchParams.get('redirect_uri')!)
  await fetch(`http://127.0.0.1:${volta.port}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: 'codigo-falso',
      state: pedido.searchParams.get('state')!
    }).toString()
  })
  await expect(j.locator('[data-estado-conta]')).toHaveText(`Conectado como ${NOME}`, {
    timeout: 30_000
  })
}
