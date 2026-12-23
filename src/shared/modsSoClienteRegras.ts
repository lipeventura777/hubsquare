import type { ClasseLida } from './classeModRegras'
import { modDaClasse } from './classeModRegras'

// Mods que só servem para o jogador. Alguns modpacks põem esses mods em overrides/mods, que o app
// copia inteiro para o servidor, e o servidor trava ao ligar (eles chamam classes que só existem no
// jogo). O app não copia para o servidor o que o próprio arquivo marca como só cliente e o que está
// na lista abaixo. O jogador continua com tudo: a instalação dele recebe os overrides de sempre.

export interface ModSoCliente {
  id: string // id do mod (minúsculo), o que o mcmod.info e o @Mod chamam de modid
  nome: string
  classe: string // classe principal (a do @Mod)
  arquivo: RegExp // nome do .jar, para quando o arquivo não deixa ler o id
  // Onde foi conferido: o arquivo e o que se vê dentro dele.
  confirmado: string
}

// Todos de Forge 1.7.10, sem `clientSideOnly` no @Mod (a opção só aparece nos mods mais novos).
// Em todos, a classe principal usa classes de `net.minecraft.client` direto, sem @SidedProxy, e no
// servidor ela nem carrega. Nos sete últimos a página do Modrinth também marca "servidor: sem
// suporte".
export const MODS_SO_CLIENTE: ModSoCliente[] = [
  {
    id: 'resourceloader',
    nome: 'Resource Loader',
    classe: 'lumien.resourceloader.ResourceLoader',
    arquivo: /^resource[ _-]?loader/i,
    confirmado:
      'Resource Loader.jar (1.2, pack Naruto Storm Online): o @Mod usa net.minecraft.client.Minecraft e as classes de leitura de recursos implementam IResourcePack, sem @SidedProxy.'
  },
  {
    id: 'damageindicatorsmod',
    nome: 'Damage Indicators',
    classe: 'DamageIndicatorsMod.DIMod',
    arquivo: /^damage[ _-]?indicators/i,
    confirmado:
      'Damage Indicators.jar (3.2.0, pack Naruto Storm Online): DIEventBus e Tools usam net.minecraft.client.Minecraft sem @SideOnly, e o @Mod declara acceptableRemoteVersions = "*".'
  },
  {
    id: 'entityculling',
    nome: 'Entity Culling',
    classe: 'tr7zw.entityculling.EntityCullingMod',
    arquivo: /^entityculling/i,
    confirmado:
      'entityculling-1.6.4-mc1.7.10.jar: o @Mod usa 6 classes de net.minecraft.client, sem proxy.'
  },
  {
    id: 'ias',
    nome: 'In-Game Account Switcher',
    classe: 'the_fireplace.ias.IAS',
    arquivo: /^in-?game-?account-?switcher/i,
    confirmado:
      'InGameAccountSwitcher-Forge-1.7-8.0.1.jar: o @Mod usa 14 classes de net.minecraft.client, sem proxy.'
  },
  {
    id: 'searchonmcmod',
    nome: 'Search on MCMOD',
    classe: 'com.yshs.searchonmcmod.SearchOnMcmod',
    arquivo: /^searchonmcmod/i,
    confirmado:
      'searchonmcmod-forge-1.7.10-0.1.2.jar: o @Mod usa 5 classes de net.minecraft.client, sem proxy.'
  },
  {
    id: 'smartparticles',
    nome: 'Smart Particles',
    classe: 'sp.SPMod',
    arquivo: /^smart[ _-]?particles/i,
    confirmado:
      'smart_particles+mc1.7.10-7.10.9a-Forge.jar: o @Mod usa 18 classes de net.minecraft.client, sem proxy.'
  },
  {
    id: 'namepain',
    nome: 'Name Pain',
    classe: 'naqaden.namepain.NamePain',
    arquivo: /^namepain/i,
    confirmado:
      'namepain-1.5.1 forge-1.7.10.jar: o @Mod usa 3 classes de net.minecraft.client, sem proxy.'
  },
  {
    id: 'ears',
    nome: 'Ears',
    classe: 'com.unascribed.ears.Ears',
    arquivo: /^ears-/i,
    confirmado:
      'ears-forge-1.7-1.4.7.jar: o @Mod usa 25 classes de net.minecraft.client, sem proxy.'
  },
  {
    id: 'modernsplash',
    nome: 'Modern Splash',
    classe: 'gkappa.modernsplash.ModernSplash',
    arquivo: /^modernsplash/i,
    confirmado: 'modernsplash-1.3.1.jar: o @Mod usa 9 classes de net.minecraft.client, sem proxy.'
  }
]

