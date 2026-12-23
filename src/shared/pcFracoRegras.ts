// Passo 72: "Deixar o jogo mais leve" muda só o options.txt da pasta da instalação.
// As chaves e os valores saíram do client.jar de cada versão (GraphicsPreset.apply na 26.4).
// Tabela completa em PROJETO.md ("PC fraco").

/** Como saber se um valor é mais leve que outro. */
type Sentido = 'menor' | 'maior' | 'falso' | 'nuvens' | 'fixo'

interface Opcao {
  chave: string
  alvo: string
  sentido: Sentido
}

interface TabelaDaVersao {
  /** O "version:" do options.txt dessa versão, para o arquivo novo. */
  dados: number
  opcoes: Opcao[]
  /** A versão tem preferredGraphicsBackend (troca de vídeo). */
  openGL: boolean
}

const DISTANCIAS: Opcao[] = [
  { chave: 'renderDistance', alvo: '8', sentido: 'menor' },
  { chave: 'simulationDistance', alvo: '5', sentido: 'menor' }
]

const TABELAS: Record<string, TabelaDaVersao> = {
  '26.4': {
    dados: 5136,
    openGL: true,
    opcoes: [
      // "custom" para o jogo não reaplicar um preset por cima dos valores abaixo.
      { chave: 'graphicsPreset', alvo: '"custom"', sentido: 'fixo' },
      ...DISTANCIAS,
      { chave: 'biomeBlendRadius', alvo: '1', sentido: 'menor' },
      { chave: 'prioritizeChunkUpdates', alvo: '0', sentido: 'menor' },
      { chave: 'ao', alvo: 'false', sentido: 'falso' },
      { chave: 'renderClouds', alvo: '"fast"', sentido: 'nuvens' },
      { chave: 'cloudRange', alvo: '32', sentido: 'menor' },
      { chave: 'particles', alvo: '1', sentido: 'maior' },
      { chave: 'mipmapLevels', alvo: '2', sentido: 'menor' },
      { chave: 'entityShadows', alvo: 'false', sentido: 'falso' },
      { chave: 'entityDistanceScaling', alvo: '0.75', sentido: 'menor' },
      { chave: 'menuBackgroundBlurriness', alvo: '2', sentido: 'menor' },
      { chave: 'cutoutLeaves', alvo: 'false', sentido: 'falso' },
      { chave: 'improvedFog', alvo: 'false', sentido: 'falso' },
      { chave: 'improvedTransparency', alvo: 'false', sentido: 'falso' },
      { chave: 'weatherRadius', alvo: '5', sentido: 'menor' },
      { chave: 'maxAnisotropyBit', alvo: '1', sentido: 'menor' },
      { chave: 'textureFiltering', alvo: '0', sentido: 'menor' }
    ]
  },
  '1.21.1': {
    dados: 3955,
    openGL: false,
    opcoes: [
      // Sem preset nessa versão: o "rápido" é graphicsMode 0.
      { chave: 'graphicsMode', alvo: '0', sentido: 'menor' },
      ...DISTANCIAS,
      { chave: 'biomeBlendRadius', alvo: '1', sentido: 'menor' },
      { chave: 'prioritizeChunkUpdates', alvo: '0', sentido: 'menor' },
      { chave: 'ao', alvo: 'false', sentido: 'falso' },
      { chave: 'renderClouds', alvo: '"fast"', sentido: 'nuvens' },
      { chave: 'particles', alvo: '1', sentido: 'maior' },
      { chave: 'mipmapLevels', alvo: '2', sentido: 'menor' },
      { chave: 'entityShadows', alvo: 'false', sentido: 'falso' },
      { chave: 'entityDistanceScaling', alvo: '0.75', sentido: 'menor' },
      { chave: 'menuBackgroundBlurriness', alvo: '2', sentido: 'menor' }
    ]
  }
}

const NUVENS = ['"false"', '"fast"', '"true"']

/** true quando o valor atual já é tão leve quanto o alvo (ou mais). */
function jaEhLeve(atual: string, o: Opcao): boolean {
  if (atual === o.alvo) return true
  switch (o.sentido) {
    case 'fixo':
      return false
    case 'falso':
      return atual === 'false'
    case 'nuvens': {
      const i = NUVENS.indexOf(atual)
      return i >= 0 && i <= NUVENS.indexOf(o.alvo)
    }
    default: {
      const n = Number(atual)
      if (atual.trim() === '' || !Number.isFinite(n)) return false
      return o.sentido === 'menor' ? n <= Number(o.alvo) : n >= Number(o.alvo)
    }
  }
}

interface Arquivo {
  linhas: string[]
  fim: string
  final: boolean
}

