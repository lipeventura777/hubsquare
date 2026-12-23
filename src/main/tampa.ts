import { existsSync } from 'fs'
import { readFile, rename, rm, writeFile } from 'fs/promises'
import { lerEsquemaAtivo, lerSaidaTampa, validarTampas, type TampaOriginal } from './energiaRegras'

// Passo 63, parte B2: troca a ação da tampa para "não fazer nada" enquanto um servidor está no
// ar e devolve o valor antigo depois. O valor antigo fica num arquivo ANTES da troca, para o app
// devolver ao abrir se fechou de repente. Sem Electron: os testes passam um powercfg simulado.

// Roda o powercfg com estes argumentos e devolve a saída (falha se o código de saída não for 0).
export type Powercfg = (argumentos: string[]) => Promise<string>

const TAMPA = ['SUB_BUTTONS', 'LIDACTION']

export function criarTampa(
  powercfg: Powercfg,
  arquivo: string,
  // Passo 64: o arquivo estava estragado e o valor antigo se perdeu. Chamado antes de apagá-lo.
  aoEstragado: (e: unknown) => void = () => {}
): {
  trocar: () => Promise<void>
  devolver: () => Promise<void>
  trocada: () => boolean
  acompanhar: () => Promise<void>
} {
  let fila: Promise<unknown> = Promise.resolve()
  // Passo 65: o "não fazer nada" está mesmo aplicado. O arquivo sozinho não diz isso: ele também
  // sobra de uma devolução que falhou no meio (com parte do valor antigo já devolvido).
  let aplicada = false
  // Passo 72 (A3): os planos em que o "não fazer nada" foi mesmo aplicado. Plano que está no
  // arquivo mas não aqui (o powercfg falhou) é tentado de novo, sem regravar o valor de antes.
  const aplicados = new Set<string>()
  const chave = (esquema: string): string => esquema.toLowerCase()
  // Uma coisa por vez: ligar e desligar rápido nunca cruza uma troca com uma devolução.
  const emFila = (tarefa: () => Promise<void>): Promise<void> => {
    const r = fila.then(tarefa)
    fila = r.catch(() => {})
    return r
  }

  async function gravarValores(esquema: string, ac: number, dc: number): Promise<void> {
    await powercfg(['/setacvalueindex', esquema, ...TAMPA, String(ac)])
    await powercfg(['/setdcvalueindex', esquema, ...TAMPA, String(dc)])
    // O Windows só aplica no plano ativo depois de ativá-lo de novo.
    const ativo = lerEsquemaAtivo(await powercfg(['/getactivescheme']))
    if (ativo?.toLowerCase() === esquema.toLowerCase()) await powercfg(['/setactive', esquema])
  }

  // Os valores de antes guardados no arquivo (um por plano), ou null se ele está estragado.
  const lerGuardado = async (): Promise<TampaOriginal[] | null> => {
    try {
      return validarTampas(JSON.parse(await readFile(arquivo, 'utf8')))
    } catch {
      return null
    }
  }

  // Grava antes de mexer no powercfg: se o app fechar no meio, abrir de novo devolve tudo.
  async function guardar(lista: TampaOriginal[]): Promise<void> {
    const [primeiro, ...outros] = lista
    const temporario = `${arquivo}.tmp`
    await writeFile(temporario, JSON.stringify(outros.length ? { ...primeiro, outros } : primeiro))
    await rename(temporario, arquivo)
  }

  const devolverAgora = async (): Promise<void> => {
    if (!existsSync(arquivo)) return
    aplicada = false
    aplicados.clear()
    let originais: TampaOriginal[] | null = null
    let problema: unknown = new Error('tampa-original.json fora do formato')
    // Falha ao ler (arquivo preso por outro programa) sobe sem apagar: a próxima vez tenta de novo.
    const texto = await readFile(arquivo, 'utf8')
    try {
      originais = validarTampas(JSON.parse(texto))
    } catch (e) {
      problema = e // arquivo estragado: não dá para saber o valor antigo
    }
    // Devolve em cada plano que o app mudou. Uma falha sobe com o arquivo ainda em disco.
    if (originais) for (const o of originais) await gravarValores(o.esquema, o.ac, o.dc)
    else {
      // Avisa antes de apagar: a pessoa confere a tampa no Windows. Um aviso que falha não segura
      // o arquivo, senão a tampa nunca mais seria trocada.
      try {
        aoEstragado(problema)
      } catch {
        // nada a fazer: o registro de erros já é o último recurso
      }
    }
    await rm(arquivo, { force: true })
  }

  return {
    trocar: () =>
      emFila(async () => {
        if (existsSync(arquivo)) {
          if (aplicada) return // já trocada (o arquivo guarda o valor de antes)
          // Sobrou de uma devolução pela metade: reaplica o "não fazer nada" sem regravar o arquivo,
          // que continua com o valor de antes da primeira troca.
          const guardado = await lerGuardado()
          if (guardado) {
            for (const g of guardado) {
              await gravarValores(g.esquema, 0, 0)
              aplicados.add(chave(g.esquema))
            }
            aplicada = true
            return
          }
          await devolverAgora() // estragado: avisa e apaga; segue com uma troca nova
        }
        const original = lerSaidaTampa(await powercfg(['/qh', 'SCHEME_CURRENT', ...TAMPA]))
        if (!original) throw new Error('não deu para ler a ação da tampa no powercfg')
        await guardar([original])
        try {
          await gravarValores(original.esquema, 0, 0)
          aplicados.add(chave(original.esquema))
          aplicada = true
        } catch (e) {
          await devolverAgora().catch(() => {})
          throw e
        }
      }),
    devolver: () => emFila(devolverAgora),
    // Passo 67 (C1): o Windows trocou de plano (ex.: o da bateria) com o servidor no ar. O plano
    // novo também ganha o "não fazer nada", e o valor dele de antes entra no arquivo.
    acompanhar: () =>
      emFila(async () => {
        if (!aplicada) return
        const ativo = lerEsquemaAtivo(await powercfg(['/getactivescheme']))
        const lista = await lerGuardado()
        if (!ativo || !lista || aplicados.has(chave(ativo))) return
        if (lista.some((o) => chave(o.esquema) === chave(ativo))) {
          // Já guardado, mas a escrita falhou: só tenta de novo. O valor de antes fica no arquivo.
          await gravarValores(ativo, 0, 0)
          aplicados.add(chave(ativo))
          return
        }
        const original = lerSaidaTampa(await powercfg(['/qh', 'SCHEME_CURRENT', ...TAMPA]))
        if (original?.esquema.toLowerCase() !== ativo.toLowerCase()) return // trocou de novo agora
        await guardar([...lista, original])
        await gravarValores(original.esquema, 0, 0)
        aplicados.add(chave(original.esquema))
      }),
    trocada: () => existsSync(arquivo)
  }
}
