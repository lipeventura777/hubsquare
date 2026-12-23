import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  criarBloqueio,
  lerEsquemaAtivo,
  lerSaidaTampa,
  validarTampa
} from '../src/main/energiaRegras.ts'
import { criarTampa } from '../src/main/tampa.ts'

const PLANO = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'
const OUTRO = '381b4222-f694-41f0-9685-ff5bb260df2e'

// Saída real do powercfg num Windows em português (só os valores mudam entre os casos).
const saidaTampa = (
  ac: number,
  dc: number,
  plano = PLANO
): string => `GUID do Esquema de Energia: ${plano}  (Alto desempenho)
  GUID de Subgrupos: 4f971e89-eebd-4455-a8de-9e59040e7347  (Botões de energia e tampa)
    GUID de Configuração de Energia: 5ca83367-6e45-459f-a27b-476b1d01c936  (Ação de fechamento da tampa)
      Índice de Configurações Possíveis: 000
      Índice de Configurações Possíveis: 001
    Índice de Configurações de Correntes Alternadas Atuais: 0x0000000${ac}
    Índice de Configurações de Correntes Contínuas Atuais: 0x0000000${dc}
`

// Um powercfg de mentira: guarda os valores por plano e anota cada chamada.
function powercfgSimulado(
  inicial = { ac: 1, dc: 1 },
  ativo = PLANO
): {
  executar: (args: string[]) => Promise<string>
  chamadas: string[][]
  valores: Map<string, { ac: number; dc: number }>
  mudarAtivo: (g: string) => string
  falhar: (c: string | null) => string | null
} {
  const valores = new Map<string, { ac: number; dc: number }>([[PLANO, { ...inicial }]])
  const chamadas: string[][] = []
  let falharEm: string | null = null
  const executar = async (args: string[]): Promise<string> => {
    chamadas.push(args)
    if (falharEm && args[0] === falharEm) throw new Error('acesso negado')
    if (args[0] === '/qh') {
      const v = valores.get(ativo)!
      return saidaTampa(v.ac, v.dc, ativo)
    }
    if (args[0] === '/getactivescheme') return `GUID do Esquema de Energia: ${ativo}  (Plano)`
    if (args[0] === '/setacvalueindex' || args[0] === '/setdcvalueindex') {
      const v = valores.get(args[1]) ?? { ac: -1, dc: -1 }
      v[args[0] === '/setacvalueindex' ? 'ac' : 'dc'] = Number(args[4])
      valores.set(args[1], v)
    }
    return ''
  }
  return {
    executar,
    chamadas,
    valores,
    mudarAtivo: (g: string) => (ativo = g),
    falhar: (c: string | null) => (falharEm = c)
  }
}

const arquivoTemp = (): string => join(mkdtempSync(join(tmpdir(), 'tampa-')), 'tampa-original.json')

test('lê a ação da tampa da saída do powercfg, em qualquer idioma', () => {
  assert.deepEqual(lerSaidaTampa(saidaTampa(1, 2)), { esquema: PLANO, ac: 1, dc: 2 })
  assert.equal(lerSaidaTampa('nada aqui'), null)
  assert.equal(lerSaidaTampa(saidaTampa(1, 9)), null) // valor fora de 0 a 3
  assert.equal(lerEsquemaAtivo(`Power Scheme GUID: ${OUTRO}  (Balanced)`), OUTRO)
})

test('o arquivo de devolução só vale com a forma certa', () => {
  assert.deepEqual(validarTampa({ esquema: PLANO, ac: 0, dc: 3 }), { esquema: PLANO, ac: 0, dc: 3 })
  assert.equal(validarTampa({ esquema: `${PLANO} & calc`, ac: 1, dc: 1 }), null)
  assert.equal(validarTampa({ esquema: PLANO, ac: '1', dc: 1 }), null)
  assert.equal(validarTampa({ esquema: PLANO, ac: 1.5, dc: 1 }), null)
  assert.equal(validarTampa(null), null)
})

test('bloqueio de suspensão: liga uma vez e solta quando não precisa mais', () => {
  const log: string[] = []
  let proximo = 7
  const b = criarBloqueio(
    () => (log.push('iniciar'), proximo++),
    (id) => void log.push(`parar ${id}`)
  )
  b.ajustar(true)
  b.ajustar(true)
  assert.equal(b.ativo(), true)
  b.ajustar(false)
  b.ajustar(false)
  assert.equal(b.ativo(), false)
  assert.deepEqual(log, ['iniciar', 'parar 7'])
})

