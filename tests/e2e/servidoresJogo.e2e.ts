import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  area,
  criarServidorPelaTela,
  expect,
  instalacaoSalva,
  ligarServidorFalso,
  pagina,
  prepararPlay,
  test
} from './apoio'
import { MC, servidorMinecraftFalso } from './simulado'

// Passo 40: PlaySquare › Servidores. A lista mostra os servidores das instalações (o meu e os de
// convite) com o status. A tela atualiza a cada 30 s; o teste adianta o relógio da página em vez
// de esperar. Convite: o status vem do "ping" (a mesma resposta da lista de Multijogador).

const ID = 'e'.repeat(32)

test('servidores: o convite mostra o ping e o recado, e a lista atualiza com o relógio adiantado', async ({
  abrir
}) => {
  const mc = await servidorMinecraftFalso()
  try {
    const manifesto = {
      formato: 2,
      conviteId: 'convite-de-teste',
      versao: 1,
      servidor: 'Servidor do Amigo',
      minecraft: MC,
      loader: 'vanilla',
      versaoLoader: null,
      arquivos: [],
      proibidos: [],
      semLink: [],
      enderecos: [`127.0.0.1:${mc.porta}`],
      mensagem: 'Volto às 22h',
      geradoEm: '2026-11-28T10:00:00Z'
    }
    const a = await abrir('app', (p) => {
      const pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Servidor do Amigo')
      prepararPlay(p, [
        instalacaoSalva(p, ID, 'Servidor do Amigo', {
          origem: {
            tipo: 'convite',
            conviteId: 'convite-de-teste',
            enderecos: [], // sem endereço do manifesto: o app não tenta baixar nada
            token: 'A'.repeat(20),
            servidor: 'Servidor do Amigo'
          }
        })
      ])
      mkdirSync(pasta, { recursive: true })
      for (const nome of ['hubsquare-manifesto.json', 'hubsquare-manifesto-disponivel.json'])
        writeFileSync(join(pasta, nome), JSON.stringify(manifesto))
    })
    const j = a.janela
    await j.clock.install()
    await pagina(j, 'Servidores')

    // A linha da lista (o caminho do cabeçalho também tem um item com o nome, sem botões).
    const linha = j
      .getByRole('listitem')
      .filter({ hasText: 'Servidor do Amigo' })
      .filter({ has: j.getByRole('button') })
    await expect(linha).toContainText('Convite')
    await expect(linha).toContainText('0/10 online')
    await expect(linha).toContainText(MC)
    await expect(linha).toContainText('Pacote versão 1')
    await expect(linha).toContainText(`127.0.0.1:${mc.porta}`)

    // O servidor cai. Antes dos 30 s a tela não pergunta de novo; depois deles, sim.
    await mc.fechar()
    await j.clock.fastForward(5_000)
    await expect(linha).toContainText('0/10 online')
    await j.clock.fastForward(30_000)
    await expect(linha).toContainText('Servidor desligado', { timeout: 30_000 })
    await expect(linha).toContainText(/Recado do dono: .Volto às 22h./)
  } finally {
    await mc.fechar().catch(() => {})
  }
})

test('servidores: o meu servidor aparece desligado, ligado com os jogadores e abre o Painel', async ({
  abrir
}) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Lista', MC)
  const servidor = await ligarServidorFalso(a)
  await area(j, 'PlaySquare')
  await j.clock.install()
  await pagina(j, 'Servidores')

  // A linha da lista (o caminho do cabeçalho também tem um item com o nome, sem botões).
  const linha = j
    .getByRole('listitem')
    .filter({ hasText: 'Servidor Lista' })
    .filter({ has: j.getByRole('button') })
  await expect(linha).toContainText('Seu servidor')
  await expect(linha).toContainText('Servidor desligado')
  await expect(linha).toContainText('localhost:25565')

  // Ligar pelo ServSquare: a lista acompanha a mudança de estado.
  await area(j, 'ServSquare')
  await pagina(j, 'Painel')
  await j.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible({
    timeout: 60_000
  })
  await servidor.entrar('Alex')
  await area(j, 'PlaySquare')
  await pagina(j, 'Servidores')
  await j.clock.fastForward(31_000)
  await expect(linha).toContainText('1 online', { timeout: 30_000 })

  // Gerenciar no ServSquare leva ao Painel do servidor.
  await linha.getByRole('button', { name: 'Gerenciar no ServSquare' }).click()
  await expect(j.locator('[data-nav="Servidores"]')).toHaveAttribute('aria-current', 'page')
  await expect(j.getByRole('button', { name: 'Desligar', exact: true })).toBeVisible()
})
