import { crc32, deflateRawSync } from 'node:zlib'

// Monta um .zip (ou .jar) de verdade na memória, com as entradas comprimidas (deflate) ou
// guardadas sem compressão, como os .jar de mods. Só para testes e para a medição de desempenho.
export function zipDeTeste(
  entradas: { nome: string; dados: Buffer | string; guardar?: boolean }[]
): Buffer {
  const locais: Buffer[] = []
  const centrais: Buffer[] = []
  let deslocamento = 0
  for (const e of entradas) {
    const dados = Buffer.isBuffer(e.dados) ? e.dados : Buffer.from(e.dados, 'utf8')
    const nome = Buffer.from(e.nome, 'utf8')
    const metodo = e.guardar ? 0 : 8
    const corpo = e.guardar ? dados : deflateRawSync(dados)
    const crc = crc32(dados)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // nome em UTF-8
    local.writeUInt16LE(metodo, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(corpo.length, 18)
    local.writeUInt32LE(dados.length, 22)
    local.writeUInt16LE(nome.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(metodo, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(corpo.length, 20)
    central.writeUInt32LE(dados.length, 24)
    central.writeUInt16LE(nome.length, 28)
    central.writeUInt32LE(deslocamento, 42)
    locais.push(local, nome, corpo)
    centrais.push(central, nome)
    deslocamento += local.length + nome.length + corpo.length
  }
  const diretorio = Buffer.concat(centrais)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0)
  fim.writeUInt16LE(entradas.length, 8)
  fim.writeUInt16LE(entradas.length, 10)
  fim.writeUInt32LE(diretorio.length, 12)
  fim.writeUInt32LE(deslocamento, 16)
  return Buffer.concat([...locais, diretorio, fim])
}

export type LoaderDeTeste = 'forgeAntigo' | 'forge' | 'neoforge' | 'fabric'

// Os metadados que cada loader põe no .jar, no formato que os mods de verdade usam.
export function metadadosDeTeste(
  loader: LoaderDeTeste,
  id: string
): { nome: string; dados: string } {
  const nome = `Mod ${id}`
  switch (loader) {
    case 'forgeAntigo':
      return {
        nome: 'mcmod.info',
        dados: JSON.stringify([{ modid: id, name: nome, version: '1.0', mcversion: '1.7.10' }])
      }
    case 'forge':
    case 'neoforge':
      return {
        nome: loader === 'forge' ? 'META-INF/mods.toml' : 'META-INF/neoforge.mods.toml',
        dados: [
          'modLoader="javafml"',
          'loaderVersion="[47,)"',
          'license="MIT"',
          '[[mods]]',
          `modId="${id}"`,
          'version="1.2.3"',
          `displayName="${nome}"`,
          `[[dependencies.${id}]]`,
          'modId="minecraft"',
          'type="required"',
          'versionRange="[1.20.1,1.21)"',
          'side="BOTH"'
        ].join('\n')
      }
    case 'fabric':
      return {
        nome: 'fabric.mod.json',
        dados: JSON.stringify({
          schemaVersion: 1,
          id,
          version: '1.2.3',
          name: nome,
          environment: '*',
          entrypoints: { main: [`com.exemplo.${id}.Principal`] },
          depends: { fabricloader: '>=0.15', minecraft: '~1.20.1' }
        })
      }
  }
}
