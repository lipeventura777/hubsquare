import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, instalacaoSalva, pagina, perfisDoLauncher, prepararPlay, test } from './apoio'
import { FABRIC_LOADER, MC } from './simulado'

// Passo 40: JOGAR numa instalação Fabric e numa NeoForge, com o launcher simulado. O Fabric usa o
// perfil oficial da meta do Fabric (as bibliotecas dele vão para o .minecraft como vieram). O
// NeoForge roda o instalador oficial com --installClient (aqui um java.exe de mentira que escreve
// o resultado); o perfil "NeoForge" que o instalador cria no launcher é desfeito e fica só o do app.

const sha1 = (b: Buffer): string => createHash('sha1').update(b).digest('hex')
const IDF = 'a1'.repeat(16)
const IDN = 'b2'.repeat(16)

test('JOGAR numa instalação Fabric grava a versão com as bibliotecas do perfil oficial', async ({
  abrir,
  simulado
}) => {
  const id = `fabric-loader-${FABRIC_LOADER}-${MC}`
  const perfilFabric = {
    id,
    inheritsFrom: MC,
    type: 'release',
    mainClass: 'net.fabricmc.loader.impl.launch.knot.KnotClient',
    arguments: { game: [], jvm: ['-DFabricMcEmu= net.minecraft.client.main.Main '] },
    libraries: [
      { name: `net.fabricmc:fabric-loader:${FABRIC_LOADER}`, url: 'https://maven.fabricmc.net/' },
      { name: `net.fabricmc:intermediary:${MC}`, url: 'https://maven.fabricmc.net/' },
      { name: 'org.ow2.asm:asm:9.7', url: 'https://maven.fabricmc.net/' }
    ]
  }
  simulado!.responder(
    `meta.fabricmc.net/v2/versions/loader/${MC}/${FABRIC_LOADER}/profile/json`,
    () => ({
      json: perfilFabric
    })
  )
  const a = await abrir('app', (p) =>
    prepararPlay(p, [instalacaoSalva(p, IDF, 'Meu Fabric', { loader: 'fabric' })])
  )
  const j = a.janela
  await pagina(j, 'Jogar')
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })

  const minecraft = join(a.pasta, 'appData', '.minecraft')
  const versao = JSON.parse(readFileSync(join(minecraft, 'versions', id, `${id}.json`), 'utf8'))
  expect(versao.inheritsFrom).toBe(MC)
  expect(versao.libraries.map((l: { name: string }) => l.name)).toEqual(
    perfilFabric.libraries.map((l) => l.name)
  )
  // O .jar vazio que o launcher espera achar ao lado do .json.
  expect(readFileSync(join(minecraft, 'versions', id, `${id}.jar`)).length).toBe(0)
  const perfil = perfisDoLauncher(a).profiles[`hubsquare-${IDF}`]
  expect(perfil).toMatchObject({ name: 'Meu Fabric', lastVersionId: id })
  expect(perfisDoLauncher(a).profiles.antigo1).toBeTruthy()
})

test('JOGAR numa instalação NeoForge roda o instalador oficial com --installClient e desfaz o perfil dele', async ({
  abrir,
  simulado
}) => {
  const numero = '21.1.172'
  const id = `neoforge-${numero}`
  const instalador = Buffer.from('instalador do neoforge (falso)')
  const base = `maven.neoforged.net/releases/net/neoforged/neoforge/${numero}`
  const rotas: Record<string, Buffer | string | object> = {
    'maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge': {
      versions: ['21.1.100', numero]
    },
    [`${base}/neoforge-${numero}-installer.jar`]: instalador,
    [`${base}/neoforge-${numero}-installer.jar.sha1`]: sha1(instalador)
  }
  simulado!.responder('maven.neoforged.net/', (_q, caminho) => {
    const r = rotas[caminho]
    if (r === undefined) {
      simulado!.desconhecidos.push(caminho)
      return { status: 404, json: {} }
    }
    return Buffer.isBuffer(r) || typeof r === 'string' ? { bytes: Buffer.from(r) } : { json: r }
  })

  const versaoPronta = {
    id,
    inheritsFrom: MC,
    mainClass: 'cpw.mods.bootstraplauncher.BootstrapLauncher',
    libraries: [
      { name: `net.neoforged:neoforge:${numero}:universal` },
      { name: 'cpw.mods:bootstraplauncher:2.0.2' }
    ]
  }
  const a = await abrir('app', (p) =>
    prepararPlay(p, [
      instalacaoSalva(p, IDN, 'Meu NeoForge', { loader: 'neoforge', versaoLoader: numero })
    ])
  )
  await a.instaladorFalso({ id, versao: versaoPronta, perfil: 'NeoForge' })
  const j = a.janela
  await pagina(j, 'Jogar')
  await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
  await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })

  // O instalador oficial foi chamado uma vez, para a pasta .minecraft (do teste), depois de baixar
  // e conferir o SHA-1 do arquivo.
  const minecraft = join(a.pasta, 'appData', '.minecraft')
  const chamadas = await a.instaladorChamado()
  expect(chamadas).toHaveLength(1)
  expect(chamadas[0].slice(-2)).toEqual(['--installClient', minecraft])
  expect(chamadas[0][0]).toBe('-jar')
  expect(simulado!.pedidos.some((p) => p.endsWith(`neoforge-${numero}-installer.jar.sha1`))).toBe(
    true
  )

  // A versão que o instalador criou é a que o perfil do app usa; o perfil do instalador some.
  const versao = JSON.parse(readFileSync(join(minecraft, 'versions', id, `${id}.json`), 'utf8'))
  expect(versao.libraries.map((l: { name: string }) => l.name)).toEqual(
    versaoPronta.libraries.map((l) => l.name)
  )
  const perfis = perfisDoLauncher(a).profiles
  expect(perfis.NeoForge).toBeUndefined()
  expect(perfis[`hubsquare-${IDN}`]).toMatchObject({ name: 'Meu NeoForge', lastVersionId: id })
  expect(perfis.antigo1).toBeTruthy()
  // A pasta temporária do instalador é apagada no fim.
  expect(
    readdirSync(join(a.pasta, 'temp')).filter((n) => n.startsWith('hubsquare-instalador-'))
  ).toEqual([])
})
