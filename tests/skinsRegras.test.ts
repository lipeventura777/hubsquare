import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  animarPrevia,
  giroDaTecla,
  LIMITE_SKIN,
  apagarDoIndice,
  CARTAO_DA_CONTA,
  cartaoEscolhido,
  skinDaBiblioteca,
  conferirImagem,
  lerIndiceSkins,
  lerPerfilVisual,
  lerTexturasDoJogador,
  nomeDaSkin,
  nomeDeJogadorValido,
  nomeLivre,
  partesDaFrente,
  pareceFino,
  segundosDoLimite,
  type IndiceSkins,
  type Skin
} from '../src/shared/skinsRegras'

// Passo 75 (C2): o guarda-roupa de skins. Uma biblioteca só no app (skins/ com um índice JSON) e
// cada conta lembra o id da skin que está usando.

// Só a assinatura e o IHDR: a regra lê a medida dali, sem abrir a imagem.
function png(largura: number, altura: number, resto = 0): Uint8Array {
  const b = new Uint8Array(33 + resto)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  b.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8)
  new DataView(b.buffer).setUint32(16, largura)
  new DataView(b.buffer).setUint32(20, altura)
  return b
}

const skin = (id: string, nome: string, extra: Partial<Skin> = {}): Skin => ({
  id,
  nome,
  arquivo: `${id}.png`,
  modelo: 'normal',
  origem: 'arquivo',
  data: '2026-12-17T12:00:00.000Z',
  ...extra
})

test('imagem: só PNG de verdade, 64×64 ou 64×32 e até o limite de tamanho', () => {
  assert.deepEqual(conferirImagem(png(64, 64)), { ok: true, altura: 64 })
  assert.deepEqual(conferirImagem(png(64, 32)), { ok: true, altura: 32 })
  assert.deepEqual(conferirImagem(png(128, 128)), { ok: false, motivo: 'medida' })
  assert.deepEqual(conferirImagem(png(64, 48)), { ok: false, motivo: 'medida' })
  const jpeg = png(64, 64)
  jpeg.set([0xff, 0xd8, 0xff], 0)
  assert.deepEqual(conferirImagem(jpeg), { ok: false, motivo: 'naoPng' })
  assert.deepEqual(conferirImagem(new Uint8Array(10)), { ok: false, motivo: 'naoPng' })
  assert.deepEqual(conferirImagem(png(64, 64, LIMITE_SKIN)), { ok: false, motivo: 'grande' })
  // O primeiro bloco tem que ser o IHDR.
  const semIhdr = png(64, 64)
  semIhdr.set([0x49, 0x44, 0x41, 0x54], 12)
  assert.deepEqual(conferirImagem(semIhdr), { ok: false, motivo: 'naoPng' })
})

test('nome: sem espaço sobrando, não vazio, até 32 letras e sem repetir (maiúscula não conta)', () => {
  const lista = [skin('a', 'Cavaleiro'), skin('b', 'Pirata')]
  assert.deepEqual(nomeDaSkin('  Astronauta  ', lista), { ok: true, nome: 'Astronauta' })
  assert.deepEqual(nomeDaSkin('   ', lista), { ok: false, motivo: 'vazio' })
  assert.deepEqual(nomeDaSkin('x'.repeat(33), lista), { ok: false, motivo: 'longo' })
  assert.deepEqual(nomeDaSkin('cavaleiro', lista), { ok: false, motivo: 'repetido' })
  // Renomear para o mesmo nome (ou só mudar maiúscula) não conta como repetido.
  assert.deepEqual(nomeDaSkin('CAVALEIRO', lista, 'a'), { ok: true, nome: 'CAVALEIRO' })
  assert.equal(nomeLivre('Pirata', lista), 'Pirata (2)')
  assert.equal(nomeLivre('Bia', lista), 'Bia')
  assert.equal(nomeLivre('Pirata', [...lista, skin('c', 'Pirata (2)')]), 'Pirata (3)')
})

test('apagar a skin em uso: sai da biblioteca e as contas que usavam esquecem o id', () => {
  const indice: IndiceSkins = {
    skins: [skin('a', 'Cavaleiro'), skin('b', 'Pirata')],
    emUso: { conta1: 'a', conta2: 'b' }
  }
  const r = apagarDoIndice(indice, 'a')
  assert.deepEqual(
    r.indice.skins.map((s) => s.id),
    ['b']
  )
  assert.deepEqual(r.indice.emUso, { conta2: 'b' })
  assert.equal(r.estavaEmUso, true)
  assert.equal(apagarDoIndice(indice, 'b').estavaEmUso, true)
  assert.equal(apagarDoIndice({ ...indice, emUso: {} }, 'a').estavaEmUso, false)
  // O índice de entrada não muda.
  assert.equal(indice.skins.length, 2)
})

