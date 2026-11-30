import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  abrirJogoFalso,
  expect,
  instalacaoSalva,
  pagina,
  prepararPlay,
  test,
  type JogoFalso
} from './apoio'
import { arquivosFalsos } from './simulado'

// Passo 40: PlaySquare › Jogar. Depois do JOGAR o app procura o Java com o --gameDir da instalação.
// O "jogo" é um processo javaw.exe de mentira (apoio.ts › abrirJogoFalso). Com ele aberto aparece
// "JOGANDO"; quando ele sai e há um relatório de travamento novo, o card mostra o travamento e os
// mods suspeitos, e "Desativar e tentar de novo" desliga o mod apontado.

const ID = 'd'.repeat(32)

test('jogar: mostra JOGANDO com o jogo aberto e, se ele sai com erro, o relatório de travamento', async ({
  abrir
}) => {
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Com Travamento')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Com Travamento', { loader: 'fabric' })])
    mkdirSync(join(pasta, 'mods'), { recursive: true })
    writeFileSync(join(pasta, 'mods', 'mod-de-teste-1.0.0.jar'), arquivosFalsos().modJar)
  })
  const j = a.janela
  let jogo: JogoFalso | null = null
  try {
    await pagina(j, 'Jogar')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
    expect((await a.aberturas()).some((t) => /MinecraftLauncher\.exe$/i.test(t))).toBe(true)

    // O jogador clica em JOGAR no launcher: o Java abre com a pasta da instalação.
    jogo = abrirJogoFalso(pasta, 1)
    await expect(j.getByText(/^JOGANDO · /)).toBeVisible({ timeout: 60_000 })

    // O jogo cai: o Minecraft deixa o relatório em crash-reports e o processo sai com erro.
    mkdirSync(join(pasta, 'crash-reports'), { recursive: true })
    writeFileSync(
      join(pasta, 'crash-reports', 'crash-2026-11-28_11.00.00-client.txt'),
      [
        '---- Minecraft Crash Report ----',
        'Description: Initializing game',
        'java.lang.RuntimeException: Mixin apply failed mod_de_teste.mixins.json:Mixin from mod mod_de_teste'
      ].join('\n')
    )
    jogo.sair()
    expect(await jogo.saiu).toBe(1)

    const cartao = j.locator('section').filter({ hasText: 'O jogo fechou com um travamento' })
    await expect(cartao).toBeVisible({ timeout: 60_000 })
    await expect(cartao.getByText(/Mods que podem ter causado/)).toBeVisible()
    await expect(cartao.getByText(/mod-de-teste-1.0.0.jar/).first()).toBeVisible()

    // Desativar e tentar de novo: o mod suspeito sai da pasta mods (vira .disabled).
    await cartao.getByRole('button', { name: 'Desativar e tentar de novo' }).click()
    await expect
      .poll(() => existsSync(join(pasta, 'mods', 'mod-de-teste-1.0.0.jar.disabled')))
      .toBe(true)
    expect(existsSync(join(pasta, 'mods', 'mod-de-teste-1.0.0.jar'))).toBe(false)
  } finally {
    jogo?.matar()
  }
})

test('jogar: sair sem erro mostra só "Sessão encerrada"', async ({ abrir }) => {
  let pasta = ''
  const a = await abrir('app', (p) => {
    pasta = join(p, 'documents', 'HubSquare', 'jogo', 'Sem Erro')
    prepararPlay(p, [instalacaoSalva(p, ID, 'Sem Erro')])
  })
  const j = a.janela
  let jogo: JogoFalso | null = null
  try {
    await pagina(j, 'Jogar')
    await j.getByRole('button', { name: 'JOGAR', exact: true }).click()
    await expect(j.getByText(/Clique em JOGAR no launcher/)).toBeVisible({ timeout: 60_000 })
    await j.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
    jogo = abrirJogoFalso(pasta, 0)
    await expect(j.getByText(/^JOGANDO · /)).toBeVisible({ timeout: 60_000 })
    jogo.sair()
    expect(await jogo.saiu).toBe(0)
    await expect(j.getByText('Sessão encerrada')).toBeVisible({ timeout: 60_000 })
    await expect(j.getByText('O jogo fechou com um travamento')).toHaveCount(0)
  } finally {
    jogo?.matar()
  }
})
