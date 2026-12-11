import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  bibliotecasDoJogo,
  caminhoMaven,
  entradaNoServidor,
  jeitoDeEntrar,
  validarEnderecoJogo,
  caminhoSeguro,
  herdar,
  javaDoJogo,
  limparAutenticacao,
  montarArgumentos,
  regrasPermitem,
  type Contexto,
  type VersaoJson
} from '../src/shared/jogoDiretoRegras.ts'
import { lerPerfilAntigo, montarVersaoCliente } from '../src/shared/forgeAntigoRegras.ts'

// JSONs reais (Mojang, Fabric e o install_profile.json do instalador do Forge 1.7.10),
// recortados para poucas bibliotecas.
const fixture = (n: string): VersaoJson =>
  JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'jogo', n), 'utf8'))
const v1211 = fixture('1.21.1.json')
const v1710 = fixture('1.7.10.json')
const fabric = fixture('fabric-0.16.9-1.21.1.json')

const ctx: Contexto = { os: 'windows', arch: 'x86_64', versaoOs: '10.0', recursos: {} }
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.token-falso-do-minecraft.assinatura'
const UUID = '069a79f444e94726a5befca90e38aaf5'
const vars = {
  auth_player_name: 'Jogador',
  version_name: 'v',
  game_directory: 'C:\\Jogo',
  assets_root: 'C:\\assets',
  assets_index_name: '17',
  auth_uuid: UUID,
  auth_access_token: TOKEN,
  user_type: 'msa',
  version_type: 'release',
  natives_directory: 'C:\\natives',
  classpath: 'a.jar;b.jar',
  launcher_name: 'HubSquare',
  launcher_version: '1.6.0',
  user_properties: '{}'
}

test('regras: só Windows entra; arch e features decidem; a última regra que casa vale', () => {
  assert.equal(regrasPermitem(undefined, ctx), true)
  assert.equal(regrasPermitem([{ action: 'allow', os: { name: 'osx' } }], ctx), false)
  assert.equal(regrasPermitem([{ action: 'allow', os: { name: 'windows' } }], ctx), true)
  assert.equal(regrasPermitem([{ action: 'allow', os: { arch: 'x86' } }], ctx), false)
  const semMac = [
    { action: 'allow' as const },
    { action: 'disallow' as const, os: { name: 'osx' } }
  ]
  assert.equal(regrasPermitem(semMac, ctx), true)
  const resolucao = [{ action: 'allow' as const, features: { has_custom_resolution: true } }]
  assert.equal(regrasPermitem(resolucao, ctx), false)
  assert.equal(
    regrasPermitem(resolucao, { ...ctx, recursos: { has_custom_resolution: true } }),
    true
  )
})

test('Vanilla 1.21.1: natives novos de Windows no classpath, argumentos novos e Java 21', () => {
  const libs = bibliotecasDoJogo(v1211, ctx)
  assert.deepEqual(
    libs.map((l) => l.caminho.split('/').pop()),
    [
      'lwjgl-3.3.3.jar',
      'lwjgl-3.3.3-natives-windows.jar',
      'lwjgl-3.3.3-natives-windows-arm64.jar',
      'lwjgl-3.3.3-natives-windows-x86.jar'
    ]
  )
  assert.ok(
    libs.every((l) => !l.nativo && l.sha1 && l.url?.startsWith('https://libraries.minecraft.net/'))
  )
  const l = montarArgumentos(v1211, vars, ctx)
  assert.equal(l.principal, 'net.minecraft.client.main.Main')
  assert.ok(l.jvm.includes('-Djava.library.path=C:\\natives'))
  assert.ok(
    l.jvm.includes(
      '-XX:HeapDumpPath=MojangTricksIntelDriversForPerformance_javaw.exe_minecraft.exe.heapdump'
    )
  )
  assert.ok(!l.jvm.includes('-XstartOnFirstThread'), 'só do macOS')
  assert.deepEqual(l.jvm.slice(-2), ['-cp', 'a.jar;b.jar'])
  assert.deepEqual(
    l.jogo.slice(l.jogo.indexOf('--accessToken'), l.jogo.indexOf('--accessToken') + 2),
    ['--accessToken', TOKEN]
  )
  // clientId e xuid ficam vazios, como no Prism; sem demo, resolução ou quick play.
  assert.equal(l.jogo[l.jogo.indexOf('--xuid') + 1], '')
  assert.equal(l.jogo[l.jogo.indexOf('--userType') + 1], 'msa')
  assert.ok(
    !l.jogo.includes('--demo') && !l.jogo.includes('--width') && !l.jogo.includes('--quickPlayPath')
  )
  const comResolucao = montarArgumentos(
    v1211,
    { ...vars, resolution_width: '1280', resolution_height: '720' },
    { ...ctx, recursos: { has_custom_resolution: true } }
  )
  assert.deepEqual(comResolucao.jogo.slice(-4), ['--width', '1280', '--height', '720'])
  assert.equal(javaDoJogo(v1211), 21)
})

