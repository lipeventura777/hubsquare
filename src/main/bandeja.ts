import { Menu, Tray, nativeImage } from 'electron'
// A logo em .ico (16 a 256 px): na bandeja o Windows usa a versão pequena de 16/32 px.
import icone from '../../resources/hubsquare.ico?asset'
import { variavelDeTeste } from './ambienteDeTeste'
import { paraTela } from './erros'
import { avisarTela, desligar, eventos, lerEstado, ligar } from './servidor'
import { dicaDaBandeja, modeloDaBandeja, type AcaoBandeja } from '../shared/bandejaRegras'

// Ícone na bandeja do Windows: o app continua rodando (e o servidor ligado) com a janela fechada.
// O app nunca se registra para iniciar com o Windows. O que cada item mostra e faz está em
// shared/bandejaRegras.ts; aqui só se liga cada ação à função do app.

let bandeja: Tray | null = null
let menuAtual: Menu | null = null
let dicaAtual = ''
// Remonta o menu e a dica (ex.: quando o idioma muda).
export let atualizarBandeja = (): void => {}

export function criarBandeja(acoes: {
  abrir: () => void
  relatar: () => void
  sair: () => void
}): void {
  bandeja = new Tray(nativeImage.createFromPath(icone))
  bandeja.on('double-click', acoes.abrir)

  const executar = (acao: AcaoBandeja): void => {
    if (acao === 'abrir') acoes.abrir()
    else if (acao === 'relatar') acoes.relatar()
    else if (acao === 'sair') acoes.sair()
    else if (acao === 'desligarServidor') void desligar()
    else {
      ligar().catch((e) => {
        // Mostra o erro na tela, com o "Ver detalhes" de sempre.
        acoes.abrir()
        avisarTela('servidor:estado', { estado: lerEstado(), erro: paraTela(e) })
      })
    }
  }

  const atualizar = (): void => {
    const estado = lerEstado()
    dicaAtual = dicaDaBandeja(estado)
    bandeja?.setToolTip(dicaAtual)
    menuAtual = Menu.buildFromTemplate(
      modeloDaBandeja(estado).map((item): Electron.MenuItemConstructorOptions =>
        item.tipo === 'separador'
          ? { type: 'separator' }
          : {
              label: item.rotulo,
              enabled: item.habilitado,
              ...(item.acao && { click: () => executar(item.acao!) })
            }
      )
    )
    bandeja?.setContextMenu(menuAtual)
  }

  atualizarBandeja = atualizar
  atualizar()
  eventos.on('estado', atualizar)

  // Só nos testes (a variável não vale no app instalado): o teste não clica no ícone da bandeja,
  // então chama o mesmo menu pelo processo principal: lista os itens e clica em um pelo texto.
  if (variavelDeTeste('HUBSQUARE_DADOS')) {
    ;(globalThis as Record<string, unknown>).__bandejaTeste = {
      dica: () => dicaAtual,
      itens: () =>
        (menuAtual?.items ?? []).map((i) => ({
          rotulo: i.label,
          habilitado: i.enabled,
          tipo: i.type
        })),
      clicar: (rotulo: string) => {
        const item = menuAtual?.items.find((i) => i.label === rotulo)
        if (!item) throw new Error(`sem item "${rotulo}" no menu da bandeja`)
        if (!item.enabled) return false
        item.click()
        return true
      }
    }
  }
}
