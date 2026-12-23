import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, importarPor, test } from './apoio'
import { arquivosFalsos, MC } from './simulado'

// Atualizar o modpack do servidor guarda antes o mundo e o resto da pasta em backups/<servidor>/.
// Nomes que o tar leria como opção ("-Cworld", "@notas.txt") entram no zip como qualquer outro.

const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
const PROJETO = 'PACKPROJ'

test('atualizar o modpack: o backup leva tudo, também com nome de opção do tar', async ({
  abrir,
  simulado
}) => {
  const { mrpack, caminhoMrpack } = arquivosFalsos()
  const versao = (id: string, numero: string, data: string): Record<string, unknown> => ({
    id,
    project_id: PROJETO,
    name: `Pack de Teste ${numero}`,
    version_number: numero,
    game_versions: [MC],
    loaders: ['fabric'],
    date_published: data,
    version_type: 'release',
    dependencies: [],
    files: [
      {
        url: `https://cdn.modrinth.com/data/${PROJETO}/versions/${id}/pack.mrpack`,
        filename: `Pack de Teste ${numero}.mrpack`,
        primary: true,
        size: mrpack.length,
        hashes: {
          sha1: createHash('sha1').update(mrpack).digest('hex'),
          sha512: createHash('sha512').update(mrpack).digest('hex')
        }
      }
    ]
  })
  const antiga = versao('PACKVER1', '1.0.0', '2026-11-01T00:00:00Z')
  const nova = versao('PACKVER2', '1.1.0', '2026-12-01T00:00:00Z')
  simulado!.responder('api.modrinth.com/v2/version/PACKVER1', () => ({ json: antiga }))
  simulado!.responder(`api.modrinth.com/v2/project/${PROJETO}/version`, () => ({
    json: [nova, antiga]
  }))
  simulado!.responder(`cdn.modrinth.com/data/${PROJETO}/versions/PACKVER2/pack.mrpack`, () => ({
    bytes: mrpack
  }))

  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Primeiro')
  await j.locator('[data-nav="Servidores"]').click()
  await importarPor(j, 'A partir de um modpack')
  await a.escolherArquivo(caminhoMrpack)
  await j.getByRole('button', { name: 'Abrir arquivo .mrpack' }).click()
  await expect(j.getByText('Pack de Teste').first()).toBeVisible({ timeout: 60_000 })
  const eula = j.getByRole('checkbox', { name: /Li e aceito o/ })
  for (let i = 0; i < 5 && !(await eula.count()); i++)
    await j.getByRole('button', { name: 'Próximo' }).click()
  await eula.check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(j.getByText('Tudo pronto!')).toBeVisible({ timeout: 90_000 })

  const raiz = join(a.pasta, 'documents', 'HubSquare')
  const nome = readdirSync(join(raiz, 'servidores')).find((n) =>
    existsSync(join(raiz, 'servidores', n, 'hubsquare-modpack.json'))
  )!
  const servidor = join(raiz, 'servidores', nome)
  // O pack veio de um arquivo; com os ids do Modrinth, o app acha a versão nova.
  const arquivoInfo = join(servidor, 'hubsquare.json')
  const info = JSON.parse(readFileSync(arquivoInfo, 'utf8'))
  info.modpack = { ...info.modpack, projetoId: PROJETO, versaoId: 'PACKVER1' }
  writeFileSync(arquivoInfo, JSON.stringify(info, null, 2))
  mkdirSync(join(servidor, '-Cworld'))
  writeFileSync(join(servidor, '-Cworld', 'level.dat'), 'outro mundo')
  writeFileSync(join(servidor, '@notas.txt'), 'notas')

  // Os mesmos pedidos do botão de atualizar o modpack.
  const r = await j.evaluate(async () => {
    const plano = await window.api.planejarAtualizacaoModpack()
    return plano.ok ? window.api.atualizarModpack(plano.valor.token, {}) : plano
  })
  expect(r).toMatchObject({ ok: true })
  expect(JSON.parse(readFileSync(arquivoInfo, 'utf8')).modpack.versaoId).toBe('PACKVER2')

  const pastaZips = join(raiz, 'backups', nome, 'modpack')
  const zips = readdirSync(pastaZips)
  expect(zips).toHaveLength(1)
  const lista = execFileSync(TAR, ['-tf', join(pastaZips, zips[0])], { encoding: 'utf8' }).split(
    /\r?\n/
  )
  expect(lista).toEqual(
    expect.arrayContaining([
      './-Cworld/level.dat',
      './@notas.txt',
      'config/pack-de-teste.txt',
      'mods/mod-de-teste-1.0.0.jar'
    ])
  )
})