test('Vanilla 1.7.10: natives antigos (com ${arch}) para extrair e argumentos antigos', () => {
  const libs = bibliotecasDoJogo(v1710, ctx)
  const nativos = libs.filter((l) => l.nativo).map((l) => l.caminho.split('/').pop())
  assert.deepEqual(nativos, [
    'lwjgl-platform-2.9.1-natives-windows.jar',
    'twitch-platform-5.16-natives-windows-64.jar'
  ])
  assert.ok(libs.filter((l) => l.nativo).every((l) => l.excluir.includes('META-INF/')))
  assert.ok(libs.some((l) => !l.nativo && l.caminho.endsWith('lwjgl-2.9.1.jar')))
  const l = montarArgumentos(v1710, vars, ctx)
  assert.equal(l.principal, 'net.minecraft.client.main.Main')
  assert.deepEqual(l.jvm, ['-Djava.library.path=C:\\natives', '-cp', 'a.jar;b.jar'])
  assert.equal(l.jogo[l.jogo.indexOf('--userProperties') + 1], '{}')
  assert.equal(javaDoJogo(v1710), 8)
})

test('Fabric herda do 1.21.1: bibliotecas do Fabric antes, mainClass do Fabric, jar do jogo', () => {
  const v = herdar(fabric, v1211)
  assert.equal(v.id, 'fabric-loader-0.16.9-1.21.1')
  assert.equal(v.jar, '1.21.1')
  assert.equal(v.mainClass, 'net.fabricmc.loader.impl.launch.knot.KnotClient')
  assert.equal(v.assetIndex?.id, v1211.assetIndex?.id)
  const libs = bibliotecasDoJogo(v, ctx)
  assert.ok(libs[0].caminho.startsWith('org/ow2/asm/asm/9.7.1/'))
  const loader = libs.find((l) => l.caminho.includes('fabric-loader'))!
  assert.equal(
    loader.url,
    'https://maven.fabricmc.net/net/fabricmc/fabric-loader/0.16.9/fabric-loader-0.16.9.jar'
  )
  assert.equal(loader.sha1, null, 'sem hash no JSON: vem do .sha1 do site')
  const l = montarArgumentos(v, vars, ctx)
  // Os argumentos da JVM do Fabric vêm depois dos da Mojang.
  assert.ok(l.jvm.indexOf('-XX:-UseBASE64Intrinsics') > l.jvm.indexOf('-cp'))
  assert.ok(l.jogo.includes('--accessToken'))
})

test('Forge 1.7.10 (launchwrapper) herda do 1.7.10 pelo JSON que o app grava', () => {
  const perfil = lerPerfilAntigo(
    readFileSync(
      join(import.meta.dirname, 'fixtures', 'jogo', 'forge-1.7.10-install_profile.json'),
      'utf8'
    ),
    '1.7.10-10.13.4.1614-1.7.10'
  )
  const conferidas = new Map(
    perfil.bibliotecas.map((b) => [b.nome, { sha1: 'a'.repeat(40), tamanho: 10 }])
  )
  const forge = montarVersaoCliente(perfil, conferidas) as unknown as VersaoJson
  const v = herdar(forge, v1710)
  assert.equal(v.mainClass, 'net.minecraft.launchwrapper.Launch')
  assert.equal(v.jar, '1.7.10')
  assert.equal(javaDoJogo(v), 8)
  const l = montarArgumentos(v, vars, ctx)
  assert.deepEqual(l.jogo.slice(-2), ['--tweakClass', 'cpw.mods.fml.common.launcher.FMLTweaker'])
  const libs = bibliotecasDoJogo(v, ctx)
  assert.ok(libs.some((x) => x.caminho.endsWith('forge-1.7.10-10.13.4.1614-1.7.10.jar')))
  assert.ok(libs.some((x) => x.caminho.endsWith('launchwrapper-1.12.jar')))
  assert.ok(
    libs.some((x) => x.nativo),
    'os natives do 1.7.10 continuam'
  )
})

