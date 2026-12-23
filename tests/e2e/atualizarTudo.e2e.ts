import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  readdirSync,
  readFileSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { expect, instalacaoSalva, pagina, prepararPlay, test } from './apoio'
import { MC, type Simulado } from './simulado'

// Passo 67 (A): "Atualizar tudo" na aba Conteúdo de uma instalação Fabric. Três mods do Modrinth
// simulado têm versão nova; o download do terceiro vem estragado. Os outros dois atualizam mesmo
// assim, o resumo mostra a falha com o motivo, e o Desfazer põe de volta os arquivos de antes.
// Tudo conferido na pasta mods.

const ID = 'a'.repeat(32)
const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

interface Mod {
  id: string
  titulo: string
  velho: Buffer
  novo: Buffer
  estragado?: boolean // o download não bate com o hash
  precisa?: string // id do projeto que a versão nova exige
}

const MODS: Mod[] = ['a', 'b', 'c'].map((l) => ({
  id: `${l.toUpperCase()}`.repeat(8),
  titulo: `Mod ${l.toUpperCase()}`,
  velho: Buffer.from(`mod ${l} 1.0.0`),
  novo: Buffer.from(`mod ${l} 2.0.0`),
  estragado: l === 'c'
}))

const arquivo = (m: Mod, v: '1.0.0' | '2.0.0'): string => `${m.id.toLowerCase()}-${v}.jar`
const url = (m: Mod, v: string): string =>
  `https://cdn.modrinth.com/data/${m.id}/versions/${m.id}${v}/${arquivo(m, v as '1.0.0')}`

function versao(m: Mod, v: '1.0.0' | '2.0.0'): Record<string, unknown> {
  const jar = v === '1.0.0' ? m.velho : m.novo
  return {
    id: `${m.id}${v}`,
    project_id: m.id,
    version_number: v,
    name: v,
    version_type: 'release',
    status: 'listed',
    date_published: v === '1.0.0' ? '2026-10-01T00:00:00Z' : '2026-12-01T00:00:00Z',
    game_versions: [MC],
    loaders: ['fabric'],
    files: [
      {
        hashes: {
          sha1: sha('sha1', jar),
          // O terceiro mod anuncia um hash que o arquivo baixado não tem.
          sha512: m.estragado && v === '2.0.0' ? 'f'.repeat(128) : sha('sha512', jar)
        },
        url: url(m, v),
        filename: arquivo(m, v),
        primary: true,
        size: jar.length
      }
    ],
    dependencies:
      v === '2.0.0' && m.precisa ? [{ project_id: m.precisa, dependency_type: 'required' }] : []
  }
}