test('índice estragado: lê o que dá, avisa e não inventa nada', () => {
  assert.deepEqual(lerIndiceSkins(null), { indice: { skins: [], emUso: {} }, estragado: false })
  assert.deepEqual(lerIndiceSkins('{nada'), { indice: { skins: [], emUso: {} }, estragado: true })
  assert.deepEqual(lerIndiceSkins('[1,2]'), { indice: { skins: [], emUso: {} }, estragado: true })
  const boa = skin('9f1c2b3a-0000-4000-8000-000000000001', 'Cavaleiro', { modelo: 'fino' })
  const texto = JSON.stringify({
    skins: [
      boa,
      { id: '../fora', nome: 'Escapou', arquivo: '../fora.png' },
      { id: 'b', nome: 42 },
      'lixo',
      { ...skin('c', 'Pirata'), modelo: 'gigante' }
    ],
    emUso: { conta1: boa.id, conta2: 'nao-existe', conta3: 7 }
  })
  const r = lerIndiceSkins(texto)
  assert.equal(r.estragado, true)
  assert.deepEqual(r.indice.skins, [boa, { ...skin('c', 'Pirata'), modelo: 'normal' }])
  assert.deepEqual(r.indice.emUso, { conta1: boa.id })
  // Índice inteiro bom: nada estragado.
  const limpo = JSON.stringify({ skins: [boa], emUso: { conta1: boa.id } })
  assert.equal(lerIndiceSkins(limpo).estragado, false)
})

test('nome de jogador: 3 a 16 letras, números ou _ antes de entrar na URL', () => {
  for (const ok of ['Bia', 'Jogador_123', 'abcdefghijklmnop'])
    assert.equal(nomeDeJogadorValido(ok), true)
  for (const nao of ['ab', 'abcdefghijklmnopq', 'nome com espaço', '../x', 'Ação', '', 'a/b?c'])
    assert.equal(nomeDeJogadorValido(nao), false)
})

const texturas = (o: unknown): unknown => ({
  id: 'abc',
  name: 'Bia',
  properties: [{ name: 'textures', value: Buffer.from(JSON.stringify(o)).toString('base64') }]
})

test('skin de um jogador: só de textures.minecraft.net, em https, com o modelo fino quando é', () => {
  const url = 'http://textures.minecraft.net/texture/abc123'
  assert.deepEqual(
    lerTexturasDoJogador(texturas({ textures: { SKIN: { url, metadata: { model: 'slim' } } } })),
    { url: 'https://textures.minecraft.net/texture/abc123', modelo: 'fino' }
  )
  assert.deepEqual(lerTexturasDoJogador(texturas({ textures: { SKIN: { url } } })), {
    url: 'https://textures.minecraft.net/texture/abc123',
    modelo: 'normal'
  })
  assert.equal(
    lerTexturasDoJogador(texturas({ textures: { SKIN: { url: 'https://exemplo.com/x.png' } } })),
    null
  )
  assert.equal(lerTexturasDoJogador(texturas({ textures: {} })), null)
  assert.equal(lerTexturasDoJogador({ properties: [{ name: 'textures', value: '%%%' }] }), null)
  assert.equal(lerTexturasDoJogador(null), null)
})

test('perfil da conta: skin ativa com o modelo e as capas (só da Mojang)', () => {
  const r = lerPerfilVisual({
    id: 'abc',
    name: 'Bia',
    skins: [
      {
        id: 's1',
        state: 'INACTIVE',
        url: 'http://textures.minecraft.net/texture/velha',
        variant: 'CLASSIC'
      },
      {
        id: 's2',
        state: 'ACTIVE',
        url: 'http://textures.minecraft.net/texture/nova',
        variant: 'SLIM'
      }
    ],
    capes: [
      {
        id: 'c1',
        state: 'INACTIVE',
        url: 'http://textures.minecraft.net/texture/capa1',
        alias: 'Migrator'
      },
      {
        id: 'c2',
        state: 'ACTIVE',
        url: 'http://textures.minecraft.net/texture/capa2',
        alias: 'Vanilla'
      },
      { id: 'c3', state: 'INACTIVE', url: 'https://exemplo.com/capa.png', alias: 'Falsa' }
    ]
  })
  assert.deepEqual(r.skin, { url: 'https://textures.minecraft.net/texture/nova', modelo: 'fino' })
  assert.deepEqual(r.capas, [
    {
      id: 'c1',
      nome: 'Migrator',
      url: 'https://textures.minecraft.net/texture/capa1',
      ativa: false
    },
    { id: 'c2', nome: 'Vanilla', url: 'https://textures.minecraft.net/texture/capa2', ativa: true }
  ])
  assert.deepEqual(lerPerfilVisual({ id: 'abc', name: 'Bia' }), { skin: null, capas: [] })
})

