import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arteHubSquare, paginaDoLogin } from '../src/shared/paginaLoginRegras'

test('página do fim do login: UTF-8 declarado no começo, texto escapado e a arte do HubSquare', () => {
  const html = paginaDoLogin({
    idioma: 'pt-BR',
    titulo: 'Login concluído',
    texto: 'Pode fechar esta aba <script>',
    certo: true
  })
  // O servidor do MSAL não manda charset: o navegador só lê certo com o meta nos primeiros bytes.
  assert.ok(html.indexOf('<meta charset="utf-8">') < 200)
  assert.ok(html.includes('Login concluído'))
  assert.ok(html.includes('&lt;script&gt;') && !html.includes('<script>'))
  assert.ok(html.includes('lang="pt-BR"'))
})

test('arte do HubSquare: três linhas (Compacto), os dois quadrados e as letras com as cores da marca', () => {
  const linhas = arteHubSquare().split('\n')
  assert.equal(linhas.length, 3)
  const sem = (l: string): string => l.replace(/<[^>]+>/g, '')
  const larguras = new Set(linhas.map((l) => sem(l).length))
  assert.equal(larguras.size, 1, 'todas as linhas com a mesma largura')
  for (const cor of ['#1F8A94', '#E2A93B', '#0F3138', '#2FB3BE', '#F5B53C'])
    assert.ok(arteHubSquare().includes(cor))
})
