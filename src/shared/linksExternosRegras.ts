// Passo 35: o que fazer com um link que a tela pediu para abrir fora do app.
// Só https. Domínio conhecido abre direto; qualquer outro pede confirmação dentro do app.

// Domínios que o app já usa em links (e os subdomínios deles: cdn.modrinth.com, www.curseforge.com...).
export const DOMINIOS_CONHECIDOS: readonly string[] = [
  'modrinth.com',
  'curseforge.com',
  'hangar.papermc.io',
  'github.com',
  'minecraft.net',
  'help.minecraft.net',
  'playit.gg',
  'radmin-vpn.com',
  'tailscale.com',
  'aka.ms',
  // Ajuda dos erros da conta Microsoft (prévia).
  'xbox.com',
  'login.live.com',
  'account.microsoft.com',
  'lucko.me', // relatórios do spark
  'bluemap.bluecolored.de'
]

export type DecisaoLink =
  { acao: 'abrir'; dominio: string } | { acao: 'confirmar'; dominio: string } | { acao: 'bloquear' }

export function decidirLink(endereco: string): DecisaoLink {
  let u: URL
  try {
    u = new URL(endereco)
  } catch {
    return { acao: 'bloquear' }
  }
  // Com usuário ou senha no endereço o domínio pode enganar quem lê.
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname) {
    return { acao: 'bloquear' }
  }
  const dominio = u.hostname.toLowerCase().replace(/\.$/, '')
  const conhecido = DOMINIOS_CONHECIDOS.some((d) => dominio === d || dominio.endsWith(`.${d}`))
  return { acao: conhecido ? 'abrir' : 'confirmar', dominio }
}
