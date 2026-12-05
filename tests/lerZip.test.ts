import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { lerDoZip } from '../src/main/lerZip.ts'
import { lerMetaJar } from '../src/main/modsProblemas.ts'
import { metadadosDeTeste, zipDeTeste, type LoaderDeTeste } from './zipDeTeste.ts'

const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
const MEMBROS = {
  fabric: 'fabric.mod.json',
  neoToml: 'META-INF/neoforge.mods.toml',
  toml: 'META-INF/mods.toml',
  plugin: 'plugin.yml',
  paperPlugin: 'paper-plugin.yml'
}

// O jeito antigo: lista o .jar e extrai cada membro com o tar.exe.
function peloTar(jar: string): Record<string, string> {
  const entradas = new Set(execFileSync(TAR, ['-tf', jar], { encoding: 'utf8' }).split(/\r?\n/))
  const r: Record<string, string> = {}
  for (const [k, m] of Object.entries(MEMBROS))
    if (entradas.has(m)) r[k] = execFileSync(TAR, ['-xOf', jar, m], { encoding: 'utf8' })
  return r
}

async function peloZip(jar: string): Promise<Record<string, string>> {
  const lidos = await lerDoZip(jar, Object.values(MEMBROS))
  const r: Record<string, string> = {}
  for (const [k, m] of Object.entries(MEMBROS)) if (lidos.has(m)) r[k] = lidos.get(m)!
  return r
}

test('lerDoZip: os metadados de Forge antigo, Forge, NeoForge e Fabric saem iguais aos do tar.exe', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'lerzip-'))
  try {
    for (const loader of ['forgeAntigo', 'forge', 'neoforge', 'fabric'] as LoaderDeTeste[]) {
      const jar = join(pasta, `${loader}.jar`)
      writeFileSync(
        jar,
        zipDeTeste([
          { nome: 'META-INF/MANIFEST.MF', dados: 'Manifest-Version: 1.0\n' },
          metadadosDeTeste(loader, `teste_${loader}`),
          { nome: 'com/exemplo/A.class', dados: randomBytes(5000) },
          { nome: 'assets/x.bin', dados: randomBytes(3000), guardar: true }
        ])
      )
      const antes = peloTar(jar)
      const agora = await peloZip(jar)
      assert.deepEqual(agora, antes, loader)
      assert.deepEqual(lerMetaJar(agora), lerMetaJar(antes), loader)
    }
    // Os de Forge novo, NeoForge e Fabric têm id; o Forge antigo (mcmod.info) fica sem dados.
    const fabric = lerMetaJar(await peloZip(join(pasta, 'fabric.jar')))
    assert.deepEqual(fabric.ids, ['teste_fabric'])
    assert.deepEqual(lerMetaJar(await peloZip(join(pasta, 'neoforge.jar'))).loaders, ['neoforge'])
    assert.deepEqual(lerMetaJar(await peloZip(join(pasta, 'forge.jar'))).loaders, ['forge'])
    assert.deepEqual(await peloZip(join(pasta, 'forgeAntigo.jar')), {})
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})

test('lerDoZip: arquivo que não é zip dá erro (quem chama usa o tar.exe)', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'lerzip-'))
  try {
    const falso = join(pasta, 'falso.jar')
    writeFileSync(falso, 'jar falso')
    await assert.rejects(lerDoZip(falso, ['fabric.mod.json']))
    // Metadado grande demais não é descomprimido.
    const grande = join(pasta, 'grande.jar')
    writeFileSync(grande, zipDeTeste([{ nome: 'fabric.mod.json', dados: Buffer.alloc(5 << 20) }]))
    await assert.rejects(lerDoZip(grande, ['fabric.mod.json']), /grande demais/)
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})

test('lerDoZip: lê um .zip feito por outra ferramenta (o tar.exe do Windows)', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'lerzip-'))
  try {
    const dentro = join(pasta, 'dentro')
    mkdirSync(join(dentro, 'META-INF'), { recursive: true })
    const { dados } = metadadosDeTeste('forge', 'feito_pelo_tar')
    writeFileSync(join(dentro, 'META-INF', 'mods.toml'), dados)
    writeFileSync(join(dentro, 'grande.bin'), randomBytes(200_000))
    const jar = join(pasta, 'feito.jar')
    execFileSync(TAR, [
      '-a',
      '--format',
      'zip',
      '-c',
      '-f',
      jar,
      '-C',
      dentro,
      'META-INF',
      'grande.bin'
    ])
    const agora = await peloZip(jar)
    assert.equal(agora.toml, dados)
    assert.deepEqual(agora, peloTar(jar))
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})
