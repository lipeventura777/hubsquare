import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import {
  abrirJogoFalso,
  expect,
  indiceDeInstalacoes,
  instalacaoSalva,
  irParaRota,
  pagina,
  prepararPlay,
  test,
  type JogoFalso
} from './apoio'
import { MC, type Simulado } from './simulado'

// Passo 72 (B): o grupo PC fraco na aba Configurações da instalação. "Deixar o jogo mais leve"
// mostra antes e depois, muda só o options.txt da pasta da instalação e instala um Sodium falso
// do Modrinth simulado; "Voltar como estava" desfaz só o que o app pôs. Também: a instalação
// vanilla (só as opções), o jogo aberto (botão desligado), a chave Usar OpenGL e o card de
// travamento de vídeo que oferece "Tentar com OpenGL".

const ID = 'f'.repeat(32)
const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')
const SODIUM = 'AANobbMI'
const JAR = Buffer.from('sodium falso')
const ARQUIVO = `sodium-fabric-0.6.0+mc${MC}.jar`

// estragado: o download não bate com o hash anunciado (o Sodium falha ao instalar).
function simularSodium(s: Simulado, estragado = false): void {
  s.responder(`api.modrinth.com/v2/project/${SODIUM}/version`, () => ({
    json: [
      {
        id: 'SODIUM60',
        project_id: SODIUM,
        version_number: `mc${MC}-0.6.0-fabric`,
        name: 'Sodium 0.6.0',
        version_type: 'release',
        status: 'listed',
        date_published: '2026-12-01T00:00:00Z',
        game_versions: [MC],
        loaders: ['fabric'],
        files: [
          {
            hashes: {
              sha1: sha('sha1', JAR),
              sha512: estragado ? 'f'.repeat(128) : sha('sha512', JAR)
            },
            url: `https://cdn.modrinth.com/data/${SODIUM}/versions/SODIUM60/${ARQUIVO}`,
            filename: ARQUIVO,
            primary: true,
            size: JAR.length
          }
        ],
        dependencies: []
      }
    ]
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({
    json: [
      {
        id: SODIUM,
        slug: 'sodium',
        title: 'Sodium',
        icon_url: null,
        client_side: 'required',
        server_side: 'unsupported'
      }
    ]
  }))
  s.responder(`cdn.modrinth.com/data/${SODIUM}/`, () => ({ bytes: JAR }))
}

const OPCOES_1211 = [
  'version:3955',
  'ao:true',
  'fov:0.25',
  'graphicsMode:1',
  'key_key.jump:key.keyboard.space',
  'maxFps:120',
  'particles:0',
  'renderDistance:12',
  'simulationDistance:12',
  'soundCategory_master:0.5'
].join('\n')

const linhas = (texto: string): Record<string, string> =>
  Object.fromEntries(
    texto
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)])
  )

