// online-mode do server.properties. O servidor lê o valor como o Java lê um booleano: só "true"
// (sem diferenciar maiúsculas) liga. Sem a linha, o padrão do Minecraft é true.
export function precisaLigarOnlineMode(valor: string | undefined): boolean {
  if (valor === undefined) return false
  return valor.trim().toLowerCase() !== 'true'
}
