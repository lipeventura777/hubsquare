import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { EstadoPcFraco, InfoServidor, Progresso, ResultadoPcFraco } from '../shared/tipos'
import {
  deixarLeve,
  juntarAntes,
  temOpenGL,
  temTabela,
  usarOpenGL,
  voltarComoEstava
} from '../shared/pcFracoRegras'
import { t } from '../shared/i18n'
import { proibido } from './compatRegras'
import { gravarComSeguranca } from './config'
import { ErroApp } from './erros'
import { dadosPcFraco, guardarPcFraco, infoDaInstalacao, type PcFracoSalvo } from './instalacoes'
import { estadosDoJogo } from './jogo'
import { instalarPlano, listarInstalados, planejarInstalacao, removerMod } from './mods'

// Passo 72 (B3 a B5): "Deixar o jogo mais leve" e "Usar OpenGL", na aba Configurações da
// instalação. Só mexe no options.txt da pasta da instalação; a .minecraft nunca é tocada.

const SODIUM = 'AANobbMI' // projeto do Sodium no Modrinth
// shortcut: reconhece Sodium, Embeddium e Rubidium pelo nome do .jar ou do mod; ler o modid do
// .jar se aparecer um fork com outro nome.
const PARECE_SODIUM = /sodium|embeddium|rubidium/i
const OPENGL_LIGADO = /^preferredGraphicsBackend:"opengl"\s*$/m

const opcoes = (pasta: string): string => join(pasta, 'options.txt')
const lerOpcoes = (pasta: string): Promise<string> =>
  readFile(opcoes(pasta), 'utf8').catch(() => '')

function jogoAberto(id: string): boolean {
  const fase = estadosDoJogo()[id]?.fase
  return fase === 'abrindo' || fase === 'jogando'
}

type Sodium = EstadoPcFraco['sodium']

async function sodiumDe(
  info: InfoServidor,
  loader: string
): Promise<{ sodium: Sodium; token?: string; arquivos?: string[] }> {
  const naoDa = (motivo: string): { sodium: Sodium } => ({ sodium: { situacao: 'naoDa', motivo } })
  if (loader !== 'fabric' && loader !== 'neoforge') {
    return naoDa(t(loader === 'forge' ? 'p.pcFraco.semSodiumForge' : 'p.pcFraco.semSodiumVanilla'))
  }
  const ja = (await listarInstalados(info)).itens.find(
    (m) => m.projetoId === SODIUM || PARECE_SODIUM.test(`${m.arquivo} ${m.titulo}`)
  )
  if (ja) return { sodium: { situacao: 'jaTem', titulo: ja.titulo } }
  const plano = await planejarInstalacao(info, SODIUM).catch(() => null)
  if (!plano) return naoDa(t('p.pcFraco.semConexao'))
  if (!plano.itens.length) return naoDa(t('p.pcFraco.semVersao', { versao: info.versao }))
  const j = info.jogador
  if (j?.servidor && plano.itens.some((x) => proibido([x.arquivo, x.titulo], j.proibidos))) {
    return naoDa(t('p.pcFraco.proibido', { servidor: j.servidor }))
  }
  return {
    sodium: {
      situacao: 'instalar',
      itens: plano.itens.map(({ titulo, versao }) => ({ titulo, versao }))
    },
    token: plano.token,
    arquivos: plano.itens.map((x) => x.arquivo)
  }
}

const vazio = (p: PcFracoSalvo): boolean =>
  !Object.keys(p.postos).length && !p.sodium.length && !p.openGL

export async function estadoPcFraco(id: unknown): Promise<EstadoPcFraco> {
  const { i, perguntar } = await dadosPcFraco(id)
  const texto = await lerOpcoes(i.pasta)
  const r = deixarLeve(texto, i.versao)
  const { sodium } = await sodiumDe(await infoDaInstalacao(i.id), i.loader)
  return {
    tabela: temTabela(i.versao),
    mudancas: Object.entries(r.postos).map(([chave, depois]) => ({
      chave,
      antes: r.antes[chave],
      depois
    })),
    aplicado: !!i.pcFraco && (!!Object.keys(i.pcFraco.postos).length || !!i.pcFraco.sodium.length),
    jogoAberto: jogoAberto(i.id),
    perguntarOpcoes: perguntar,
    modpack: i.origem.tipo === 'modpack',
    sodium,
    openGL: { disponivel: temOpenGL(i.versao), ligado: OPENGL_LIGADO.test(texto) }
  }
}

