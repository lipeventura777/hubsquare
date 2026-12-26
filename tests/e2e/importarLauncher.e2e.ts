import { spawn } from 'node:child_process'
import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import {
  expect,
  indiceDeInstalacoes,
  irParaRota,
  pagina,
  prepararPlay,
  test,
  type AppDeTeste
} from './apoio'
import {
  curseForgeFalso,
  FABRIC,
  gravar,
  modrinthFalso,
  packMmc,
  prismFalso,
  retrato
} from './launchersFalsos'
import { MC } from './simulado'

// Passo 78: Nova instalação › De outro launcher. Sempre cópia: o retrato da pasta do outro launcher
// (conteúdo, data e atributos) é o mesmo antes e depois.

const pastaDoJogo = (a: AppDeTeste): string => join(a.pasta, 'documents', 'HubSquare', 'jogo')
const pastasDoJogo = (a: AppDeTeste): string[] =>
  existsSync(pastaDoJogo(a)) ? readdirSync(pastaDoJogo(a)).sort() : []

async function abrirImportar(j: Page): Promise<Locator> {
  await pagina(j, 'Instalações')
  await j.getByRole('button', { name: '+ Nova instalação' }).first().click()
  await j.getByRole('dialog').getByRole('radio', { name: 'De outro launcher' }).click()
  const d = j.getByRole('dialog')
  await expect(d.getByRole('button', { name: 'Escolher pasta…' })).toBeEnabled({ timeout: 30_000 })
  return d
}
const marcar = (d: Locator, nome: string): Promise<void> =>
  d.getByText(nome, { exact: true }).click()
const importar = (d: Locator): Promise<void> =>
  d.getByRole('button', { name: 'Importar', exact: true }).click()

