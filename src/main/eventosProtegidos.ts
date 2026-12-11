import type { EventEmitter } from 'events'

// Passo 64: cada ouvinte roda protegido. O erro de um vai para `aoErrar` e não impede os outros
// ouvintes nem o resto de quem emitiu (o fim() do Java, por exemplo, que ainda avisa o desligou).
// Sem sentido especial para 'error': nenhum emissor que usa isto emite esse evento.
export function protegerOuvintes(
  emissor: Pick<EventEmitter, 'emit' | 'rawListeners'>,
  aoErrar: (evento: string, e: unknown) => void
): void {
  emissor.emit = (evento: string | symbol, ...dados: unknown[]): boolean => {
    // rawListeners devolve uma cópia; os "once" se tiram sozinhos quando chamados.
    const ouvintes = emissor.rawListeners(evento) as ((...d: unknown[]) => void)[]
    for (const ouvinte of ouvintes) {
      try {
        ouvinte.apply(emissor, dados)
      } catch (e) {
        aoErrar(String(evento), e)
      }
    }
    return ouvintes.length > 0
  }
}
