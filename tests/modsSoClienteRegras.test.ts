import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerClasse } from '../src/shared/classeModRegras.ts'
import {
  MODS_SO_CLIENTE,
  ladoDoMod,
  modSoCliente,
  tomlSoCliente,
  type SinaisDoMod
} from '../src/shared/modsSoClienteRegras.ts'
import { classeComMod } from './classeModFalsa.ts'

// Quais mods só servem para o jogador: o que o arquivo marca e a lista conhecida.

const base = (extra: Partial<SinaisDoMod> = {}): SinaisDoMod => ({
  arquivo: 'qualquer.jar',
  idsMcmod: [],
  classes: [],
  ...extra
})
const classe = (
  modid: string,
  soCliente: boolean | undefined,
  nome = 'Principal'
): SinaisDoMod['classes'][number] => ({
  classe: nome,
  lida: lerClasse(classeComMod('Lcpw/mods/fml/common/Mod;', modid, soCliente))!
})

test('Fabric: environment "client" marca; "*" e sem o campo não', () => {
  assert.deepEqual(modSoCliente(base({ fabric: '{"id":"x","environment":"client"}' })), {
    tipo: 'marcado',
    onde: 'fabric.mod.json'
  })
  assert.equal(modSoCliente(base({ fabric: '{"id":"x","environment":"*"}' })), null)
  assert.equal(modSoCliente(base({ fabric: '{"id":"x"}' })), null)
  assert.equal(modSoCliente(base({ fabric: 'isto não é json' })), null)
})

test('Quilt: minecraft.environment "client" marca', () => {
  assert.deepEqual(modSoCliente(base({ quilt: '{"minecraft":{"environment":"client"}}' })), {
    tipo: 'marcado',
    onde: 'quilt.mod.json'
  })
})

test('Forge e NeoForge novos: side CLIENT no minecraft e no loader marca', () => {
  const cliente = [
    '[[mods]]',
    'modId="x"',
    '[[dependencies.x]]',
    'modId="forge"',
    'mandatory=true',
    'side="CLIENT"',
    '[[dependencies.x]]',
    'modId="minecraft"',
    'side="CLIENT" # só o jogador'
  ].join('\n')
  assert.equal(tomlSoCliente(cliente), true)
  assert.deepEqual(modSoCliente(base({ toml: cliente })), { tipo: 'marcado', onde: 'mods.toml' })
  // Um lado BOTH (ou sem side) não é só cliente.
  assert.equal(tomlSoCliente(cliente.replace('side="CLIENT" # só o jogador', 'side="BOTH"')), false)
  assert.equal(tomlSoCliente('[[mods]]\nmodId="x"\n[[dependencies.x]]\nmodId="minecraft"'), false)
  // Dependência de outro mod com side CLIENT não conta.
  assert.equal(tomlSoCliente('[[dependencies.x]]\nmodId="jei"\nside="CLIENT"'), false)
})

test('Forge antigo: @Mod com clientSideOnly = true marca; false ou sem o campo não', () => {
  assert.deepEqual(modSoCliente(base({ classes: [classe('a', true)] })), {
    tipo: 'marcado',
    onde: '@Mod'
  })
  assert.equal(modSoCliente(base({ classes: [classe('a', false)] })), null)
  assert.equal(modSoCliente(base({ classes: [classe('a', undefined)] })), null)
  // Dois mods no mesmo arquivo: só conta se todos são só cliente.
  assert.equal(
    modSoCliente(base({ classes: [classe('a', true, 'A'), classe('b', false, 'B')] })),
    null
  )
})

test('lista: acha pelo id do mcmod.info, pelo @Mod, pela classe principal e pelo nome do arquivo', () => {
  assert.deepEqual(modSoCliente(base({ idsMcmod: ['ResourceLoader'] })), {
    tipo: 'lista',
    id: 'resourceloader',
    nome: 'Resource Loader'
  })
  assert.equal(
    modSoCliente(base({ classes: [classe('DamageIndicatorsMod', false)] }))?.tipo,
    'lista'
  )
  assert.equal(
    modSoCliente(
      base({ classes: [classe('outro', false, 'tr7zw.entityculling.EntityCullingMod')] })
    )?.tipo,
    'lista'
  )
  assert.equal(modSoCliente(base({ arquivo: 'Resource Loader.jar' }))?.tipo, 'lista')
})

test('lista: mod comum de servidor não entra, nem pelo nome do arquivo quando o id é de outro mod', () => {
  assert.equal(modSoCliente(base({ arquivo: 'Chisel2.jar', idsMcmod: ['chisel'] })), null)
  assert.equal(modSoCliente(base({ arquivo: 'Iron Chest.jar', idsMcmod: ['IronChest'] })), null)
  // O nome do arquivo só vale quando o jar não deixa ler nenhum id.
  assert.equal(
    modSoCliente(base({ arquivo: 'resourceloader-fake.jar', idsMcmod: ['outro'] })),
    null
  )
})

test('lista: cada entrada diz onde foi conferida e não repete id', () => {
  const ids = MODS_SO_CLIENTE.map((m) => m.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const m of MODS_SO_CLIENTE) {
    assert.match(m.id, /^[a-z0-9_]+$/, m.id)
    assert.ok(m.confirmado.length > 20, m.id)
    assert.ok(m.nome && m.classe.includes('.'), m.id)
  }
})

// Passo 77: "Transformar em servidor" separa os mods da instalação em três: precisa no servidor,
// só do jogador e não deu para saber.
test('lado do mod: só do jogador quando o arquivo ou a lista marca', () => {
  assert.equal(
    ladoDoMod(base({ fabric: JSON.stringify({ id: 'x', environment: 'client' }) })),
    'jogador'
  )
  assert.equal(ladoDoMod(base({ arquivo: 'EntityCulling-1.6.jar' })), 'jogador')
})

test('lado do mod: servidor quando o arquivo se descreve e não diz que é só do jogador', () => {
  assert.equal(
    ladoDoMod(base({ fabric: JSON.stringify({ id: 'x', environment: '*' }) })),
    'servidor'
  )
  assert.equal(ladoDoMod(base({ fabric: JSON.stringify({ id: 'x' }) })), 'servidor') // padrão do Fabric: "*"
  assert.equal(
    ladoDoMod(base({ fabric: JSON.stringify({ id: 'x', environment: 'server' }) })),
    'servidor'
  )
  assert.equal(
    ladoDoMod(base({ quilt: JSON.stringify({ quilt_loader: { id: 'x' } }) })),
    'servidor'
  )
  assert.equal(ladoDoMod(base({ toml: '[[mods]]\nmodId="x"' })), 'servidor')
  assert.equal(ladoDoMod(base({ idsMcmod: ['velho'] })), 'servidor')
})

test('lado do mod: sem nada legível, não deu para saber', () => {
  assert.equal(ladoDoMod(base()), 'incerto')
  assert.equal(ladoDoMod(base({ fabric: '{ quebrado' })), 'incerto')
})