test('importar: Prism, CurseForge e Modrinth por cópia, com motivo no que não dá', async ({
  abrir
}) => {
  let prism = { raiz: '', instancias: '' }
  let cf = ''
  let mr = ''
  const a = await abrir('app', (p) => {
    prepararPlay(p)
    prism = prismFalso(p)
    cf = curseForgeFalso(p)
    mr = modrinthFalso(p, 'novo')
  })
  const raizes = [prism.raiz, prism.instancias, cf, mr]
  const antes = raizes.map(retrato)
  const j = a.janela
  const d = await abrirImportar(j)

  // O que não dá aparece desligado, com o motivo.
  for (const [nome, motivo] of [
    ['De Quilt', 'Usa Quilt, que o HubSquare não tem.'],
    ['Forge velho', 'Forge antes do 1.7.10 não funciona no HubSquare.'],
    ['Snapshot estranho', 'O HubSquare não conhece esta versão do Minecraft.'],
    ['grande demais', 'O arquivo de configuração está faltando ou estragado.'],
    ['Arquivo quebrado', 'O arquivo de configuração está faltando ou estragado.']
  ]) {
    const caixa = d.getByRole('checkbox', { name: new RegExp(nome) })
    await expect(caixa).toBeDisabled()
    await expect(caixa).toHaveAccessibleName(new RegExp(motivo.replace(/\./g, '\\.')))
  }
  // A instância que é um link para outra: aparece, mas só a verdadeira dá para marcar.
  await expect(d.getByRole('checkbox', { name: /Pasta antiga.*é um link/ })).toBeDisabled()
  // O perfil que aponta para fora de profiles não entra na lista.
  await expect(d.getByText('Fuga')).toHaveCount(0)
  await expect(d.getByRole('checkbox', { name: /Pela ponte.*é um link/ })).toBeDisabled()
  await expect(
    d.getByRole('checkbox', { name: /Aventura no Prism Fabric 1\.21\.1 · 1 mod/ })
  ).toBeEnabled()

  await expect(d.getByRole('button', { name: 'Importar', exact: true })).toBeDisabled()
  await marcar(d, 'Aventura no Prism')
  await marcar(d, 'Pack do CurseForge')
  // Pelo teclado também.
  const perfil = d.getByRole('checkbox', { name: /Perfil do Modrinth/ })
  await perfil.focus()
  await j.keyboard.press('Space')
  await expect(perfil).toBeChecked()
  await expect(d.getByTestId('importar-total')).toContainText('3 marcadas')
  await importar(d)

  const resumo = j.getByTestId('importar-resumo')
  await expect(resumo).toContainText('3 instalações importadas', { timeout: 60_000 })
  await expect(resumo).toContainText('1 link não foi copiado')
  await expect(resumo).toContainText(
    'Contas, comandos e ajustes do Java do outro launcher não vêm.'
  )
  await resumo.getByText(/1 link não foi copiado/).click()
  await expect(resumo.getByText('resourcepacks', { exact: true })).toBeVisible()
  await j.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()

  const por = (nome: string): Record<string, unknown> =>
    indiceDeInstalacoes(a).instalacoes.find((i) => i.nome === nome)!
  expect(por('Aventura no Prism')).toMatchObject({
    versao: MC,
    loader: 'fabric',
    versaoLoader: '0.16.5',
    origem: { tipo: 'modpack', projetoId: 'aa11', versaoId: 'vv11', nomePack: 'Pack Bom' },
    arquivoImagem: 'hubsquare-imagem.png'
  })
  expect(por('Pack do CurseForge')).toMatchObject({
    loader: 'fabric',
    versaoLoader: '0.15.7',
    origem: { tipo: 'zero' }
  })
  expect(por('Perfil do Modrinth')).toMatchObject({
    versaoLoader: '0.16.5',
    origem: { tipo: 'modpack', projetoId: 'bb22', versaoId: 'vv22' }
  })
  // Nada do que o outro launcher roda vem junto.
  expect(JSON.stringify(indiceDeInstalacoes(a))).not.toMatch(/perigo|calc\.exe/)

  expect(Object.keys(retrato(join(pastaDoJogo(a), 'Aventura no Prism'))).sort()).toEqual(
    [
      'config',
      'config/um.toml',
      'hubsquare-imagem.png',
      'mods',
      'mods/dois.jar.disabled',
      'mods/um.jar',
      'options.txt',
      'saves',
      'saves/Mundo do Prism',
      'saves/Mundo do Prism/level.dat',
      'screenshots',
      'screenshots/a.png',
      'servers.dat'
    ].sort()
  )
  expect(Object.keys(retrato(join(pastaDoJogo(a), 'Pack do CurseForge'))).sort()).toEqual([
    'mods',
    'mods/cf.jar',
    'options.txt'
  ])
  // O original é somente leitura; a cópia, não.
  writeFileSync(join(pastaDoJogo(a), 'Perfil do Modrinth', 'mods', 'mr.jar'), 'outro')

  expect(raizes.map(retrato)).toEqual(antes)

  // O mundo aparece na aba Mundos da instalação importada.
  await j
    .getByTestId('cartao-instalacao')
    .filter({ hasText: 'Aventura no Prism' })
    .getByTestId('abrir-item')
    .click()
  await irParaRota(j, { pagina: 'Instalação', aba: 'Mundos' })
  await expect(j.getByTestId('mundo-jogo')).toHaveCount(1)
  await expect(j.getByTestId('mundo-jogo')).toContainText('Mundo do Prism')
})

