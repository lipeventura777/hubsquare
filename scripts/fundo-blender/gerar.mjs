// Gera de novo as cenas do fundo (Passos 76 e 78b) e copia o que o app usa para src/renderer/src/fundo/cenas.
// Ferramenta de quem desenvolve: o app nunca chama o Blender. Como usar: ver LEIA-ME.md ao lado.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const AQUI = import.meta.dirname
const DESTINO = join(AQUI, '..', '..', 'src', 'renderer', 'src', 'fundo', 'cenas')
const CENAS = [
  'diaClaro',
  'dia',
  'porDoSol',
  'noite',
  'mar',
  'nether',
  'cerejeira',
  'caverna',
  'deepDark',
  'deserto',
  'aurora',
  'ametista',
  'pantano'
]
// Cenas com construção do jogo: o JSON vem da pasta HUBSQUARE_ESTRUTURAS, fora do repositório.
const ESTRUTURA = {
  mar: 'monumento.json',
  deepDark: 'cidade.json',
  aurora: 'iglu.json',
  porDoSol: 'planicie.json'
}

const [
  texturas = process.env.HUBSQUARE_TEXTURAS,
  trabalho,
  largura = '1920',
  amostras = '160',
  ...so
] = process.argv.slice(2)
const blender = process.env.BLENDER || 'blender'
if (!texturas || !trabalho || !existsSync(join(texturas, 'block'))) {
  console.error(
    'uso: node scripts/fundo-blender/gerar.mjs <pasta textures do pacote> <pasta de trabalho> [largura] [amostras] [cenas...]\n' +
      'O Blender vem da variável BLENDER (ou do PATH).'
  )
  process.exit(1)
}

function rodar(args) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', ...args], {
    stdio: 'inherit'
  })
  if (r.status !== 0) throw new Error(`o Blender parou com o código ${r.status}`)
}

// Tudo conferido antes de chamar o Blender: nada de parar no meio depois de minutos de render.
const lista = so.length ? so : CENAS
const estruturas = process.env.HUBSQUARE_ESTRUTURAS
for (const cena of lista) {
  if (!CENAS.includes(cena)) {
    console.error(`cena desconhecida: ${cena}`)
    process.exit(1)
  }
  const arquivo = ESTRUTURA[cena]
  if (arquivo && !(estruturas && existsSync(join(estruturas, arquivo)))) {
    console.error(
      `A cena ${cena} precisa de ${arquivo}. Aponte HUBSQUARE_ESTRUTURAS para a pasta com as estruturas tiradas do seu jogo (ver LEIA-ME.md).`
    )
    process.exit(1)
  }
}

mkdirSync(DESTINO, { recursive: true })
for (const cena of lista) {
  const pasta = resolve(trabalho, cena)
  const inicio = Date.now()
  rodar(['-P', join(AQUI, `cena_${cena}.py`), '--', resolve(texturas), pasta, largura, amostras])
  rodar(['-P', join(AQUI, 'pos.py'), '--', pasta, join(pasta, `${cena}.png`)])
  for (const fim of ['.jpg', '.json', '_prof.png', '_luz.png'])
    copyFileSync(join(pasta, cena + fim), join(DESTINO, cena + fim))
  console.log(`${cena}: pronta em ${Math.round((Date.now() - inicio) / 1000)} s`)
}