test('limite da Mojang: o tempo que falta vem do Retry-After, quando vem', () => {
  assert.equal(segundosDoLimite('30'), 30)
  assert.equal(segundosDoLimite(' 120 '), 120)
  assert.equal(segundosDoLimite(null), null)
  assert.equal(segundosDoLimite('amanhã'), null)
  assert.equal(segundosDoLimite('-5'), null)
})

test('frente em 2D (sem WebGL): cabeça, corpo, braços e pernas no lugar, braço fino com 3 px', () => {
  const normal = partesDaFrente('normal', 64)
  const cabeca = normal.find((p) => p.parte === 'cabeca')!
  assert.deepEqual(
    [cabeca.de, cabeca.para],
    [
      [8, 8, 8, 8],
      [4, 0]
    ]
  )
  const bracoDireito = normal.find((p) => p.parte === 'bracoDireito')!
  assert.deepEqual(
    [bracoDireito.de, bracoDireito.para],
    [
      [44, 20, 4, 12],
      [0, 8]
    ]
  )
  const fino = partesDaFrente('fino', 64).find((p) => p.parte === 'bracoDireito')!
  assert.deepEqual(
    [fino.de, fino.para],
    [
      [44, 20, 3, 12],
      [1, 8]
    ]
  )
  // 64×32 (formato antigo): o lado esquerdo é o direito espelhado e não há segunda camada no corpo.
  const antiga = partesDaFrente('normal', 32)
  const pernaEsquerda = antiga.find((p) => p.parte === 'pernaEsquerda')!
  assert.deepEqual([pernaEsquerda.de, pernaEsquerda.espelhar], [[4, 20, 4, 12], true])
  assert.equal(
    antiga.some((p) => p.camada === 2 && p.parte !== 'cabeca'),
    false
  )
  // Tudo cabe em 16 × 32.
  for (const p of [...normal, ...antiga]) {
    assert.ok(p.para[0] + p.de[2] <= 16 && p.para[1] + p.de[3] <= 32, p.parte)
  }
})

test('skin de arquivo: modelo fino quando a coluna 55 do braço (linhas 20 a 31) é transparente', () => {
  const transparente = new Set<string>()
  for (let y = 20; y < 32; y++) transparente.add(`55,${y}`)
  const alfa = (x: number, y: number): number => (transparente.has(`${x},${y}`) ? 0 : 255)
  assert.equal(pareceFino(alfa, 64), true)
  assert.equal(
    pareceFino(() => 255, 64),
    false
  )
  // Um pixel opaco no meio já é braço normal; 64×32 nunca é fino.
  assert.equal(
    pareceFino((x, y) => (x === 55 && y === 25 ? 255 : alfa(x, y)), 64),
    false
  )
  assert.equal(pareceFino(alfa, 32), false)
})

test('prévia 3D: anima só sem Reduzir animações e com a animação completa; setas giram 15°', () => {
  assert.equal(animarPrevia({ reduzir: false, animacao: 'completa' }), true)
  assert.equal(animarPrevia({ reduzir: true, animacao: 'completa' }), false)
  assert.equal(animarPrevia({ reduzir: false, animacao: 'leve' }), false)
  assert.equal(animarPrevia({ reduzir: false, animacao: 'desligada' }), false)
  assert.equal(giroDaTecla(0, 'ArrowRight'), 15)
  assert.equal(giroDaTecla(0, 'ArrowLeft'), 345)
  assert.equal(giroDaTecla(350, 'ArrowRight'), 5)
  assert.equal(giroDaTecla(90, 'Home'), 0)
  assert.equal(giroDaTecla(90, 'a'), null)
})

