import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  pagina,
  pastaServidor,
  test,
  filtrarConteudo
} from './apoio'
import { arquivosFalsos, MC, type Simulado } from './simulado'

// Passo 39: Mods › Atualizações. O plugin instalado é reconhecido pelo hash no Modrinth simulado,
// que também diz que existe uma versão nova: ela aparece na lista e "Atualizar" troca o arquivo.

const sha = (alg: string, b: Buffer): string => createHash(alg).update(b).digest('hex')
const PROJETO = 'PPPPPPPP'

function versao(id: string, numero: string, data: string, jar: Buffer, arquivo: string): object {
  return {
    id,
    project_id: PROJETO,
    version_number: numero,
    name: numero,
    version_type: 'release',
    status: 'listed',
    date_published: data,
    game_versions: [MC],
    loaders: ['paper', 'spigot', 'bukkit'],
    files: [
      {
        hashes: { sha1: sha('sha1', jar), sha512: sha('sha512', jar) },
        url: `https://cdn.modrinth.com/data/${PROJETO}/versions/${id}/${arquivo}`,
        filename: arquivo,
        primary: true,
        size: jar.length
      }
    ],
    dependencies: []
  }
}

function simularModrinth(s: Simulado, velho: Buffer, novo: Buffer): void {
  const atual = versao(
    'AAAAAAAA',
    '1.0.0',
    '2026-01-01T00:00:00Z',
    velho,
    'PluginDeTeste-1.0.0.jar'
  )
  const nova = versao('BBBBBBBB', '2.0.0', '2026-11-01T00:00:00Z', novo, 'PluginDeTeste-2.0.0.jar')
  // Por hash (sem ler o corpo): o arquivo de agora é a 1.0.0 e a mais nova compatível é a 2.0.0.
  s.responder('api.modrinth.com/v2/version_files', (_q, caminho) => ({
    json: caminho.endsWith('/update')
      ? { [sha('sha1', velho)]: nova }
      : { [sha('sha1', velho)]: atual }
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({
    json: [
      {
        id: PROJETO,
        title: 'Plugin de Teste',
        icon_url: null,
        environment: ['server'],
        categories: ['utility']
      }
    ]
  }))
  s.responder('cdn.modrinth.com/data/PPPPPPPP/versions/BBBBBBBB/', () => ({ bytes: novo }))
}

test('atualizações: o plugin com versão nova aparece na lista e atualiza', async ({
  abrir,
  simulado
}) => {
  const velho = readFileSync(arquivosFalsos().caminhoPlugin)
  const novo = Buffer.concat([velho, Buffer.from('versao-2')]) // outro conteúdo, outro hash
  simularModrinth(simulado!, velho, novo)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Atualizar', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Atualizar')
  mkdirSync(join(servidor, 'plugins'), { recursive: true })
  copyFileSync(arquivosFalsos().caminhoPlugin, join(servidor, 'plugins', 'PluginDeTeste-1.0.0.jar'))

  await pagina(j, 'Mods')
  // Passo 55: a etiqueta Atualizações do Conteúdo mostra as versões e o Atualizar de cada um.
  await filtrarConteudo(j, /^Atualizações/)
  // A lista mostra o plugin com a versão de agora e a nova.
  await expect(j.getByText('Plugin de Teste').first()).toBeVisible()
  await expect(j.getByText(/2\.0\.0/).first()).toBeVisible()

  await j.getByRole('button', { name: 'Atualizar', exact: true }).first().click()
  // O arquivo novo entra (baixado do CDN simulado) e o antigo sai da pasta.
  await expect
    .poll(() => existsSync(join(servidor, 'plugins', 'PluginDeTeste-2.0.0.jar')), {
      timeout: 30_000
    })
    .toBe(true)
  expect(readFileSync(join(servidor, 'plugins', 'PluginDeTeste-2.0.0.jar')).equals(novo)).toBe(true)
  await expect
    .poll(() => existsSync(join(servidor, 'plugins', 'PluginDeTeste-1.0.0.jar')))
    .toBe(false)
  // Com tudo em dia, a lista some e a tela diz isso.
  await expect(j.getByText('Tudo em dia')).toBeVisible()
  // Passo 70 (D3): na etiqueta Tudo, a lista de Instalados já mostra só a versão nova.
  await filtrarConteudo(j, /^Tudo/)
  await expect(j.getByRole('button', { name: /^Plugin de Teste 1\.0\.0/ })).toHaveCount(0)
  await expect(j.getByRole('button', { name: /^Plugin de Teste 2\.0\.0/ })).toBeVisible()
})

// Passo 56: o nome na lista de Atualizações abre o painel do mod, com Atualizar fixo no rodapé.
test('atualizações: o painel abre pela lista e atualiza pelo rodapé', async ({
  abrir,
  simulado
}) => {
  const velho = readFileSync(arquivosFalsos().caminhoPlugin)
  const novo = Buffer.concat([velho, Buffer.from('versao-2')])
  simularModrinth(simulado!, velho, novo)
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Painel', MC)
  const plugins = join(pastaServidor(a.pasta, 'Servidor Painel'), 'plugins')
  mkdirSync(plugins, { recursive: true })
  copyFileSync(arquivosFalsos().caminhoPlugin, join(plugins, 'PluginDeTeste-1.0.0.jar'))

  await pagina(j, 'Mods')
  await filtrarConteudo(j, /^Atualizações/)
  const nome = j.getByRole('button', { name: 'Plugin de Teste', exact: true }).first()
  await nome.click()
  const painel = j.getByRole('dialog', { name: /Plugin de Teste/ })
  await expect(painel.getByTestId('painel-conteudo')).toBeVisible()
  await j.keyboard.press('Escape')
  await expect(painel).toBeHidden()
  await expect(nome).toBeFocused()

  await nome.click()
  await painel.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect
    .poll(() => existsSync(join(plugins, 'PluginDeTeste-2.0.0.jar')), { timeout: 30_000 })
    .toBe(true)
  expect(existsSync(join(plugins, 'PluginDeTeste-1.0.0.jar'))).toBe(false)
  // Passo 59: a lista por trás se atualiza sozinha.
  await j.keyboard.press('Escape')
  await expect(j.getByText('Tudo em dia')).toBeVisible()
})

// Passo 59: enquanto a aba Versões troca o arquivo, o Atualizar do rodapé espera.
test('painel do mod: trocando de versão, o Atualizar do rodapé trava', async ({
  abrir,
  simulado
}) => {
  const velho = readFileSync(arquivosFalsos().caminhoPlugin)
  const novo = Buffer.concat([velho, Buffer.from('versao-2')])
  simularModrinth(simulado!, velho, novo)
  simulado!.responder('api.modrinth.com/v2/project/PPPPPPPP/version', () => ({
    json: [versao('BBBBBBBB', '2.0.0', '2026-11-01T00:00:00Z', novo, 'PluginDeTeste-2.0.0.jar')]
  }))
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Trava', MC)
  const plugins = join(pastaServidor(a.pasta, 'Servidor Trava'), 'plugins')
  mkdirSync(plugins, { recursive: true })
  copyFileSync(arquivosFalsos().caminhoPlugin, join(plugins, 'PluginDeTeste-1.0.0.jar'))
  await pagina(j, 'Mods')
  await filtrarConteudo(j, /^Atualizações/)
  await j.getByRole('button', { name: 'Plugin de Teste', exact: true }).first().click()
  const painel = j.getByRole('dialog', { name: /Plugin de Teste/ })
  const atualizar = painel.getByRole('button', { name: 'Atualizar', exact: true })
  await expect(atualizar).toBeEnabled()
  // Uma troca que não termina.
  await a.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('mods:trocarVersao')
    ipcMain.handle('mods:trocarVersao', () => new Promise(() => {}))
  })
  await painel.getByRole('tab', { name: 'Versões' }).click()
  await painel.getByRole('button', { name: 'Usar esta versão' }).first().click()
  await expect(atualizar).toBeDisabled()
  // Sair da aba e voltar não solta os botões.
  await painel.getByRole('tab', { name: 'Visão geral' }).click()
  await painel.getByRole('tab', { name: 'Versões' }).click()
  await expect(painel.getByRole('button', { name: 'Usar esta versão' }).first()).toBeDisabled()
})

