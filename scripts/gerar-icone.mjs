// Gera todos os ícones e imagens da marca do HubSquare a partir da regra da logo
// (src/shared/marcaRegras.ts): os dois quadrados numa grade de 16, com cada borda no pixel inteiro
// mais perto em cada tamanho. Fora do app vai sempre a versão CLARA (com o contorno escuro no
// âmbar), porque a barra de tarefas e a página podem ser claras.
// Rode com: npm run icone   (nenhuma dependência extra)
//
// Saídas:
//   build/logo/               hubsquare-logo.svg (escura) e hubsquare-logo-claro.svg (clara), 16 px
//   build/icon.ico            16 a 256 px
//   build/logo/png/           hubsquare-<tamanho>.png de 16 a 1024 px
//   resources/                hubsquare.ico (o mesmo .ico: janela e bandeja, o Windows escolhe o
//                             tamanho), logo-32.png (favicon do celular) e logo-256.png (ícone
//                             grande do painel do celular)
//   docs/marca/               social-preview.png (1280×640), avatar.png (500×500) e o wordmark
//                             do README (wordmark-claro.png e wordmark-escuro.png)
//   .teste/prints-logo/       folha com os tamanhos do .ico e da bandeja em fundo claro e escuro
import { app, BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { svgDaLogo } from '../src/shared/marcaRegras.ts'

const raiz = join(import.meta.dirname, '..')
const ler = (...p) => readFileSync(join(raiz, ...p))
const logoPara = (tamanho) => svgDaLogo('clara', tamanho)
const dataUrl = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
// Jersey 15 (nome) e Chakra Petch (legendas da folha), locais do app: nada vem da internet.
const fonte = (arquivo) =>
  ler('src', 'renderer', 'src', 'assets', 'fonts', arquivo).toString('base64')
const FONTE = `@font-face{font-family:'Jersey 15';src:url(data:font/ttf;base64,${fonte('Jersey15-Regular.ttf')}) format('truetype')}@font-face{font-family:'Chakra Petch';font-weight:600;src:url(data:font/ttf;base64,${fonte('ChakraPetch-SemiBold.ttf')}) format('truetype')}`
// Cores do wordmark: as do componente Wordmark do app (--marca-hub e --marca-square de cada tema),
// "Hub" âmbar e "Square" verde-azulado, mais escuros sobre fundo claro (4,5:1 ou mais).
const WORDMARK = {
  claro: { hub: '#8A5A00', square: '#0F5F69' },
  escuro: { hub: '#F5B53C', square: '#7FD4D9' }
}
const ESCURO = '#16181A'

// ICO com as imagens em PNG dentro (formato aceito pelo Windows desde o Vista).
function montarIco(pngs) {
  const cabecalho = Buffer.alloc(6 + 16 * pngs.length)
  cabecalho.writeUInt16LE(1, 2) // tipo: ícone
  cabecalho.writeUInt16LE(pngs.length, 4)
  let posicao = cabecalho.length
  pngs.forEach(({ tamanho, dados }, i) => {
    const e = 6 + 16 * i
    cabecalho.writeUInt8(tamanho >= 256 ? 0 : tamanho, e) // 0 significa 256
    cabecalho.writeUInt8(tamanho >= 256 ? 0 : tamanho, e + 1)
    cabecalho.writeUInt16LE(1, e + 4) // planos
    cabecalho.writeUInt16LE(32, e + 6) // bits por pixel
    cabecalho.writeUInt32LE(dados.length, e + 8)
    cabecalho.writeUInt32LE(posicao, e + 12)
    posicao += dados.length
  })
  return Buffer.concat([cabecalho, ...pngs.map((p) => p.dados)])
}

let janela
// Desenha um HTML em largura × altura (fundo transparente) e devolve o PNG.
async function foto(corpo, largura, altura) {
  janela.setContentSize(largura, altura)
  const html = `<!doctype html><html><head><style>${FONTE}html,body{margin:0;width:${largura}px;height:${altura}px;overflow:hidden;background:transparent}</style></head><body>${corpo}</body></html>`
  await janela.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'))
  await janela.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
  await new Promise((r) => setTimeout(r, 150))
  const imagem = await janela.webContents.capturePage({
    x: 0,
    y: 0,
    width: largura,
    height: altura
  })
  return imagem.resize({ width: largura, height: altura, quality: 'best' }).toPNG()
}

const logo = (tamanho, svg = logoPara(tamanho)) =>
  foto(
    `<img src="${dataUrl(svg)}" width="${tamanho}" height="${tamanho}" style="display:block">`,
    tamanho,
    tamanho
  )

const wordmark = (tamanho, cores) =>
  `<span style="font:400 ${tamanho}px/1 'Jersey 15';letter-spacing:0.01em;white-space:nowrap"><span style="color:${cores.hub}">Hub</span><span style="color:${cores.square}">Square</span></span>`

app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  janela = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    transparent: true,
    frame: false,
    useContentSize: true,
    webPreferences: { offscreen: true }
  })
  const escrever = (caminho, dados) => {
    mkdirSync(join(caminho, '..'), { recursive: true })
    writeFileSync(caminho, dados)
  }

  // Os dois SVGs de 16 px (o app e o favicon usam estes).
  escrever(join(raiz, 'build', 'logo', 'hubsquare-logo.svg'), svgDaLogo('escura', 16))
  escrever(join(raiz, 'build', 'logo', 'hubsquare-logo-claro.svg'), svgDaLogo('clara', 16))

  // .ico e PNGs: cada tamanho desenhado no próprio tamanho pela regra.
  const png = {}
  for (const t of [16, 20, 24, 32, 40, 48, 64, 128, 256, 512, 1024]) {
    png[t] = await logo(t)
    escrever(join(raiz, 'build', 'logo', 'png', `hubsquare-${t}.png`), png[t])
  }
  const ico = montarIco(
    [256, 128, 64, 48, 40, 32, 24, 20, 16].map((tamanho) => ({ tamanho, dados: png[tamanho] }))
  )
  escrever(join(raiz, 'build', 'icon.ico'), ico)
  escrever(join(raiz, 'resources', 'hubsquare.ico'), ico)
  escrever(join(raiz, 'resources', 'logo-32.png'), png[32])
  escrever(join(raiz, 'resources', 'logo-256.png'), png[256])

  // GitHub: prévia social, avatar e o wordmark do README (claro e escuro).
  escrever(
    join(raiz, 'docs', 'marca', 'social-preview.png'),
    await foto(
      `<div style="width:1280px;height:640px;background:${ESCURO};display:flex;align-items:center;gap:72px;padding:0 120px;box-sizing:border-box"><img src="${dataUrl(svgDaLogo('escura', 360))}" width="360" height="360">${wordmark(120, WORDMARK.escuro)}</div>`,
      1280,
      640
    )
  )
  escrever(
    join(raiz, 'docs', 'marca', 'avatar.png'),
    await foto(
      `<div style="width:500px;height:500px;background:${ESCURO};display:flex;align-items:center;justify-content:center"><img src="${dataUrl(svgDaLogo('escura', 380))}" width="380" height="380"></div>`,
      500,
      500
    )
  )
  for (const tom of ['claro', 'escuro']) {
    escrever(
      join(raiz, 'docs', 'marca', `wordmark-${tom}.png`),
      await foto(
        `<div style="width:720px;height:120px;display:flex;align-items:center;justify-content:center">${wordmark(88, WORDMARK[tom])}</div>`,
        720,
        120
      )
    )
  }

  // Folha de conferência (fora do git): todos os tamanhos do .ico e a bandeja, no claro e no escuro.
  const linha = (fundo) =>
    `<div style="background:${fundo};display:flex;align-items:flex-end;gap:24px;padding:24px">${[
      16, 20, 24, 32, 40, 48, 64, 128, 256
    ]
      .map(
        (t) =>
          `<div style="text-align:center;font:600 12px 'Chakra Petch';color:${fundo === '#ffffff' ? '#1E2A2F' : '#E6F5EA'}"><img src="data:image/png;base64,${png[t].toString('base64')}" width="${t}" height="${t}" style="display:block;margin:0 auto 6px;image-rendering:pixelated">${t}</div>`
      )
      .join(
        ''
      )}<div style="margin-left:24px;padding:6px 10px;background:${fundo === '#ffffff' ? '#e9edf2' : '#1f1f1f'};font:600 12px 'Chakra Petch';color:${fundo === '#ffffff' ? '#1E2A2F' : '#E6F5EA'}"><img src="data:image/png;base64,${png[16].toString('base64')}" width="16" height="16" style="vertical-align:middle;margin-right:6px">bandeja</div></div>`
  escrever(
    join(raiz, '.teste', 'prints-logo', 'folha-icones.png'),
    await foto(`${linha('#ffffff')}${linha('#202020')}`, 1100, 660)
  )

  console.log('Ícones gerados: build/icon.ico, build/logo/png/, resources/ e docs/marca/')
  app.quit()
})
