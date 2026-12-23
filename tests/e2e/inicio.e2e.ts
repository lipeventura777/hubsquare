import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  criarServidorPelaTela,
  expect,
  instalacaoSalva,
  irParaRota,
  ligarServidorFalso,
  pastaServidor,
  prepararPlay,
  test
} from './apoio'
import { MC } from './simulado'
import type { Page } from '@playwright/test'

// Passo 61: o Início diz o que fazer agora.

const inicio = (j: Page): Promise<void> => irParaRota(j, { pagina: 'Início' })

async function rotuloIgualAoChip(j: Page, estado: string): Promise<void> {
  const cartao = j.getByTestId('inicio-servidor')
  await expect(cartao.getByTestId('inicio-chip')).toHaveText(estado, { timeout: 60_000 })
  await expect(
    cartao.getByRole('heading', { name: `Seu servidor: ${estado.toLowerCase()}` })
  ).toBeVisible()
}

test('início: primeira vez, servidor desligado e ligado, backup que falta', async ({ abrir }) => {
  const a = await abrir()
  const j = a.janela
  await criarServidorPelaTela(j, 'Servidor Casa', MC)
  // Rede local: tem endereço sem depender de túnel nem de internet.
  await j.evaluate(() => window.api.escolherModoConexao('lan'))
  const falso = await ligarServidorFalso(a)
  await inicio(j)

  // Primeira vez: criar o servidor já deixou uma instalação; falta só a conta.
  const comece = j.getByTestId('inicio-comece')
  await expect(comece.locator('[data-passo="conta"]')).toBeVisible()
  await expect(comece.locator('[data-passo="instalacao"]')).toHaveCount(0)
  await expect(comece.locator('[data-passo="servidor"]')).toHaveCount(0)

  await rotuloIgualAoChip(j, 'Desligado')

  // Sem backup nenhum e sem mundo: o botão avisa, sem inventar um backup.
  const atencao = j.getByTestId('inicio-atencao')
  await expect(atencao).toContainText('Servidor Casa não tem nenhum backup')
  await atencao.getByRole('button', { name: 'Fazer backup' }).click()
  await expect(atencao.getByRole('status')).toContainText('Ainda não há mundo')

  // Com mundo, o backup é feito e o item some.
  const pasta = pastaServidor(a.pasta, 'Servidor Casa')
  mkdirSync(join(pasta, 'world'), { recursive: true })
  writeFileSync(join(pasta, 'world', 'level.dat'), 'mundo de teste')
  await atencao.getByRole('button', { name: 'Fazer backup' }).click()
  await expect(j.getByTestId('inicio-atencao')).toHaveCount(0, { timeout: 60_000 })
  const backups = join(a.pasta, 'documents', 'HubSquare', 'backups')
  expect(existsSync(backups)).toBe(true)
  expect(readdirSync(backups, { recursive: true }).some((f) => String(f).endsWith('.zip'))).toBe(
    true
  )

  // Ligar pelo Início: chip e título mudam juntos; o endereço pode ser copiado.
  const cartao = j.getByTestId('inicio-servidor')
  await cartao.getByRole('button', { name: 'Ligar', exact: true }).click()
  await rotuloIgualAoChip(j, 'Ligado')
  await falso.entrar('Alex')
  await expect(cartao).toContainText('Jogando agora: 1 de ')
  await expect(cartao.locator('code')).toContainText(/:\d+$/)
  await cartao.getByRole('button', { name: 'Copiar endereço' }).click()
  await expect(cartao.getByRole('button', { name: 'Copiado!' })).toBeVisible()
  await cartao.getByRole('button', { name: 'Desligar', exact: true }).click()
  await rotuloIgualAoChip(j, 'Desligado')
})

test('início: só de jogo, sem itens de atenção; arquivo estragado vira erro com nova tentativa', async ({
  abrir
}) => {
  let indice = ''
  let bom = ''
  const a = await abrir('app', (p) => {
    prepararPlay(p, [instalacaoSalva(p, 'um', 'Aventura')])
    indice = join(p, 'appData', 'HubSquare', 'instalacoes.json')
    bom = readFileSync(indice, 'utf8')
    writeFileSync(indice, '{ estragado')
  })
  const j = a.janela
  await inicio(j)

  // Erro é diferente de vazio: diz o que falhou e não manda criar a primeira instalação.
  const erro = j.getByTestId('inicio-erro')
  await expect(erro).toContainText('Não consegui carregar as instalações')
  await expect(j.locator('[data-passo="instalacao"]')).toHaveCount(0)
  await expect(j.getByTestId('inicio-continuar')).toHaveCount(0)

  writeFileSync(indice, bom)
  await erro.getByRole('button', { name: 'Tentar de novo' }).click()
  const continuar = j.getByTestId('inicio-continuar')
  await expect(continuar.getByRole('heading', { name: 'Aventura' })).toBeVisible()
  await expect(j.getByTestId('inicio-erro')).toHaveCount(0)

  // Só de jogo: nada de servidor. Sem nada para resolver, a seção de atenção não existe.
  await expect(j.getByTestId('inicio-servidor')).toHaveCount(0)
  await expect(j.getByTestId('inicio-atencao')).toHaveCount(0)
  await expect(j.locator('[data-passo="servidor"]')).toHaveCount(0)
  await expect(continuar.getByRole('button', { name: /^(Jogar|Instalar)/i })).toBeVisible()

  await continuar.getByRole('button', { name: 'Trocar' }).click()
  await expect(j.locator('[data-nav="Instalações"]')).toHaveAttribute('aria-current', 'page')
})

test('início: primeira vez no modo só de jogo pede instalação e conta, nunca servidor', async ({
  abrir
}) => {
  const a = await abrir('app', (p) => prepararPlay(p, []))
  const j = a.janela
  await inicio(j)
  const comece = j.getByTestId('inicio-comece')
  await expect(comece.locator('[data-passo="instalacao"]')).toBeVisible()
  await expect(comece.locator('[data-passo="conta"]')).toBeVisible()
  await expect(comece.locator('[data-passo="servidor"]')).toHaveCount(0)
  await expect(j.getByTestId('inicio-continuar')).toHaveCount(0)
  await expect(j.getByTestId('inicio-servidor')).toHaveCount(0)
})
