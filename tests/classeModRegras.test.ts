import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerClasse, modDaClasse } from '../src/shared/classeModRegras.ts'
import { classeComMod } from './classeModFalsa.ts'

// Leitura do .class do Forge antigo (1.7.10 a 1.12.2): o @Mod, o id e o clientSideOnly.
// O arquivo de teste é montado byte a byte (um .class mínimo com só uma anotação na classe).

test('lê o @Mod do 1.7.10 e vê o clientSideOnly = true', () => {
  const c = lerClasse(classeComMod('Lcpw/mods/fml/common/Mod;', 'exemplo', true))
  assert.ok(c)
  assert.deepEqual(modDaClasse(c), { modid: 'exemplo', soCliente: true })
})

test('lê o @Mod do 1.8 em diante (net.minecraftforge.fml)', () => {
  const c = lerClasse(classeComMod('Lnet/minecraftforge/fml/common/Mod;', 'outro', true))
  assert.deepEqual(modDaClasse(c!), { modid: 'outro', soCliente: true })
})

test('clientSideOnly = false, ou sem o campo, não é só cliente', () => {
  for (const v of [false, undefined]) {
    const c = lerClasse(classeComMod('Lcpw/mods/fml/common/Mod;', 'ambos', v))
    assert.deepEqual(modDaClasse(c!), { modid: 'ambos', soCliente: false })
  }
})

test('outra anotação na classe não é um mod', () => {
  const c = lerClasse(classeComMod('Ljava/lang/Deprecated;', 'x', true))
  assert.equal(modDaClasse(c!), null)
})

test('arquivo que não é .class, vazio ou cortado volta null e não quebra', () => {
  assert.equal(lerClasse(Buffer.from('não sou um .class')), null)
  assert.equal(lerClasse(Buffer.alloc(0)), null)
  const inteiro = classeComMod('Lcpw/mods/fml/common/Mod;', 'exemplo', true)
  assert.equal(lerClasse(inteiro.subarray(0, inteiro.length - 6)), null)
})