for (const desativado of [false, true]) {
  test(`PC fraco: mostra antes e depois, instala o Sodium e o Voltar desfaz só o que o app pôs${desativado ? ' (Sodium desativado pela pessoa)' : ''}`, async ({
    abrir,
    simulado
  }) => {
    test.setTimeout(4 * 60_000)
    simularSodium(simulado!)
    let pasta = ''
    let minecraft = ''
    const a = await abrir('app', (p) => {
      pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Fabric Leve')
      mkdirSync(join(pasta, 'mods'), { recursive: true })
      writeFileSync(join(pasta, 'options.txt'), OPCOES_1211)
      prepararPlay(p, [instalacaoSalva(p, ID, 'Fabric Leve', { loader: 'fabric' })])
      minecraft = join(p, 'appData', '.minecraft', 'options.txt')
      writeFileSync(minecraft, 'renderDistance:32\n')
    })
    const j = a.janela
    const opcoes = (): Record<string, string> =>
      linhas(readFileSync(join(pasta, 'options.txt'), 'utf8'))

    await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
    const linha = j.getByTestId('opcao-pc-fraco')
    await linha.getByRole('button', { name: 'Deixar o jogo mais leve' }).click()

    // Antes de aplicar: o que muda, com o nome que a tela do jogo usa, e o Sodium com a versão.
    const previa = j.getByTestId('pc-fraco-previa')
    await expect(previa).toBeVisible({ timeout: 30_000 })
    const distancia = previa.locator('tr[data-chave="renderDistance"]')
    await expect(distancia).toContainText('Distância de visão')
    await expect(distancia).toContainText('12')
    await expect(distancia).toContainText('8')
    await expect(previa.locator('tr[data-chave="graphicsMode"]')).toContainText('Bonito')
    await expect(previa.locator('tr[data-chave="graphicsMode"]')).toContainText('Rápido')
    await expect(previa.locator('tr[data-chave="fov"]')).toHaveCount(0)
    await expect(j.getByTestId('pc-fraco-sodium')).toContainText(`Sodium mc${MC}-0.6.0-fabric`)

    await j.getByRole('dialog').getByRole('button', { name: 'Aplicar' }).click()
    await expect(j.getByTestId('pc-fraco-resultado')).toContainText('O Sodium foi instalado.', {
      timeout: 60_000
    })
    await expect.poll(() => existsSync(join(pasta, 'mods', ARQUIVO))).toBe(true)
    const depois = opcoes()
    expect(depois.renderDistance).toBe('8')
    expect(depois.simulationDistance).toBe('5')
    expect(depois.graphicsMode).toBe('0')
    expect(depois.ao).toBe('false')
    // Teclas, som, FOV e limite de FPS ficam; a .minecraft nunca muda.
    for (const k of ['fov', 'key_key.jump', 'maxFps', 'soundCategory_master'])
      expect(depois[k]).toBe(linhas(OPCOES_1211)[k])
    expect(readFileSync(minecraft, 'utf8')).toBe('renderDistance:32\n')
    // O registro guarda o valor de antes e o Sodium que o app pôs.
    const salvo = indiceDeInstalacoes(a).instalacoes[0].pcFraco as {
      antes: Record<string, string | null>
      sodium: string[]
    }
    expect(salvo.antes.renderDistance).toBe('12')
    expect(salvo.sodium).toEqual([ARQUIVO])

    // A pessoa muda a distância no jogo depois: o Voltar deixa a dela.
    writeFileSync(
      join(pasta, 'options.txt'),
      readFileSync(join(pasta, 'options.txt'), 'utf8').replace(
        'renderDistance:8',
        'renderDistance:10'
      )
    )
    // Passo 73 (C2): desativado continua sendo o Sodium que o app pôs.
    if (desativado)
      renameSync(join(pasta, 'mods', ARQUIVO), join(pasta, 'mods', `${ARQUIVO}.disabled`))
    await linha.getByRole('button', { name: 'Voltar como estava' }).click()
    await expect(j.getByTestId('pc-fraco-resultado')).toContainText('Voltou como estava')
    const volta = opcoes()
    expect(volta.renderDistance).toBe('10')
    expect(volta.simulationDistance).toBe('12')
    expect(volta.graphicsMode).toBe('1')
    expect(volta.ao).toBe('true')
    await expect.poll(() => existsSync(join(pasta, 'mods', ARQUIVO))).toBe(false)
    await expect.poll(() => existsSync(join(pasta, 'mods', `${ARQUIVO}.disabled`))).toBe(false)
    expect(indiceDeInstalacoes(a).instalacoes[0].pcFraco).toBeUndefined()
    await expect(linha.getByRole('button', { name: 'Voltar como estava' })).toHaveCount(0)
  })
}

test('PC fraco: se o Sodium falha, as opções mudam mesmo assim e a tela diz o que não deu', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(4 * 60_000)
  simularSodium(simulado!, true)
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Sodium Falha')
    mkdirSync(join(pasta, 'mods'), { recursive: true })
    writeFileSync(join(pasta, 'options.txt'), OPCOES_1211)
    prepararPlay(p, [instalacaoSalva(p, ID, 'Sodium Falha', { loader: 'fabric' })])
  })
  const j = a.janela
  await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
  await j.getByTestId('pc-fraco-abrir').click()
  await expect(j.getByTestId('pc-fraco-sodium')).toContainText('Sodium', { timeout: 30_000 })
  await j.getByRole('dialog').getByRole('button', { name: 'Aplicar' }).click()

  const resultado = j.getByTestId('pc-fraco-resultado')
  await expect(resultado).toContainText('O Sodium não instalou', { timeout: 60_000 })
  await expect(resultado).toContainText('opções mudaram')
  const depois = linhas(readFileSync(join(pasta, 'options.txt'), 'utf8'))
  expect(depois.renderDistance).toBe('8')
  expect(existsSync(join(pasta, 'mods', ARQUIVO))).toBe(false)
  const salvo = indiceDeInstalacoes(a).instalacoes[0].pcFraco as {
    antes: Record<string, string | null>
    sodium: string[]
  }
  expect(salvo.sodium).toEqual([])
  expect(salvo.antes.renderDistance).toBe('12')
  // Dá para voltar as opções mesmo sem o Sodium.
  await j.getByTestId('pc-fraco-voltar').click()
  await expect(resultado).toContainText('Voltou como estava')
  expect(linhas(readFileSync(join(pasta, 'options.txt'), 'utf8')).renderDistance).toBe('12')
})