function exigirFechado(id: string): void {
  if (jogoAberto(id)) throw new ErroApp(t('p.pcFraco.fecheOJogo'))
}

export async function aplicarPcFraco(
  id: unknown,
  aoProgredir: (p: Progresso) => void
): Promise<ResultadoPcFraco> {
  const { i, perguntar } = await dadosPcFraco(id)
  exigirFechado(i.id)
  if (perguntar) throw new ErroApp(t('p.pcFraco.respondaAntes'))
  const r = deixarLeve(await lerOpcoes(i.pasta), i.versao)
  const velho = i.pcFraco
  const salvo: PcFracoSalvo = {
    // Aplicar de novo não perde os valores de antes: o mais antigo vale.
    antes: juntarAntes(velho?.antes ?? {}, r.antes),
    postos: { ...velho?.postos, ...r.postos },
    sodium: velho?.sodium ?? [],
    ...(velho?.openGL && { openGL: velho.openGL })
  }
  // O registro vai antes do arquivo: se o app fechar no meio, o valor de antes não se perde.
  await guardarPcFraco(i.id, salvo)
  const mudou = Object.keys(r.postos).length
  if (mudou) await gravarComSeguranca(opcoes(i.pasta), r.texto)

  const info = await infoDaInstalacao(i.id)
  const s = await sodiumDe(info, i.loader)
  if (s.sodium.situacao !== 'instalar' || !s.token) return { opcoes: mudou, sodium: 'pulado' }
  try {
    await instalarPlano(info, s.token, aoProgredir)
  } catch (e) {
    // As opções já mudaram: a tela conta o que deu certo e o que não deu.
    return { opcoes: mudou, sodium: 'falhou', erroSodium: (e as Error).message }
  }
  await guardarPcFraco(i.id, { ...salvo, sodium: [...salvo.sodium, ...(s.arquivos ?? [])] })
  return { opcoes: mudou, sodium: 'instalado' }
}

// Volta só as opções que ainda têm o valor que o app pôs e tira só o Sodium que o app instalou.
export async function voltarPcFraco(id: unknown): Promise<void> {
  const { i } = await dadosPcFraco(id)
  exigirFechado(i.id)
  const p = i.pcFraco
  if (!p) return
  if (Object.keys(p.postos).length) {
    const texto = await lerOpcoes(i.pasta)
    const novo = voltarComoEstava(texto, p.antes, p.postos)
    if (novo !== texto) await gravarComSeguranca(opcoes(i.pasta), novo)
  }
  if (p.sodium.length) {
    const info = await infoDaInstalacao(i.id)
    for (const a of p.sodium) {
      // Desativado ainda é o do app; se a pessoa já tirou, nada a fazer.
      const jar = join(i.pasta, 'mods', a)
      if (existsSync(jar) || existsSync(`${jar}.disabled`)) await removerMod(info, a)
    }
  }
  const resto: PcFracoSalvo = {
    antes: {},
    postos: {},
    sodium: [],
    ...(p.openGL && { openGL: p.openGL })
  }
  await guardarPcFraco(i.id, vazio(resto) ? undefined : resto)
}

// "Usar OpenGL": ligar guarda o valor de antes; desligar põe esse valor de volta.
export async function usarOpenGLPcFraco(id: unknown, ligar: unknown): Promise<void> {
  if (typeof ligar !== 'boolean') throw new ErroApp(t('p.pcFraco.respostaInvalida'))
  const { i } = await dadosPcFraco(id)
  if (!temOpenGL(i.versao)) throw new ErroApp(t('p.pcFraco.semOpenGL', { versao: i.versao }))
  exigirFechado(i.id)
  const p: PcFracoSalvo = i.pcFraco ?? { antes: {}, postos: {}, sodium: [] }
  const r = usarOpenGL(await lerOpcoes(i.pasta), ligar, p.openGL?.antes ?? null)
  if (ligar) {
    await guardarPcFraco(i.id, { ...p, openGL: { antes: r.antes } })
    await gravarComSeguranca(opcoes(i.pasta), r.texto)
    return
  }
  await gravarComSeguranca(opcoes(i.pasta), r.texto)
  const resto: PcFracoSalvo = { antes: p.antes, postos: p.postos, sodium: p.sodium }
  await guardarPcFraco(i.id, vazio(resto) ? undefined : resto)
}

// O card da sessão: a chave Usar OpenGL está ligada nesta instalação?
export async function openGLLigado(id: unknown): Promise<boolean> {
  const { i } = await dadosPcFraco(id)
  return OPENGL_LIGADO.test(await lerOpcoes(i.pasta))
}
