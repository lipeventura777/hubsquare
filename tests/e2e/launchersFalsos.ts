import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pngDeTeste } from './apoio'
import { levelDat } from './mundosFalsos'
import { MC } from './simulado'

// Passo 78: Prism, MultiMC, CurseForge App e Modrinth App de mentira, no formato de cada um. Tudo
// dentro da pasta do teste: nada olha os launchers deste PC.

export function gravar(raiz: string, arquivos: Record<string, string | Buffer>): void {
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(raiz, nome)), { recursive: true })
    writeFileSync(join(raiz, nome), conteudo)
  }
}

export const packMmc = (minecraft: string, loader?: [string, string]): string =>
  JSON.stringify({
    formatVersion: 1,
    components: [
      { uid: 'net.minecraft', version: minecraft },
      ...(loader ? [{ uid: loader[0], version: loader[1] }] : [])
    ]
  })

export const FABRIC = 'net.fabricmc.fabric-loader'

// Prism com as instâncias em outra pasta (InstanceDir absoluto).
export function prismFalso(p: string): { raiz: string; instancias: string } {
  const raiz = join(p, 'appData', 'PrismLauncher')
  const instancias = join(p, 'outro disco', 'instancias')
  gravar(raiz, {
    'prismlauncher.cfg': `[General]\nInstanceDir=${instancias.replace(/\\/g, '/')}\n`,
    'accounts.json': '{"segredo":"nunca lido"}',
    'icons/meu_icone.png': pngDeTeste()
  })
  gravar(instancias, {
    'aventura/instance.cfg':
      '[General]\nConfigVersion=1.3\nname=Aventura no Prism\niconKey=meu_icone\nJvmArgs=-Dperigo=1\nPreLaunchCommand=calc.exe\nManagedPack=true\nManagedPackType=modrinth\nManagedPackID=aa11\nManagedPackVersionID=vv11\nManagedPackName=Pack Bom\n',
    'aventura/mmc-pack.json': packMmc(MC, [FABRIC, '0.16.5']),
    'aventura/minecraft/mods/um.jar': 'mod um',
    'aventura/minecraft/mods/dois.jar.disabled': 'mod dois',
    'aventura/minecraft/config/um.toml': 'a=1',
    'aventura/minecraft/options.txt': 'fov:0.5',
    'aventura/minecraft/servers.dat': 'servidores',
    'aventura/minecraft/screenshots/a.png': pngDeTeste(),
    'aventura/minecraft/logs/latest.log': 'registro',
    'aventura/minecraft/crash-reports/x.txt': 'erro',
    'aventura/minecraft/saves/Mundo do Prism/level.dat': levelDat({
      nome: 'Mundo do Prism',
      versao: MC,
      modo: 0,
      jogado: Date.UTC(2026, 10, 20),
      semente: 42n
    }),
    'aventura/minecraft/saves/Mundo do Prism/session.lock': '☃',
    // As duas pastas existem: vale minecraft/.
    'aventura/.minecraft/errada.txt': 'esta não vem',
    'antiga/instance.cfg': 'name=Pasta antiga\n',
    'antiga/mmc-pack.json': packMmc(MC),
    'antiga/.minecraft/options.txt': 'fov:0.1',
    'quilt/instance.cfg': 'name=De Quilt\n',
    'quilt/mmc-pack.json': packMmc(MC, ['org.quiltmc.quilt-loader', '0.26.0']),
    'quilt/minecraft/options.txt': '',
    'velha/instance.cfg': 'name=Forge velho\n',
    'velha/mmc-pack.json': packMmc('1.6.4', ['net.minecraftforge', '9.11.1.1345']),
    'velha/minecraft/options.txt': '',
    'desconhecida/instance.cfg': 'name=Snapshot estranho\n',
    'desconhecida/mmc-pack.json': packMmc('99w99z'),
    'desconhecida/minecraft/options.txt': '',
    'quebrada/instance.cfg': 'name=Arquivo quebrado\n',
    'quebrada/mmc-pack.json': '{ "components": [',
    'quebrada/minecraft/options.txt': '',
    'grande demais/instance.cfg': Buffer.alloc(33 * 1024 * 1024, 'a'),
    'fora/compartilhada/x.txt': 'de outra pasta'
  })
  symlinkSync(
    join(instancias, 'fora', 'compartilhada'),
    join(instancias, 'aventura', 'minecraft', 'resourcepacks'),
    'junction'
  )
  symlinkSync(join(instancias, 'antiga'), join(instancias, 'atalho'), 'junction')
  return { raiz, instancias }
}

