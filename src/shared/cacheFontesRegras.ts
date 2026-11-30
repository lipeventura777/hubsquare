import type { Fonte } from './fontes'

// Passo 36: os termos da API do CurseForge proíbem guardar ou fazer cache dos dados dela, e a
// Overwolf olha a carga que o app põe nos servidores. Por isso, no CurseForge, o resultado só
// vive na tela que está aberta e nenhum pedido sai sem a pessoa agir. Modrinth e Hangar seguem
// com as páginas guardadas por 5 minutos e a pré-busca da página seguinte.

export const podeGuardar = (fonte: Fonte): boolean => fonte !== 'curseforge'

export const podePreBuscar = (fonte: Fonte): boolean => fonte !== 'curseforge'