// O que se lê de dentro do .jar (feito pelo processo principal, que abre o arquivo).
export interface SinaisDoMod {
  arquivo: string // nome do .jar
  fabric?: string | null // fabric.mod.json
  quilt?: string | null // quilt.mod.json
  toml?: string | null // META-INF/mods.toml ou neoforge.mods.toml
  idsMcmod: string[] // modids do mcmod.info (Forge antigo)
  classes: { classe: string; lida: ClasseLida }[] // as classes do .jar que o app conseguiu ler
}

export type MotivoSoCliente =
  | { tipo: 'marcado'; onde: 'fabric.mod.json' | 'quilt.mod.json' | 'mods.toml' | '@Mod' }
  | { tipo: 'lista'; id: string; nome: string }

function json(texto: string | null | undefined): Record<string, unknown> | null {
  if (!texto) return null
  try {
    const d = JSON.parse(texto)
    return d && typeof d === 'object' ? d : null
  } catch {
    // arquivo quebrado: sem essa marca
    return null
  }
}

// Forge e NeoForge novos: quem só roda no jogador diz `side = "CLIENT"` nas dependências do
// minecraft e do próprio loader. Os blocos [[dependencies.<id>]] são lidos linha a linha.
export function tomlSoCliente(toml: string): boolean {
  const lados: string[] = []
  let dentro = false
  let modId = ''
  let lado = 'BOTH'
  const fechar = (): void => {
    if (dentro && ['minecraft', 'forge', 'neoforge'].includes(modId.toLowerCase())) lados.push(lado)
    dentro = false
    modId = ''
    lado = 'BOTH'
  }
  for (const bruta of toml.split(/\r?\n/)) {
    const l = bruta.replace(/#.*$/, '').trim()
    if (/^\[\[?dependencies\./.test(l)) {
      fechar()
      dentro = true
    } else if (/^\[/.test(l)) fechar()
    else if (dentro) {
      const m = /^(modId|side)\s*=\s*["']([^"']+)["']/.exec(l)
      if (m?.[1] === 'modId') modId = m[2]
      if (m?.[1] === 'side') lado = m[2].toUpperCase()
    }
  }
  fechar()
  return lados.length > 0 && lados.every((x) => x === 'CLIENT')
}

// O mod é só do jogador? Primeiro o que o próprio arquivo marca (Fabric, Quilt, Forge novo e o
// @Mod com clientSideOnly), depois a lista conhecida (por id, classe principal ou nome do arquivo).
export function modSoCliente(s: SinaisDoMod): MotivoSoCliente | null {
  if (json(s.fabric)?.environment === 'client') return { tipo: 'marcado', onde: 'fabric.mod.json' }
  const quilt = json(s.quilt)?.minecraft as { environment?: unknown } | undefined
  if (quilt?.environment === 'client') return { tipo: 'marcado', onde: 'quilt.mod.json' }
  if (s.toml && tomlSoCliente(s.toml)) return { tipo: 'marcado', onde: 'mods.toml' }

  const mods = s.classes.flatMap((c) => {
    const m = modDaClasse(c.lida)
    return m ? [{ ...m, classe: c.classe }] : []
  })
  // Vários @Mod no mesmo arquivo: só conta se todos dizem clientSideOnly.
  if (mods.length > 0 && mods.every((m) => m.soCliente)) return { tipo: 'marcado', onde: '@Mod' }

  const ids = new Set([...s.idsMcmod, ...mods.map((m) => m.modid)].map((i) => i.toLowerCase()))
  const classes = new Set(mods.map((m) => m.classe))
  for (const c of MODS_SO_CLIENTE) {
    if (ids.has(c.id) || classes.has(c.classe) || (ids.size === 0 && c.arquivo.test(s.arquivo)))
      return { tipo: 'lista', id: c.id, nome: c.nome }
  }
  return null
}

// Passo 77: de que lado o mod precisa estar. "jogador": só do jogador (modSoCliente). "servidor":
// o arquivo se descreve (Fabric, Quilt, mods.toml ou mcmod.info) e não diz que é só do jogador; no
// Fabric e no Quilt, sem o campo vale "*" (os dois lados). "incerto": nada legível no .jar.
export function ladoDoMod(s: SinaisDoMod): 'servidor' | 'jogador' | 'incerto' {
  if (modSoCliente(s)) return 'jogador'
  const descreve =
    json(s.fabric) !== null || json(s.quilt) !== null || !!s.toml || s.idsMcmod.length > 0
  return descreve ? 'servidor' : 'incerto'
}
