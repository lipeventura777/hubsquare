import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  aposFalhaDoFim,
  TENTATIVAS_DO_FIM,
  janelaEm,
  marcaGuardada,
  MARCA_HORARIO_VAZIA,
  passoHorario,
  proximaJanela,
  type FatoHorario,
  type Horario,
  type MarcaHorario
} from '../src/shared/horarioRegras'

// Datas no fuso do PC, como o app usa.
const em = (dia: number, h: number, m = 0): number => new Date(2026, 11, dia, h, m).getTime()
const diaDaSemana = (dia: number): number => new Date(2026, 11, dia).getDay()

const horario = (dias: number[], liga: string, desliga: string): Horario => ({
  ligado: true,
  dias,
  liga,
  desliga
})

// Roda a regra numa sequência de fatos e junta as ações.
function rodar(
  h: Horario,
  fatos: FatoHorario[],
  marca: MarcaHorario = MARCA_HORARIO_VAZIA
): { acoes: string[]; marca: MarcaHorario } {
  const acoes: string[] = []
  for (const f of fatos) {
    const r = passoHorario(h, marca, f)
    marca = r.marca
    if (r.acao) acoes.push(r.acao)
  }
  return { acoes, marca }
}

test('janela no mesmo dia: liga às 18h e desliga às 22h só nos dias marcados', () => {
  const h = horario([diaDaSemana(7)], '18:00', '22:00')
  assert.deepEqual(janelaEm(h, em(7, 19)), { inicio: em(7, 18), fim: em(7, 22) })
  assert.equal(janelaEm(h, em(7, 17, 59)), null)
  assert.equal(janelaEm(h, em(7, 22)), null) // a hora de desligar já está fora
  assert.equal(janelaEm(h, em(8, 19)), null) // dia não marcado
  assert.deepEqual(proximaJanela(h, em(7, 23)), { inicio: em(14, 18), fim: em(14, 22) })
})

test('janela que atravessa a meia-noite conta no dia em que começou', () => {
  const h = horario([diaDaSemana(7)], '22:00', '02:00')
  assert.deepEqual(janelaEm(h, em(8, 1)), { inicio: em(7, 22), fim: em(8, 2) })
  assert.deepEqual(janelaEm(h, em(7, 23, 30)), { inicio: em(7, 22), fim: em(8, 2) })
  assert.equal(janelaEm(h, em(8, 2)), null)
  // O dia 8 não está marcado: depois da meia-noite do dia 8 para o 9 não há janela.
  assert.equal(janelaEm(h, em(9, 1)), null)
  // Hora de ligar igual à de desligar: sem janela.
  assert.equal(janelaEm(horario([diaDaSemana(7)], '10:00', '10:00'), em(7, 12)), null)
})

test('liga uma vez na janela, avisa 5 e 1 min antes e desliga no fim', () => {
  const h = horario([diaDaSemana(7)], '18:00', '22:00')
  const ligado = (agora: number, jogadores = 1): FatoHorario => ({
    agora,
    estado: 'ligado',
    jogadores
  })
  const { acoes } = rodar(h, [
    { agora: em(7, 18), estado: 'desligado', jogadores: 0 },
    ligado(em(7, 18, 1)),
    ligado(em(7, 21, 55)),
    ligado(em(7, 21, 56)),
    ligado(em(7, 21, 59)),
    ligado(em(7, 22)), // passou da hora, mas o aviso de 1 min foi há só 1 min: já pode
    { agora: em(7, 22, 1), estado: 'desligado', jogadores: 0 }
  ])
  assert.deepEqual(acoes, ['ligar', 'avisar5', 'avisar1', 'desligar'])
})

test('desligou à mão dentro da janela: só liga de novo na próxima', () => {
  const h = horario([diaDaSemana(7), diaDaSemana(8)], '18:00', '22:00')
  const { acoes } = rodar(h, [
    { agora: em(7, 18), estado: 'desligado', jogadores: 0 },
    { agora: em(7, 19), estado: 'ligado', jogadores: 0 },
    { agora: em(7, 19, 30), estado: 'desligado', jogadores: 0 }, // a pessoa desligou
    { agora: em(7, 20), estado: 'desligado', jogadores: 0 },
    { agora: em(7, 22, 5), estado: 'desligado', jogadores: 0 },
    // A pessoa liga depois do fim: o app não desliga por cima.
    { agora: em(7, 23), estado: 'ligado', jogadores: 0 },
    { agora: em(8, 17, 59), estado: 'ligado', jogadores: 0 },
    // Virada de dia: janela nova com o servidor ligado à mão. Não liga, mas desliga no fim.
    { agora: em(8, 18), estado: 'ligado', jogadores: 0 },
    { agora: em(8, 22), estado: 'ligado', jogadores: 0 }
  ])
  assert.deepEqual(acoes, ['ligar', 'desligar'])
})