function ler(texto: string): Arquivo {
  const fim = texto.includes('\r\n') ? '\r\n' : '\n'
  const linhas = texto === '' ? [] : texto.split(/\r?\n/)
  const final = linhas.length > 0 && linhas[linhas.length - 1] === ''
  if (final) linhas.pop()
  return { linhas, fim, final }
}

const escrever = (a: Arquivo): string => a.linhas.join(a.fim) + (a.final ? a.fim : '')

const posicao = (a: Arquivo, chave: string): number =>
  a.linhas.findIndex((l) => l.startsWith(chave + ':'))

function valor(a: Arquivo, chave: string): string | null {
  const i = posicao(a, chave)
  return i < 0 ? null : a.linhas[i].slice(chave.length + 1)
}

function gravar(a: Arquivo, chave: string, novo: string | null): void {
  const i = posicao(a, chave)
  if (novo === null) {
    if (i >= 0) a.linhas.splice(i, 1)
  } else if (i >= 0) a.linhas[i] = `${chave}:${novo}`
  else a.linhas.push(`${chave}:${novo}`)
}

export const temTabela = (versao: string): boolean => versao in TABELAS
export const temOpenGL = (versao: string): boolean => TABELAS[versao]?.openGL === true

export interface ResultadoLeve {
  texto: string
  /** Valor de cada chave que mudou, como estava. null: a linha não existia. */
  antes: Record<string, string | null>
  /** O que o app pôs em cada chave que mudou. */
  postos: Record<string, string>
}

/** Deixa o options.txt mais leve. Só mexe nas chaves da tabela e nunca aumenta um valor. */
export function deixarLeve(texto: string, versao: string): ResultadoLeve {
  const tabela = TABELAS[versao]
  const a = ler(texto)
  if (tabela && a.linhas.length === 0) a.linhas.push(`version:${tabela.dados}`)
  const antes: Record<string, string | null> = {}
  const postos: Record<string, string> = {}
  for (const o of tabela?.opcoes ?? DISTANCIAS) {
    const atual = valor(a, o.chave)
    if (atual !== null && jaEhLeve(atual, o)) continue
    antes[o.chave] = atual
    postos[o.chave] = o.alvo
    gravar(a, o.chave, o.alvo)
  }
  return { texto: escrever(a), antes, postos }
}

/** Junta os "antes" de duas aplicações: o mais antigo vale, para não perder o valor da pessoa. */
export const juntarAntes = (
  velho: Record<string, string | null>,
  novo: Record<string, string | null>
): Record<string, string | null> => ({ ...novo, ...velho })

/** Devolve só as chaves que ainda têm o valor que o app pôs. O que a pessoa mudou depois fica. */
export function voltarComoEstava(
  texto: string,
  antes: Record<string, string | null>,
  postos: Record<string, string>
): string {
  const a = ler(texto)
  for (const [chave, posto] of Object.entries(postos)) {
    if (!(chave in antes) || valor(a, chave) !== posto) continue
    gravar(a, chave, antes[chave])
  }
  return escrever(a)
}

const OPENGL = '"opengl"'

/**
 * Liga ou desliga "Usar OpenGL". Ligar devolve o valor de antes para guardar;
 * desligar põe de volta esse valor, se a linha ainda tem o que o app pôs.
 */
export function usarOpenGL(
  texto: string,
  ligar: boolean,
  antes: string | null = null
): { texto: string; antes: string | null } {
  const a = ler(texto)
  const atual = valor(a, 'preferredGraphicsBackend')
  if (ligar) {
    if (atual !== OPENGL) gravar(a, 'preferredGraphicsBackend', OPENGL)
    return { texto: escrever(a), antes: atual === OPENGL ? antes : atual }
  }
  if (atual === OPENGL) gravar(a, 'preferredGraphicsBackend', antes)
  return { texto: escrever(a), antes: null }
}

/** O relatório de travamento fala de vídeo. Os detalhes do sistema (que sempre citam a placa) e as linhas do stack ficam de fora. */
export function falaDeVideo(relatorio: string): boolean {
  // As linhas "at" do stack citam o pacote do OpenGL em qualquer travamento na renderização.
  const corpo = relatorio
    .split('-- System Details --')[0]
    .split(/\r?\n/)
    .filter((l) => !/^\s+at /.test(l))
    .join('\n')
  return /vulkan|opengl|driver|gpu/i.test(corpo)
}

/** O card da sessão oferece "Tentar com OpenGL". O app nunca liga a chave sozinho. */
export const oferecerOpenGL = (s: {
  versao: string
  openGL: boolean
  duracaoMs: number
  travou: boolean
  video: boolean
}): boolean => temOpenGL(s.versao) && !s.openGL && s.travou && s.video && s.duracaoMs < 120_000
