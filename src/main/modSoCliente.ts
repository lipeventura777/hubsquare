import { existsSync } from 'fs'
import { mkdtemp, readFile, readdir, rm, stat } from 'fs/promises'
import { tmpdir } from 'os'
import { basename, join, relative } from 'path'
import { lerClasse, type ClasseLida } from '../shared/classeModRegras'
import {
  ladoDoMod,
  modSoCliente,
  type MotivoSoCliente,
  type SinaisDoMod
} from '../shared/modsSoClienteRegras'
import { tar } from './importarZip'

// Abre um .jar de mod e diz se ele só serve para o jogador (regras em
// shared/modsSoClienteRegras.ts). Só lê: o .jar nunca é alterado.

// shortcut: jar grande ou com milhares de classes não tem as classes lidas (só os arquivos de
// texto e a lista conhecida valem). Subir o limite se algum mod comum ficar de fora.
const MAX_BYTES = 40 * 1024 * 1024
const MAX_CLASSES = 5000

const lerMembro = async (
  jar: string,
  entradas: Set<string>,
  nome: string
): Promise<string | null> =>
  entradas.has(nome) ? tar(['-xOf', jar, nome]).catch(() => null) : null

// mcmod.info é uma lista, ou {modList: [...]}, ou {modListVersion, modList: [...]}.
function idsDoMcmod(texto: string | null): string[] {
  if (!texto) return []
  try {
    const d = JSON.parse(texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto)
    const lista = Array.isArray(d) ? d : Array.isArray(d?.modList) ? d.modList : []
    return lista.flatMap((m: { modid?: unknown }) =>
      typeof m?.modid === 'string' ? [m.modid] : []
    )
  } catch {
    // mcmod.info mal escrito é comum em mod antigo: sem ele, vale o resto
    return []
  }
}

export async function motivoSoCliente(caminho: string): Promise<MotivoSoCliente | null> {
  const sinais = await sinaisDoJar(caminho)
  return sinais ? modSoCliente(sinais) : null
}

// Passo 77: servidor, só do jogador ou não deu para saber (regra em ladoDoMod).
export async function ladoDoJar(caminho: string): Promise<'servidor' | 'jogador' | 'incerto'> {
  const sinais = await sinaisDoJar(caminho)
  return sinais ? ladoDoMod(sinais) : 'incerto'
}

// O que o .jar diz de si. null: o .jar não abre.
async function sinaisDoJar(caminho: string): Promise<SinaisDoMod | null> {
  let temporaria: string | null = null
  try {
    const s = await stat(caminho)
    const entradas = new Set(
      (await tar(['-tf', caminho])).split(/\r?\n/).map((e) => e.replaceAll('\\', '/'))
    )
    const classes = [...entradas].filter((e) => e.endsWith('.class') && !e.startsWith('META-INF/'))
    const lidas: { classe: string; lida: ClasseLida }[] = []
    if (s.size <= MAX_BYTES && classes.length > 0 && classes.length <= MAX_CLASSES) {
      temporaria = await mkdtemp(join(tmpdir(), 'hubsquare-jar-'))
      await tar(['-xf', caminho, '-C', temporaria, '*.class'])
      const itens = await readdir(temporaria, { recursive: true, withFileTypes: true })
      for (const i of itens) {
        if (!i.isFile() || !i.name.endsWith('.class')) continue
        const absoluto = join(i.parentPath, i.name)
        const lida = lerClasse(await readFile(absoluto))
        // Só as classes com anotação interessam (o @Mod); o resto não guarda memória.
        if (lida?.anotacoes.length) {
          const classe = relative(temporaria, absoluto)
            .replaceAll('\\', '/')
            .replace(/\.class$/, '')
          lidas.push({ classe: classe.replaceAll('/', '.'), lida })
        }
      }
    }
    return {
      arquivo: basename(caminho),
      fabric: await lerMembro(caminho, entradas, 'fabric.mod.json'),
      quilt: await lerMembro(caminho, entradas, 'quilt.mod.json'),
      toml:
        (await lerMembro(caminho, entradas, 'META-INF/neoforge.mods.toml')) ??
        (await lerMembro(caminho, entradas, 'META-INF/mods.toml')),
      idsMcmod: idsDoMcmod(await lerMembro(caminho, entradas, 'mcmod.info')),
      classes: lidas
    }
  } catch {
    // .jar quebrado ou que o tar não abre: sem dados, o app trata como "não sei" e copia como antes
    return null
  } finally {
    if (temporaria && existsSync(temporaria))
      await rm(temporaria, { recursive: true, force: true }).catch(() => {}) // pasta temporária; o Windows limpa o que sobrar
  }
}

// ---------- Modpacks: o que fica de fora da cópia para o servidor ----------

export interface Deixado {
  caminho: string // ex.: "mods/Resource Loader.jar"
  motivo: MotivoSoCliente
}

const MOD_DE_OVERRIDES = /^mods\/.+\.jar$/i

// Dos arquivos de overrides, tira os mods que só servem para o jogador. O que veio de
// `server-overrides` fica (o autor do pack escolheu pôr no servidor) e o que estava em `excluir`
// (mods que o app já pôs de lado) também não volta. `raiz` é o pack extraído.
export async function separarSoCliente(
  overrides: Map<string, string>,
  raiz: string,
  excluir: Set<string> = new Set()
): Promise<{ ficam: Map<string, string>; deixados: Deixado[] }> {
  const ficam = new Map<string, string>()
  const deixados: Deixado[] = []
  for (const [caminho, origem] of overrides) {
    const deServidor = relative(raiz, origem).replaceAll('\\', '/').startsWith('server-overrides/')
    if (!MOD_DE_OVERRIDES.test(caminho) || deServidor) {
      ficam.set(caminho, origem)
      continue
    }
    if (excluir.has(caminho)) continue
    const motivo = await motivoSoCliente(origem)
    if (motivo) deixados.push({ caminho, motivo })
    else ficam.set(caminho, origem)
  }
  return { ficam, deixados }
}
