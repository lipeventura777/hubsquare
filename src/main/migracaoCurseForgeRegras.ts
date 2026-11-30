import {
  idDoArquivoNaUrl,
  manifestoParaDisco,
  pendenciaParaDisco,
  semDadosDaApi
} from '../shared/dadosCurseForgeRegras'
import { validarManifesto } from './conviteRegras'

// Passo 37: tira dos arquivos salvos antes tudo o que veio da API do CurseForge e deixa só os ids.
// Cada função recebe o conteúdo do arquivo e devolve o conteúdo limpo; rodar de novo no que já
// está limpo devolve o mesmo conteúdo. Sem rede nem Electron (testado em tests/migracaoCurseForge.test.ts).

export type TipoDeArquivo =
  | 'pendencias' // downloads-pendentes.json (pasta de dados)
  | 'indiceDeDownloads' // downloads-manuais/indice.json (pasta de dados)
  | 'mods' // hubsquare-mods.json (servidor e instalação)
  | 'explorar' // hubsquare-explorar.json
  | 'organizacao' // hubsquare-organizacao.json
  | 'manifesto' // manifestos da instalação de convite
  | 'modpack' // hubsquare-modpack.json de um servidor feito de modpack do CurseForge

type Json = Record<string, unknown>
const objeto = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)

export function limparArquivo(tipo: TipoDeArquivo, dado: unknown): unknown {
  if (!objeto(dado)) return dado
  switch (tipo) {
    case 'pendencias': {
      if (!Array.isArray(dado.itens)) return dado
      return {
        ...dado,
        itens: dado.itens.map((p: Json) => {
          // O id do arquivo no fim da página, para os que o formato antigo gravou sem ele.
          const comId =
            p.fonte !== 'modrinth' && !p.versaoId && idDoArquivoNaUrl(p.url)
              ? { ...p, versaoId: idDoArquivoNaUrl(p.url) }
              : p
          return pendenciaParaDisco(comId)
        })
      }
    }
    case 'indiceDeDownloads':
      // Só guardava nome, tamanho, MD5 e página dos arquivos baixados: o SHA-1 é o nome da cópia.
      return {}
    case 'mods': {
      const itens = Array.isArray(dado.itens) ? dado.itens.map(semDadosDaApi) : dado.itens
      const pendentes = Array.isArray(dado.pendentes)
        ? dado.pendentes.map((p: Json) =>
            objeto(p.registro) ? { ...p, registro: semDadosDaApi(p.registro) } : p
          )
        : dado.pendentes
      return { ...dado, itens, pendentes }
    }
    case 'explorar':
      return Array.isArray(dado.datapacks)
        ? { ...dado, datapacks: dado.datapacks.map(semDadosDaApi) }
        : dado
    case 'organizacao': {
      if (!objeto(dado.anteriores)) return dado
      return {
        ...dado,
        anteriores: Object.fromEntries(
          Object.entries(dado.anteriores).map(([id, x]) => [
            id,
            objeto(x) && objeto(x.registro) ? { ...x, registro: semDadosDaApi(x.registro) } : x
          ])
        )
      }
    }
    case 'manifesto': {
      // Só o que traz os manuais do formato antigo (com nome, tamanho, hash e página).
      const antigo =
        Array.isArray(dado.manuais) &&
        dado.manuais.some(
          (m: unknown) =>
            objeto(m) && Object.keys(m).some((k) => k !== 'projetoId' && k !== 'versaoId')
        )
      if (!antigo) return dado
      try {
        return manifestoParaDisco(validarManifesto(dado))
      } catch {
        return dado // arquivo estragado: o app já lida com ele; a migração não mexe
      }
    }
    case 'modpack':
      return objeto(dado.indice) ? { ...dado, indice: { ...dado.indice, summary: '' } } : dado
  }
}
