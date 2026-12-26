import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, pngDeTeste, pularTour, test, type AppDeTeste } from './apoio'
import { NOME, TOKEN_MC, UUID, entrarNaConta, simularConta } from './contaSimulada'
import type { Simulado } from './simulado'

// Passo 75 (C9): Visual › Skins, com a Mojang inteira pelo simulado. A biblioteca guarda skins
// sem conta; com a conta, Aplicar envia o PNG (multipart) e confere no perfil, o limite da Mojang
// só avisa, as capas trocam e "Voltar para a skin padrão" tira a skin da conta.

const SKINS = (a: AppDeTeste): string => join(a.pasta, 'appData', 'HubSquare', 'skins')
const indice = (a: AppDeTeste): { skins: { id: string; nome: string }[]; emUso: object } =>
  JSON.parse(readFileSync(join(SKINS(a), 'skins.json'), 'utf8'))

// Um PNG de skin em disco para o "Adicionar" (o diálogo do Windows é trocado pelo teste).
function arquivoDeSkin(a: AppDeTeste, nome: string, png: Buffer): string {
  const pasta = join(a.pasta, 'minhas-skins')
  mkdirSync(pasta, { recursive: true })
  writeFileSync(join(pasta, nome), png)
  return join(pasta, nome)
}

async function abrirVisual(j: Page): Promise<void> {
  // Uma divisão só (Skins): o item da barra já abre nela, sem chip para clicar.
  await j.locator('[data-nav="Visual"]').click()
  await expect(j.getByRole('heading', { name: 'Visual', level: 1 })).toBeVisible()
}

async function adicionar(a: AppDeTeste, nome: string, png = pngDeTeste(64, 64)): Promise<void> {
  await a.escolherArquivo(arquivoDeSkin(a, nome, png))
  await a.janela.getByRole('button', { name: 'Adicionar', exact: true }).first().click()
}

// A Mojang da conta: perfil (GET), enviar skin (POST), tirar a skin (DELETE) e capas (PUT/DELETE).
function mojangDaConta(
  s: Simulado,
  // releituraNoLimite: depois de uma mudança, ler o perfil de novo dá 429 (a mudança vale).
  o: {
    limite?: string | null
    releituraNoLimite?: boolean
    variante?: 'CLASSIC' | 'SLIM'
    semSkin?: boolean
    recodificada?: boolean // a textura aplicada volta com outros pixels
    lentoAteMudar?: number // ms de demora de cada leitura do perfil até a primeira mudança
  } = {}
): { skin: () => string | null; capa: () => string | null } {
  let skin: string | null = o.semSkin ? null : 'textures.minecraft.net/texture/jogo'
  let capa: string | null = null
  const capas = [
    { id: '11111111-1111-1111-1111-111111111111', alias: 'Migrator' },
    { id: '22222222-2222-2222-2222-222222222222', alias: 'Vanilla' }
  ]
  let mudou = false
  s.responder('api.minecraftservices.com/minecraft/profile', (_q, caminho, metodo) => {
    if (metodo !== 'GET') mudou = true
    else if (mudou && o.releituraNoLimite)
      return { status: 429, json: {}, cabecalhos: { 'Retry-After': '30' } }
    // A resposta sai com o perfil de agora e só chega depois da demora.
    const atraso = !mudou && metodo === 'GET' ? o.lentoAteMudar : undefined
    if (caminho.endsWith('/minecraft/profile/skins') && metodo === 'POST') {
      if (o.limite !== undefined)
        return {
          status: 429,
          json: { errorMessage: 'Too many requests' },
          cabecalhos: o.limite === null ? {} : { 'Retry-After': o.limite }
        }
      skin = 'textures.minecraft.net/texture/aplicada'
      return { json: {} }
    }
    if (caminho.endsWith('/skins/active') && metodo === 'DELETE') {
      skin = null
      return { json: {} }
    }
    if (caminho.endsWith('/capes/active')) {
      if (metodo === 'DELETE') capa = null
      else {
        const pedido = s.postados.at(-1)!
        capa = (JSON.parse(pedido.corpo) as { capeId: string }).capeId
      }
      return { json: {} }
    }
    return {
      atraso,
      json: {
        id: UUID,
        name: NOME,
        skins: skin
          ? [{ id: 's', state: 'ACTIVE', url: `http://${skin}`, variant: o.variante ?? 'CLASSIC' }]
          : [],
        capes: capas.map((c) => ({
          ...c,
          state: c.id === capa ? 'ACTIVE' : 'INACTIVE',
          url: `http://textures.minecraft.net/texture/capa-${c.alias}`
        }))
      }
    }
  })
  // Como a de verdade: a textura aplicada é o PNG que foi enviado.
  s.responder('textures.minecraft.net/texture/aplicada', () => {
    if (o.recodificada) return { bytes: pngDeTeste(64, 64, [9, 9, 9]) }
    const { bytes } = s.postados.filter((p) => p.alvo.endsWith('/profile/skins')).at(-1)!
    const inicio = bytes.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    return { bytes: bytes.subarray(inicio, bytes.indexOf('IEND', inicio) + 8) }
  })
  s.responder('textures.minecraft.net/texture/capa-', () => ({ bytes: pngDeTeste(64, 32) }))
  return { skin: () => skin, capa: () => capa }
}

