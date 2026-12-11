import {
  EXTRAS_TIPOS,
  type InfoServidor,
  type LoteAtualizacao,
  type Progresso,
  type ResultadoLote
} from '../shared/tipos'
import { escolhidosDoLote, montarLote } from '../shared/atualizarTudoRegras'
import { t } from '../shared/i18n'
import { ErroApp } from './erros'
import { lerEstadoPack } from './modpacks'
import {
  aplicarAtualizacoes,
  procurarAtualizacoes,
  voltarVersao,
  type AtualizacaoInterna
} from './mods'
import { nomeSeguro } from './modsRegras'
import { pastaLivre } from './pastaLivre'

// Passo 67 (A): "Atualizar tudo". Atualiza um item por vez: a falha de um não para os outros.
// Cada um guarda a versão de agora como "anterior" (o mesmo da Fase 25), e o Desfazer volta
// para ela.

async function lote(info: InfoServidor): Promise<ReturnType<typeof montarLote<CandidatoInterno>>> {
  const [achadas, pack] = await Promise.all([
    procurarAtualizacoes(info, false, true),
    lerEstadoPack(info)
  ])
  const pasta = EXTRAS_TIPOS[info.tipo]
  const doPack = new Set(Object.keys(pack?.geridos ?? {}))
  return montarLote(
    achadas.map((a) => ({
      ...a,
      doModpack: doPack.has(`${pasta}/${a.arquivo}`),
      soPeloSite: !!a.manual,
      precisa: (a.nova?.dependencies ?? []).flatMap((d) =>
        d.dependency_type === 'required' && d.project_id ? [d.project_id] : []
      )
    }))
  )
}

type CandidatoInterno = AtualizacaoInterna & {
  doModpack: boolean
  soPeloSite: boolean
  precisa: string[]
}

const paraTela = ({
  arquivo,
  titulo,
  icone,
  versaoAtual,
  versaoNova,
  fonte,
  manual
}: AtualizacaoInterna): LoteAtualizacao['itens'][number] => ({
  arquivo,
  titulo,
  icone,
  versaoAtual,
  versaoNova,
  fonte,
  manual: typeof manual === 'string' ? manual : null
})

export async function planejarAtualizarTudo(info: InfoServidor): Promise<LoteAtualizacao> {
  const { entram, fora } = await lote(info)
  return {
    itens: entram.map(paraTela),
    fora: fora.map((f) => ({ ...paraTela(f), motivo: f.motivo }))
  }
}

function exigirPastaLivre(info: InfoServidor): void {
  // No servidor, só desligado (A5); a instalação do jogador vale sempre.
  if (!pastaLivre(info)) throw new ErroApp(t('p.servidor.desligueOServidorETente'))
}

export async function atualizarTudo(
  info: InfoServidor,
  arquivos: unknown,
  aoProgredir: (p: Progresso) => void
): Promise<ResultadoLote> {
  exigirPastaLivre(info)
  // Procura de novo: a tela pode estar velha, e só vale o que ainda tem atualização agora.
  const escolhidos = escolhidosDoLote((await lote(info)).entram, arquivos)
  if (!escolhidos.length) throw new ErroApp(t('p.mods.naoHaAtualizacaoParaAplicar'))
  const resultado: ResultadoLote = { atualizados: [], falhas: [] }
  let semBackup = true
  for (const [n, a] of escolhidos.entries()) {
    const etapa = t('p.atualizarTudo.andamento', {
      n: n + 1,
      total: escolhidos.length,
      titulo: a.titulo
    })
    const progresso = (): void => aoProgredir({ etapa, recebido: n, total: escolhidos.length })
    progresso()
    try {
      if (!pastaLivre(info)) throw new ErroApp(t('p.atualizarTudo.servidorLigou'))
      // Um backup da pasta antes do primeiro que der certo, como no Atualizar de sempre.
      const novos = await aplicarAtualizacoes(info, [a], progresso, semBackup)
      semBackup = false
      resultado.atualizados.push({
        arquivo: novos.get(a.arquivo) ?? a.arquivo,
        titulo: a.titulo,
        de: a.versaoAtual,
        para: a.versaoNova
      })
    } catch (e) {
      resultado.falhas.push({ titulo: a.titulo, motivo: motivo(e) })
    }
  }
  aoProgredir({ etapa: '', recebido: escolhidos.length, total: escolhidos.length })
  return resultado
}

// Volta cada arquivo do lote para a versão guardada antes. Não trava a versão: a pessoa só
// desfez o lote, não pediu para parar de atualizar.
export async function desfazerAtualizarTudo(
  info: InfoServidor,
  arquivos: unknown
): Promise<ResultadoLote> {
  exigirPastaLivre(info)
  const nomes = Array.isArray(arquivos) ? arquivos.filter((a): a is string => nomeSeguro(a)) : []
  if (!nomes.length) throw new ErroApp(t('p.atualizarTudo.nadaParaDesfazer'))
  const resultado: ResultadoLote = { atualizados: [], falhas: [] }
  for (const arquivo of nomes) {
    try {
      await voltarVersao(info, arquivo, false)
      resultado.atualizados.push({ arquivo, titulo: arquivo, de: '', para: '' })
    } catch (e) {
      resultado.falhas.push({ titulo: arquivo, motivo: motivo(e) })
    }
  }
  return resultado
}

// Para a tela, só a frase do erro (sem pilha).
function motivo(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