test('importar: pasta escolhida (MultiMC e uma instância só) e a mesma duas vezes', async ({
  abrir
}) => {
  let multimc = ''
  const a = await abrir('app', (p) => {
    prepararPlay(p)
    modrinthFalso(p, 'antigo')
    multimc = join(p, 'Programas', 'MultiMC')
    gravar(multimc, {
      'multimc.cfg': 'InstanceDir=instances\n',
      'instances/_LAUNCHER_TEMP/x.txt': '',
      'instances/sky/instance.cfg': 'name=SkyBlock\n',
      'instances/sky/mmc-pack.json': packMmc(MC, [FABRIC, '0.16.5']),
      'instances/sky/.minecraft/options.txt': 'fov:0.4'
    })
  })
  const antes = retrato(multimc)
  const j = a.janela

  let d = await abrirImportar(j)
  await expect(d.getByText('Perfil antigo', { exact: true })).toBeVisible()
  await a.escolherArquivo(multimc)
  await d.getByRole('button', { name: 'Escolher pasta…' }).click()
  await expect(d.getByRole('region', { name: 'MultiMC' })).toBeVisible()
  await expect(d.getByText('Perfil antigo', { exact: true })).toBeVisible() // soma, não troca
  await marcar(d, 'SkyBlock')
  await importar(d)
  // Uma só: vai para a página dela.
  await expect(j.getByTestId('destaque-jogar')).toBeVisible({ timeout: 60_000 })
  await expect(j.getByRole('heading', { name: 'SkyBlock' }).first()).toBeVisible()

  // De novo, pela pasta da instância: avisa e a segunda ganha outro nome.
  d = await abrirImportar(j)
  await a.escolherArquivo(join(multimc, 'instances', 'sky'))
  await d.getByRole('button', { name: 'Escolher pasta…' }).click()
  await expect(d.getByRole('region', { name: 'MultiMC' })).toBeVisible()
  await expect(d.getByRole('checkbox', { name: /SkyBlock Já importada/ })).toBeEnabled()
  await marcar(d, 'SkyBlock')
  await marcar(d, 'Perfil antigo')
  await importar(d)
  await expect(j.getByTestId('importar-resumo')).toContainText('SkyBlock (2)', { timeout: 60_000 })
  expect(indiceDeInstalacoes(a).instalacoes.map((i) => i.nome)).toEqual([
    'SkyBlock',
    'SkyBlock (2)',
    'Perfil antigo'
  ])
  expect(retrato(multimc)).toEqual(antes)

  // Uma pasta sem nada dentro: diz o que escolher.
  await j.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  d = await abrirImportar(j)
  await a.escolherArquivo(join(a.pasta, 'documents'))
  await d.getByRole('button', { name: 'Escolher pasta…' }).click()
  await expect(d.getByText(/Não achei instalações nessa pasta/).first()).toBeVisible()
  // Um launcher sem nenhuma instância também avisa.
  gravar(join(a.pasta, 'MultiMC vazio'), { 'multimc.cfg': 'InstanceDir=instances\n' })
  await a.escolherArquivo(join(a.pasta, 'MultiMC vazio'))
  await d.getByRole('button', { name: 'Escolher pasta…' }).click()
  await expect(d.getByRole('button', { name: 'Escolher pasta…' })).toBeEnabled()
  await expect(d.getByText(/Não achei instalações nessa pasta/).first()).toBeVisible()
  await expect(d.getByText('Perfil antigo', { exact: true })).toBeVisible()
})

test('importar: nada no PC diz onde procurou; Modrinth de versão desconhecida não quebra os outros', async ({
  abrir
}) => {
  const a = await abrir('app', (p) => prepararPlay(p))
  let d = await abrirImportar(a.janela)
  await expect(d.getByTestId('importar-vazio')).toContainText('PrismLauncher')
  await expect(d.getByTestId('importar-vazio')).toContainText('ModrinthApp')
  await expect(d.getByTestId('importar-vazio')).toContainText('curseforge')
  await d.getByRole('button', { name: 'Cancelar' }).click()

  modrinthFalso(a.pasta, 'futuro')
  curseForgeFalso(a.pasta)
  d = await abrirImportar(a.janela)
  await expect(
    d.getByText('Esta versão do Modrinth App ainda não é aceita pelo HubSquare.')
  ).toBeVisible()
  await expect(d.getByRole('checkbox', { name: /Pack do CurseForge/ })).toBeEnabled()
  // Um banco que não é banco (sem o -wal, de onde o SQLite recupera tudo).
  rmSync(join(a.pasta, 'appData', 'ModrinthApp', 'app.db-wal'))
  writeFileSync(join(a.pasta, 'appData', 'ModrinthApp', 'app.db'), 'x'.repeat(5000))
  await d.getByRole('button', { name: 'Cancelar' }).click()
  d = await abrirImportar(a.janela)
  await expect(d.getByText(/Não deu para ler a lista do Modrinth App/)).toBeVisible()
  await expect(d.getByRole('checkbox', { name: /Pack do CurseForge/ })).toBeEnabled()
})