// Passo 72 (A4): achado 3 da revisão do Passo 67. Um servidor Paper com 2 plugins para
// atualizar; o lote sai pela etiqueta Atualizações. Na etiqueta Tudo, a lista de Instalados tem
// que mostrar as duas versões novas, sem nenhuma velha.
test('atualizações: depois do Atualizar tudo, a lista de Instalados mostra as duas versões novas', async ({
  abrir,
  simulado
}) => {
  test.setTimeout(4 * 60_000)
  const base = readFileSync(arquivosFalsos().caminhoPlugin)
  const plugins = ['Q', 'R'].map((l) => ({
    id: l.repeat(8),
    titulo: `Plugin ${l}`,
    velho: Buffer.concat([base, Buffer.from(`${l} 1.0.0`)]),
    novo: Buffer.concat([base, Buffer.from(`${l} 2.0.0`)])
  }))
  const ver = (p: (typeof plugins)[number], numero: '1.0.0' | '2.0.0'): object => {
    const jar = numero === '1.0.0' ? p.velho : p.novo
    const nome = `${p.titulo.replace(' ', '')}-${numero}.jar`
    return {
      id: `${p.id}${numero}`,
      project_id: p.id,
      version_number: numero,
      name: numero,
      version_type: 'release',
      status: 'listed',
      date_published: numero === '1.0.0' ? '2026-01-01T00:00:00Z' : '2026-11-01T00:00:00Z',
      game_versions: [MC],
      loaders: ['paper', 'spigot', 'bukkit'],
      files: [
        {
          hashes: { sha1: sha('sha1', jar), sha512: sha('sha512', jar) },
          url: `https://cdn.modrinth.com/data/${p.id}/versions/${p.id}${numero}/${nome}`,
          filename: nome,
          primary: true,
          size: jar.length
        }
      ],
      dependencies: []
    }
  }
  const s = simulado!
  s.responder('api.modrinth.com/v2/version_files', (_q, caminho) => ({
    json: Object.fromEntries(
      plugins.flatMap((p) => [
        [sha('sha1', p.velho), caminho.endsWith('/update') ? ver(p, '2.0.0') : ver(p, '1.0.0')],
        [sha('sha1', p.novo), ver(p, '2.0.0')]
      ])
    )
  }))
  s.responder('api.modrinth.com/v2/projects', () => ({
    json: plugins.map((p) => ({
      id: p.id,
      title: p.titulo,
      icon_url: null,
      environment: ['server'],
      categories: ['utility']
    }))
  }))
  for (const p of plugins) s.responder(`cdn.modrinth.com/data/${p.id}/`, () => ({ bytes: p.novo }))

  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Lote', MC)
  const servidor = pastaServidor(a.pasta, 'Servidor Lote')
  mkdirSync(join(servidor, 'plugins'), { recursive: true })
  for (const p of plugins)
    writeFileSync(join(servidor, 'plugins', `${p.titulo.replace(' ', '')}-1.0.0.jar`), p.velho)

  await pagina(j, 'Mods')
  // Antes do lote, a etiqueta Tudo já carregou a lista com as versões velhas.
  await filtrarConteudo(j, /^Tudo/)
  for (const p of plugins)
    await expect(
      j.getByRole('button', { name: new RegExp(`^${p.titulo} 1\\.0\\.0`) })
    ).toBeVisible()
  await filtrarConteudo(j, /^Atualizações/)
  await j.getByTestId('atualizar-tudo').click({ timeout: 30_000 })
  await j.getByRole('button', { name: 'Atualizar 2' }).click()
  await expect(j.getByTestId('resumo-lote')).toContainText('2 de 2 atualizados.', {
    timeout: 120_000
  })
  await j.getByRole('button', { name: 'Fechar' }).click()
  await filtrarConteudo(j, /^Tudo/)
  // Prazo curto de propósito: a lista tem que se reler pelo fim do lote. A releitura de 3 s depois
  // de o estado do servidor mudar chegava por acaso e escondia o problema.
  for (const p of plugins) {
    await expect(j.getByRole('button', { name: new RegExp(`^${p.titulo} 2\\.0\\.0`) })).toBeVisible(
      { timeout: 1500 }
    )
    await expect(j.getByRole('button', { name: new RegExp(`^${p.titulo} 1\\.0\\.0`) })).toHaveCount(
      0
    )
  }
})
