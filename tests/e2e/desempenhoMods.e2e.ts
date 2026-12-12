import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarServidorPelaTela, expect, pagina, pastaServidor, test } from './apoio'
import { MC } from './simulado'
import { metadadosDeTeste, zipDeTeste, type LoaderDeTeste } from '../zipDeTeste'
import type { ListaInstalados, Progresso, Resultado } from '../../src/shared/tipos'

// Passo 50 (desempenho): a análise de um modpack grande mostra "Analisando N de 150" e chega à
// mesma lista; o Explorar busca uma vez só ao apertar Enter e uma busca antiga não troca a lista.

const MODS = 150
const LOADERS: LoaderDeTeste[] = ['forgeAntigo', 'forge', 'neoforge', 'fabric']

test('análise de 150 .jar: mostra a contagem e chega à lista certa', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Grande', MC)
  const plugins = join(pastaServidor(a.pasta, 'Grande'), 'plugins')
  mkdirSync(plugins, { recursive: true })
  const esperados: string[] = []
  for (let i = 0; i < MODS; i++) {
    const loader = LOADERS[i % LOADERS.length]
    const id = `mod${i + 1}`
    const arquivo = `${id}-${loader}-1.2.3.jar`
    writeFileSync(
      join(plugins, arquivo),
      zipDeTeste([
        { nome: 'META-INF/MANIFEST.MF', dados: 'Manifest-Version: 1.0\n' },
        metadadosDeTeste(loader, id),
        { nome: `com/exemplo/${id}/A.class`, dados: Buffer.alloc(2000, i) }
      ])
    )
    // O nome que o próprio .jar declara; o Forge antigo (mcmod.info) fica com o nome do arquivo.
    esperados.push(loader === 'forgeAntigo' ? arquivo : `Mod ${id}`)
  }

  // Guarda cada aviso de progresso que chega à tela.
  await j.evaluate(() => {
    const g = window as unknown as { __analise: Progresso[] }
    g.__analise = []
    window.api.aoProgredir((p) => g.__analise.push(p))
  })
  await pagina(j, 'Mods')
  // Passo 55: os .jar postos à mão contam na etiqueta Plugins do Conteúdo (servidor Paper).
  await expect(j.getByRole('button', { name: new RegExp(`^Plugins[^0-9]*${MODS}$`) })).toBeVisible()

  const avisos = await j.evaluate(() => (window as unknown as { __analise: Progresso[] }).__analise)
  expect(avisos.length).toBeGreaterThan(1)
  expect(avisos.at(-1)).toEqual({ etapa: 'Analisando 150 de 150', recebido: 150, total: 150 })
  expect(avisos.every((p, i) => i === 0 || p.recebido >= avisos[i - 1].recebido)).toBe(true)

  const r = (await j.evaluate(() => window.api.listarTudoInstalado())) as Resultado<ListaInstalados>
  expect(r.ok).toBe(true)
  const titulos = r.ok ? r.valor.itens.filter((i) => i.tipo === 'plugin').map((i) => i.titulo) : []
  expect([...titulos].sort()).toEqual([...esperados].sort())
})

test('Explorar: um pedido por busca e a busca antiga não troca a lista', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  const termos: string[] = []
  s.responder('api.modrinth.com/v2/search', (q) => {
    const termo = q.get('query') ?? ''
    termos.push(termo)
    const hits = [1, 2, 3].map((n) => ({
      project_id: `${termo || 'x'}${n}`,
      project_type: 'mod',
      slug: `${termo}-${n}`,
      author: 'autor',
      title: `${termo || 'Projeto'} ${n}`,
      description: 'Exemplo',
      categories: [],
      display_categories: [],
      versions: [MC],
      downloads: 1,
      follows: 1,
      icon_url: '',
      client_side: 'optional',
      server_side: 'optional'
    }))
    return {
      json: { hits, offset: 0, limit: 24, total_hits: 3 },
      // A busca "Lenta" demora: a "Rapida", feita depois, chega antes.
      atraso: termo === 'Lenta' ? 2500 : 0
    }
  })
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Busca', MC)
  await pagina(j, 'Mods', 'Explorar')
  await expect(j.getByText('Projeto 1', { exact: true })).toBeVisible()

  // Digitar rápido não pede nada; o Enter faz um pedido só, com o termo inteiro.
  const busca = j.getByRole('textbox', { name: /^Procurar/ })
  const antes = termos.length
  await busca.pressSequentially('Sodium', { delay: 20 })
  await j.waitForTimeout(800)
  expect(termos.length).toBe(antes)
  await busca.press('Enter')
  await expect(j.getByText('Sodium 1', { exact: true })).toBeVisible()
  expect(termos.slice(antes)).toEqual(['Sodium'])

  // A busca lenta é cancelada pela rápida e, quando chega, não troca a lista.
  await busca.fill('Lenta')
  await busca.press('Enter')
  await busca.fill('Rapida')
  await busca.press('Enter')
  await expect(j.getByText('Rapida 1', { exact: true })).toBeVisible()
  await j.waitForTimeout(3500)
  await expect(j.getByText('Rapida 1', { exact: true })).toBeVisible()
  await expect(j.getByText('Lenta 1', { exact: true })).toHaveCount(0)
})
