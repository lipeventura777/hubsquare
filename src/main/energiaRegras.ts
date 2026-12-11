// Passo 63, parte B: regras puras do bloqueio de suspensão e da ação da tampa (sem Electron).

// O que a tampa faz no Windows (powercfg, LIDACTION): 0 nada, 1 suspender, 2 hibernar, 3 desligar.
export interface TampaOriginal {
  esquema: string // GUID do plano de energia em que o valor foi lido
  ac: number // na tomada
  dc: number // na bateria
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const valorDaTampa = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3

// O arquivo de devolução vira argumento do powercfg: só passa o que tem a forma certa.
export function validarTampa(d: unknown): TampaOriginal | null {
  if (!d || typeof d !== 'object') return null
  const { esquema, ac, dc } = d as Record<string, unknown>
  if (typeof esquema !== 'string' || !GUID.test(esquema) || !valorDaTampa(ac) || !valorDaTampa(dc))
    return null
  return { esquema, ac, dc }
}

// Passo 67 (C1): o Windows trocou de plano com o servidor no ar. O primeiro plano fica no topo do
// arquivo (como antes) e os outros em "outros". Devolve a lista, ou null se algo estiver fora da forma.
export function validarTampas(d: unknown): TampaOriginal[] | null {
  const primeiro = validarTampa(d)
  if (!primeiro) return null
  const outros = (d as Record<string, unknown>).outros
  if (outros === undefined) return [primeiro]
  if (!Array.isArray(outros) || outros.length > 20) return null
  const lista = outros.map(validarTampa)
  return lista.every((x): x is TampaOriginal => !!x) ? [primeiro, ...lista] : null
}

// Saída de "powercfg /qh SCHEME_CURRENT SUB_BUTTONS LIDACTION". O texto muda com o idioma do
// Windows: o primeiro GUID é o do plano e os dois últimos 0x... são tomada e bateria.
export function lerSaidaTampa(saida: string): TampaOriginal | null {
  const esquema = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(saida)?.[0]
  const valores = [...saida.matchAll(/0x([0-9a-f]{8})/gi)].map((m) => parseInt(m[1], 16))
  if (!esquema || valores.length < 2) return null
  const [ac, dc] = valores.slice(-2)
  return validarTampa({ esquema, ac, dc })
}

// Primeiro GUID de "powercfg /getactivescheme".
export function lerEsquemaAtivo(saida: string): string | null {
  return /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(saida)?.[0] ?? null
}

// Bloqueio de suspensão: liga uma vez quando precisa e desliga uma vez quando não precisa mais.
// O servidor fica protegido do "ligando" até o "desligado" (salvar o mundo inclui o desligando).
export function criarBloqueio(
  iniciar: () => number,
  parar: (id: number) => void
): {
  ajustar: (precisa: boolean) => void
  ativo: () => boolean
} {
  let id: number | null = null
  return {
    ajustar: (precisa) => {
      if (precisa && id === null) id = iniciar()
      else if (!precisa && id !== null) {
        parar(id)
        id = null
      }
    },
    ativo: () => id !== null
  }
}