test('Visual sem conta: adicionar do PC, conferir a imagem, Aplicar leva para Entrar', async ({
  abrir
}) => {
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await abrirVisual(j)
  await expect(j.getByText('Nenhuma skin guardada')).toBeVisible()
  await expect(j.getByTestId('status-visual')).toHaveText(
    '0 skins. Sem conta: guarde e veja em 3D.'
  )

  // Um PNG que não é skin (32 × 18) é recusado e nada entra na biblioteca.
  await adicionar(a, 'paisagem.png', pngDeTeste(32, 18))
  await expect(
    j.getByText('A skin precisa ter 64 × 64 ou 64 × 32 pixels.', { exact: true })
  ).toBeVisible()
  await expect(j.locator('[data-skin]')).toHaveCount(0)
  // Nem um arquivo que só se diz PNG.
  await adicionar(a, 'falso.png', Buffer.from('não sou um png'))
  await expect(j.getByText('Esse arquivo não é uma imagem PNG.', { exact: true })).toBeVisible()

  // A skin de verdade entra com o nome do arquivo, escolhida, com a prévia e o modelo.
  await adicionar(a, 'Cavaleiro.png')
  const cartao = j.locator('[data-skin="Cavaleiro"]')
  await expect(cartao).toHaveAttribute('aria-pressed', 'true')
  await expect(j.getByRole('img', { name: 'Prévia da skin Cavaleiro, braço Normal' })).toBeVisible()
  await expect(j.getByTestId('status-visual')).toHaveText('1 skin. Sem conta: guarde e veja em 3D.')
  const salvo = indice(a)
  expect(salvo.skins.map((s) => s.nome)).toEqual(['Cavaleiro'])
  expect(existsSync(join(SKINS(a), `${salvo.skins[0].id}.png`))).toBe(true)

  // Trocar o braço fica guardado.
  await j.getByRole('radio', { name: 'Fino' }).click()
  await expect(j.getByRole('img', { name: 'Prévia da skin Cavaleiro, braço Fino' })).toBeVisible()
  await expect.poll(() => indice(a).skins[0]).toMatchObject({ modelo: 'fino' })

  // Sem conta, as capas só dizem como aparecem, e Aplicar explica e leva para Entrar.
  await expect(
    j.getByText('As capas aparecem quando você entra com a conta Microsoft.')
  ).toBeVisible()
  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  const dialogo = j.getByRole('dialog', { name: 'Entre com a conta Microsoft' })
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(j.locator('[data-estado-conta]')).toHaveText('Sem conta')
})

