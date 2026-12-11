import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copiarHoje, rotacaoNova, sobrandoNaCopia } from '../src/main/backupRegras'

// ---------- Passo 65, parte C ----------

type B = { arquivo: string; protegido: boolean; novo: boolean }

// Um backup por hora (h) do dia (d) de dezembro de 2026; novo = feito depois da regra.
const bk = (d: number, h: number, novo = true, protegido = false): B => ({
  arquivo: `2026-12-${String(d).padStart(2, '0')}_${String(h).padStart(2, '0')}-00-00.zip`,
  protegido,
  novo
})
const maisNovoPrimeiro = <B extends { arquivo: string }>(l: B[]): B[] =>
  [...l].sort((a, b) => b.arquivo.localeCompare(a.arquivo))
const apagados = (l: ReturnType<typeof bk>[], agora: Date): string[] =>
  rotacaoNova(maisNovoPrimeiro(l), (b) => b.novo, agora).map((b) => b.arquivo)

test('rotação nova: as 3 últimas e a última de cada um dos últimos 7 dias', () => {
  const agora = new Date(2026, 11, 10, 20, 0) // 10/12, 20h (hora local)
  // Três por dia, de 01/12 a 10/12.
  const lista = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((d) => [bk(d, 8), bk(d, 12), bk(d, 18)])
  const fora = apagados(lista, agora)
  const fica = lista.map((b) => b.arquivo).filter((a) => !fora.includes(a))
  assert.deepEqual(
    fica.sort(),
    [
      // a última de cada dia de 04 a 10 (7 dias contando hoje)
      ...[4, 5, 6, 7, 8, 9].map((d) => bk(d, 18).arquivo),
      // as 3 últimas (todas de hoje)
      bk(10, 8).arquivo,
      bk(10, 12).arquivo,
      bk(10, 18).arquivo
    ].sort()
  )
})

test('rotação nova: protegidos e backups de antes da regra nunca saem', () => {
  const agora = new Date(2026, 11, 10, 20, 0)
  const lista = [
    bk(1, 8, false), // de antes da regra
    bk(1, 9, false, true),
    bk(2, 8, true, true), // protegido, fora dos 7 dias
    bk(2, 9), // vai sair
    bk(10, 1),
    bk(10, 2),
    bk(10, 3),
    bk(10, 4)
  ]
  assert.deepEqual(apagados(lista, agora), [bk(10, 1).arquivo, bk(2, 9).arquivo])
})

test('rotação nova: o dia vem do nome (hora local), na virada do mês e do ano', () => {
  const agora = new Date(2027, 0, 2, 0, 30) // 02/01/2027, 0h30
  const dez = (d: number): B => ({
    arquivo: `2026-12-${d}_23-00-00.zip`,
    protegido: false,
    novo: true
  })
  const lista = [
    { arquivo: '2027-01-02_00-10-00.zip', protegido: false, novo: true },
    { arquivo: '2027-01-01_10-00-00.zip', protegido: false, novo: true },
    dez(31),
    dez(27),
    dez(26),
    dez(25)
  ]
  // Fica 02/01, 01/01, 31/12 (3 últimas) e 27/12 (último dos 7 dias: 27/12 a 02/01).
  assert.deepEqual(
    rotacaoNova(lista, (b) => b.novo, agora).map((b) => b.arquivo),
    [dez(26).arquivo, dez(25).arquivo]
  )
})

test('cópia extra: no máximo uma por dia; ficam as 7 mais novas', () => {
  assert.equal(copiarHoje('2026-12-10_18-00-00.zip', []), true)
  assert.equal(copiarHoje('2026-12-10_18-00-00.zip', ['2026-12-09_18-00-00.zip']), true)
  assert.equal(copiarHoje('2026-12-10_18-00-00.zip', ['2026-12-10_08-00-00.zip']), false)
  const naPasta = [3, 9, 1, 5, 7, 2, 8, 4, 6].map((d) => `2026-12-0${d}_10-00-00.zip`)
  assert.deepEqual(sobrandoNaCopia(naPasta), ['2026-12-02_10-00-00.zip', '2026-12-01_10-00-00.zip'])
  assert.deepEqual(sobrandoNaCopia(naPasta.slice(0, 5)), [])
})
