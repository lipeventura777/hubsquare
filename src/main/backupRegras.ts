// Regras dos backups sem arquivos (testadas em tests/backupRegras.test.ts).

// ---------- Passo 65, parte C ----------

// Dia local de um backup, pelo nome do arquivo (2026-11-09_16-46-05.zip → 2026-11-09).
export const diaDoBackup = (arquivo: string): string => arquivo.slice(0, 10)

const diaLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// C2: rotação nova. Fica: os 3 mais novos e o mais novo de cada um dos últimos 7 dias (contando
// hoje). Só vale para os backups feitos depois da regra (daRegra); os de antes nunca saem por
// causa dela. Protegidos nunca saem. `lista` vem do mais novo para o mais velho.
export function rotacaoNova<B extends { arquivo: string; protegido: boolean }>(
  lista: B[],
  daRegra: (b: B) => boolean,
  agora: Date
): B[] {
  const novos = lista.filter(daRegra)
  const fica = new Set(novos.slice(0, 3))
  const dias = new Set(
    Array.from({ length: 7 }, (_, i) =>
      diaLocal(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - i))
    )
  )
  const vistos = new Set<string>()
  for (const b of novos) {
    const dia = diaDoBackup(b.arquivo)
    if (dias.has(dia) && !vistos.has(dia)) {
      vistos.add(dia)
      fica.add(b)
    }
  }
  return novos.filter((b) => !fica.has(b) && !b.protegido)
}

// Passo 67 (C2): Limpar backups antigos. A mesma regra vale para todos, também os de antes dela.
// Protegidos ficam. `lista` vem do mais novo para o mais velho.
export const limpezaDeAntigos = <B extends { arquivo: string; protegido: boolean }>(
  lista: B[],
  agora: Date
): B[] => rotacaoNova(lista, () => true, agora)

// C3: a cópia extra recebe no máximo um backup por dia. `naPasta`: os backups que já estão lá.
export const copiarHoje = (novo: string, naPasta: string[]): boolean =>
  !naPasta.some((n) => diaDoBackup(n) === diaDoBackup(novo))

// C3: na pasta da cópia ficam os 7 mais novos; o resto sai (só backups com o nome do app).
export const sobrandoNaCopia = (naPasta: string[], manter = 7): string[] =>
  [...naPasta].sort((a, b) => b.localeCompare(a)).slice(manter)