test('Visual: copiar a skin de um jogador pelo nome, com o modelo fino', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  const ID = 'abcdefabcdefabcdefabcdefabcdef12'
  s.responder('api.mojang.com/users/profiles/minecraft/', (_q, caminho) =>
    caminho.endsWith('/Bia')
      ? { json: { id: ID, name: 'Bia' } }
      : { status: 404, json: { errorMessage: 'not found' } }
  )
  const texturas = {
    textures: {
      SKIN: { url: 'http://textures.minecraft.net/texture/bia', metadata: { model: 'slim' } }
    }
  }
  s.responder(`sessionserver.mojang.com/session/minecraft/profile/${ID}`, () => ({
    json: {
      id: ID,
      name: 'Bia',
      properties: [
        { name: 'textures', value: Buffer.from(JSON.stringify(texturas)).toString('base64') }
      ]
    }
  }))
  s.responder('textures.minecraft.net/texture/bia', () => ({
    bytes: pngDeTeste(64, 64, [220, 120, 40])
  }))

  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await abrirVisual(j)
  await j.getByRole('button', { name: 'Copiar de um jogador' }).first().click()
  const dialogo = j.getByRole('dialog', { name: 'Copiar a skin de um jogador' })
  const campo = dialogo.getByRole('textbox', { name: 'Nome do jogador' })
  const copiar = dialogo.getByRole('button', { name: 'Copiar', exact: true })

  // Nome que não é de jogador não entra na URL: o botão fica apagado e o campo explica.
  await campo.fill('../x')
  await expect(copiar).toBeDisabled()
  await expect(
    dialogo.getByText('O nome do jogador tem de 3 a 16 letras, números ou _.')
  ).toBeVisible()
  // Jogador que não existe: a Mojang diz que não achou e a tela diz isso.
  await campo.fill('Ninguem')
  await copiar.click()
  await expect(
    dialogo.getByText('Não existe jogador do Minecraft com o nome Ninguem.', { exact: true })
  ).toBeVisible()

  await campo.fill('Bia')
  await copiar.click()
  await expect(dialogo).toBeHidden()
  await expect(j.locator('[data-skin="Bia"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(j.getByRole('radio', { name: 'Fino' })).toHaveAttribute('aria-checked', 'true')
  expect(indice(a).skins).toMatchObject([{ nome: 'Bia', modelo: 'fino', origem: 'jogador' }])
  // Só os sites da Mojang foram chamados, e o nome entrou na URL como foi digitado e conferido.
  expect(s.pedidos.filter((p) => p.includes('Ninguem') || p.includes('/Bia'))).toEqual([
    'api.mojang.com/users/profiles/minecraft/Ninguem',
    'api.mojang.com/users/profiles/minecraft/Bia'
  ])
})

test('Visual com conta: aplicar, a cabeça muda, capas e voltar para a skin padrão', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  simularConta(s)
  const mojang = mojangDaConta(s)
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await entrarNaConta(a)
  const cabeca = (): Promise<string | null> =>
    j.getByTestId('barra-conta').locator('img').getAttribute('src')
  await abrirVisual(j)
  const antes = await cabeca()
  await adicionar(a, 'Astronauta.png', pngDeTeste(64, 64, [30, 90, 200]))
  await expect(j.getByTestId('status-visual')).toHaveText(
    `1 skin na biblioteca e a da conta. Conta: ${NOME}.`
  )

  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  await expect(j.getByTestId('skin-aplicada')).toContainText('Astronauta está na conta.')
  await expect(j.locator('[data-skin="Astronauta"]')).toContainText('Na conta')
  await expect(j.getByTestId('status-visual')).toHaveText('1 skin. Astronauta na conta.')
  // O envio: multipart com o modelo e o PNG (com a assinatura do PNG dentro).
  const envio = s.postados.find((p) => p.alvo.endsWith('/minecraft/profile/skins'))!
  expect(envio.metodo).toBe('POST')
  expect(envio.corpo).toMatch(/name="variant"\r\n\r\nclassic\r\n/)
  expect(envio.corpo).toContain('name="file"; filename="skin.png"')
  expect(envio.bytes.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true)
  expect(mojang.skin()).toBe('textures.minecraft.net/texture/aplicada')
  // O perfil foi lido de novo e a cabeça da barra lateral mudou sem trocar de página.
  await expect.poll(cabeca).not.toBe(antes)
  // O token nunca chega à tela.
  const tela = await j.evaluate(async () => JSON.stringify(await window.api.visualListar()))
  expect(tela).not.toContain(TOKEN_MC)

  // Capas: escolher uma (PUT com o id) e depois ficar sem (DELETE).
  const capas = j.getByTestId('capas')
  await capas.getByRole('button', { name: 'Vanilla' }).click()
  await expect(capas.getByRole('button', { name: 'Vanilla' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  expect(mojang.capa()).toBe('22222222-2222-2222-2222-222222222222')
  await capas.getByRole('button', { name: 'Sem capa' }).click()
  await expect(capas.getByRole('button', { name: 'Sem capa' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  expect(mojang.capa()).toBeNull()

  // Voltar para a skin padrão pede confirmação e tira a skin da conta.
  await j.getByRole('button', { name: 'Voltar para a skin padrão' }).click()
  const dialogo = j.getByRole('dialog', { name: 'Voltar para a skin padrão?' })
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  expect(mojang.skin()).not.toBeNull()
  await j.getByRole('button', { name: 'Voltar para a skin padrão' }).click()
  await dialogo.getByRole('button', { name: 'Voltar para a skin padrão' }).click()
  await expect(j.getByText('A conta voltou para a skin padrão.')).toBeVisible()
  expect(mojang.skin()).toBeNull()
  await expect(j.locator('[data-skin="Astronauta"]')).not.toContainText('Na conta')
  await expect(j.getByTestId('status-visual')).toHaveText(
    `1 skin na biblioteca e a da conta. Conta: ${NOME}.`
  )
})

test('Visual: no limite da Mojang só avisa com o tempo e nunca tenta de novo sozinho', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  simularConta(s)
  mojangDaConta(s, { limite: '90' })
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await entrarNaConta(a)
  await abrirVisual(j)
  await adicionar(a, 'Pirata.png')
  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  await expect(j.getByTestId('aviso-limite')).toHaveText(
    'A Mojang pediu para esperar. Tente de novo em 2 minutos.'
  )
  await expect(j.getByTestId('skin-aplicada')).toHaveCount(0)
  const envios = (): number =>
    s.postados.filter((p) => p.alvo.endsWith('/minecraft/profile/skins')).length
  expect(envios()).toBe(1)
  await j.waitForTimeout(3000)
  expect(envios()).toBe(1)
  expect(indice(a).emUso).toEqual({})
})

test('Visual: apagar a skin em uso avisa que ela fica na conta e não chama a Mojang', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  simularConta(s)
  const mojang = mojangDaConta(s)
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await entrarNaConta(a)
  await abrirVisual(j)
  await adicionar(a, 'Ninja.png', pngDeTeste(64, 64, [30, 90, 200]))
  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  await expect(j.locator('[data-skin="Ninja"]')).toContainText('Na conta')
  const id = indice(a).skins[0].id
  const pedidosAntes = s.postados.length

  await j.getByRole('button', { name: 'Apagar', exact: true }).click()
  const dialogo = j.getByRole('dialog', { name: 'Apagar Ninja?' })
  await expect(dialogo).toContainText('Ela está na sua conta e continua lá. Só sai daqui.')
  await dialogo.getByRole('button', { name: 'Apagar', exact: true }).click()
  await expect(j.locator('[data-skin]')).toHaveCount(0)
  expect(existsSync(join(SKINS(a), `${id}.png`))).toBe(false)
  expect(indice(a)).toEqual({ skins: [], emUso: {} })
  expect(s.postados.length).toBe(pedidosAntes)
  expect(mojang.skin()).toBe('textures.minecraft.net/texture/aplicada')
})

test('Visual: capas no limite da Mojang avisam uma vez e não pedem de novo sozinhas', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  simularConta(s)
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await entrarNaConta(a)
  // Depois do login, o perfil passa a responder 429 (só as capas leem o perfil na página Visual).
  s.responder('api.minecraftservices.com/minecraft/profile', () => ({
    status: 429,
    json: {},
    cabecalhos: { 'Retry-After': '30' }
  }))
  const leituras = (): number =>
    s.pedidos.filter((p) => p === 'api.minecraftservices.com/minecraft/profile').length
  const antes = leituras()
  await abrirVisual(j)
  await expect(j.getByTestId('aviso-limite')).toHaveText(
    'A Mojang pediu para esperar. Tente de novo em 30 segundos.'
  )
  await j.waitForTimeout(3000)
  expect(leituras() - antes).toBe(1)
})

test('Visual: prévia 3D gira pelo teclado, respira só um pouco e fica parada com Reduzir animações', async ({
  abrir
}) => {
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await abrirVisual(j)
  await adicionar(a, 'Viajante.png')
  const previa = j.getByRole('img', { name: 'Prévia da skin Viajante, braço Normal' })
  await expect(previa).toHaveAttribute('data-3d', '')
  await expect(j.getByTestId('previa-sem-webgl')).toHaveCount(0)
  await expect(previa).toHaveAccessibleDescription('Arraste ou use as setas para girar.')
  // Com a animação completa, respira ao trocar de skin e para sozinha em 6 s.
  await expect(previa).toHaveAttribute('data-animando', 'true')
  await expect(previa).not.toHaveAttribute('data-animando', /.*/, { timeout: 10_000 })
  // Teclado: setas giram 15°, Home volta de frente.
  await previa.focus()
  await j.keyboard.press('ArrowRight')
  await j.keyboard.press('ArrowRight')
  await expect(previa).toHaveAttribute('data-giro', '30')
  await j.keyboard.press('ArrowLeft')
  await expect(previa).toHaveAttribute('data-giro', '15')
  await j.keyboard.press('Home')
  await expect(previa).toHaveAttribute('data-giro', '0')
})

test('Visual: com Reduzir animações a prévia 3D nunca anda sozinha', async ({ abrir }) => {
  const a = await abrir('reduzido', (p) => {
    const dados = join(p, 'appData', 'HubSquare')
    mkdirSync(dados, { recursive: true })
    writeFileSync(
      join(dados, 'aparencia.json'),
      JSON.stringify({ bioma: 'dia', reduzirAnimacoes: true })
    )
  })
  await pularTour(a.janela)
  const j = a.janela
  await expect(j.locator('html')).toHaveAttribute('data-reduzir-animacoes', /.*/)
  await abrirVisual(j)
  await adicionar(a, 'Quieto.png')
  const previa = j.getByTestId('previa-skin')
  await expect(previa).toHaveAttribute('data-3d', '')
  // Leitura única (sem esperar): a respiração duraria 6 s e uma espera com repetição passaria.
  for (let i = 0; i < 4; i++) {
    await j.waitForTimeout(250)
    expect(await previa.getAttribute('data-animando')).toBeNull()
  }
})

test('Visual: depois de arrastar, Home volta a prévia 3D para a frente', async ({ abrir }) => {
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await abrirVisual(j)
  await adicionar(a, 'Frente.png', pngDeTeste(64, 64, [200, 60, 60]))
  const previa = j.getByTestId('previa-skin')
  await expect(previa).toHaveAttribute('data-3d', '')
  // Espera a respiração começar e acabar: a pose parada é a mesma antes e depois.
  await expect(previa).toHaveAttribute('data-animando', 'true')
  await expect(previa).not.toHaveAttribute('data-animando', /.*/, { timeout: 10_000 })
  // Só o canvas: o anel de foco do teclado fica fora da comparação.
  const boneco = previa.locator('canvas')
  const deFrente = await boneco.screenshot()
  // Arrasta para o lado: a câmera gira em volta do boneco.
  const caixa = (await previa.boundingBox())!
  await j.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2)
  await j.mouse.down()
  await j.mouse.move(caixa.x + caixa.width / 2 + 120, caixa.y + caixa.height / 2, { steps: 8 })
  await j.mouse.up()
  expect(await diferenca(j, deFrente, await boneco.screenshot())).toBeGreaterThan(0.05)
  await previa.focus()
  await j.keyboard.press('Home')
  // Desenho 3D: aceita só diferença de arredondamento (menos de 0,5% dos pixels).
  await expect
    .poll(async () => diferenca(j, deFrente, await boneco.screenshot()))
    .toBeLessThan(0.005)
})

// Parte dos pixels que mudou entre duas capturas (diferença de cor acima de 24 em algum canal).
function diferenca(j: Page, a: Buffer, b: Buffer): Promise<number> {
  return j.evaluate(
    async ([x, y]) => {
      const ler = async (b64: string): Promise<ImageData> => {
        const img = new Image()
        img.src = `data:image/png;base64,${b64}`
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const g = c.getContext('2d')!
        g.drawImage(img, 0, 0)
        return g.getImageData(0, 0, c.width, c.height)
      }
      const [p, q] = [await ler(x), await ler(y)]
      let mudou = 0
      for (let k = 0; k < p.data.length; k += 4)
        if ([0, 1, 2].some((c) => Math.abs(p.data[k + c] - q.data[k + c]) > 24)) mudou++
      return mudou / (p.data.length / 4)
    },
    [a.toString('base64'), b.toString('base64')] as const
  )
}

test('Visual: índice estragado sem conseguir guardar a cópia não é gravado por cima', async ({
  abrir
}) => {
  const estragado = '{"skins": "isto não é uma lista"'
  const resumo = createHash('sha1').update(estragado).digest('hex').slice(0, 8)
  const a = await abrir('indice-estragado', (p) => {
    const pasta = join(p, 'appData', 'HubSquare', 'skins')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(join(pasta, 'skins.json'), estragado)
    // Uma pasta com o nome da cópia faz a cópia falhar (como um disco cheio).
    mkdirSync(join(pasta, `skins.estragado-${resumo}.json`))
  })
  await pularTour(a.janela)
  const j = a.janela
  await abrirVisual(j)
  await adicionar(a, 'Nova.png')
  await expect(
    j.getByText('A lista de skins está estragada e não deu para guardar uma cópia dela.', {
      exact: true
    })
  ).toBeVisible()
  expect(readFileSync(join(SKINS(a), 'skins.json'), 'utf8')).toBe(estragado)
})

test('Visual: a Mojang aceitou mas a releitura deu limite: a mudança vale e a tela diz que não conferiu', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  simularConta(s)
  const mojang = mojangDaConta(s, { releituraNoLimite: true })
  const a = await abrir()
  await pularTour(a.janela)
  const j = a.janela
  await entrarNaConta(a)
  await abrirVisual(j)
  const vanilla = j.getByTestId('capas').getByRole('button', { name: 'Vanilla' })
  await expect(vanilla).toBeVisible()
  await adicionar(a, 'Marinheiro.png', pngDeTeste(64, 64, [30, 90, 200]))

  // Aplicar: a skin foi; a marca "Na conta" fica e a tela avisa que não deu para conferir.
  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  await expect(j.getByTestId('skin-aplicada')).toContainText(
    'Marinheiro foi para a conta. A Mojang pediu para esperar antes de conferir.'
  )
  await expect(j.locator('[data-skin="Marinheiro"]')).toContainText('Na conta')
  expect(mojang.skin()).toBe('textures.minecraft.net/texture/aplicada')
  expect(Object.values(indice(a).emUso)).toEqual([indice(a).skins[0].id])

  // Capa: a escolhida fica marcada sem reler a lista.
  await vanilla.click()
  await expect(vanilla).toHaveAttribute('aria-pressed', 'true')
  expect(mojang.capa()).toBe('22222222-2222-2222-2222-222222222222')

  // Voltar para a padrão: a marca sai mesmo sem conferir.
  await j.getByRole('button', { name: 'Voltar para a skin padrão' }).click()
  await j
    .getByRole('dialog', { name: 'Voltar para a skin padrão?' })
    .getByRole('button', { name: 'Voltar para a skin padrão' })
    .click()
  await expect(
    j.getByText('A conta voltou para a skin padrão. A Mojang pediu para esperar antes de conferir.')
  ).toBeVisible()
  await expect(j.locator('[data-skin="Marinheiro"]')).not.toContainText('Na conta')
  expect(indice(a).emUso).toEqual({})
})

// ---------- Passo 75b: a skin que já está na conta ----------

const LEITURA = 'api.minecraftservices.com/minecraft/profile'

async function comConta(
  abrir: () => Promise<AppDeTeste>,
  s: Simulado,
  o: Parameters<typeof mojangDaConta>[1] = {}
): Promise<{ a: AppDeTeste; j: Page }> {
  simularConta(s)
  const a = await abrir()
  await pularTour(a.janela)
  await entrarNaConta(a)
  // Só depois do login: o que o Visual mostra vem da releitura do perfil.
  mojangDaConta(s, o)
  return { a, j: a.janela }
}

test('Visual: a skin da conta abre escolhida com a biblioteca vazia e dá para guardar', async ({
  abrir,
  simulado
}) => {
  const { a, j } = await comConta(abrir, simulado!)
  await abrirVisual(j)
  const cartao = j.locator('[data-skin-conta]')
  await expect(cartao).toHaveAttribute('aria-pressed', 'true')
  await expect(cartao).toContainText(NOME)
  await expect(cartao).toContainText('Skin da conta')
  // Só o cartão da conta na grade: a barra conta como a pessoa vê, sem "0 skins".
  await expect(j.getByTestId('status-visual')).toHaveText(`Só a skin da conta. Conta: ${NOME}.`)
  await expect(j.getByRole('img', { name: `Prévia da skin ${NOME}, braço Normal` })).toBeVisible()
  await expect(j.getByRole('button', { name: 'Aplicar na conta: já está na conta' })).toBeDisabled()
  await expect(
    j.getByRole('button', { name: 'Renomear: guarde na biblioteca primeiro' })
  ).toBeDisabled()
  await expect(
    j.getByRole('button', { name: 'Apagar: guarde na biblioteca primeiro' })
  ).toBeDisabled()
  // Só na memória até a pessoa pedir.
  expect(existsSync(SKINS(a))).toBe(false)

  await j.getByRole('button', { name: 'Guardar na biblioteca' }).click()
  await expect(cartao).toHaveCount(0)
  const guardada = j.locator(`[data-skin="${NOME}"]`)
  await expect(guardada).toHaveAttribute('aria-pressed', 'true')
  await expect(guardada).toContainText('Na conta')
  expect(indice(a).skins.map((s) => s.nome)).toEqual([NOME])
  expect(existsSync(join(SKINS(a), `${indice(a).skins[0].id}.png`))).toBe(true)

  // O nome da conta já usado por outra skin: a guardada ganha outro nome.
  await j.getByRole('button', { name: 'Apagar', exact: true }).click()
  await j.getByRole('dialog').getByRole('button', { name: 'Apagar', exact: true }).click()
  await adicionar(a, `${NOME}.png`, pngDeTeste(64, 64, [200, 60, 60]))
  await j.locator('[data-skin-conta]').click()
  await j.getByRole('button', { name: 'Guardar na biblioteca' }).click()
  await expect.poll(() => new Set(indice(a).skins.map((s) => s.nome)).size).toBe(2)
})

test('Visual: skin trocada no launcher oficial aparece ao abrir, com o braço fino', async ({
  abrir,
  simulado
}) => {
  const { j } = await comConta(abrir, simulado!, { variante: 'SLIM' })
  await abrirVisual(j)
  await expect(j.getByRole('img', { name: `Prévia da skin ${NOME}, braço Fino` })).toBeVisible()
})

test('Visual: conta sem skin própria diz que usa a padrão do jogo', async ({ abrir, simulado }) => {
  const { j } = await comConta(abrir, simulado!, { semSkin: true })
  await abrirVisual(j)
  await expect(j.locator('[data-skin-conta]')).toContainText('Skin padrão do jogo')
  // O texto quebra em duas linhas no cartão e o selo cresce com ele.
  const selo = j.locator('[data-skin-conta]').getByText('Skin padrão do jogo')
  expect(await selo.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0)
  await expect(j.getByTestId('skin-padrao')).toHaveText('Skin padrão do jogo')
  await expect(j.getByTestId('previa-skin')).toHaveCount(0)
  await expect(
    j.getByRole('button', { name: 'Guardar na biblioteca: a conta não tem skin própria' })
  ).toBeDisabled()
  await expect(
    j.getByRole('button', { name: 'Renomear: a conta não tem skin própria' })
  ).toBeDisabled()
})

test('Visual: skin da conta igual a uma da biblioteca não vira cartão duplicado', async ({
  abrir,
  simulado
}) => {
  const { a, j } = await comConta(abrir, simulado!)
  await abrirVisual(j)
  await expect(j.locator('[data-skin-conta]')).toHaveCount(1)
  await adicionar(a, 'Igual.png')
  await expect(j.locator('[data-skin-conta]')).toHaveCount(0)
  await expect(j.locator('[data-skin="Igual"]')).toContainText('Na conta')
})

test('Visual: perfil novo com limite usa o guardado e não repete o pedido', async ({
  abrir,
  simulado
}) => {
  const s = simulado!
  const { j } = await comConta(abrir, s)
  s.responder(LEITURA, () => ({ status: 429, json: {}, cabecalhos: { 'Retry-After': '30' } }))
  const leituras = (): number => s.pedidos.filter((p) => p === LEITURA).length
  const antes = leituras()
  await abrirVisual(j)
  await expect(j.locator('[data-skin-conta]')).toContainText('Skin da conta')
  await expect(j.getByRole('img', { name: `Prévia da skin ${NOME}, braço Normal` })).toBeVisible()
  await expect(j.getByTestId('aviso-limite')).toBeVisible()
  await j.waitForTimeout(3000)
  expect(leituras() - antes).toBe(1)
})

test('Visual: depois de aplicar, a skin fica Na conta mesmo se a Mojang recodificar a imagem', async ({
  abrir,
  simulado
}) => {
  const { a, j } = await comConta(abrir, simulado!, { recodificada: true })
  await abrirVisual(j)
  await adicionar(a, 'Pintora.png', pngDeTeste(64, 64, [30, 90, 200]))
  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  await expect(j.locator('[data-skin="Pintora"]')).toContainText('Na conta')
  await expect(j.locator('[data-skin-conta]')).toHaveCount(0)
  // Sair da página e voltar relê o perfil: continua sendo a mesma.
  await j.locator('[data-nav="Início"]').click()
  await abrirVisual(j)
  await expect(j.locator('[data-skin="Pintora"]')).toContainText('Na conta')
  await expect(j.locator('[data-skin-conta]')).toHaveCount(0)
})

test('Visual: skin adicionada enquanto o perfil ainda chega continua na grade', async ({
  abrir,
  simulado
}) => {
  const { a, j } = await comConta(abrir, simulado!, { lentoAteMudar: 4000 })
  await abrirVisual(j)
  await adicionar(a, 'Ligeira.png', pngDeTeste(64, 64, [20, 160, 60]))
  const nova = j.locator('[data-skin="Ligeira"]')
  await expect(nova).toHaveAttribute('aria-pressed', 'true')
  // A leitura do perfil que saiu ao abrir chega agora, com a biblioteca de antes.
  await j.waitForTimeout(5000)
  await expect(nova).toHaveAttribute('aria-pressed', 'true')
  await expect(j.locator('[data-skin-conta]')).toContainText('Skin da conta')
})

test('Visual: releitura antiga do perfil não tira o Na conta da skin recém-aplicada', async ({
  abrir,
  simulado
}) => {
  const { a, j } = await comConta(abrir, simulado!, { lentoAteMudar: 4000 })
  await abrirVisual(j)
  await adicionar(a, 'Recente.png', pngDeTeste(64, 64, [30, 90, 200]))
  await j.getByRole('button', { name: 'Aplicar na conta' }).click()
  const recente = j.locator('[data-skin="Recente"]')
  await expect(recente).toContainText('Na conta')
  // Chega a leitura antiga, com a skin de antes da troca.
  await j.waitForTimeout(5000)
  await expect(recente).toContainText('Na conta')
  await expect(j.locator('[data-skin-conta]')).toHaveCount(0)
  // Uma leitura sem perfil novo (trocar o braço) usa o perfil guardado: continua a recente.
  await j.getByRole('radio', { name: 'Fino' }).click()
  await expect(j.getByRole('img', { name: 'Prévia da skin Recente, braço Fino' })).toBeVisible()
  await expect(recente).toContainText('Na conta')
  await expect(j.locator('[data-skin-conta]')).toHaveCount(0)
})

for (const [idioma, grupo] of [
  ['pt-BR', 'Visual'],
  ['en-US', 'Looks']
] as const)
  test(`Visual: na barra o item é Skins e o grupo continua ${grupo} (${idioma})`, async ({
    abrir
  }) => {
    const a = await abrir('app', (p) =>
      writeFileSync(join(p, 'appData', 'HubSquare', 'idioma.json'), JSON.stringify({ idioma }))
    )
    const j = a.janela
    await pularTour(j)
    const item = j.locator('[data-nav="Visual"]')
    await expect(item).toHaveText('Skins')
    await expect(j.getByTestId('barra-lateral').getByText(grupo, { exact: true })).toBeVisible()
    await j.keyboard.press('Control+b')
    await expect(item).toHaveAttribute('aria-label', 'Skins')
  })