test('nomes e caminhos: maven com classificador e extensão; nada de "..", raiz ou unidade', () => {
  assert.equal(caminhoMaven('a.b:c:1.0'), 'a/b/c/1.0/c-1.0.jar')
  assert.equal(caminhoMaven('a.b:c:1.0:natives-windows'), 'a/b/c/1.0/c-1.0-natives-windows.jar')
  assert.equal(caminhoMaven('a.b:c:1.0@zip'), 'a/b/c/1.0/c-1.0.zip')
  assert.throws(() => caminhoMaven('a:..:1'))
  assert.throws(() => caminhoMaven('a/b:c:1'))
  assert.equal(caminhoSeguro('org/x/y.jar'), true)
  for (const ruim of ['../x.jar', 'a/../../x', 'C:/x.jar', '/x.jar', '\\\\srv\\x', 'a//b'])
    assert.equal(caminhoSeguro(ruim), false, ruim)
  const ruim: VersaoJson = {
    id: 'x',
    libraries: [
      {
        name: 'a:b:1',
        downloads: {
          artifact: { path: '../../evil.jar', url: 'https://libraries.minecraft.net/x' }
        }
      }
    ]
  }
  assert.throws(() => bibliotecasDoJogo(ruim, ctx))
})

test('limpeza: token, sessão e o formato token:<a>:<b> somem da linha de comando e da saída', () => {
  const linha = `javaw.exe -cp a.jar Main --username Jogador --accessToken ${TOKEN} --session token:${TOKEN}:${UUID} --uuid ${UUID}`
  const limpa = limparAutenticacao(linha, [TOKEN])
  assert.ok(!limpa.includes(TOKEN))
  assert.match(limpa, /--accessToken \[removido\]/)
  assert.match(limpa, /--uuid 069a/)
  // Mesmo sem saber o token, o argumento sai.
  assert.ok(!limparAutenticacao(`--accessToken abc.def.ghi`).includes('abc.def.ghi'))
  assert.ok(!limparAutenticacao(`token:xyz123:${UUID}`).includes('xyz123'))
})

test('Forge 1.20.1 e NeoForge 1.21.1 (JSONs gravados pelos instaladores oficiais): módulos e ignoreList', () => {
  const forge = herdar(fixture('forge-47.4.28-1.20.1.json'), { ...v1211, id: '1.20.1' })
  assert.equal(forge.mainClass, 'cpw.mods.bootstraplauncher.BootstrapLauncher')
  assert.equal(forge.jar, '1.20.1')
  const vf = {
    ...vars,
    version_name: '1.20.1-forge-47.4.28',
    library_directory: 'C:/libs',
    classpath_separator: ';'
  }
  const lf = montarArgumentos(forge, vf, ctx)
  // Os argumentos do Forge vêm depois dos da Mojang (o -cp continua) e o -p usa a pasta das bibliotecas.
  assert.ok(lf.jvm.includes('-cp'))
  const p = lf.jvm[lf.jvm.indexOf('-p') + 1]
  assert.match(
    p,
    /^C:\/libs\/cpw\/mods\/bootstraplauncher\/1\.1\.2\/bootstraplauncher-1\.1\.2\.jar;C:\/libs\//
  )
  assert.ok(
    lf.jvm.some((a) => a.startsWith('-DignoreList=') && a.endsWith('1.20.1-forge-47.4.28.jar'))
  )
  assert.deepEqual(
    lf.jogo.slice(lf.jogo.indexOf('--launchTarget'), lf.jogo.indexOf('--launchTarget') + 2),
    ['--launchTarget', 'forgeclient']
  )
  assert.ok(
    bibliotecasDoJogo(forge, ctx).every(
      (l) =>
        !l.url || /^https:\/\/(maven\.minecraftforge\.net|libraries\.minecraft\.net)\//.test(l.url)
    )
  )

  const neo = herdar(fixture('neoforge-21.1.268.json'), v1211)
  const ln = montarArgumentos(neo, { ...vf, version_name: 'neoforge-21.1.268' }, ctx)
  assert.equal(ln.principal, 'cpw.mods.bootstraplauncher.BootstrapLauncher')
  assert.ok(ln.jogo.includes('--fml.neoForgeVersion'))
  assert.ok(ln.jogo.includes('--accessToken'), 'os argumentos do jogo da Mojang continuam')
  assert.ok(
    bibliotecasDoJogo(neo, ctx).some((l) => l.url?.startsWith('https://maven.neoforged.net/'))
  )
})

