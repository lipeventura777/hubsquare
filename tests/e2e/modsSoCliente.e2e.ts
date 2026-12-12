import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  ligarServidorFalso,
  pagina,
  test,
  type AppDeTeste,
  importarPor
} from './apoio'
import { FABRIC_LOADER, MC } from './simulado'

// Passo 41 (M4): mods que só servem para o jogador dentro de overrides/mods de um modpack.
//  a) o que o próprio arquivo marca como só cliente e o que está na lista conhecida não vai para o
//     servidor (e fica no Registro de eventos);
//  b) um mod que o app não reconhece e que trava o servidor ao ligar é posto em mods-desativados
//     (até o primeiro "Done"); o Painel mostra o aviso, "Devolver" traz o arquivo de volta e, depois
//     que o servidor já ligou uma vez, nada mais é posto de lado.

const TAR = (process.env.SystemRoot ?? 'C:/Windows') + '/System32/tar.exe'
const RAIZ = join(__dirname, '..', '..', '.teste', 'e2e-arquivos')

// Um .zip/.jar/.mrpack feito com o tar.exe do Windows a partir de { caminho: conteúdo }.
function zipDe(nome: string, arquivos: Record<string, string | Buffer>): string {
  const pasta = join(RAIZ, `${nome}-conteudo`)
  rmSync(pasta, { recursive: true, force: true })
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    mkdirSync(join(pasta, caminho, '..'), { recursive: true })
    writeFileSync(join(pasta, caminho), conteudo)
  }
  const destino = join(RAIZ, nome)
  rmSync(destino, { force: true })
  const topo = [...new Set(Object.keys(arquivos).map((c) => c.split('/')[0]))]
  execFileSync(TAR, ['-a', '-cf', destino, '--format', 'zip', '-C', pasta, ...topo])
  return destino
}
const jar = (nome: string, arquivos: Record<string, string>): Buffer =>
  readFileSync(zipDe(`${nome}.jar`, arquivos))

function criarPack(): string {
  const mcmod = (modid: string): string =>
    JSON.stringify([{ modid, name: modid, version: '1.0', mcversion: '1.7.10' }])
  const indice = {
    formatVersion: 1,
    game: 'minecraft',
    versionId: '1.0.0',
    name: 'Pack Com Cliente',
    files: [],
    dependencies: { minecraft: MC, 'fabric-loader': FABRIC_LOADER }
  }
  return zipDe('Pack Com Cliente.mrpack', {
    'modrinth.index.json': JSON.stringify(indice),
    // Normal: vai para o servidor.
    'overrides/mods/Normal.jar': jar('Normal', { 'mcmod.info': mcmod('normal') }),
    // Na lista conhecida (Resource Loader, id "ResourceLoader"): não vai.
    'overrides/mods/Resource Loader.jar': jar('Resource Loader', {
      'mcmod.info': mcmod('ResourceLoader')
    }),
    // O arquivo diz que é só cliente: não vai.
    'overrides/mods/Marcado Cliente.jar': jar('Marcado Cliente', {
      'fabric.mod.json': JSON.stringify({ schemaVersion: 1, id: 'marcado', environment: 'client' })
    }),
    // Ninguém avisa que é de cliente, mas ele trava o servidor: vai e depois é posto de lado.
    'overrides/mods/Cliente Falso.jar': jar('Cliente Falso', {
      'exemplo/clientemod/Main.class': 'bytes de mentira',
      'mcmod.info': mcmod('clientefalso')
    }),
    'overrides/config/pack.txt': 'configuração do pack'
  })
}

const TRAVAMENTO = {
  arquivo: 'Cliente Falso.jar',
  linhas: [
    '[00:00:01] [Server thread/ERROR]: Exception caught during firing event FMLPreInitializationEvent',
    'java.lang.NoClassDefFoundError: net/minecraft/client/Minecraft',
    '\tat exemplo.clientemod.Main.preInit(Main.java:10)',
    '\tat cpw.mods.fml.common.FMLModContainer.handleModStateEvent(FMLModContainer.java:549)'
  ]
}