export function curseForgeFalso(p: string): string {
  const raiz = join(p, 'home', 'curseforge', 'minecraft', 'Instances')
  gravar(raiz, {
    'Pack CF/minecraftinstance.json': JSON.stringify({
      name: 'Pack do CurseForge',
      gameVersion: MC,
      baseModLoader: { name: `fabric-0.15.7-${MC}` }
    }),
    'Pack CF/mods/cf.jar': 'mod cf',
    'Pack CF/options.txt': 'fov:0.2'
  })
  return raiz
}

// O banco fica com linhas só no app.db-wal, como com o Modrinth App aberto. Os perfis são "somente
// leitura", como os arquivos que o launcher materializa.
export function modrinthFalso(
  p: string,
  esquema: 'novo' | 'antigo' | 'futuro',
  raiz = join(p, 'appData', 'ModrinthApp')
): string {
  gravar(join(raiz, 'profiles', 'Meu Perfil'), {
    'mods/mr.jar': 'mod mr',
    'options.txt': 'fov:0.3'
  })
  gravar(join(raiz, 'fora dos perfis'), { 'dentro/x.txt': 'não pode aparecer' })
  symlinkSync(join(raiz, 'fora dos perfis'), join(raiz, 'profiles', 'ponte'), 'junction')
  chmodSync(join(raiz, 'profiles', 'Meu Perfil', 'mods', 'mr.jar'), 0o444)
  const tmp = mkdtempSync(join(tmpdir(), 'hubsquare-e2e-db-'))
  const b = new DatabaseSync(join(tmp, 'app.db'))
  b.exec('PRAGMA journal_mode=WAL; CREATE TABLE settings (custom_dir TEXT);')
  b.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  if (esquema === 'novo') {
    b.exec(`CREATE TABLE instances (id TEXT, path TEXT, name TEXT, icon_path TEXT, applied_content_set_id TEXT);
      CREATE TABLE instance_content_sets (id TEXT, instance_id TEXT, game_version TEXT, loader TEXT, loader_version TEXT);
      CREATE TABLE instance_links (instance_id TEXT, modrinth_project_id TEXT, modrinth_version_id TEXT);
      INSERT INTO instances VALUES ('i1','Meu Perfil','Perfil do Modrinth',NULL,'c1'),
        ('i2','../fora dos perfis','Fuga',NULL,'c1'), ('i3','ponte/dentro','Pela ponte',NULL,'c1');
      INSERT INTO instance_content_sets VALUES ('c1','i1','${MC}','fabric','0.16.5');
      INSERT INTO instance_links VALUES ('i1','bb22','vv22');`)
  } else if (esquema === 'antigo') {
    b.exec(`CREATE TABLE profiles (path TEXT, name TEXT, icon_path TEXT, game_version TEXT, mod_loader TEXT,
        mod_loader_version TEXT, linked_project_id TEXT, linked_version_id TEXT);
      INSERT INTO profiles VALUES ('Meu Perfil','Perfil antigo',NULL,'${MC}','vanilla',NULL,NULL,NULL);`)
  } else b.exec('CREATE TABLE coisas_novas (id TEXT);')
  for (const n of ['app.db', 'app.db-wal']) copyFileSync(join(tmp, n), join(raiz, n))
  b.close()
  return raiz
}

// Tudo que há numa pasta: conteúdo, tamanho e data de cada arquivo, e os links sem seguir.
export function retrato(raiz: string): Record<string, string> {
  const r: Record<string, string> = {}
  const entrar = (dentro: string): void => {
    for (const nome of readdirSync(join(raiz, dentro))) {
      const rel = dentro ? `${dentro}/${nome}` : nome
      const s = lstatSync(join(raiz, rel))
      if (s.isDirectory()) {
        r[rel] = 'pasta'
        entrar(rel)
      } else if (s.isSymbolicLink()) r[rel] = 'link'
      else
        r[rel] = `${createHash('sha256')
          .update(readFileSync(join(raiz, rel)))
          .digest('hex')} ${s.mtimeMs} ${s.mode}`
    }
  }
  entrar('')
  return r
}
