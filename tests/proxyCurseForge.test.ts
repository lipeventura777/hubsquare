import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ENDERECO_PROXY_CURSEFORGE, urlDoDownloadViaProxy } from '../src/shared/proxyCurseForge'

test('download da CDN do CurseForge vai pelo proxy', () => {
  assert.equal(
    urlDoDownloadViaProxy('https://edge.forgecdn.net/files/6075/301/jei-19.0.0.jar'),
    `${ENDERECO_PROXY_CURSEFORGE}/download/edge.forgecdn.net/files/6075/301/jei-19.0.0.jar`
  )
  assert.equal(
    urlDoDownloadViaProxy('https://mediafilez.forgecdn.net/files/6075/301/Mod%20X.jar'),
    `${ENDERECO_PROXY_CURSEFORGE}/download/mediafilez.forgecdn.net/files/6075/301/Mod%20X.jar`
  )
})

test('o resto volta igual (Modrinth, GitHub, imagens, http, consulta, outra porta)', () => {
  for (const u of [
    'https://cdn.modrinth.com/data/x/versions/y/a.jar',
    'https://github.com/a/b/releases/download/v1/a.zip',
    'https://media.forgecdn.net/avatars/1/2/x.png',
    'http://edge.forgecdn.net/files/6075/301/a.jar',
    'https://edge.forgecdn.net/files/6075/301/a.jar?x=1',
    'https://edge.forgecdn.net:8443/files/6075/301/a.jar',
    'https://api.curseforge.com/v1/mods',
    'não é endereço'
  ])
    assert.equal(urlDoDownloadViaProxy(u), u)
})