test('PC fraco na 26.4 vanilla: pergunta da cópia, só as opções e a chave Usar OpenGL', async ({
  abrir
}) => {
  let pasta = ''
  let minecraft = ''
  const NORMAL = 'version:5136\nrenderDistance:20\npreferredGraphicsBackend:"default"\nfov:0.5\n'
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Vanilla Nova')
    mkdirSync(pasta, { recursive: true })
    prepararPlay(p, [instalacaoSalva(p, ID, 'Vanilla Nova', { versao: '26.4' })])
    minecraft = join(p, 'appData', '.minecraft', 'options.txt')
    writeFileSync(minecraft, NORMAL)
  })
  const j = a.janela
  const opcoes = (): Record<string, string> =>
    linhas(readFileSync(join(pasta, 'options.txt'), 'utf8'))

  await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
  const linha = j.getByTestId('opcao-pc-fraco')
  await linha.getByRole('button', { name: 'Deixar o jogo mais leve' }).click()

  // Sem options.txt na instalação: a mesma pergunta da primeira vez do JOGAR.
  const dialogo = j.getByRole('dialog')
  await expect(dialogo).toContainText('ainda não tem as próprias configurações')
  await dialogo.getByRole('button', { name: 'Copiar', exact: true }).click()
  const previa = j.getByTestId('pc-fraco-previa')
  await expect(previa).toBeVisible({ timeout: 30_000 })
  await expect(previa.locator('tr[data-chave="renderDistance"]')).toContainText('20')
  await expect(previa.locator('tr[data-chave="graphicsPreset"]')).toContainText('Personalizado')
  await expect(j.getByTestId('pc-fraco-sodium')).toContainText('não usa mods')

  await dialogo.getByRole('button', { name: 'Aplicar' }).click()
  await expect(j.getByTestId('pc-fraco-resultado')).toContainText('opções mudaram')
  const depois = opcoes()
  expect(depois.graphicsPreset).toBe('"custom"')
  expect(depois.renderDistance).toBe('8')
  expect(depois.cutoutLeaves).toBe('false')
  expect(depois.fov).toBe('0.5')
  expect(depois.preferredGraphicsBackend).toBe('"default"')
  expect(readFileSync(minecraft, 'utf8')).toBe(NORMAL)

  // Usar OpenGL: desligado por padrão; ligar grava "opengl", desligar volta o valor de antes.
  const chave = j.getByTestId('opcao-opengl').getByRole('switch', { name: 'Usar OpenGL' })
  await expect(chave).toHaveAttribute('aria-checked', 'false')
  await chave.click()
  await expect(chave).toHaveAttribute('aria-checked', 'true')
  expect(opcoes().preferredGraphicsBackend).toBe('"opengl"')
  await chave.click()
  await expect(chave).toHaveAttribute('aria-checked', 'false')
  expect(opcoes().preferredGraphicsBackend).toBe('"default"')
})

test('PC fraco: com o jogo aberto o botão fica desligado e diz por quê', async ({ abrir }) => {
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Aberta')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Aberta')])
  })
  const j = a.janela
  let jogo: JogoFalso | null = null
  try {
    await pagina(j, 'Jogar')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
    jogo = abrirJogoFalso(pasta, 0)
    await expect(j.getByText(/^JOGANDO · /)).toBeVisible({ timeout: 60_000 })

    await irParaRota(j, { pagina: 'Instalação', aba: 'Configurações' })
    const linha = j.getByTestId('opcao-pc-fraco')
    await expect(linha.getByRole('button', { name: 'Deixar o jogo mais leve' })).toBeDisabled({
      timeout: 30_000
    })
    await expect(linha).toContainText('O jogo desta instalação está aberto')

    // O jogo fecha: o botão volta na hora.
    jogo.sair()
    await jogo.saiu
    await expect(linha.getByRole('button', { name: 'Deixar o jogo mais leve' })).toBeEnabled({
      timeout: 60_000
    })
  } finally {
    jogo?.matar()
  }
})

test('travou no vídeo logo ao abrir: o card oferece "Tentar com OpenGL" e um clique liga a chave', async ({
  abrir
}) => {
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Vulkan')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(join(pasta, 'options.txt'), 'version:5136\npreferredGraphicsBackend:"default"\n')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Vulkan', { versao: '26.4' })])
  })
  const j = a.janela
  let jogo: JogoFalso | null = null
  try {
    await pagina(j, 'Jogar')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
    jogo = abrirJogoFalso(pasta, 1)
    await expect(j.getByText(/^JOGANDO · /)).toBeVisible({ timeout: 60_000 })

    mkdirSync(join(pasta, 'crash-reports'), { recursive: true })
    writeFileSync(
      join(pasta, 'crash-reports', 'crash-2026-12-16_10.00.00-client.txt'),
      [
        '---- Minecraft Crash Report ----',
        'Description: Initializing game',
        'java.lang.IllegalStateException: Failed to create Vulkan instance: VK_ERROR_INCOMPATIBLE_DRIVER',
        '',
        '-- System Details --',
        'Graphics card #0 name: Intel(R) UHD Graphics'
      ].join('\n')
    )
    jogo.sair()
    await jogo.saiu

    const oferta = j.getByTestId('tentar-opengl')
    await expect(oferta).toBeVisible({ timeout: 60_000 })
    // O app nunca liga sozinho.
    expect(readFileSync(join(pasta, 'options.txt'), 'utf8')).toContain(
      'preferredGraphicsBackend:"default"'
    )
    await oferta.getByRole('button', { name: 'Tentar com OpenGL' }).click()
    await expect(oferta).toContainText('OpenGL ligado')
    expect(readFileSync(join(pasta, 'options.txt'), 'utf8')).toContain(
      'preferredGraphicsBackend:"opengl"'
    )
  } finally {
    jogo?.matar()
  }
})
