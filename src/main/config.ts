import { readFile, rename, writeFile } from 'fs/promises'
import { totalmem } from 'os'
import { join } from 'path'
import {
  DIFICULDADES,
  MODOS,
  type DadosConfiguracoes,
  type InfoServidor,
  type LimitesRam
} from '../shared/tipos'
import { MAX_MOTD } from '../shared/motd'
import { ErroApp } from './erros'
import { portaDe, portaValida } from '../shared/redeRegras'
import { lerPropriedades, mudarPropriedades } from './propriedades'
import { t } from '../shared/i18n'

// ---------- Arquivos ----------

export async function lerTexto(arquivo: string): Promise<string> {
  try {
    return await readFile(arquivo, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw e
  }
}

// Grava num arquivo temporário e troca no fim: se o PC desligar no meio, o original não se perde.
// Uma gravação de cada vez por arquivo: a tela pede o mesmo dado de vários lugares ao mesmo tempo, e
// duas trocas (rename) juntas sobre o mesmo destino falham no Windows (ENOENT no temporário que a
// outra já levou, ou EPERM no destino).
const filas = new Map<string, Promise<unknown>>()

// No Windows, a troca recusa (EPERM/EACCES/EBUSY) por um instante quando outro processo está com o
// destino aberto, como o antivírus olhando o arquivo recém-gravado ou outra leitura do app. Tenta de
// novo algumas vezes, com espera crescente (até ~1,5 s no total); outro erro sobe na hora.
export async function trocarComPaciencia(de: string, para: string, tentativas = 6): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      return await rename(de, para)
    } catch (e) {
      const codigo = (e as NodeJS.ErrnoException).code
      if (i >= tentativas || !['EPERM', 'EACCES', 'EBUSY'].includes(codigo ?? '')) throw e
      await new Promise((ok) => setTimeout(ok, 50 * i))
    }
  }
}

export function gravarComSeguranca(
  arquivo: string,
  texto: string,
  codificacao: BufferEncoding = 'utf8'
): Promise<void> {
  const vez = (filas.get(arquivo) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      await writeFile(`${arquivo}.tmp`, texto, codificacao)
      await trocarComPaciencia(`${arquivo}.tmp`, arquivo)
    })
  filas.set(arquivo, vez)
  void vez.then(
    () => filas.get(arquivo) === vez && filas.delete(arquivo),
    () => filas.get(arquivo) === vez && filas.delete(arquivo)
  )
  return vez
}

export async function lerArquivoPropriedades(pasta: string): Promise<Map<string, string>> {
  return lerPropriedades(await lerTexto(join(pasta, 'server.properties')))
}

// Se o arquivo ainda não existe (servidor nunca ligou), cria só com essas chaves;
// o Minecraft completa o resto na primeira vez que ligar e mantém o que já está lá.
export async function gravarPropriedades(
  pasta: string,
  mudancas: Record<string, string>
): Promise<void> {
  const arquivo = join(pasta, 'server.properties')
  await gravarComSeguranca(arquivo, mudarPropriedades(await lerTexto(arquivo), mudancas))
}

// ---------- RAM e PvP ----------

export function limitesRam(): LimitesRam {
  const totalGb = Math.floor(totalmem() / 1024 ** 3)
  const max = Math.max(2, totalGb - 2) // deixa uns 2 GB para o Windows
  const sugerida = Math.min(max, Math.max(2, Math.min(8, Math.round(totalGb / 2))))
  return { min: 1, max, sugerida }
}

export function ramDoServidor(info: InfoServidor): number {
  const { min, max, sugerida } = limitesRam()
  return Math.min(max, Math.max(min, Math.round(info.ram ?? sugerida)))
}

// Da 1.21.9 em diante o PvP saiu do server.properties e virou a regra do jogo "pvp".
export function pvpEhRegraDoJogo(versao: string): boolean {
  const [a = 0, b = 0, c = 0] = versao.split('.').map((n) => parseInt(n, 10) || 0)
  return a > 1 || (a === 1 && (b > 21 || (b === 21 && c >= 9)))
}