function simularModrinth(s: Simulado, mods: Mod[] = MODS): void {
  const MODS = mods
  const projetos = MODS.map((m) => ({
    id: m.id,
    slug: m.id.toLowerCase(),
    title: m.titulo,
    icon_url: null,
    client_side: 'required',
    server_side: 'optional'
  }))
  // Identificar (version_files) reconhece as duas versões; procurar (version_files/update) dá a 2.0.0.
  s.responder('api.modrinth.com/v2/version_files', (_q, caminho) => ({
    json: Object.fromEntries(
      MODS.flatMap((m) =>
        caminho.endsWith('/update')
          ? [
              [sha('sha1', m.velho), versao(m, '2.0.0')],
              [sha('sha1', m.novo), versao(m, '2.0.0')]
            ]
          : [
              [sha('sha1', m.velho), versao(m, '1.0.0')],
              [sha('sha1', m.novo), versao(m, '2.0.0')]
            ]
      )
    )
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({ json: projetos }))
  for (const m of MODS) s.responder(`cdn.modrinth.com/data/${m.id}/`, () => ({ bytes: m.novo }))
}

test('Atualizar tudo: atualiza um por vez, mostra a falha e o Desfazer volta os arquivos', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(4 * 60_000)
  simularModrinth(simulado!)
  let mods = ''
  const a = await abrir('app', (p) => {
    const pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Meu Fabric')
    mods = join(pasta, 'mods')
    mkdirSync(mods, { recursive: true })
    for (const m of MODS) writeFileSync(join(mods, arquivo(m, '1.0.0')), m.velho)
    prepararPlay(p, [instalacaoSalva(p, ID, 'Meu Fabric', { loader: 'fabric' })])
  })
  const j = a.janela
  const naPasta = (): string[] =>
    readdirSync(mods)
      .filter((n) => n.endsWith('.jar'))
      .sort()

  await pagina(j, 'Conteúdo')
  const botao = j.getByTestId('atualizar-tudo')
  await expect(botao).toBeVisible({ timeout: 30_000 })
  await botao.click()

  // O diálogo lista os três, marcados, com a versão de agora e a nova.
  const dialogo = j.getByTestId('dialogo-atualizar-tudo')
  for (const m of MODS) {
    const caixa = dialogo.getByRole('checkbox', { name: new RegExp(m.titulo) })
    await expect(caixa).toBeChecked()
  }
  await expect(dialogo).toContainText('1.0.0 → 2.0.0')
  await j.getByRole('button', { name: 'Atualizar 3' }).click()

  // Resumo: dois atualizados, o terceiro com o motivo. A falha não parou os outros.
  const resumo = j.getByTestId('resumo-lote')
  await expect(resumo).toContainText('2 de 3 atualizados.', { timeout: 120_000 })
  await expect(resumo).toContainText('Não atualizaram:')
  await expect(resumo).toContainText('Mod C')
  // A frase vem inteira para o tipo do item: "do mod", nunca "de o mod".
  await expect(resumo).toContainText('O arquivo do mod Mod C veio corrompido.')
  await expect(resumo).not.toContainText('de o mod')
  // Sobrou só 1 atualização (o Mod C): o botão some, mas o resumo e o Desfazer ficam na tela.
  await expect(botao).toHaveCount(0, { timeout: 15_000 })
  await j.waitForTimeout(1000)
  await expect(resumo).toBeVisible()
  expect(naPasta()).toEqual(['aaaaaaaa-2.0.0.jar', 'bbbbbbbb-2.0.0.jar', 'cccccccc-1.0.0.jar'])

  // Desfazer: os dois voltam para a 1.0.0, sem travar a versão.
  await j.getByTestId('desfazer-lote').click()
  await expect(j.getByTestId('lote-desfeito')).toContainText('voltou para as versões de antes')
  await expect
    .poll(naPasta)
    .toEqual(['aaaaaaaa-1.0.0.jar', 'bbbbbbbb-1.0.0.jar', 'cccccccc-1.0.0.jar'])
  await j.getByRole('button', { name: 'Fechar' }).click()
  await expect(dialogo).toHaveCount(0)
  // Depois do Desfazer, o botão volta: as três atualizações estão lá de novo.
  await expect(botao).toBeVisible({ timeout: 30_000 })
  expect(existsSync(join(mods, 'aaaaaaaa-2.0.0.jar'))).toBe(false)
})

// Passo 72 (A1): o Mod X vem estragado; o Y exige o X e o Z exige o Y. Nenhum dos dois pode
// atualizar sem a dependência, e cada um diz qual faltou. O W não depende de ninguém.
const CADEIA: Mod[] = [
  { l: 'w' },
  { l: 'x', estragado: true },
  { l: 'y', precisa: 'XXXXXXXX' },
  { l: 'z', precisa: 'YYYYYYYY' }
].map(({ l, ...extra }) => ({
  id: l.toUpperCase().repeat(8),
  titulo: `Mod ${l.toUpperCase()}`,
  velho: Buffer.from(`mod ${l} 1.0.0`),
  novo: Buffer.from(`mod ${l} 2.0.0`),
  ...extra
}))

test('Atualizar tudo: quem exige uma dependência que não atualizou fica de fora, em cadeia', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(4 * 60_000)
  simularModrinth(simulado!, CADEIA)
  let mods = ''
  const a = await abrir('app', (p) => {
    const pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Meu Fabric')
    mods = join(pasta, 'mods')
    mkdirSync(mods, { recursive: true })
    for (const m of CADEIA) writeFileSync(join(mods, arquivo(m, '1.0.0')), m.velho)
    prepararPlay(p, [instalacaoSalva(p, ID, 'Meu Fabric', { loader: 'fabric' })])
  })
  const j = a.janela
  const naPasta = (): string[] =>
    readdirSync(mods)
      .filter((n) => n.endsWith('.jar'))
      .sort()

  await pagina(j, 'Conteúdo')
  await j.getByTestId('atualizar-tudo').click({ timeout: 30_000 })
  const dialogo = j.getByTestId('dialogo-atualizar-tudo')

  // Desmarcar o X avisa que o Y e o Z ficam de fora, dizendo de quem cada um precisa.
  await dialogo.locator('label').filter({ hasText: 'Mod X' }).click()
  const aviso = dialogo.getByTestId('sem-dependencia')
  await expect(aviso).toContainText('Mod Y')
  await expect(aviso).toContainText('Mod X')
  await expect(aviso).toContainText('Mod Z')
  await dialogo.locator('label').filter({ hasText: 'Mod X' }).click()
  await expect(aviso).toHaveCount(0)

  await j.getByRole('button', { name: 'Atualizar 4' }).click()
  const resumo = j.getByTestId('resumo-lote')
  await expect(resumo).toContainText('1 de 4 atualizados.', { timeout: 120_000 })
  await expect(resumo).toContainText('Mod Y: Depende de Mod X, que não atualizou.')
  await expect(resumo).toContainText('Mod Z: Depende de Mod Y, que não atualizou.')
  expect(naPasta()).toEqual([
    'wwwwwwww-2.0.0.jar',
    'xxxxxxxx-1.0.0.jar',
    'yyyyyyyy-1.0.0.jar',
    'zzzzzzzz-1.0.0.jar'
  ])
})

