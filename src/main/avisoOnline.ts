import type { AvisoOnline, InfoServidor } from '../shared/tipos'
import { precisaLigarOnlineMode } from '../shared/onlineModeRegras'
import { gravarPropriedades, lerArquivoPropriedades } from './config'
import { atualizarInfo } from './servidor'

// Servidor importado (.zip, .hubserver ou modpack) com online-mode desligado: o app grava
// online-mode=true antes do primeiro LIGAR, porque o HubSquare só cria servidores que exigem o
// Minecraft original. Não existe opção para desligar. O Painel só explica o que foi feito.

// Chamado na importação, logo depois do EULA. Devolve se precisou ligar.
export async function exigirOnlineMode(pasta: string): Promise<boolean> {
  const valor = (await lerArquivoPropriedades(pasta)).get('online-mode')
  if (!precisaLigarOnlineMode(valor)) return false
  await gravarPropriedades(pasta, { 'online-mode': 'true' })
  return true
}

export async function estadoOnlineMode(info: InfoServidor): Promise<AvisoOnline> {
  return { mostrar: info.onlineModeLigadoAoImportar === true && !info.avisoOnlineOculto }
}

export async function esconderAvisoOnline(info: InfoServidor): Promise<void> {
  await atualizarInfo(info, { avisoOnlineOculto: true })
}