async function criarServidorDoPack(a: AppDeTeste, pack: string): Promise<string> {
  const j = a.janela
  await criarServidorPelaTela(j, 'Primeiro')
  await j.locator('[data-nav="Servidores"]').click()
  await importarPor(j, 'A partir de um modpack')
  await a.escolherArquivo(pack)
  await j.getByRole('button', { name: 'Abrir arquivo .mrpack' }).click()
  await expect(j.getByText('Pack Com Cliente').first()).toBeVisible({ timeout: 60_000 })
  const eula = j.getByRole('checkbox', { name: /Li e aceito o/ })
  for (let i = 0; i < 5 && !(await eula.count()); i++)
    await j.getByRole('button', { name: 'Próximo' }).click()
  await eula.check({ force: true })
  await j.getByRole('button', { name: 'Criar servidor' }).click()
  await expect(j.getByText('Tudo pronto!')).toBeVisible({ timeout: 90_000 })
  // Passo 54: o app recarrega já na página do servidor novo.
  const recarregou = j.waitForEvent('load')
  await j.getByRole('button', { name: 'Ir para o painel' }).click()
  await recarregou
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page')
  const servidores = join(a.pasta, 'documents', 'HubSquare', 'servidores')
  return join(
    servidores,
    readdirSync(servidores).find((n) => existsSync(join(servidores, n, 'hubsquare-modpack.json')))!
  )
}

test('modpack: mod só de cliente não vai para o servidor; o que trava é posto de lado e dá para devolver', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  const servidor = await criarServidorDoPack(a, criarPack())

  // a) Só o mod normal e o que o app não reconhece foram para o servidor; a config também.
  expect(readdirSync(join(servidor, 'mods')).sort()).toEqual(['Cliente Falso.jar', 'Normal.jar'])
  expect(readFileSync(join(servidor, 'config', 'pack.txt'), 'utf8')).toBe('configuração do pack')
  const acoes = readFileSync(join(servidor, 'hubsquare-acoes.log'), 'utf8')
  expect(acoes).toContain('Resource Loader.jar só serve para o jogador')
  expect(acoes).toContain('Marcado Cliente.jar só serve para o jogador')
  expect(acoes).not.toContain('Normal.jar')
  expect(JSON.parse(readFileSync(join(servidor, 'hubsquare.json'), 'utf8')).ligouUmaVez).toBe(false)

  // b) Liga: o servidor trava, o app tira o "Cliente Falso" e liga de novo até o "Done".
  await ligarServidorFalso(a, [], [TRAVAMENTO])
  await pagina(j, 'Painel')
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 90_000
  })
  expect(readdirSync(join(servidor, 'mods'))).toEqual(['Normal.jar'])
  expect(existsSync(join(servidor, 'mods-desativados', 'Cliente Falso.jar'))).toBe(true)
  const registro = JSON.parse(
    readFileSync(join(servidor, 'mods-desativados', 'hubsquare-quarentena.json'), 'utf8')
  )
  expect(registro.itens).toHaveLength(1)
  expect(registro.itens[0]).toMatchObject({
    arquivo: 'Cliente Falso.jar',
    de: 'mods/Cliente Falso.jar',
    motivo: 'classeDeCliente',
    linha: 'java.lang.NoClassDefFoundError: net/minecraft/client/Minecraft'
  })
  await expect
    .poll(() => JSON.parse(readFileSync(join(servidor, 'hubsquare.json'), 'utf8')).ligouUmaVez)
    .toBe(true)

  // O aviso do Painel diz qual mod e por quê; com o servidor ligado, "Devolver" fica desligado.
  const cartao = j.locator('section').filter({ hasText: 'Mods postos de lado' })
  await expect(cartao).toContainText('Cliente Falso.jar')
  await expect(cartao).toContainText('ele usa classes que só existem no jogo')
  await expect(cartao.getByRole('button', { name: 'Devolver Cliente Falso.jar' })).toBeDisabled()

  // Tudo no Registro de eventos › Ações do app.
  await pagina(j, 'Registro de eventos', 'Ações do app')
  await expect(j.getByText(/O mod Cliente Falso\.jar travou o servidor ao ligar/)).toBeVisible()

  // Devolver (servidor desligado): o arquivo volta para mods e o aviso some.
  await pagina(j, 'Painel')
  await j.getByRole('button', { name: 'Desligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Ligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  await j.getByRole('button', { name: 'Devolver Cliente Falso.jar' }).click()
  await expect.poll(() => existsSync(join(servidor, 'mods', 'Cliente Falso.jar'))).toBe(true)
  expect(existsSync(join(servidor, 'mods-desativados', 'Cliente Falso.jar'))).toBe(false)
  await expect(j.locator('section').filter({ hasText: 'Mods postos de lado' })).toHaveCount(0)

  // Depois do primeiro "Done", o app não põe mais nada de lado: o servidor trava e o mod fica.
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByText(/fechou sozinho enquanto ligava/i).first()).toBeVisible({
    timeout: 60_000
  })
  expect(existsSync(join(servidor, 'mods', 'Cliente Falso.jar'))).toBe(true)
  expect(existsSync(join(servidor, 'mods-desativados', 'Cliente Falso.jar'))).toBe(false)
})
