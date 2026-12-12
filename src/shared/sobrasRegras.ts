// Passo 70 (C): arquivos do app guardados pelo id do servidor, fora da pasta dele. Regra sem
// arquivos (testada em tests/sobrasRegras.test.ts).

// Dos nomes na pasta `discord`, os `<id>.bin` cujo id não é de nenhum servidor que existe.
// O que não termina em .bin nunca entra.
export function binsSemServidor(nomes: string[], idsVivos: string[]): string[] {
  const vivos = new Set(idsVivos)
  return nomes.filter((n) => n.endsWith('.bin') && !vivos.has(n.slice(0, -4)))
}
