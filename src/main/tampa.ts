import { existsSync } from 'fs'
import { readFile, rename, rm, writeFile } from 'fs/promises'
import { lerEsquemaAtivo, lerSaidaTampa, validarTampa, type TampaOriginal } from './energiaRegras'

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
): { trocar: () => Promise<void>; devolver: () => Promise<void>; trocada: () => boolean } {
  let fila: Promise<unknown> = Promise.resolve()
  // Passo 65: o "não fazer nada" está mesmo aplicado. O arquivo sozinho não diz isso: ele também
  // sobra de uma devolução que falhou no meio (com parte do valor antigo já devolvido).
  let aplicada = false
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

  // O valor de antes guardado no arquivo, ou null se ele está estragado.
  const lerGuardado = async (): Promise<TampaOriginal | null> => {
    try {
      return validarTampa(JSON.parse(await readFile(arquivo, 'utf8')))
    } catch {
      return null
    }
  }

  const devolverAgora = async (): Promise<void> => {
    if (!existsSync(arquivo)) return
    aplicada = false
    let original: TampaOriginal | null = null
    let problema: unknown = new Error('tampa-original.json fora do formato')
    // Falha ao ler (arquivo preso por outro programa) sobe sem apagar: a próxima vez tenta de novo.
    const texto = await readFile(arquivo, 'utf8')
    try {
      original = validarTampa(JSON.parse(texto))
    } catch (e) {
      problema = e // arquivo estragado: não dá para saber o valor antigo
    }
    if (original) await gravarValores(original.esquema, original.ac, original.dc)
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
            await gravarValores(guardado.esquema, 0, 0)
            aplicada = true
            return
          }
          await devolverAgora() // estragado: avisa e apaga; segue com uma troca nova
        }
        const original = lerSaidaTampa(await powercfg(['/qh', 'SCHEME_CURRENT', ...TAMPA]))
        if (!original) throw new Error('não deu para ler a ação da tampa no powercfg')
        const temporario = `${arquivo}.tmp`
        await writeFile(temporario, JSON.stringify(original))
        await rename(temporario, arquivo)
        try {
          await gravarValores(original.esquema, 0, 0)
          aplicada = true
        } catch (e) {
          await devolverAgora().catch(() => {})
          throw e
        }
      }),
    devolver: () => emFila(devolverAgora),
    trocada: () => existsSync(arquivo)
  }
}
