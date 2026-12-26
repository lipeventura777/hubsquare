import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ficaDeFora,
  lerIni,
  lerInstanciaCurseForge,
  lerInstanciaMmc,
  lerLinhaModrinth,
  nomeLivre
} from '../src/shared/importarLauncherRegras.ts'

// Passo 78: o que os outros launchers gravam em disco vira o mesmo resumo de instalação.

const pack = (...c: [string, string | undefined, object?][]): string =>
  JSON.stringify({
    formatVersion: 1,
    components: c.map(([uid, version, mais]) => ({ uid, version, ...mais }))
  })
const MC: [string, string] = ['net.minecraft', '1.21.1']

test('INI: com e sem [General], aspas, barras, acentos em \\x e outras seções', () => {
  assert.deepEqual(
    {
      ...lerIni(
        '[General]\r\nConfigVersion=1.3\r\nname="Mapa; do Z\\xe9"\r\n[UI]\r\nname=outro\r\n'
      )
    },
    { ConfigVersion: '1.3', name: 'Mapa; do Zé' }
  )
  assert.deepEqual(
    { ...lerIni('InstanceDir=D:\\\\Jogos\\\\inst\n; nota\n# nota\nsem igual\niconKey=a=b') },
    {
      InstanceDir: 'D:\\Jogos\\inst',
      iconKey: 'a=b'
    }
  )
  assert.equal(lerIni('__proto__=x').__proto__, 'x') // chave de fora não mexe no protótipo
})

test('Prism e MultiMC: os quatro loaders do app e a versão exata', () => {
  const le = (p: string): unknown => {
    const { loader, versao, versaoLoader, motivo } = lerInstanciaMmc('name=Um', p, 'pasta')
    return [loader, versao, versaoLoader, motivo]
  }
  assert.deepEqual(le(pack(MC)), ['vanilla', '1.21.1', null, null])
  assert.deepEqual(le(pack(MC, ['net.fabricmc.fabric-loader', '0.16.5'])), [
    'fabric',
    '1.21.1',
    '0.16.5',
    null
  ])
  assert.deepEqual(le(pack(MC, ['net.neoforged', '21.1.80'])), [
    'neoforge',
    '1.21.1',
    '21.1.80',
    null
  ])
  assert.deepEqual(le(pack(['net.minecraft', '1.20.1'], ['net.minecraftforge', '47.2.0'])), [
    'forge',
    '1.20.1',
    '47.2.0',
    null
  ])
})

test('Prism e MultiMC: o que não dá para importar diz o motivo', () => {
  const motivo = (p: string): unknown => lerInstanciaMmc('name=Um', p, 'pasta').motivo
  assert.equal(motivo(pack(MC, ['org.quiltmc.quilt-loader', '0.26.0'])), 'quilt')
  assert.equal(motivo(pack(MC, ['com.mumfrey.liteloader', '1.12.2'])), 'loader')
  assert.equal(
    motivo(pack(['net.minecraft', '1.6.4'], ['net.minecraftforge', '9.11.1.1345'])),
    'forgeAntigo'
  )
  assert.equal(motivo(pack(['net.fabricmc.fabric-loader', '0.16.5'])), 'estragado')
  assert.equal(motivo(pack(MC, ['net.minecraftforge', '1.0/../../x'])), 'estragado')
  assert.equal(motivo('{'), 'estragado')
  assert.equal(motivo('null'), 'estragado')
  assert.equal(motivo('{"components":[null,3]}'), 'estragado')
  // Loader desligado na instância: ela abre sem ele.
  assert.equal(motivo(pack(MC, ['org.quiltmc.quilt-loader', '0.26.0', { disabled: true }])), null)
})

test('Prism: pack do Modrinth vira origem modpack; os outros, do zero', () => {
  const cfg = (tipo: string, id: string): string =>
    `[General]\nname=Meu\nManagedPack=true\nManagedPackType=${tipo}\nManagedPackID=${id}\nManagedPackVersionID=vv11\nManagedPackName=Pack Bom`
  assert.deepEqual(lerInstanciaMmc(cfg('modrinth', 'aa11'), pack(MC), 'p').origem, {
    tipo: 'modpack',
    projetoId: 'aa11',
    versaoId: 'vv11',
    nomePack: 'Pack Bom'
  })
  assert.deepEqual(lerInstanciaMmc(cfg('flame', '123'), pack(MC), 'p').origem, { tipo: 'zero' })
  assert.deepEqual(lerInstanciaMmc(cfg('modrinth', '../x'), pack(MC), 'p').origem, { tipo: 'zero' })
  assert.deepEqual(
    lerInstanciaMmc(cfg('modrinth', 'aa11').replace('true', 'false'), pack(MC), 'p').origem,
    { tipo: 'zero' }
  )
})

