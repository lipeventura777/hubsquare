import type { AvisoOnline, InfoServidor } from '../shared/tipos'
import { gravarPropriedades, lerArquivoPropriedades } from './config'
import { atualizarInfo, lerEstado } from './servidor'

// Passo 41 (B4): servidor importado (.zip, .hubserver ou modpack) com online-mode=false. Nesse modo
// qualquer pessoa entra sem ter o Minecraft original e com qualquer nome. O app nunca grava
// online-mode=false; aqui só avisa e, com o clique, grava true.

export async function estadoOnlineMode(info: InfoServidor): Promise<AvisoOnline> {
  const valor = (await lerArquivoPropriedades(info.pasta)).get('online-mode')?.trim().toLowerCase()
  return {
    mostrar: valor === 'false' && !info.avisoOnlineOculto,
    ligado: lerEstado() !== 'desligado'
  }
}

export async function ligarVerificacaoDeConta(info: InfoServidor): Promise<AvisoOnline> {
  await gravarPropriedades(info.pasta, { 'online-mode': 'true' })
  return estadoOnlineMode(info)
}

export async function esconderAvisoOnline(info: InfoServidor): Promise<void> {
  await atualizarInfo(info, { avisoOnlineOculto: true })
}
