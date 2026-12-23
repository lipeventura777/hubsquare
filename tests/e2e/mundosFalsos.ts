import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { prepararPlay } from './apoio'
import { MC } from './simulado'

// Passo 77: mundos do singleplayer de mentira (level.dat em NBT) para o e2e e as capturas da aba
// Mundos da instalação.

export const ID = 'd'.repeat(32)
export const SEMENTE = '-6174142842812112131' // passa de 2^53: só vale se a semente chegar como texto

// NBT mínimo, no formato do level.dat (gzip, raiz sem nome).
const texto = (s: string): Buffer => {
  const b = Buffer.from(s, 'utf8')
  const t = Buffer.alloc(2)
  t.writeUInt16BE(b.length)
  return Buffer.concat([t, b])
}
const tag = (tipo: number, nome: string, valor: Buffer): Buffer =>
  Buffer.concat([Buffer.from([tipo]), texto(nome), valor])
const int = (n: number): Buffer => {
  const b = Buffer.alloc(4)
  b.writeInt32BE(n)
  return b
}
const long = (n: bigint): Buffer => {
  const b = Buffer.alloc(8)
  b.writeBigInt64BE(n)
  return b
}
const FIM = Buffer.from([0])
const compound = (...filhos: Buffer[]): Buffer => Buffer.concat([...filhos, FIM])

export function levelDat(o: {
  nome: string
  versao: string
  modo: number
  jogado: number
  semente?: bigint
  sementeAntiga?: bigint
}): Buffer {
  const data = compound(
    tag(8, 'LevelName', texto(o.nome)),
    tag(10, 'Version', compound(tag(8, 'Name', texto(o.versao)))),
    tag(3, 'GameType', int(o.modo)),
    tag(4, 'LastPlayed', long(BigInt(o.jogado))),
    ...(o.semente !== undefined
      ? [tag(10, 'WorldGenSettings', compound(tag(4, 'seed', long(o.semente))))]
      : []),
    ...(o.sementeAntiga !== undefined ? [tag(4, 'RandomSeed', long(o.sementeAntiga))] : [])
  )
  return gzipSync(tag(10, '', compound(tag(10, 'Data', data))))
}

// Instalação com três mundos: dois bons (um com a semente no lugar do 1.16+, outro no antigo) e um
// com o level.dat estragado. Cada mundo tem um session.lock, que nunca sai da pasta.
export function prepararMundos(pastaInstalacao: string): void {
  const saves = join(pastaInstalacao, 'saves')
  const mundo = (pasta: string, dat: Buffer): void => {
    mkdirSync(join(saves, pasta, 'region'), { recursive: true })
    writeFileSync(join(saves, pasta, 'level.dat'), dat)
    writeFileSync(join(saves, pasta, 'session.lock'), '☃')
    writeFileSync(join(saves, pasta, 'region', 'r.0.0.mca'), Buffer.alloc(4096, 7))
  }
  mundo(
    'Mundo Novo',
    levelDat({
      nome: 'Ilha da Bia',
      versao: MC,
      modo: 0,
      jogado: Date.UTC(2026, 11, 17, 20),
      semente: BigInt(SEMENTE)
    })
  )
  mundo(
    'Antigo',
    levelDat({
      nome: 'Mundo Antigo',
      versao: '1.12.2',
      modo: 1,
      jogado: Date.UTC(2026, 10, 1, 12),
      sementeAntiga: 42n
    })
  )
  mundo('Quebrado', Buffer.from('não é NBT'))
}

// Modo completo, com o launcher falso e as instalações dadas (o tour já foi visto).
export function prepararCompleto(p: string, instalacoes: Record<string, unknown>[]): void {
  prepararPlay(p, instalacoes)
  writeFileSync(
    join(p, 'appData', 'HubSquare', 'modo-app.json'),
    JSON.stringify({ modo: 'completo' })
  )
}