test('importar: cancelar no meio não deixa sobra e a que terminou fica', async ({ abrir }) => {
  const a = await abrir('app', (p) => {
    prepararPlay(p)
    curseForgeFalso(p)
    const raiz = join(p, 'home', 'curseforge', 'minecraft', 'Instances')
    gravar(join(raiz, 'Grande'), {
      'minecraftinstance.json': JSON.stringify({ name: 'Pack grande', gameVersion: MC }),
      ...Object.fromEntries(
        Array.from({ length: 200 }, (_, n) => [`config/${n}.txt`, 'x'.repeat(1000)])
      )
    })
  })
  // Cada arquivo do pack grande demora, para dar tempo de cancelar.
  await a.app.evaluate(() => {
    const req = (process as unknown as { mainModule: NodeJS.Module }).mainModule.require
    const fs = req('fs/promises') as typeof import('node:fs/promises')
    const copiar = fs.copyFile
    fs.copyFile = async (de, para, modo) => {
      if (String(de).includes('Grande')) await new Promise((r) => setTimeout(r, 300))
      return copiar(de, para, modo)
    }
  })
  const j = a.janela
  const raiz = join(a.pasta, 'home', 'curseforge')
  const antes = retrato(raiz)
  const d = await abrirImportar(j)
  await marcar(d, 'Pack do CurseForge')
  await marcar(d, 'Pack grande')
  // Clique duplo no Importar não cai no Cancelar.
  await d.getByRole('button', { name: 'Importar', exact: true }).dblclick()
  await expect(j.getByRole('dialog').getByText('Copiando Pack grande')).toBeVisible()
  await j.keyboard.press('Escape')
  await expect(j.getByTestId('importar-resumo')).toContainText(
    'As que já tinham terminado ficaram.',
    { timeout: 30_000 }
  )
  expect(indiceDeInstalacoes(a).instalacoes.map((i) => i.nome)).toEqual(['Pack do CurseForge'])
  expect(pastasDoJogo(a)).toEqual(['Pack do CurseForge'])
  expect(retrato(raiz)).toEqual(antes)
})

test('importar: jogo aberto e falta de espaço não copiam', async ({ abrir }) => {
  const a = await abrir('app', (p) => {
    prepararPlay(p)
    curseForgeFalso(p)
    gravar(join(p, 'home', 'curseforge', 'minecraft', 'Instances', 'Pack CF'), {
      'saves/Aberto/session.lock': '☃',
      'saves/Aberto/level.dat': 'x'
    })
  })
  const j = a.janela
  const trava = join(
    a.pasta,
    'home/curseforge/minecraft/Instances/Pack CF/saves/Aberto/session.lock'
  )
  // A mesma trava do jogo: outro processo com a faixa do arquivo presa.
  const ps = spawn('powershell.exe', [
    '-NoProfile',
    '-Command',
    `$f=[IO.File]::Open('${trava.replace(/'/g, "''")}','Open','ReadWrite','ReadWrite,Delete');$f.Lock(0,1000);'preso';[Console]::In.ReadLine()|Out-Null;$f.Close()`
  ])
  const saiu = new Promise((r) => ps.once('exit', r))
  try {
    await new Promise<void>((ok, falha) => {
      ps.stdout.once('data', () => ok())
      ps.once('exit', () => falha(new Error('a trava não abriu')))
    })
    const d = await abrirImportar(j)
    await marcar(d, 'Pack do CurseForge')
    await importar(d)
    await expect(j.getByTestId('importar-resumo')).toContainText(
      'Feche o jogo e importe de novo.',
      {
        timeout: 30_000
      }
    )
    await j.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
    expect(indiceDeInstalacoes(a).instalacoes).toEqual([])
    expect(pastasDoJogo(a)).toEqual([])
  } finally {
    ps.stdin.end('\n')
    await saiu
  }

  await a.app.evaluate(() => {
    const req = (process as unknown as { mainModule: NodeJS.Module }).mainModule.require
    const fs = req('fs/promises') as typeof import('node:fs/promises')
    fs.statfs = (async () => ({ bavail: 1, bsize: 1 })) as unknown as typeof fs.statfs
  })
  const d = await abrirImportar(j)
  await marcar(d, 'Pack do CurseForge')
  await expect(d.getByText(/Não há espaço no disco/)).toBeVisible()
  await expect(d.getByRole('button', { name: 'Importar', exact: true })).toBeDisabled()
})
