import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { area, criarServidorPelaTela, expect, pagina, pngDeTeste, test } from './apoio'
import { MC } from './simulado'

// Conta Microsoft, com o login da Microsoft, o Xbox e a Mojang simulados (o endereço só é trocado
// com o app fora do pacote). Entrar vai até o perfil, a tela Jogar mostra o nome e a cabeça, os
// tokens não aparecem no relatório de erro e Sair apaga tudo, inclusive a skin.

const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
const MS = 'login.microsoftonline.com'
const TOKEN_MS = 'AccessTokenMicrosoftFalso-0123456789'
const REFRESH = 'RefreshTokenFalso-abcdefghijklmnop'
const XBL = 'TokenXboxLiveFalso-0123456789abcdef'
const XSTS = 'TokenXstsFalso-fedcba9876543210'
const UHS = '9876543210123456789'
const CONTA = 'jogador.teste@exemplo.com'
const TOKEN_MC = 'TokenMinecraftFalso-a1b2c3d4e5f6'
const NOME = 'JogadorTeste'
const SKIN = 'textures.minecraft.net/texture/skin-de-teste'

const b64 = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url')

test('conta Microsoft: entrar mostra nome e cabeça no Jogar, sem token no relatório, e sair apaga tudo', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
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
          access_token: TOKEN_MS,
          refresh_token: REFRESH,
          client_info: b64({ uid: '00000000-0000-0000-1234-567890abcdef', utid: tenant }),
          id_token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
            aud: 'c57469dc-65c8-49d2-97cd-a1a42b644a4d',
            iss: `https://${MS}/${tenant}/v2.0`,
            tid: tenant,
            oid: '00000000-0000-0000-1234-567890abcdef',
            sub: 'sub-falso',
            preferred_username: CONTA,
            name: 'Jogador Teste',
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
      DisplayClaims: { xui: [{ uhs: UHS }] }
    }
  })
  s.responder('user.auth.xboxlive.com/user/authenticate', () => xbox(XBL))
  s.responder('xsts.auth.xboxlive.com/xsts/authorize', () => xbox(XSTS))
  s.responder('api.minecraftservices.com/authentication/login_with_xbox', () => ({
    json: {
      username: 'outro-id',
      roles: [],
      access_token: TOKEN_MC,
      token_type: 'Bearer',
      expires_in: 86400
    }
  }))
  s.responder('api.minecraftservices.com/entitlements/license', () => ({
    json: { items: [{ name: 'product_minecraft' }, { name: 'game_minecraft' }] }
  }))
  s.responder('api.minecraftservices.com/minecraft/profile', () => ({
    json: {
      id: '0123456789abcdef0123456789abcdef',
      name: NOME,
      skins: [{ id: 's', state: 'ACTIVE', url: `http://${SKIN}`, variant: 'CLASSIC' }],
      capes: []
    }
  }))
  // Skin de 64×64 de uma cor só (o rosto sai dela).
  s.responder(SKIN, () => ({ bytes: pngDeTeste(64, 64, [200, 40, 40]) }))

  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Primeiro', MC)

  // Sem conta, a tela Jogar não mostra nada da conta.
  await area(j, 'PlaySquare')
  await expect(j.getByRole('button', { name: 'JOGAR', exact: true })).toBeVisible()
  await expect(j.locator('[data-conta-jogar]')).toHaveCount(0)
  await area(j, 'ServSquare')

  // A seção aparece para todo mundo, sem "prévia".
  await pagina(j, 'Opções', 'Avançado')
  await expect(j.getByRole('heading', { name: 'Conta Microsoft', exact: true })).toBeVisible()
  await expect(j.getByText('Conta Microsoft (prévia)')).toHaveCount(0)
  const estado = j.locator('[data-estado-conta]')
  await expect(estado).toHaveText('Sem conta')

  // Entrar abre o navegador do sistema (no teste, só anotado) na autoridade consumers.
  await j.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(j.getByRole('button', { name: /Termine o login no navegador/ })).toBeVisible()
  let urlLogin = ''
  await expect
    .poll(async () => {
      urlLogin = (await a.aberturas()).find((x) => x.startsWith('openExternal https://')) ?? ''
      return urlLogin
    })
    .toContain(`openExternal https://${MS}/consumers/oauth2/v2.0/authorize`)
  const pedido = new URL(urlLogin.slice('openExternal '.length))
  expect(pedido.searchParams.get('client_id')).toBe('c57469dc-65c8-49d2-97cd-a1a42b644a4d')
  expect(pedido.searchParams.get('scope')).toContain('XboxLive.signin')
  expect(pedido.searchParams.get('scope')).toContain('offline_access')
  expect(pedido.searchParams.get('code_challenge_method')).toBe('S256')
  expect(pedido.searchParams.get('response_mode')).toBe('form_post')
  const volta = new URL(pedido.searchParams.get('redirect_uri')!)
  expect(volta.hostname).toBe('localhost')

  // O "navegador" devolve o código para o servidor local do app, como a Microsoft faz.
  const resposta = await fetch(`http://127.0.0.1:${volta.port}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: 'codigo-falso',
      state: pedido.searchParams.get('state')!
    }).toString()
  })
  expect(await resposta.text()).toContain('Pronto')

  await expect(estado).toHaveText(`Conectado como ${NOME}`, { timeout: 30_000 })

  // Os tokens ficam cifrados no disco.
  const pastaConta = join(a.pasta, 'appData', 'HubSquare', 'conta')
  const cifrado = readFileSync(join(pastaConta, 'conta.bin'), 'utf8')
  for (const segredo of [TOKEN_MS, REFRESH, XSTS, UHS, CONTA, TOKEN_MC, NOME])
    expect(Buffer.from(cifrado, 'base64').toString('latin1')).not.toContain(segredo)

  // Tela Jogar: nome e cabeça da skin no canto de cima à esquerda do banner.
  await area(j, 'PlaySquare')
  const cantoConta = j.locator('[data-conta-jogar]')
  await expect(cantoConta).toContainText(NOME)
  await expect(cantoConta.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(j.getByRole('button', { name: 'JOGAR', exact: true })).toBeVisible()
  await area(j, 'ServSquare')
  await pagina(j, 'Opções', 'Avançado')

  // Um erro qualquer no log com os tokens dentro: o relatório tira tudo.
  const logs = join(a.pasta, 'appData', 'HubSquare', 'logs')
  mkdirSync(logs, { recursive: true })
  appendFileSync(
    join(logs, 'erros.log'),
    `[${new Date().toISOString()}] teste: identityToken XBL3.0 x=${UHS};${XSTS} refresh ${REFRESH} conta ${CONTA} minecraft ${TOKEN_MC}\n` +
      // Passo 51: a linha de comando do jogo, com o token nos argumentos.
      `[${new Date().toISOString()}] Jogar: javaw.exe -cp cliente.jar net.minecraft.client.main.Main --username ${NOME} --accessToken ${TOKEN_MC} --session token:${TOKEN_MC}:0123456789abcdef0123456789abcdef --userType msa\n`
  )
  // Passo 57: o relatório fica em Configurações › Ajuda e problemas.
  await pagina(j, 'Registro de eventos', 'Ações do app')
  await j.getByRole('button', { name: 'Gerar relatório de erro' }).click()
  const dialogo = j.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Salvar na Área de Trabalho' }).click()
  await expect(dialogo.getByText(/Salvo na Área de Trabalho/)).toBeVisible({ timeout: 60_000 })
  await dialogo.getByRole('button', { name: 'Fechar' }).click()
  const desktop = join(a.pasta, 'desktop')
  const zip = readdirSync(desktop).find((n) => n.endsWith('.zip'))!
  const aberto = join(a.pasta, 'aberto')
  mkdirSync(aberto)
  execFileSync(TAR, ['-xf', join(desktop, zip), '-C', aberto])
  const tudo = readdirSync(aberto, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => readFileSync(join(d.parentPath, d.name), 'latin1'))
    .join('\n')
  expect(tudo).toContain('teste: identityToken')
  for (const segredo of [TOKEN_MS, REFRESH, XBL, XSTS, UHS, CONTA, TOKEN_MC])
    expect(tudo, 'token no relatório').not.toContain(segredo)

  // Sair apaga tudo.
  await pagina(j, 'Opções', 'Avançado')
  await j.getByRole('button', { name: 'Sair' }).click()
  await expect(estado).toHaveText('Sem conta')
  expect(existsSync(pastaConta), 'a pasta da conta, com a skin, some').toBe(false)
  await area(j, 'PlaySquare')
  await expect(j.getByRole('button', { name: 'JOGAR', exact: true })).toBeVisible()
  await expect(j.locator('[data-conta-jogar]')).toHaveCount(0)
})