test('virada de dia numa janela da noite, e o PC que acordou depois do fim', () => {
  const h = horario([diaDaSemana(7)], '23:00', '01:00')
  const { acoes } = rodar(h, [
    { agora: em(7, 23), estado: 'desligado', jogadores: 0 },
    { agora: em(8, 0, 30), estado: 'ligado', jogadores: 2 },
    // O PC dormiu e acordou às 3h com gente online: avisa, espera 1 min e desliga.
    { agora: em(8, 3), estado: 'ligado', jogadores: 2 },
    { agora: em(8, 3, 0) + 30_000, estado: 'ligado', jogadores: 2 },
    { agora: em(8, 3, 1), estado: 'ligado', jogadores: 2 }
  ])
  assert.deepEqual(acoes, ['ligar', 'avisar1', 'desligar'])
})

test('ligando ou desligando no começo da janela: espera o estado assentar', () => {
  const h = horario([diaDaSemana(7)], '18:00', '22:00')
  const { acoes } = rodar(h, [
    { agora: em(7, 18), estado: 'outro', jogadores: 0 },
    { agora: em(7, 18, 1), estado: 'desligado', jogadores: 0 }
  ])
  assert.deepEqual(acoes, ['ligar'])
  // Desligado na tela: nada acontece e a marca volta ao começo.
  const r = passoHorario({ ...h, ligado: false }, MARCA_HORARIO_VAZIA, {
    agora: em(7, 19),
    estado: 'desligado',
    jogadores: 0
  })
  assert.equal(r.acao, null)
  assert.equal(r.marca.inicio, null)
})

test('a janela tratada volta do arquivo: o app reaberto não liga de novo', () => {
  const h = horario([diaDaSemana(7)], '18:00', '22:00')
  const guardado = { id: 'srv', inicio: em(7, 18), fim: em(7, 22), fimFeito: false }
  const marca = marcaGuardada(guardado, 'srv')
  // Reaberto às 20h com o servidor desligado à mão: não liga; no fim, nada a desligar.
  const { acoes } = rodar(
    h,
    [
      { agora: em(7, 20), estado: 'desligado', jogadores: 0 },
      { agora: em(7, 22, 1), estado: 'desligado', jogadores: 0 }
    ],
    marca
  )
  assert.deepEqual(acoes, [])
  // Outro servidor ou arquivo estragado: começa do zero.
  assert.deepEqual(marcaGuardada(guardado, 'outro'), MARCA_HORARIO_VAZIA)
  assert.deepEqual(marcaGuardada({ id: 'srv', inicio: 'x' }, 'srv'), MARCA_HORARIO_VAZIA)
  assert.deepEqual(marcaGuardada(null, 'srv'), MARCA_HORARIO_VAZIA)
})

test('hora de desligar mudada no meio da janela: vale a nova', () => {
  const ligado = (agora: number): FatoHorario => ({ agora, estado: 'ligado', jogadores: 1 })
  const antes = horario([diaDaSemana(7)], '18:00', '23:00')
  const { marca } = rodar(antes, [
    { agora: em(7, 18), estado: 'desligado', jogadores: 0 },
    ligado(em(7, 22, 50))
  ])
  // Adiada para 23:30: às 22:55 e às 23:00 nada acontece; o aviso vem às 23:25.
  const depois = rodar(
    horario([diaDaSemana(7)], '18:00', '23:30'),
    [ligado(em(7, 22, 55)), ligado(em(7, 23)), ligado(em(7, 23, 25))],
    marca
  )
  assert.deepEqual(depois.acoes, ['avisar5'])
  assert.equal(depois.marca.fim, em(7, 23, 30))
  // Antecipada para 22:30 às 22:50: já passou, então avisa e desliga em seguida.
  const cedo = rodar(
    horario([diaDaSemana(7)], '18:00', '22:30'),
    [ligado(em(7, 22, 51)), ligado(em(7, 22, 52))],
    marca
  )
  assert.deepEqual(cedo.acoes, ['avisar1', 'desligar'])
})

test('desligar do fim que falhou: tenta de novo, até o limite de tentativas na janela', () => {
  const h = horario([diaDaSemana(11)], '18:00', '22:00')
  const ligado = (agora: number): FatoHorario => ({ agora, estado: 'ligado', jogadores: 0 })
  // Liga na janela, passa da hora de desligar: a regra manda desligar e marca o fim como feito.
  let r = rodar(h, [
    { agora: em(11, 18, 0), estado: 'desligado', jogadores: 0 },
    ligado(em(11, 22, 1))
  ])
  assert.deepEqual(r.acoes, ['ligar', 'desligar'])
  assert.equal(r.marca.fimFeito, true)
  // O desligar falhou: a marca volta a esperar o fim, e a próxima verificação manda desligar de novo.
  let marca = aposFalhaDoFim(r.marca, 1)
  assert.equal(marca.fimFeito, false)
  r = rodar(h, [ligado(em(11, 22, 2))], marca)
  assert.deepEqual(r.acoes, ['desligar'])
  // No limite de falhas, a janela deixa de tentar.
  marca = aposFalhaDoFim(r.marca, TENTATIVAS_DO_FIM)
  assert.equal(marca.fimFeito, true)
  assert.deepEqual(rodar(h, [ligado(em(11, 22, 3))], marca).acoes, [])
})
