import { open } from 'fs/promises'
import { promisify } from 'util'
import { inflateRaw } from 'zlib'

// Lê arquivos de dentro de um .zip ou .jar sem extrair nada e sem abrir outro processo: acha o
// diretório central no fim do arquivo e lê só as entradas pedidas. Zip64, criptografia e métodos
// que não são "guardado" ou "deflate" dão erro, e quem chama usa o caminho antigo (tar.exe).

const inflar = promisify(inflateRaw)
const FIM = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50
// Metadado de mod é pequeno. Nada acima disso é descomprimido (zip bomba).
const MAXIMO = 4 * 1024 * 1024

export async function lerDoZip(caminho: string, nomes: string[]): Promise<Map<string, string>> {
  const arquivo = await open(caminho, 'r')
  try {
    const tamanho = (await arquivo.stat()).size
    // O registro do fim tem 22 bytes mais um comentário de até 64 KB.
    const cauda = Math.min(tamanho, 22 + 0xffff)
    const fim = Buffer.alloc(cauda)
    await arquivo.read(fim, 0, cauda, tamanho - cauda)
    let i = cauda - 22
    while (i >= 0 && fim.readUInt32LE(i) !== FIM) i--
    if (i < 0) throw new Error('sem o fim do zip')
    const tamanhoCentral = fim.readUInt32LE(i + 12)
    const inicioCentral = fim.readUInt32LE(i + 16)
    if (inicioCentral === 0xffffffff || inicioCentral + tamanhoCentral > tamanho)
      throw new Error('zip64 ou diretório central fora do arquivo')
    const central = Buffer.alloc(tamanhoCentral)
    await arquivo.read(central, 0, tamanhoCentral, inicioCentral)

    const procurados = new Set(nomes)
    const achados: {
      nome: string
      metodo: number
      comprimido: number
      real: number
      local: number
    }[] = []
    for (let p = 0; p + 46 <= central.length && procurados.size;) {
      if (central.readUInt32LE(p) !== CENTRAL) throw new Error('diretório central estragado')
      const flags = central.readUInt16LE(p + 8)
      const tamNome = central.readUInt16LE(p + 28)
      const nome = central.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + tamNome)
      if (procurados.has(nome)) {
        procurados.delete(nome)
        if (flags & 0x1) throw new Error('entrada criptografada')
        achados.push({
          nome,
          metodo: central.readUInt16LE(p + 10),
          comprimido: central.readUInt32LE(p + 20),
          real: central.readUInt32LE(p + 24),
          local: central.readUInt32LE(p + 42)
        })
      }
      p += 46 + tamNome + central.readUInt16LE(p + 30) + central.readUInt16LE(p + 32)
    }

    const lidos = new Map<string, string>()
    for (const a of achados) {
      if (a.real > MAXIMO || a.comprimido > MAXIMO) throw new Error(`${a.nome} grande demais`)
      const cabecalho = Buffer.alloc(30)
      await arquivo.read(cabecalho, 0, 30, a.local)
      if (cabecalho.readUInt32LE(0) !== LOCAL) throw new Error('cabeçalho local estragado')
      const dados = Buffer.alloc(a.comprimido)
      const inicio = a.local + 30 + cabecalho.readUInt16LE(26) + cabecalho.readUInt16LE(28)
      await arquivo.read(dados, 0, a.comprimido, inicio)
      let texto: Buffer
      if (a.metodo === 0) texto = dados
      else if (a.metodo === 8) texto = await inflar(dados, { maxOutputLength: MAXIMO })
      else throw new Error(`método de compressão ${a.metodo}`)
      lidos.set(a.nome, texto.toString('utf8'))
    }
    return lidos
  } finally {
    await arquivo.close()
  }
}