test('nome: o do launcher, cortado em 48, ou o da pasta', () => {
  assert.equal(lerInstanciaMmc('name=', pack(MC), 'Da Pasta').nome, 'Da Pasta')
  assert.equal(lerInstanciaMmc(`name=${'a'.repeat(80)}`, pack(MC), 'p').nome.length, 48)
  assert.equal(nomeLivre('Um', ['Dois']), 'Um')
  assert.equal(nomeLivre('Um', ['um', 'Um (2)']), 'Um (3)')
  assert.equal(nomeLivre('a'.repeat(48), ['a'.repeat(48)]), `${'a'.repeat(44)} (2)`)
})

test('CurseForge: as formas de baseModLoader.name', () => {
  const le = (gameVersion: string, loader: string | null): unknown => {
    const r = lerInstanciaCurseForge(
      JSON.stringify({ name: 'CF', gameVersion, baseModLoader: loader && { name: loader } }),
      'p'
    )
    return r.motivo ?? [r.loader, r.versao, r.versaoLoader]
  }
  assert.deepEqual(le('1.20.1', 'forge-47.2.0'), ['forge', '1.20.1', '47.2.0'])
  assert.deepEqual(le('1.20.1', 'fabric-0.15.7-1.20.1'), ['fabric', '1.20.1', '0.15.7'])
  assert.deepEqual(le('1.20.1', 'neoforge-1.20.1-47.1.100'), ['neoforge', '1.20.1', '47.1.100'])
  assert.deepEqual(le('1.21.1', 'neoforge-21.1.1'), ['neoforge', '1.21.1', '21.1.1'])
  assert.deepEqual(le('1.21.1', null), ['vanilla', '1.21.1', null])
  assert.equal(le('1.20.1', 'quilt-0.26.0-1.20.1'), 'quilt')
  assert.equal(le('1.20.1', 'forge-'), 'estragado')
  assert.equal(le('1.20.1', 'outro-1'), 'loader')
  assert.equal(lerInstanciaCurseForge('[]', 'p').motivo, 'estragado')
  // Loader ilegível não vira vanilla: os mods podem precisar dele.
  const semNome = '{"gameVersion":"1.21.1","baseModLoader":{"name":123}}'
  assert.equal(lerInstanciaCurseForge(semNome, 'p').motivo, 'estragado')
  assert.equal(lerInstanciaCurseForge('\uFEFF{"gameVersion":"1.21.1"}', 'p').motivo, null)
})

test('Modrinth: a linha do banco, com e sem pack', () => {
  const linha = {
    path: 'Meu Perfil',
    name: 'Meu',
    versao: '1.21.1',
    loader: 'fabric',
    versaoLoader: '0.16.5',
    projeto: 'aa11',
    versaoPack: 'vv11'
  }
  const r = lerLinhaModrinth(linha)
  assert.deepEqual([r.nome, r.loader, r.versaoLoader, r.motivo], ['Meu', 'fabric', '0.16.5', null])
  assert.deepEqual(r.origem, {
    tipo: 'modpack',
    projetoId: 'aa11',
    versaoId: 'vv11',
    nomePack: 'Meu'
  })
  assert.deepEqual(lerLinhaModrinth({ ...linha, versaoPack: null }).origem, { tipo: 'zero' })
  assert.equal(lerLinhaModrinth({ ...linha, loader: 'vanilla', versaoLoader: null }).motivo, null)
  assert.equal(lerLinhaModrinth({ ...linha, loader: 'quilt' }).motivo, 'quilt')
  assert.equal(lerLinhaModrinth({ ...linha, versao: null }).motivo, 'estragado')
})

test('o que fica de fora da cópia', () => {
  for (const p of [
    'logs',
    'crash-reports',
    'saves/Mundo/session.lock',
    'minecraftinstance.json',
    'hubsquare-instalacao.json'
  ])
    assert.equal(ficaDeFora(p), true, p)
  for (const p of ['mods/a.jar.disabled', 'config/logs', 'options.txt', 'servers.dat', 'saves'])
    assert.equal(ficaDeFora(p), false, p)
})
