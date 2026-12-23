import { contarSalvando } from '../shared/painelServidorRegras'
import { avisarTela } from './servidor'

// Passo 74b: quantas coisas estão salvando o mundo agora (backups e save-all). A tela mostra
// "salvando" quando o servidor está ligado e este número passa de zero (estadoDoPainel). O estado
// do servidor não muda: bandeja, celular, Discord e a lista continuam vendo "ligado".
let salvando = 0

export const lerSalvando = (): number => salvando

function mudar(passo: 'comecou' | 'terminou'): void {
  salvando = contarSalvando(salvando, passo)
  avisarTela('servidor:salvando', salvando)
}

// Marca "salvando" enquanto a tarefa roda; termina sempre, com sucesso, erro ou tempo esgotado.
export async function salvandoDurante<T>(tarefa: () => Promise<T>): Promise<T> {
  mudar('comecou')
  try {
    return await tarefa()
  } finally {
    mudar('terminou')
  }
}
