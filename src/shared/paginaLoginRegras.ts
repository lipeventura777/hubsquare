// Página que o navegador mostra no fim do login da conta Microsoft (o servidor local do MSAL a
// devolve sem cabeçalho de charset, então o <meta charset> vem logo no começo). O nome
// HubSquare aparece em arte de texto: o cubo da logo e as letras em blocos, com as cores oficiais
// da marca (seção 1.1 do DESIGN.md), sobre o fundo escuro aprovado para ela.

import { linhasDaArte, type CorArte } from './arteMarcaRegras'

const VERDE = '#45A55A' // face do H (ServSquare)
const AZUL = '#2F95C8' // face do S (PlaySquare)
const TOPO = '#BFE3C9'

const escapar = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const pintar = (texto: string, cor: string, fundo?: string): string =>
  `<span style="color:${cor}${fundo ? `;background:${fundo}` : ''}">${escapar(texto)}</span>`

const COR: Record<CorArte, string> = { topo: TOPO, hub: VERDE, square: AZUL }

export function arteHubSquare(): string {
  return linhasDaArte()
    .map((linha) => linha.map((p) => pintar(p.texto, COR[p.cor], p.fundo && COR[p.fundo])).join(''))
    .join('\n')
}

export function paginaDoLogin(p: {
  idioma: string
  titulo: string
  texto: string
  certo: boolean
}): string {
  const cor = p.certo ? VERDE : '#E5484D'
  return `<!doctype html>
<html lang="${escapar(p.idioma)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HubSquare</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #12161C;
    color: #F1F5F9; font: 16px/1.5 "Segoe UI", system-ui, sans-serif; }
  main { max-width: 92vw; padding: 32px 16px; text-align: center; }
  pre { margin: 0 auto 32px; font: 10px/1 Consolas, "Cascadia Mono", monospace;
    overflow-x: auto; overflow-y: hidden; padding: 2px 0; text-align: left; width: max-content; max-width: 100%; }
  h1 { margin: 0 0 8px; font-size: 22px; color: ${cor}; }
  p { margin: 0; color: #CBD5E1; }
  @media (min-width: 720px) { pre { font-size: 13px; } }
</style>
</head>
<body>
<main>
<pre aria-label="HubSquare">${arteHubSquare()}</pre>
<h1>${escapar(p.titulo)}</h1>
<p>${escapar(p.texto)}</p>
</main>
</body>
</html>`
}
