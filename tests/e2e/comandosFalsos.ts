import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Resposta } from './apoio'
import { MC } from './simulado'

// Passo 39: dados da Central de comandos e respostas do servidor falso, no formato que o app lê de
// verdade (a árvore do relatório do servidor e os modelos do en_us.json). O modo rápido não baixa o
// server.jar da Mojang nem roda o gerador de relatórios, então os arquivos entram prontos.

interface No {
  type: 'root' | 'literal' | 'argument'
  children?: Record<string, No>
  executable?: boolean
  redirect?: string[]
  parser?: string
  properties?: Record<string, unknown>
}
const arg = (
  parser: string,
  children?: Record<string, No>,
  properties?: Record<string, unknown>
): No => ({
  type: 'argument',
  parser,
  executable: true,
  ...(children && { children }),
  ...(properties && { properties })
})
const lit = (children?: Record<string, No>): No => ({
  type: 'literal',
  executable: true,
  ...(children && { children })
})

const ARVORE: No = {
  type: 'root',
  children: {
    time: lit({ set: lit({ time: arg('minecraft:time', undefined, { min: 0 }) }) }),
    weather: lit({ clear: lit({ duration: arg('minecraft:time') }), rain: lit(), thunder: lit() }),
    difficulty: lit({ peaceful: lit(), easy: lit(), normal: lit(), hard: lit() }),
    setworldspawn: lit(),
    worldborder: lit({
      set: lit({ distance: arg('brigadier:double', { time: arg('minecraft:time') }) }),
      center: lit()
    }),
    gamerule: lit({
      keep_inventory: lit({ value: arg('brigadier:bool') }),
      'minecraft:keep_inventory': lit({ value: arg('brigadier:bool') }),
      random_tick_speed: lit({ value: arg('brigadier:integer', undefined, { min: 0, max: 1000 }) })
    }),
    gamemode: lit({ survival: lit(), creative: lit(), adventure: lit(), spectator: lit() }),
    teleport: lit({ targets: arg('minecraft:entity') }),
    tp: { type: 'literal', redirect: ['teleport'] },
    give: lit({
      targets: arg('minecraft:entity', {
        item: arg('minecraft:item_stack', { count: arg('brigadier:integer') })
      })
    }),
    effect: lit({
      give: lit({
        targets: arg('minecraft:entity', {
          effect: arg(
            'minecraft:resource',
            { infinite: lit() },
            { registry: 'minecraft:mob_effect' }
          )
        })
      }),
      clear: lit()
    }),
    clear: lit(),
    xp: lit(),
    op: lit({ targets: arg('minecraft:game_profile') }),
    kick: lit(),
    ban: lit(),
    say: lit({ message: arg('minecraft:message') }),
    tellraw: lit(),
    title: lit()
  }
}

// Os modelos das respostas em inglês (como no en_us.json) e a tradução (como no pt_br.json).
const EN: Record<string, string> = {
  'commands.time.set': 'Set the time to %s',
  'commands.weather.set.clear': 'Set the weather to clear',
  'commands.difficulty.success': 'The difficulty has been set to %s',
  'commands.gamerule.set': 'Gamerule %s is now set to: %s',
  'commands.gamerule.query': 'Gamerule %s is currently set to: %s',
  'commands.give.success.single': 'Gave %s %s to %s',
  'commands.effect.give.success.single': 'Applied effect %s to %s',
  'commands.op.success': 'Made %s a server operator',
  'commands.gamemode.success.other': "Set %s's game mode to %s"
}
const PT: Record<string, string> = {
  'commands.time.set': 'Horário definido para %s',
  'commands.weather.set.clear': 'Clima definido para limpo',
  'commands.difficulty.success': 'A dificuldade foi definida para %s',
  'commands.gamerule.set': 'A regra %s agora vale: %s',
  'commands.gamerule.query': 'A regra %s vale agora: %s',
  'commands.give.success.single': 'Deu %s de %s para %s',
  'commands.effect.give.success.single': 'Efeito %s aplicado em %s',
  'commands.op.success': '%s virou operador do servidor',
  'commands.gamemode.success.other': 'Modo de jogo de %s: %s'
}

// Põe os dados prontos na pasta de dados do teste (antes de abrir o app).
export function semearComandos(pastaDeTeste: string): void {
  const pasta = join(pastaDeTeste, 'appData', 'HubSquare', 'jogo', MC, 'comandos')
  mkdirSync(pasta, { recursive: true })
  writeFileSync(join(pasta, 'arvore.json'), JSON.stringify(ARVORE))
  writeFileSync(
    join(pasta, 'dados.json'),
    JSON.stringify({
      itens: ['minecraft:diamond', 'minecraft:stick'],
      efeitos: ['minecraft:speed', 'minecraft:regeneration'],
      en: EN,
      pt: PT
    })
  )
  writeFileSync(join(pasta, 'pronto'), '')
}

// O que o servidor falso responde, com as mesmas frases dos modelos acima.
export const RESPOSTAS_DOS_COMANDOS: Resposta[] = [
  ['^time set (\\d+)$', 'Set the time to $1'],
  ['^weather clear', 'Set the weather to clear'],
  ['^difficulty (\\w+)$', 'The difficulty has been set to $1'],
  ['^gamerule (\\S+)$', 'Gamerule $1 is currently set to: false'],
  ['^gamerule (\\S+) (\\S+)$', 'Gamerule $1 is now set to: $2'],
  ['^give (\\S+) (\\S+) (\\d+)$', 'Gave $3 $2 to $1'],
  ['^effect give (\\S+) (\\S+)', 'Applied effect $2 to $1'],
  ['^op (\\S+)$', 'Made $1 a server operator'],
  ['^gamemode (\\w+) (\\S+)$', "Set $2's game mode to $1"],
  ['^say (.+)$', '[Server] $1']
]
