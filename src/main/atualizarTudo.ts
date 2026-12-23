import {
  EXTRAS_TIPOS,
  type AtualizacaoMod,
  type InfoServidor,
  type LoteAtualizacao,
  type Progresso,
  type ResultadoLote
} from '../shared/tipos'
import {
  dependenciaQueFicouFora,
  escolhidosDoLote,
  ficamSemDependencia,
  montarLote
} from '../shared/atualizarTudoRegras'
import { t } from '../shared/i18n'
import { ErroApp } from './erros'
import { lerEstadoPack } from './modpacks'
import {
  aplicarAtualizacoes,
  cancelarTroca,
  trocaNaFila,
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
}: AtualizacaoInterna): AtualizacaoMod => ({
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
    itens: entram.map((i) => ({ ...paraTela(i), projetoId: i.projetoId, precisa: i.precisa })),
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
  const { entram } = await lote(info)
  const escolhidos = escolhidosDoLote(entram, arquivos)
  if (!escolhidos.length) throw new ErroApp(t('p.mods.naoHaAtualizacaoParaAplicar'))
  const resultado: ResultadoLote = { atualizados: [], falhas: [], pendentes: [] }
  let semBackup = true
  // Passo 72 (A1): quem não entrou (desmarcado, falhou ou ficou pendente) segura quem depende dele.
  const naoEntraram = new Set(entram.filter((i) => !escolhidos.includes(i)).map((i) => i.projetoId))
  // Quem já se sabe que fica sem dependência sai antes do primeiro: num ciclo, a ordem não basta.
  const marcados = new Set(escolhidos.map((i) => i.arquivo))
  for (const { item } of ficamSemDependencia(entram, marcados)) naoEntraram.add(item.projetoId)
  for (const [n, a] of escolhidos.entries()) {
    const etapa = t('p.atualizarTudo.andamento', {
      n: n + 1,
      total: escolhidos.length,
      titulo: a.titulo
    })
    const progresso = (): void => aoProgredir({ etapa, recebido: n, total: escolhidos.length })
    progresso()
    const dep = dependenciaQueFicouFora(a, entram, naoEntraram)
    if (dep) {
      naoEntraram.add(a.projetoId)
      resultado.falhas.push({
        titulo: a.titulo,
        motivo: t('p.atualizarTudo.dependenciaFora', { dep: dep.titulo })
      })
      continue
    }
    try {
      if (!pastaLivre(info)) throw new ErroApp(t('p.atualizarTudo.servidorLigou'))
      // Um backup da pasta antes do primeiro que der certo, como no Atualizar de sempre.
      const novos = await aplicarAtualizacoes(info, [a], progresso, semBackup)
      semBackup = false
      const item = {
        arquivo: novos.get(a.arquivo) ?? a.arquivo,
        titulo: a.titulo,
        de: a.versaoAtual,
        para: a.versaoNova
      }
      // Passo 72 (A2): só diz "atualizado" do que entrou mesmo na pasta.
      if (await trocaNaFila(info, a.arquivo, item.arquivo)) {
        naoEntraram.add(a.projetoId)
        resultado.pendentes.push({ ...item, antigo: a.arquivo })
      } else resultado.atualizados.push(item)
    } catch (e) {
      naoEntraram.add(a.projetoId)
      resultado.falhas.push({ titulo: a.titulo, motivo: motivo(e) })
    }
  }
  aoProgredir({ etapa: '', recebido: escolhidos.length, total: escolhidos.length })
  if (resultado.pendentes.length)
    resultado.quandoEntram = info.jogador
      ? t('p.atualizarTudo.entramAoFecharOJogo')
      : t('p.atualizarTudo.entramAoDesligar')
  return resultado
}

// Volta cada arquivo do lote para a versão guardada antes. Não trava a versão: a pessoa só
// desfez o lote, não pediu para parar de atualizar.
export async function desfazerAtualizarTudo(
  info: InfoServidor,
  arquivos: unknown,
  pendentes: unknown = []
): Promise<ResultadoLote> {
  exigirPastaLivre(info)
  const nomes = Array.isArray(arquivos) ? arquivos.filter((a): a is string => nomeSeguro(a)) : []
  const trocas = Array.isArray(pendentes)
    ? pendentes.filter(
        (p): p is { arquivo: string; antigo: string } =>
          !!p && typeof p === 'object' && nomeSeguro(p.arquivo) && nomeSeguro(p.antigo)
      )
    : []
  if (!nomes.length && !trocas.length) throw new ErroApp(t('p.atualizarTudo.nadaParaDesfazer'))
  const resultado: ResultadoLote = { atualizados: [], falhas: [], pendentes: [] }
  // Passo 72 (A2): a troca que ainda espera é só cancelada; se já entrou, volta como as outras.
  for (const { arquivo, antigo } of trocas) {
    try {
      if (!(await cancelarTroca(info, antigo, arquivo))) await voltarVersao(info, arquivo, false)
      resultado.atualizados.push({ arquivo, titulo: arquivo, de: '', para: '' })
    } catch (e) {
      resultado.falhas.push({ titulo: arquivo, motivo: motivo(e) })
    }
  }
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
