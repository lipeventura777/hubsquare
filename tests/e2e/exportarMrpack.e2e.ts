import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, instalacaoSalva, pagina, prepararPlay, test } from './apoio'
import { arquivosFalsos, FABRIC_LOADER, MC } from './simulado'

// Passo 40: Exportar para Modrinth App / Prism Launcher. O .mrpack é um zip: o que é do Modrinth
// vai só como link + hash, o que o jogador pôs à mão e as configs vão em overrides, e o arquivo
// baixado à mão do CurseForge (Fase D) nunca entra. Mundos e prints ficam de fora.

const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
const ID = '9'.repeat(32)
const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')

test('exportar .mrpack: links só para o que é do Modrinth, sem arquivo manual do CurseForge', async ({
  abrir,
  simulado
}) => {
  const doModrinth = arquivosFalsos().modJar
  const soMeu = Buffer.concat([doModrinth, Buffer.from('so-meu')])
  const manual = Buffer.concat([doModrinth, Buffer.from('manual-curseforge')])
  const url = 'https://cdn.modrinth.com/data/AAAAAAAA/versions/BBBBBBBB/mod-de-teste-1.0.0.jar'
  simulado!.responder('api.modrinth.com/v2/version_files', () => ({
    json: {
      [sha('sha1', doModrinth)]: {
        id: 'BBBBBBBB',
        project_id: 'AAAAAAAA',
        version_number: '1.0.0',
        name: '1.0.0',
        version_type: 'release',
        game_versions: [MC],
        loaders: ['fabric'],
        files: [
          {
            hashes: { sha1: sha('sha1', doModrinth), sha512: sha('sha512', doModrinth) },
            url,
            filename: 'mod-do-modrinth.jar',
            primary: true,
            size: doModrinth.length
          }
        ],
        dependencies: []
      }
    }
  }))
  const a = await abrir('app', (p) => {
    const pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Para Exportar')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Para Exportar', { loader: 'fabric' })])
    mkdirSync(join(pasta, 'mods'), { recursive: true })
    writeFileSync(join(pasta, 'mods', 'mod-do-modrinth.jar'), doModrinth)
    writeFileSync(join(pasta, 'mods', 'so-meu.jar'), soMeu)
    writeFileSync(join(pasta, 'mods', 'manual-cf.jar'), manual)
    writeFileSync(join(pasta, 'mods', 'desligado.jar.disabled'), 'fora')
    writeFileSync(
      join(pasta, 'hubsquare-mods.json'),
      JSON.stringify({
        itens: [
          {
            projetoId: '111',
            versaoId: '222',
            arquivo: 'manual-cf.jar',
            fonte: 'curseforge',
            manual: true
          }
        ],
        pendentes: []
      })
    )
    mkdirSync(join(pasta, 'config'), { recursive: true })
    writeFileSync(join(pasta, 'config', 'teste.txt'), 'configuração')
    writeFileSync(join(pasta, 'options.txt'), 'fov:70\n')
    mkdirSync(join(pasta, 'saves', 'Mundo'), { recursive: true })
    writeFileSync(join(pasta, 'saves', 'Mundo', 'level.dat'), 'mundo')
  })
  const j = a.janela

  // A pasta tem de estar montada: o JOGAR monta e só então o Exportar aparece.
  await pagina(j, 'Instalações')
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
  await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()

  const destino = join(a.pasta, 'saida', 'Para Exportar.mrpack')
  mkdirSync(join(a.pasta, 'saida'), { recursive: true })
  await a.salvarEm(destino)
  await j.getByRole('button', { name: 'Mais ações para Para Exportar' }).click()
  await j.getByRole('menuitem', { name: 'Exportar para Modrinth App / Prism Launcher' }).click()
  await expect(j.getByText(/Salvo em Downloads/)).toBeVisible({ timeout: 60_000 })

  // Abre o zip: a lista de arquivos e o índice.
  const lista = execFileSync(TAR, ['-tf', destino], { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.replaceAll('\\', '/'))
  const indice = JSON.parse(
    execFileSync(TAR, ['-xOf', destino, 'modrinth.index.json'], { encoding: 'utf8' })
  )
  expect(indice).toMatchObject({
    formatVersion: 1,
    game: 'minecraft',
    name: 'Para Exportar',
    dependencies: { minecraft: MC, 'fabric-loader': FABRIC_LOADER }
  })

  // O que é do Modrinth vai como link (com os dois hashes) e não como arquivo.
  expect(indice.files).toHaveLength(1)
  expect(indice.files[0]).toMatchObject({
    path: 'mods/mod-do-modrinth.jar',
    downloads: [url],
    hashes: { sha1: sha('sha1', doModrinth), sha512: sha('sha512', doModrinth) },
    fileSize: doModrinth.length
  })
  expect(lista).not.toContain('overrides/mods/mod-do-modrinth.jar')

  // O que é só do jogador e as configs vão em overrides.
  expect(lista).toContain('overrides/mods/so-meu.jar')
  expect(lista).toContain('overrides/config/teste.txt')
  expect(lista).toContain('overrides/options.txt')

  // O arquivo baixado à mão do CurseForge, o desligado e o mundo nunca entram.
  expect(lista.some((l) => l.includes('manual-cf'))).toBe(false)
  expect(JSON.stringify(indice)).not.toContain('manual-cf')
  expect(lista.some((l) => l.includes('desligado'))).toBe(false)
  expect(lista.some((l) => l.includes('saves'))).toBe(false)
  rmSync(destino, { force: true })
})