test('troca a tampa para "nada", guarda o valor antigo antes e devolve depois', async () => {
  const pc = powercfgSimulado({ ac: 1, dc: 2 })
  const arquivo = arquivoTemp()
  const tampa = criarTampa(pc.executar, arquivo)
  await tampa.trocar()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 0, dc: 0 })
  assert.deepEqual(JSON.parse(readFileSync(arquivo, 'utf8')), { esquema: PLANO, ac: 1, dc: 2 })
  assert.ok(pc.chamadas.some((c) => c[0] === '/setactive'))
  // Trocar de novo não grava "nada" por cima do valor antigo.
  await tampa.trocar()
  assert.deepEqual(JSON.parse(readFileSync(arquivo, 'utf8')), { esquema: PLANO, ac: 1, dc: 2 })
  await tampa.devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 2 })
  assert.equal(existsSync(arquivo), false)
})

test('app que fechou de repente: ao abrir, devolve o valor do arquivo', async () => {
  const pc = powercfgSimulado({ ac: 0, dc: 0 })
  const arquivo = arquivoTemp()
  writeFileSync(arquivo, JSON.stringify({ esquema: PLANO, ac: 1, dc: 1 }))
  await criarTampa(pc.executar, arquivo).devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 1 })
  assert.equal(existsSync(arquivo), false)
})

test('sem arquivo, devolver não chama o powercfg', async () => {
  const pc = powercfgSimulado()
  await criarTampa(pc.executar, arquivoTemp()).devolver()
  assert.deepEqual(pc.chamadas, [])
})

test('arquivo estragado ou com comando escondido: não vira comando e sai do disco', async () => {
  const pc = powercfgSimulado()
  const arquivo = arquivoTemp()
  writeFileSync(arquivo, JSON.stringify({ esquema: '/hibernate off', ac: 1, dc: 1 }))
  // Passo 64: avisa (com o arquivo ainda em disco) e só depois apaga.
  const avisos: boolean[] = []
  await criarTampa(pc.executar, arquivo, () => avisos.push(existsSync(arquivo))).devolver()
  assert.deepEqual(pc.chamadas, [])
  assert.deepEqual(avisos, [true])
  assert.equal(existsSync(arquivo), false)
  // JSON quebrado também avisa.
  writeFileSync(arquivo, '{ quebrado')
  await criarTampa(pc.executar, arquivo, () => avisos.push(true)).devolver()
  assert.equal(avisos.length, 2)
  assert.equal(existsSync(arquivo), false)
})

test('arquivo que não deu para ler: não apaga nem avisa de estragado, tenta de novo depois', async () => {
  const pc = powercfgSimulado()
  const arquivo = arquivoTemp()
  mkdirSync(arquivo) // existe e a leitura falha, como um arquivo preso por outro programa
  const avisos: unknown[] = []
  await assert.rejects(criarTampa(pc.executar, arquivo, (e) => avisos.push(e)).devolver())
  assert.equal(existsSync(arquivo), true)
  assert.deepEqual(avisos, [])
  assert.deepEqual(pc.chamadas, [])
})

test('plano trocado no meio: devolve no plano antigo sem ativá-lo', async () => {
  const pc = powercfgSimulado({ ac: 1, dc: 1 })
  const arquivo = arquivoTemp()
  const tampa = criarTampa(pc.executar, arquivo)
  await tampa.trocar()
  pc.mudarAtivo(OUTRO)
  pc.valores.set(OUTRO, { ac: 1, dc: 1 })
  pc.chamadas.length = 0
  await tampa.devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 1 })
  assert.ok(!pc.chamadas.some((c) => c[0] === '/setactive'))
})

test('a troca falhou no meio: devolve o que já tinha mudado e avisa', async () => {
  const pc = powercfgSimulado({ ac: 2, dc: 2 })
  const arquivo = arquivoTemp()
  const tampa = criarTampa(pc.executar, arquivo)
  pc.falhar('/setdcvalueindex')
  await assert.rejects(tampa.trocar())
  pc.falhar(null)
  // A devolução também falhou na hora (o powercfg negava); a próxima devolve.
  if (existsSync(arquivo)) await tampa.devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 2, dc: 2 })
  assert.equal(existsSync(arquivo), false)
})

test('devolução que falhou no meio: a próxima troca reaplica o "não fazer nada" e guarda o valor de antes', async () => {
  const pc = powercfgSimulado({ ac: 1, dc: 2 })
  const arquivo = arquivoTemp()
  const tampa = criarTampa(pc.executar, arquivo)
  await tampa.trocar()
  const guardado = readFileSync(arquivo, 'utf8')
  // A tomada volta ao valor antigo, a bateria falha: o arquivo fica para tentar de novo.
  pc.falhar('/setdcvalueindex')
  await assert.rejects(tampa.devolver())
  pc.falhar(null)
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 0 })
  await tampa.trocar()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 0, dc: 0 })
  assert.equal(readFileSync(arquivo, 'utf8'), guardado)
  // Já aplicada: trocar de novo não chama o powercfg.
  pc.chamadas.length = 0
  await tampa.trocar()
  assert.deepEqual(pc.chamadas, [])
  await tampa.devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 2 })
})

