import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  abrirJogoFalso,
  expect,
  instalacaoSalva,
  irParaRota,
  pastaServidor,
  prepararPlay,
  test
} from './apoio'
import { arquivosFalsos, FABRIC_LOADER, MC, zip } from './simulado'
import { ID, levelDat, prepararCompleto, prepararMundos, SEMENTE } from './mundosFalsos'

// Passo 77: página da instalação › Mundos. Os mundos do singleplayer aparecem com versão, modo e
// semente; o backup vira .zip em backups-mundos; "Transformar em servidor" copia o mundo para um
// servidor novo (pelo mesmo modpack, ou com os mods que a pessoa marcar). O mundo do jogo nunca muda.

const hash = (arquivo: string): string =>
  createHash('sha256').update(readFileSync(arquivo)).digest('hex')

const servidorCriado = async (j: import('@playwright/test').Page): Promise<void> => {
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page', {
    timeout: 120_000
  })
}

test('mundos: lista, semente, backup, jogo aberto e servidor com os mods marcados', async ({
  abrir
}) => {
  let pastaInst = ''
  const a = await abrir('app', (p) => {
    pastaInst = join(p, 'documents', 'HubSquare', 'jogo', 'Com Mundos')
    prepararCompleto(p, [
      instalacaoSalva(p, ID, 'Com Mundos', { loader: 'fabric', versaoLoader: FABRIC_LOADER })
    ])
    prepararMundos(pastaInst)
    // Mods: um que se diz mod (servidor), um da lista dos só de jogador e um sem descrição.
    const mods = join(pastaInst, 'mods')
    mkdirSync(mods, { recursive: true })
    writeFileSync(join(mods, 'mod-de-teste-1.0.0.jar'), arquivosFalsos().modJar)
    writeFileSync(join(mods, 'EntityCulling-1.6.jar'), zip('ec', { 'leia.txt': 'x' }))
    writeFileSync(join(mods, 'misterio.jar'), zip('m', { 'leia.txt': 'x' }))
  })
  const j = a.janela
  const original = join(pastaInst, 'saves', 'Mundo Novo', 'level.dat')
  const antes = hash(original)

  // O jogo aberto nesta instalação: a aba avisa e o backup não acontece.
  const jogo = abrirJogoFalso(pastaInst)
  try {
    await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
    const linhas = j.getByTestId('mundo-jogo')
    await expect(linhas).toHaveCount(3)
    await expect(j.getByText(/O jogo está aberto nesta instalação/).first()).toBeVisible({
      timeout: 15_000
    })
    // Ordem: jogado por último primeiro; o estragado no fim, com o aviso.
    await expect(linhas.nth(0)).toContainText('Ilha da Bia')
    await expect(linhas.nth(0)).toContainText(`Versão ${MC}`)
    await expect(linhas.nth(0)).toContainText('Sobrevivência')
    await expect(linhas.nth(0).getByTestId('semente')).toHaveText(SEMENTE)
    await expect(linhas.nth(1)).toContainText('Mundo Antigo')
    await expect(linhas.nth(1)).toContainText('Criativo')
    await expect(linhas.nth(1).getByTestId('semente')).toHaveText('42')
    await expect(linhas.nth(2)).toContainText('Não deu para ler o level.dat deste mundo.')
    await expect(
      linhas.nth(2).getByRole('button', { name: 'Transformar em servidor' })
    ).toHaveCount(0)

    await linhas.nth(0).getByRole('button', { name: 'Fazer backup' }).click()
    await expect(j.getByText('Feche o jogo e tente de novo.', { exact: true })).toBeVisible()
    expect(existsSync(join(pastaInst, 'backups-mundos'))).toBe(false)

    // Criar o servidor com o jogo aberto também para antes de copiar.
    await linhas.nth(0).getByRole('button', { name: 'Transformar em servidor' }).click()
    await expect(j.getByTestId('criar-do-mundo')).toContainText('Ilha da Bia')
    await expect(j.getByLabel('Nome do servidor')).toHaveValue('Ilha da Bia')
    await expect(j.getByRole('checkbox', { name: /Li e aceito o/ })).not.toBeChecked()
    await expect(j.getByRole('button', { name: /^Fabric/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(j.getByRole('button', { name: /^Paper/ })).toBeDisabled()
    await expect(j.getByLabel('Versão do jogo')).toBeDisabled()
    await expect(j.getByLabel('Versão do jogo')).toContainText(MC)
    // Os mods: servidor e "não deu para saber" marcados; o só de jogador desmarcado.
    const marcado = (grupo: string, nome: string): ReturnType<typeof expect> =>
      expect(j.getByTestId(`mods-${grupo}`).getByRole('checkbox', { name: nome }))
    await marcado('servidor', 'mod-de-teste-1.0.0.jar').toBeChecked()
    await marcado('jogador', 'EntityCulling-1.6.jar').not.toBeChecked()
    await marcado('incerto', 'misterio.jar').toBeChecked()
    // A pessoa tira o "não deu para saber".
    await j
      .getByTestId('mods-incerto')
      .getByRole('checkbox', { name: 'misterio.jar' })
      .uncheck({ force: true })
    await j.getByRole('checkbox', { name: /Li e aceito o/ }).check({ force: true })
    await j.getByRole('button', { name: 'Criar servidor' }).click()
    await expect(j.getByText('Feche o jogo e tente de novo.', { exact: true })).toBeVisible({
      timeout: 60_000
    })
    expect(existsSync(pastaServidor(a.pasta, 'Ilha da Bia'))).toBe(false)
  } finally {
    jogo.sair()
    await jogo.saiu
  }

  // Jogo fechado: cria. O mundo vai como cópia, sem o session.lock, e vira o mundo ativo.
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await servidorCriado(j)
  const servidor = pastaServidor(a.pasta, 'Ilha da Bia')
  expect(hash(join(servidor, 'world', 'level.dat'))).toBe(antes)
  expect(existsSync(join(servidor, 'world', 'region', 'r.0.0.mca'))).toBe(true)
  expect(existsSync(join(servidor, 'world', 'session.lock'))).toBe(false)
  const props = readFileSync(join(servidor, 'server.properties'), 'utf8')
  expect(props).toMatch(/^level-name=world$/m)
  // Sem a linha, o servidor liga com online-mode=true (o padrão do jogo); false nunca.
  expect(props).not.toMatch(/^online-mode=false$/m)
  expect(readFileSync(join(servidor, 'eula.txt'), 'utf8')).toMatch(/eula=true/)
  expect(readdirSync(join(servidor, 'mods')).sort()).toEqual(['mod-de-teste-1.0.0.jar'])
  expect(JSON.parse(readFileSync(join(servidor, 'hubsquare.json'), 'utf8'))).toMatchObject({
    tipo: 'fabric',
    versao: MC
  })
  // Nenhuma pasta provisória sobrou ao lado dos servidores.
  const servidores = join(a.pasta, 'documents', 'HubSquare', 'servidores')
  expect(readdirSync(servidores).filter((n) => n.startsWith('.mundo-'))).toEqual([])

  // Backup e semente, agora com o jogo fechado.
  await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
  const primeira = j.getByTestId('mundo-jogo').first()
  await primeira.getByRole('button', { name: 'Copiar a semente de Ilha da Bia' }).click()
  await expect(
    primeira.getByRole('button', { name: 'Copiar a semente de Ilha da Bia' })
  ).toHaveText('Copiada')
  expect(await a.app.evaluate(({ clipboard }) => clipboard.readText())).toBe(SEMENTE)
  await primeira.getByRole('button', { name: 'Fazer backup' }).click()
  await expect(j.getByText(/salvo na pasta backups-mundos/)).toBeVisible({ timeout: 30_000 })
  const backups = readdirSync(join(pastaInst, 'backups-mundos'))
  expect(backups).toHaveLength(1)
  expect(backups[0]).toMatch(/^Mundo Novo \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.zip$/)
  // Sem "./" na frente: com ele, o Explorer do Windows mostra o zip vazio.
  const noZip = execFileSync(
    join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'),
    ['-tf', join(pastaInst, 'backups-mundos', backups[0])],
    { encoding: 'utf8' }
  ).split(/\r?\n/)
  expect(noZip).toContain('Mundo Novo/level.dat')

  // O mundo do jogo continua igual, com o session.lock no lugar.
  expect(hash(original)).toBe(antes)
  expect(existsSync(join(pastaInst, 'saves', 'Mundo Novo', 'session.lock'))).toBe(true)
})

test('mundos: instalação de modpack vira servidor pelo mesmo modpack, com o mundo', async ({
  abrir,
  simulado
}) => {
  const PROJETO = 'PACKPROJ'
  const VERSAO = 'PACKVER1'
  const { mrpack } = arquivosFalsos()
  const url = `https://cdn.modrinth.com/data/${PROJETO}/versions/${VERSAO}/pack.mrpack`
  simulado!.responder(`api.modrinth.com/v2/version/${VERSAO}`, () => ({
    json: {
      id: VERSAO,
      project_id: PROJETO,
      name: 'Pack de Teste 1.0.0',
      version_number: '1.0.0',
      game_versions: [MC],
      loaders: ['fabric'],
      date_published: '2026-11-01T00:00:00Z',
      version_type: 'release',
      dependencies: [],
      files: [
        {
          url,
          filename: 'Pack de Teste 1.0.0.mrpack',
          primary: true,
          size: mrpack.length,
          hashes: {
            sha1: createHash('sha1').update(mrpack).digest('hex'),
            sha512: createHash('sha512').update(mrpack).digest('hex')
          }
        }
      ]
    }
  }))
  simulado!.responder(`cdn.modrinth.com/data/${PROJETO}/versions/${VERSAO}/pack.mrpack`, () => ({
    bytes: mrpack
  }))
  simulado!.responder('api.modrinth.com/v2/projects', () => ({ json: [] }))
  // Depois de criado, o app procura versão nova do pack: nenhuma.
  simulado!.responder(`api.modrinth.com/v2/project/${PROJETO}/version`, () => ({ json: [] }))

  let pastaInst = ''
  const a = await abrir('app', (p) => {
    pastaInst = join(p, 'documents', 'HubSquare', 'jogo', 'Do Pack')
    prepararCompleto(p, [
      instalacaoSalva(p, ID, 'Do Pack', {
        loader: 'fabric',
        versaoLoader: FABRIC_LOADER,
        origem: { tipo: 'modpack', projetoId: PROJETO, versaoId: VERSAO, nomePack: 'Pack de Teste' }
      })
    ])
    prepararMundos(pastaInst)
  })
  const j = a.janela
  const original = join(pastaInst, 'saves', 'Mundo Novo', 'level.dat')
  const antes = hash(original)

  await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
  await j
    .getByTestId('mundo-jogo')
    .first()
    .getByRole('button', { name: 'Transformar em servidor' })
    .click()
  await expect(j.getByText('O servidor sai do modpack "Pack de Teste"')).toBeVisible()
  await expect(j.getByTestId('resumo-modpack')).toContainText(`Fabric ${MC}, 1 mods`, {
    timeout: 60_000
  })
  // Tipo, versão e a lista de mods somem: quem diz é o modpack.
  await expect(j.getByLabel('Versão do jogo')).toHaveCount(0)
  await expect(j.getByTestId('mods-servidor')).toHaveCount(0)
  await j.getByRole('checkbox', { name: /Li e aceito o/ }).check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await servidorCriado(j)

  const servidor = pastaServidor(a.pasta, 'Ilha da Bia')
  expect(existsSync(join(servidor, 'hubsquare-modpack.json'))).toBe(true)
  expect(existsSync(join(servidor, 'mods', 'mod-de-teste-1.0.0.jar'))).toBe(true)
  expect(hash(join(servidor, 'world', 'level.dat'))).toBe(antes)
  expect(existsSync(join(servidor, 'world', 'session.lock'))).toBe(false)
  const props = readFileSync(join(servidor, 'server.properties'), 'utf8')
  expect(props).toMatch(/^level-name=world$/m)
  // Sem a linha, o servidor liga com online-mode=true (o padrão do jogo); false nunca.
  expect(props).not.toMatch(/^online-mode=false$/m)
  expect(hash(original)).toBe(antes)
})

test('mundos: no modo amigo, sem Transformar em servidor e com a troca de modo', async ({
  abrir
}) => {
  let pastaInst = ''
  const a = await abrir('app', (p) => {
    pastaInst = join(p, 'documents', 'HubSquare', 'jogo', 'Amigo')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Amigo')])
    prepararMundos(pastaInst)
  })
  const j = a.janela
  await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
  const primeira = j.getByTestId('mundo-jogo').first()
  await expect(primeira.getByTestId('mundo-modo-amigo')).toContainText(
    'No modo amigo, servidor não roda neste PC.'
  )
  await expect(
    primeira.getByRole('button', { name: 'Também quero hospedar servidores' })
  ).toBeVisible()
  await expect(j.getByRole('button', { name: 'Transformar em servidor' })).toHaveCount(0)
})

test('mundos: instalação sem mundos explica onde eles aparecem', async ({ abrir }) => {
  const a = await abrir('app', (p) => prepararPlay(p, [instalacaoSalva(p, ID, 'Vazia')]))
  const j = a.janela
  await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
  await expect(j.getByText('Nenhum mundo ainda')).toBeVisible()
  await expect(j.getByText(/Crie um mundo no jogo, em Um jogador/)).toBeVisible()
})

// Uma pasta de mundo com nome de opção do tar ("--version") vira backup como qualquer outra: o
// nome nunca é lido como opção.
test('mundos: backup de pasta com nome de opção do tar', async ({ abrir }) => {
  let pastaInst = ''
  const a = await abrir('app', (p) => {
    pastaInst = join(p, 'documents', 'HubSquare', 'jogo', 'Opcao')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Opcao')])
    const mundo = join(pastaInst, 'saves', '--version')
    mkdirSync(mundo, { recursive: true })
    writeFileSync(
      join(mundo, 'level.dat'),
      levelDat({ nome: 'Opção', versao: MC, modo: 0, jogado: Date.UTC(2026, 11, 1) })
    )
  })
  const j = a.janela
  await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
  await j.getByTestId('mundo-jogo').getByRole('button', { name: 'Fazer backup' }).click()
  await expect(j.getByText(/salvo na pasta backups-mundos/)).toBeVisible({ timeout: 30_000 })
  const [zip] = readdirSync(join(pastaInst, 'backups-mundos'))
  expect(zip).toMatch(/^--version .*\.zip$/)
  const lista = execFileSync(
    join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'),
    ['-tf', join(pastaInst, 'backups-mundos', zip)],
    {
      encoding: 'utf8'
    }
  )
  expect(lista).toContain('--version/level.dat')
})
