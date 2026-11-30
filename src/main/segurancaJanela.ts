import { app, ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { is } from '@electron-toolkit/utils'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { ehEnderecoDoApp, type PaginaDoApp } from '../shared/enderecoAppRegras'
import { decidirLink } from '../shared/linksExternosRegras'
import { tentar } from './erros'
import { registrarErro } from './registroErros'

// Passo 35: a janela só mostra a página do próprio app, só ela fala com o processo principal
// e links para fora do app passam por uma regra (domínio conhecido abre, outro pede confirmação).

// O servidor do Vite em desenvolvimento ou o index.html empacotado (o mesmo que o createWindow carrega).
export function paginaDoApp(): PaginaDoApp {
  return {
    dev: is.dev ? (process.env['ELECTRON_RENDERER_URL'] ?? null) : null,
    producao: pathToFileURL(join(__dirname, '../renderer/index.html')).href
  }
}

type EventoIpc = IpcMainInvokeEvent | IpcMainEvent

// A chamada veio da página do app? senderFrame é null quando o frame já sumiu.
export function origemConfiavel(e: EventoIpc): boolean {
  return ehEnderecoDoApp(e.senderFrame?.url ?? '', paginaDoApp())
}

// Para o registro de erros: só o esquema e o servidor, nunca o caminho nem a busca da URL.
function origemResumida(url: string | undefined): string {
  try {
    const u = new URL(url ?? '')
    return u.protocol === 'file:' ? 'file:' : `${u.protocol}//${u.host}`
  } catch {
    // endereço que não é uma URL: aparece como "desconhecida" no registro
    return 'desconhecida'
  }
}

export function recusarOrigem(canal: string, e: EventoIpc): void {
  registrarErro(
    'segurancaJanela.ts',
    `recusou a chamada de ${canal}`
  )(`origem ${origemResumida(e.senderFrame?.url)}`)
}

// O único link que espera a resposta do diálogo; a tela só diz "abrir" ou "cancelar", nunca o endereço.
let linkPendente: string | null = null

export function protegerJanelas(): void {
  // Todo ipcMain.handle do app (o do index.ts inclusive) só atende a página do app.
  const handleOriginal = ipcMain.handle.bind(ipcMain)
  ipcMain.handle = ((canal: string, ouvinte: Parameters<typeof handleOriginal>[1]) =>
    handleOriginal(canal, (e, ...args) => {
      if (!origemConfiavel(e)) {
        recusarOrigem(canal, e)
        throw new Error('Origem não permitida.')
      }
      return ouvinte(e, ...args)
    })) as typeof ipcMain.handle

  app.on('web-contents-created', (_e, contents) => {
    const soOApp = (evento: { url: string; preventDefault: () => void }): void => {
      if (!ehEnderecoDoApp(evento.url, paginaDoApp())) evento.preventDefault()
    }
    contents.on('will-navigate', soOApp)
    contents.on('will-redirect', soOApp)
    contents.on('will-attach-webview', (evento) => evento.preventDefault())
    // Links externos nunca abrem uma janela do app.
    contents.setWindowOpenHandler(({ url }) => {
      const decisao = decidirLink(url)
      if (decisao.acao === 'abrir') {
        shell
          .openExternal(url)
          .catch(registrarErro('segurancaJanela.ts', 'abrir um link no navegador'))
      } else if (decisao.acao === 'confirmar') {
        linkPendente = url
        contents.send('app:linkExterno', decisao.dominio)
      }
      return { action: 'deny' }
    })
  })

  ipcMain.handle('app:linkAbrir', () =>
    tentar(async () => {
      const url = linkPendente
      linkPendente = null
      if (url && decidirLink(url).acao !== 'bloquear') await shell.openExternal(url)
    })
  )
  ipcMain.handle('app:linkCancelar', () => tentar(() => void (linkPendente = null)))
}
