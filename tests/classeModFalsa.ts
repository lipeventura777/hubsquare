// Monta, byte a byte, um .class mínimo com uma anotação na classe (para os testes do passo 41).

const u2 = (n: number): number[] => [(n >> 8) & 255, n & 255]
const utf8 = (s: string): number[] => [1, ...u2(s.length), ...Buffer.from(s)]

// `anotacao`: o tipo ("Lcpw/mods/fml/common/Mod;") e se declara clientSideOnly (true, false ou sem o campo).
export function classeComMod(
  tipo: string,
  modid: string,
  clientSideOnly: boolean | undefined
): Buffer {
  const pool = [
    utf8(tipo), // 1
    utf8('modid'), // 2
    utf8(modid), // 3
    utf8('clientSideOnly'), // 4
    [3, 0, 0, 0, clientSideOnly ? 1 : 0], // 5 (Integer; o Long e o Double ocupariam dois lugares)
    utf8('RuntimeVisibleAnnotations'), // 6
    utf8('Exemplo'), // 7
    [7, ...u2(7)], // 8: Class
    utf8('java/lang/Object'), // 9
    [7, ...u2(9)] // 10: Class
  ]
  const pares = [
    [...u2(2), 115, ...u2(3)],
    ...(clientSideOnly === undefined ? [] : [[...u2(4), 90, ...u2(5)]])
  ]
  const anotacao = [...u2(1), ...u2(pares.length), ...pares.flat()]
  const atributo = [...u2(1), ...anotacao]
  return Buffer.from([
    0xca,
    0xfe,
    0xba,
    0xbe,
    0,
    0,
    0,
    52,
    ...u2(pool.length + 1),
    ...pool.flat(),
    ...u2(0x21),
    ...u2(8),
    ...u2(10), // acesso, esta classe, super
    ...u2(0),
    ...u2(0),
    ...u2(0), // interfaces, campos, métodos
    // um atributo da classe: nome, tamanho (4 bytes) e o conteúdo
    ...u2(1),
    ...u2(6),
    0,
    0,
    ...u2(atributo.length),
    ...atributo
  ])
}