// ---------- Passo 65, parte B: entrar direto no servidor ----------

// Recortes dos JSONs reais da Mojang (piston-meta) das versões que não estão nas fixtures.
const v1194: VersaoJson = {
  id: '1.19.4',
  mainClass: 'net.minecraft.client.main.Main',
  arguments: {
    game: [
      '--username',
      '${auth_player_name}',
      { rules: [{ action: 'allow', features: { is_demo_user: true } }], value: '--demo' }
    ]
  }
}
const v152: VersaoJson = {
  id: '1.5.2',
  mainClass: 'net.minecraft.launchwrapper.Launch',
  minecraftArguments:
    '${auth_player_name} ${auth_session} --gameDir ${game_directory} --assetsDir ${game_assets}'
}

test('entrar direto: cada versão pelo jeito que o JSON dela aceita', () => {
  assert.equal(jeitoDeEntrar(v1211), 'quickPlay')
  assert.equal(jeitoDeEntrar(herdar(fabric, v1211)), 'quickPlay') // o Fabric herda as regras
  assert.equal(jeitoDeEntrar(v1194), 'serverPorta')
  assert.equal(jeitoDeEntrar(v1710), 'serverPorta')
  assert.equal(jeitoDeEntrar(v152), 'nenhum')
})

test('entrar direto: 1.20+ vira --quickPlayMultiplayer host:porta e nada mais de quickPlay', () => {
  const e = { host: 'meu.servidor.net', porta: 25570 }
  const entrada = entradaNoServidor(v1211, e)!
  const linha = montarArgumentos(
    v1211,
    { ...vars, ...entrada.vars },
    { ...ctx, recursos: entrada.recursos }
  )
  const i = linha.jogo.indexOf('--quickPlayMultiplayer')
  assert.ok(i >= 0)
  assert.equal(linha.jogo[i + 1], 'meu.servidor.net:25570')
  assert.ok(!linha.jogo.includes('--quickPlayPath'))
  assert.ok(!linha.jogo.includes('--quickPlaySingleplayer'))
  assert.ok(!linha.jogo.some((a) => a.includes('${')))
  assert.deepEqual(entrada.extras, [])
})

test('entrar direto: 1.6 a 1.19 usa --server e --port; antes da 1.6 não entra', () => {
  const e = { host: '26.1.2.3', porta: 25565 }
  assert.deepEqual(entradaNoServidor(v1194, e)!.extras, ['--server', '26.1.2.3', '--port', '25565'])
  assert.deepEqual(entradaNoServidor(v1710, e)!.extras, ['--server', '26.1.2.3', '--port', '25565'])
  assert.equal(entradaNoServidor(v152, e), null)
})

test('endereço do servidor: só host e porta, sem espaço, opção escondida nem shell', () => {
  assert.deepEqual(validarEnderecoJogo('localhost:25565'), { host: 'localhost', porta: 25565 })
  assert.deepEqual(validarEnderecoJogo('x.joinmc.link'), { host: 'x.joinmc.link', porta: 25565 })
  assert.deepEqual(validarEnderecoJogo(' 26.12.34.56:8788 '), { host: '26.12.34.56', porta: 8788 })
  assert.deepEqual(validarEnderecoJogo('[::1]:25565'), { host: '[::1]', porta: 25565 })
  for (const ruim of [
    '-Dlog4j=x',
    '--server',
    '.host',
    'host..net',
    'a b',
    'host;calc',
    'host&calc',
    'host|x',
    '"host"',
    'host:0',
    'host:65536',
    'host:',
    'host:12:34',
    '',
    'a'.repeat(300),
    null,
    25565
  ])
    assert.equal(validarEnderecoJogo(ruim), null, String(ruim))
})