// Passo 72 (A2): o .jar antigo do Mod V está travado (como com o jogo aberto). A troca dele fica
// na fila: o resumo mostra o V num grupo à parte, com quando ele entra, e o Desfazer cancela a
// troca, deixando a versão de hoje e nenhum arquivo esperando.
const TRAVA: Mod[] = ['u', 'v'].map((l) => ({
  id: l.toUpperCase().repeat(8),
  titulo: `Mod ${l.toUpperCase()}`,
  velho: Buffer.from(`mod ${l} 1.0.0`),
  novo: Buffer.from(`mod ${l} 2.0.0`)
}))

// Segura o arquivo aberto como o Java faz: dá para ler, não dá para apagar nem trocar.
async function travar(caminho: string): Promise<() => void> {
  const ps = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `$f = [IO.File]::Open('${caminho}', 'Open', 'Read', 'Read'); Start-Sleep -Seconds 600`
    ],
    { windowsHide: true }
  )
  const travado = (): boolean => {
    try {
      closeSync(openSync(caminho, 'r+'))
      return false
    } catch {
      return true
    }
  }
  await expect.poll(travado, { timeout: 20_000 }).toBe(true)
  return () => ps.kill()
}

test('Atualizar tudo: a troca que ficou na fila aparece à parte e o Desfazer cancela a troca', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(4 * 60_000)
  simularModrinth(simulado!, TRAVA)
  let pasta = ''
  let mods = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Meu Fabric')
    mods = join(pasta, 'mods')
    mkdirSync(mods, { recursive: true })
    for (const m of TRAVA) writeFileSync(join(mods, arquivo(m, '1.0.0')), m.velho)
    prepararPlay(p, [instalacaoSalva(p, ID, 'Meu Fabric', { loader: 'fabric' })])
  })
  const j = a.janela
  const naPasta = (): string[] =>
    readdirSync(mods)
      .filter((n) => n.endsWith('.jar'))
      .sort()
  const espera = join(pasta, '.hubsquare-mods-pendentes')
  const naFila = (): unknown[] =>
    JSON.parse(readFileSync(join(pasta, 'hubsquare-mods.json'), 'utf8')).pendentes

  const soltar = await travar(join(mods, arquivo(TRAVA[1], '1.0.0')))
  try {
    await pagina(j, 'Conteúdo')
    await j.getByTestId('atualizar-tudo').click({ timeout: 30_000 })
    await j.getByRole('button', { name: 'Atualizar 2' }).click()
    const resumo = j.getByTestId('resumo-lote')
    await expect(resumo).toContainText('1 de 2 atualizados.', { timeout: 120_000 })
    const fila = j.getByTestId('lote-pendentes')
    await expect(fila).toContainText('Mod V')
    await expect(fila).toContainText('Entram quando o jogo desta instalação fechar.')
    // Nada pela metade: a versão de hoje do V segue na pasta, sem a nova junto.
    expect(naPasta()).toEqual(['uuuuuuuu-2.0.0.jar', 'vvvvvvvv-1.0.0.jar'])

    await j.getByTestId('desfazer-lote').click()
    await expect(j.getByTestId('lote-desfeito')).toBeVisible({ timeout: 60_000 })
    await expect.poll(naPasta).toEqual(['uuuuuuuu-1.0.0.jar', 'vvvvvvvv-1.0.0.jar'])
    expect(naFila()).toEqual([])
    expect(existsSync(espera) ? readdirSync(espera) : []).toEqual([])
  } finally {
    soltar()
  }
})
