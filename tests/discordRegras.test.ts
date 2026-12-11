import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corpoDiscord, linkDiscordValido } from '../src/shared/discordRegras'

// Links de mentira: nenhum valor real de webhook nos testes.
const ID = '1'.repeat(18)

test('link do webhook: só https em discord.com ou discordapp.com, em /api/webhooks/', () => {
  for (const ok of [
    `https://discord.com/api/webhooks/${ID}/token-de-teste_123`,
    `https://discordapp.com/api/webhooks/${ID}/abc`,
    `  https://discord.com/api/webhooks/${ID}/abc/  `
  ]) {
    assert.equal(linkDiscordValido(ok), true, ok)
  }
  for (const ruim of [
    `http://discord.com/api/webhooks/${ID}/abc`, // sem https
    `https://evil.com/api/webhooks/${ID}/abc`,
    `https://discord.com.evil.com/api/webhooks/${ID}/abc`,
    `https://ptb.discord.com/api/webhooks/${ID}/abc`, // só os dois sites
    `https://discord.com:8443/api/webhooks/${ID}/abc`,
    `https://user:senha@discord.com/api/webhooks/${ID}/abc`,
    `https://discord.com/api/v10/webhooks/${ID}/abc`,
    `https://discord.com/api/webhooks/${ID}`,
    `https://discord.com/api/webhooks/abc/def`,
    `https://discord.com/api/webhooks/${ID}/abc/../../users`,
    'discord.com/api/webhooks/1/abc',
    '',
    null,
    42
  ]) {
    assert.equal(linkDiscordValido(ruim), false, String(ruim))
  }
})

test('mensagem: nome do servidor, o que aconteceu e nenhuma menção', () => {
  const c = corpoDiscord('ligou', 'Meu @everyone\nServidor', '1.2.3.4:25565')
  assert.match(c.content, /Meu @everyone Servidor/)
  assert.match(c.content, /1\.2\.3\.4:25565/)
  assert.deepEqual(c.allowed_mentions, { parse: [] })
  // O endereço só vai ao ligar.
  assert.doesNotMatch(corpoDiscord('caiu', 'X', '1.2.3.4:25565').content, /1\.2\.3\.4/)
  assert.doesNotMatch(corpoDiscord('ligou', 'X', null).content, /undefined|null/)
  assert.ok(corpoDiscord('desligou', 'x'.repeat(5000), null).content.length <= 2000)
})