test('Passo 67: o Windows trocou de plano com o servidor no ar; devolve todos ao desligar', async () => {
  const pc = powercfgSimulado({ ac: 1, dc: 2 })
  const arquivo = arquivoTemp()
  const tampa = criarTampa(pc.executar, arquivo)
  await tampa.trocar()
  // Mesmo plano: acompanhar não mexe em nada.
  pc.chamadas.length = 0
  await tampa.acompanhar()
  assert.ok(!pc.chamadas.some((c) => c[0].startsWith('/set')))
  // O Windows passou para outro plano (ex.: o da bateria), que fecha a tampa suspendendo.
  pc.valores.set(OUTRO, { ac: 1, dc: 1 })
  pc.mudarAtivo(OUTRO)
  await tampa.acompanhar()
  assert.deepEqual(pc.valores.get(OUTRO), { ac: 0, dc: 0 })
  assert.deepEqual(JSON.parse(readFileSync(arquivo, 'utf8')), {
    esquema: PLANO,
    ac: 1,
    dc: 2,
    outros: [{ esquema: OUTRO, ac: 1, dc: 1 }]
  })
  // Acompanhar de novo não regrava o valor de antes por cima.
  await tampa.acompanhar()
  assert.deepEqual(JSON.parse(readFileSync(arquivo, 'utf8')).outros, [
    { esquema: OUTRO, ac: 1, dc: 1 }
  ])
  await tampa.devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 2 })
  assert.deepEqual(pc.valores.get(OUTRO), { ac: 1, dc: 1 })
  assert.equal(existsSync(arquivo), false)
})

test('Passo 67: app que fechou de repente com dois planos trocados devolve os dois ao abrir', async () => {
  const pc = powercfgSimulado({ ac: 0, dc: 0 })
  pc.valores.set(OUTRO, { ac: 0, dc: 0 })
  const arquivo = arquivoTemp()
  writeFileSync(
    arquivo,
    JSON.stringify({ esquema: PLANO, ac: 1, dc: 1, outros: [{ esquema: OUTRO, ac: 3, dc: 2 }] })
  )
  await criarTampa(pc.executar, arquivo).devolver()
  assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 1 })
  assert.deepEqual(pc.valores.get(OUTRO), { ac: 3, dc: 2 })
  // Um "outros" com comando escondido estraga o arquivo todo: nada vira argumento.
  writeFileSync(
    arquivo,
    JSON.stringify({ esquema: PLANO, ac: 1, dc: 1, outros: [{ esquema: '/hibernate off' }] })
  )
  pc.chamadas.length = 0
  const avisos: unknown[] = []
  await criarTampa(pc.executar, arquivo, (e) => avisos.push(e)).devolver()
  assert.deepEqual(pc.chamadas, [])
  assert.equal(avisos.length, 1)
})

test('Passo 67: sem troca aplicada, acompanhar não chama o powercfg', async () => {
  const pc = powercfgSimulado()
  await criarTampa(pc.executar, arquivoTemp()).acompanhar()
  assert.deepEqual(pc.chamadas, [])
})

// Passo 72 (A3): o powercfg falha ao pôr o "não fazer nada" no plano novo. O valor de antes já
// está no arquivo e fica lá; a próxima conferência tenta de novo sem regravar, e devolver volta
// o valor certo. Vale para a falha na primeira escrita (tomada) e na segunda (bateria).
for (const escrita of ['/setacvalueindex', '/setdcvalueindex']) {
  test(`Passo 72: plano novo que falhou em ${escrita} é tentado de novo e devolve o valor certo`, async () => {
    const pc = powercfgSimulado({ ac: 1, dc: 2 })
    const arquivo = arquivoTemp()
    const tampa = criarTampa(pc.executar, arquivo)
    await tampa.trocar()
    pc.valores.set(OUTRO, { ac: 3, dc: 2 })
    pc.mudarAtivo(OUTRO)
    pc.falhar(escrita)
    await assert.rejects(tampa.acompanhar())
    pc.falhar(null)
    const outros = (): unknown => JSON.parse(readFileSync(arquivo, 'utf8')).outros
    assert.deepEqual(outros(), [{ esquema: OUTRO, ac: 3, dc: 2 }])
    await tampa.acompanhar()
    assert.deepEqual(pc.valores.get(OUTRO), { ac: 0, dc: 0 })
    assert.deepEqual(outros(), [{ esquema: OUTRO, ac: 3, dc: 2 }])
    await tampa.devolver()
    assert.deepEqual(pc.valores.get(OUTRO), { ac: 3, dc: 2 })
    assert.deepEqual(pc.valores.get(PLANO), { ac: 1, dc: 2 })
    assert.equal(existsSync(arquivo), false)
  })
}
