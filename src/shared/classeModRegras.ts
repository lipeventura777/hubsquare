// Leitura mínima de um arquivo .class (só o que o app precisa): as anotações da classe, para saber
// se o @Mod do Forge antigo (1.7.10 a 1.12.2) declara `clientSideOnly = true`. Regras puras: recebe
// os bytes, devolve dados, nunca mexe em disco.

export interface AnotacaoDaClasse {
  tipo: string // ex.: "Lcpw/mods/fml/common/Mod;"
  elementos: Record<string, string | number | boolean> // só valores simples (texto, número, sim/não)
}

export interface ClasseLida {
  anotacoes: AnotacaoDaClasse[]
  // Textos do constant pool (nomes de classes, métodos e anotações citados no arquivo).
  textos: string[]
}

class Leitor {
  pos = 0
  b: Uint8Array
  constructor(b: Uint8Array) {
    this.b = b
  }
  u1(): number {
    if (this.pos >= this.b.length) throw new Error('arquivo cortado')
    return this.b[this.pos++]
  }
  u2(): number {
    return (this.u1() << 8) | this.u1()
  }
  u4(): number {
    return ((this.u2() << 16) | this.u2()) >>> 0
  }
  pular(n: number): void {
    if (this.pos + n > this.b.length) throw new Error('arquivo cortado')
    this.pos += n
  }
}

type Constante = { tag: number; texto?: string; valor?: number }

// Devolve null se não for uma classe Java legível (o arquivo pode estar estragado ou ser outra coisa).
export function lerClasse(bytes: Uint8Array): ClasseLida | null {
  try {
    const l = new Leitor(bytes)
    if (l.u4() !== 0xcafebabe) return null
    l.pular(4) // versão
    const total = l.u2()
    const pool: Constante[] = [{ tag: 0 }]
    const decoder = new TextDecoder('utf-8')
    // Tamanho do que vem depois da tag, para as constantes que o app não usa.
    const PULAR: Record<number, number> = {
      4: 4, // Float
      7: 2, // Class
      8: 2, // String
      9: 4, // Fieldref
      10: 4, // Methodref
      11: 4, // InterfaceMethodref
      12: 4, // NameAndType
      15: 3, // MethodHandle
      16: 2, // MethodType
      17: 4, // Dynamic
      18: 4, // InvokeDynamic
      19: 2, // Module
      20: 2 // Package
    }
    for (let i = 1; i < total; i++) {
      const tag = l.u1()
      if (tag === 1) {
        const n = l.u2()
        const ini = l.pos
        l.pular(n)
        pool[i] = { tag, texto: decoder.decode(bytes.subarray(ini, ini + n)) }
      } else if (tag === 3) {
        pool[i] = { tag, valor: l.u4() | 0 }
      } else if (tag === 5 || tag === 6) {
        l.pular(8)
        pool[i] = { tag }
        pool[++i] = { tag: 0 } // Long e Double ocupam dois lugares
      } else if (PULAR[tag] !== undefined) {
        l.pular(PULAR[tag])
        pool[i] = { tag }
      } else return null
    }
    const texto = (i: number): string => pool[i]?.texto ?? ''
    l.pular(6) // acesso, esta classe, super
    l.pular(l.u2() * 2) // interfaces
    for (let membro = 0; membro < 2; membro++) {
      // campos e métodos: acesso, nome, descritor e atributos
      for (let n = l.u2(); n > 0; n--) {
        l.pular(6)
        for (let a = l.u2(); a > 0; a--) {
          l.pular(2)
          l.pular(l.u4())
        }
      }
    }
    const anotacoes: AnotacaoDaClasse[] = []
    for (let a = l.u2(); a > 0; a--) {
      const nome = texto(l.u2())
      const tamanho = l.u4()
      const fim = l.pos + tamanho
      if (nome === 'RuntimeVisibleAnnotations' || nome === 'RuntimeInvisibleAnnotations') {
        for (let n = l.u2(); n > 0; n--) anotacoes.push(lerAnotacao(l, pool))
      }
      l.pos = fim
    }
    return {
      anotacoes,
      textos: pool.flatMap((c) => (c.texto !== undefined ? [c.texto] : []))
    }
  } catch {
    // Arquivo cortado ou que não segue o formato: quem chamou trata como "classe ilegível".
    return null
  }
}

function lerAnotacao(l: Leitor, pool: Constante[]): AnotacaoDaClasse {
  const tipo = pool[l.u2()]?.texto ?? ''
  const elementos: AnotacaoDaClasse['elementos'] = {}
  for (let n = l.u2(); n > 0; n--) {
    const nome = pool[l.u2()]?.texto ?? ''
    const valor = lerElemento(l, pool)
    if (valor !== undefined) elementos[nome] = valor
  }
  return { tipo, elementos }
}

// Valor simples do elemento, ou undefined para o que o app não usa (listas, anotações dentro de anotações).
function lerElemento(l: Leitor, pool: Constante[]): string | number | boolean | undefined {
  const tag = String.fromCharCode(l.u1())
  if (tag === 'Z') return (pool[l.u2()]?.valor ?? 0) !== 0
  if ('BCIS'.includes(tag)) return pool[l.u2()]?.valor ?? 0
  if ('JFD'.includes(tag)) return (l.u2(), undefined)
  if (tag === 's') return pool[l.u2()]?.texto ?? ''
  if (tag === 'e') return (l.u2(), pool[l.u2()]?.texto ?? '')
  if (tag === 'c') return (l.u2(), undefined)
  if (tag === '@') return (lerAnotacao(l, pool), undefined)
  if (tag === '[') {
    for (let n = l.u2(); n > 0; n--) lerElemento(l, pool)
    return undefined
  }
  throw new Error('elemento desconhecido')
}

// @Mod do Forge: 1.7.10 usa cpw.mods.fml, de 1.8 a 1.12.2 usa net.minecraftforge.fml.
const TIPOS_MOD = ['Lcpw/mods/fml/common/Mod;', 'Lnet/minecraftforge/fml/common/Mod;']

export interface ModDaClasse {
  modid: string
  soCliente: boolean
}

// A classe tem a anotação @Mod? Devolve o id e se ela declara clientSideOnly = true.
export function modDaClasse(c: ClasseLida): ModDaClasse | null {
  const a = c.anotacoes.find((x) => TIPOS_MOD.includes(x.tipo))
  if (!a) return null
  return {
    modid: typeof a.elementos.modid === 'string' ? a.elementos.modid : '',
    soCliente: a.elementos.clientSideOnly === true
  }
}