test('índice: emUso que não é um objeto marca o arquivo como estragado', () => {
  for (const emUso of ['quebrado', [], 7, true])
    assert.equal(
      lerIndiceSkins(JSON.stringify({ skins: [], emUso })).estragado,
      true,
      String(emUso)
    )
  // Sem emUso (arquivo antigo) e com um objeto vazio: nada estragado.
  assert.equal(lerIndiceSkins(JSON.stringify({ skins: [] })).estragado, false)
  assert.equal(lerIndiceSkins(JSON.stringify({ skins: [], emUso: {} })).estragado, false)
})

const ID = randomUUID()

// ---------- Passo 75b ----------

test('skins: qual cartão abre escolhido', () => {
  const base = { preferido: null, ids: ['a', 'b'], temDaConta: false, emUso: null }
  assert.equal(cartaoEscolhido(base), 'a')
  assert.equal(cartaoEscolhido({ ...base, emUso: 'b' }), 'b')
  assert.equal(cartaoEscolhido({ ...base, ids: [] }), null)
  // A skin da conta não é da biblioteca: o cartão dela abre escolhido, mesmo sem biblioteca.
  assert.equal(cartaoEscolhido({ ...base, temDaConta: true }), CARTAO_DA_CONTA)
  assert.equal(cartaoEscolhido({ ...base, ids: [], temDaConta: true }), CARTAO_DA_CONTA)
  // A escolha da pessoa fica enquanto o cartão existir.
  assert.equal(cartaoEscolhido({ ...base, preferido: 'b', temDaConta: true }), 'b')
  const naConta = { ...base, preferido: CARTAO_DA_CONTA, temDaConta: true }
  assert.equal(cartaoEscolhido(naConta), CARTAO_DA_CONTA)
  assert.equal(cartaoEscolhido({ ...naConta, temDaConta: false, emUso: 'b' }), 'b')
  assert.equal(cartaoEscolhido({ ...base, preferido: 'apagada' }), 'a')
})

test('skins: qual skin da biblioteca é a que está na conta', () => {
  const resumos = new Map([
    ['a', 'x'],
    ['b', 'x'],
    ['c', 'y']
  ])
  const base = { emUso: null, urlAplicada: undefined, urlAtual: 'u', resumo: 'x', resumos }
  assert.equal(skinDaBiblioteca(base), 'a')
  assert.equal(skinDaBiblioteca({ ...base, emUso: 'b' }), 'b')
  assert.equal(skinDaBiblioteca({ ...base, emUso: 'c' }), 'a')
  assert.equal(skinDaBiblioteca({ ...base, resumo: 'z', emUso: 'a' }), null)
  // O endereço que a Mojang deu ao aplicar vale mais que os pixels.
  const aplicada = { ...base, emUso: 'c', urlAplicada: 'u', resumo: null }
  assert.equal(skinDaBiblioteca(aplicada), 'c')
  assert.equal(skinDaBiblioteca({ ...aplicada, urlAtual: 'trocada no launcher' }), null)
  assert.equal(skinDaBiblioteca({ ...aplicada, emUso: 'sumiu' }), null)
})

test('skins: o índice guarda o endereço da skin aplicada só junto do emUso', () => {
  const skin = {
    id: ID,
    nome: 'A',
    arquivo: `${ID}.png`,
    modelo: 'normal',
    origem: 'arquivo',
    data: ''
  }
  const ler = (urls: unknown): unknown =>
    lerIndiceSkins(JSON.stringify({ skins: [skin], emUso: { conta: ID }, urls })).indice.urls
  assert.deepEqual(ler({ conta: 'https://t/u', outra: 'https://t/v', ruim: 3 }), {
    conta: 'https://t/u'
  })
  assert.equal(ler(undefined), undefined)
  assert.equal(ler('texto'), undefined)
})

test('skins: apagar a skin em uso leva junto o endereço dela', () => {
  const outra = { ...skinDeTeste('b'), id: 'b' }
  const r = apagarDoIndice(
    {
      skins: [skinDeTeste('a'), outra],
      emUso: { um: 'a', dois: 'b' },
      urls: { um: 'u', dois: 'v' }
    },
    'a'
  )
  assert.deepEqual(r.indice.urls, { dois: 'v' })
  const tudo = apagarDoIndice(r.indice, 'b').indice
  assert.deepEqual(tudo, { skins: [], emUso: {} })
})

const skinDeTeste = (id: string): Skin => ({
  id,
  nome: id,
  arquivo: `${id}.png`,
  modelo: 'normal',
  origem: 'arquivo',
  data: ''
})
