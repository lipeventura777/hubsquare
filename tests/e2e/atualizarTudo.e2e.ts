import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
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
    dependencies: []
  }
}

function simularModrinth(s: Simulado): void {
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