// ---------- Ler e salvar a tela de configurações ----------

// Versões antigas gravam modo e dificuldade como número (0, 1, 2, 3).
function normalizar<T extends string>(
  valor: string | undefined,
  opcoes: readonly T[],
  padrao: T
): T {
  if (valor && (opcoes as readonly string[]).includes(valor)) return valor as T
  return opcoes[Number(valor)] ?? padrao
}

export async function lerConfiguracoes(info: InfoServidor): Promise<DadosConfiguracoes> {
  const p = await lerArquivoPropriedades(info.pasta)
  return {
    configuracoes: {
      modoDeJogo: normalizar(p.get('gamemode'), MODOS, 'survival'),
      dificuldade: normalizar(p.get('difficulty'), DIFICULDADES, 'easy'),
      maxJogadores: Number(p.get('max-players')) || 20,
      motd: p.get('motd') ?? 'A Minecraft Server',
      pvp: pvpEhRegraDoJogo(info.versao) ? (info.pvp ?? true) : p.get('pvp') !== 'false',
      ramGb: ramDoServidor(info),
      porta: portaDe(p.get('server-port'))
    },
    ram: limitesRam()
  }
}

// Valida tudo o que veio da tela, grava no server.properties e devolve o que vai no hubsquare.json.
// shortcut: grava modo e dificuldade como nome; versões anteriores à 1.13 só entendem número.
export async function salvarConfiguracoes(
  info: InfoServidor,
  valor: unknown
): Promise<{ ram: number; pvp: boolean }> {
  const c = (valor ?? {}) as Record<string, unknown>
  const { min, max } = limitesRam()
  if (!MODOS.includes(c.modoDeJogo as never)) throw new ErroApp(t('p.config.escolhaUmModoDeJogo'))
  if (!DIFICULDADES.includes(c.dificuldade as never)) {
    throw new ErroApp(t('p.config.escolhaUmaDificuldadeDaLista'))
  }
  const jogadores = c.maxJogadores
  if (!Number.isInteger(jogadores) || (jogadores as number) < 1 || (jogadores as number) > 1000) {
    throw new ErroApp(t('p.config.oMaximoDeJogadoresPrecisa'))
  }
  // Até duas linhas (separadas por \n), como na lista de servidores do jogo.
  if (
    typeof c.motd !== 'string' ||
    /\r/.test(c.motd) ||
    c.motd.split('\n').length > 2 ||
    c.motd.length > MAX_MOTD
  ) {
    throw new ErroApp(t('p.config.aMensagemDoServidorMotd', { MAX_MOTD }))
  }
  if (typeof c.pvp !== 'boolean') throw new ErroApp(t('p.config.escolhaSeOPvpFica'))
  const ram = c.ramGb
  if (!Number.isInteger(ram) || (ram as number) < min || (ram as number) > max) {
    throw new ErroApp(t('p.config.aRamPrecisaFicarEntre', { min, max }))
  }

  // Fase E3: a porta só muda aqui, pelo usuário; o app nunca troca sozinho.
  if (!portaValida(c.porta)) throw new ErroApp(t('p.config.aPortaPrecisaSerUm'))

  const mudancas: Record<string, string> = {
    gamemode: c.modoDeJogo as string,
    'server-port': String(c.porta),
    difficulty: c.dificuldade as string,
    'max-players': String(jogadores),
    motd: c.motd
  }
  if (!pvpEhRegraDoJogo(info.versao)) mudancas.pvp = String(c.pvp)
  await gravarPropriedades(info.pasta, mudancas)
  // Confere lendo de volta (acentos e § são gravados como \uXXXX).
  if ((await lerArquivoPropriedades(info.pasta)).get('motd') !== c.motd) {
    throw new ErroApp(t('p.config.oMotdFoiGravadoMas'))
  }
  return { ram: ram as number, pvp: c.pvp }
}
