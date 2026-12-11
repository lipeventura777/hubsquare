import { t } from './i18n'

// Passo 67 (B4/B5): avisos no Discord por webhook. Testado em tests/discordRegras.test.ts.
// O link do webhook é um segredo: ele nunca entra em mensagem, log ou relatório.

export type EventoDiscord = 'ligou' | 'desligou' | 'caiu' | 'religou'
export const EVENTOS_DISCORD: EventoDiscord[] = ['ligou', 'desligou', 'caiu', 'religou']

const HOSTS = ['discord.com', 'discordapp.com']

// Só https em discord.com ou discordapp.com, no caminho /api/webhooks/<id>/<token>.
export function linkDiscordValido(texto: unknown): texto is string {
  if (typeof texto !== 'string' || texto.length > 300) return false
  let u: URL
  try {
    u = new URL(texto.trim())
  } catch {
    return false
  }
  return (
    u.protocol === 'https:' &&
    HOSTS.includes(u.hostname) &&
    !u.port &&
    !u.username &&
    !u.password &&
    /^\/api\/webhooks\/\d+\/[\w-]+\/?$/.test(u.pathname)
  )
}

const TEXTOS = {
  ligou: 'discord.msg.ligou',
  desligou: 'discord.msg.desligou',
  caiu: 'discord.msg.caiu',
  religou: 'discord.msg.religou'
} as const

// O corpo do pedido: mensagem curta e nenhuma menção (@everyone no nome do servidor não chama
// ninguém). O endereço só vai quando a pessoa marcou e o evento é de ligar.
export function corpoDiscord(
  evento: EventoDiscord,
  nome: string,
  endereco: string | null
): { content: string; allowed_mentions: { parse: never[] } } {
  const limpo = nome.replace(/[\r\n]+/g, ' ').slice(0, 100)
  let texto = t(TEXTOS[evento], { nome: limpo })
  if (endereco && (evento === 'ligou' || evento === 'religou')) {
    texto += ` ${t('discord.msg.endereco', { endereco })}`
  }
  return { content: texto.slice(0, 2000), allowed_mentions: { parse: [] } }
}
