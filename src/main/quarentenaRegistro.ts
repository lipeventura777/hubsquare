import { mkdir, readFile } from 'fs/promises'
import { join } from 'path'
import type { ModDesativado } from '../shared/tipos'
import { gravarComSeguranca } from './config'

// Passo 41: os mods de overrides que o app pôs de lado ficam em `mods-desativados`, na pasta do
// servidor, com este registro ao lado (o que saiu, de onde, por quê e quando).
export const PASTA_QUARENTENA = 'mods-desativados'
const REGISTRO = 'hubsquare-quarentena.json'

export async function lerQuarentena(pastaServidor: string): Promise<ModDesativado[]> {
  try {
    const d = JSON.parse(await readFile(join(pastaServidor, PASTA_QUARENTENA, REGISTRO), 'utf8'))
    return Array.isArray(d?.itens)
      ? d.itens.filter(
          (i: ModDesativado) =>
            typeof i?.arquivo === 'string' &&
            typeof i.de === 'string' &&
            /^mods\/.+\.jar$/i.test(i.de) &&
            !i.de.includes('..')
        )
      : []
  } catch {
    // sem registro ainda (ou arquivo estragado): nada está de lado
    return []
  }
}

export async function gravarQuarentena(
  pastaServidor: string,
  itens: ModDesativado[]
): Promise<void> {
  await mkdir(join(pastaServidor, PASTA_QUARENTENA), { recursive: true })
  await gravarComSeguranca(
    join(pastaServidor, PASTA_QUARENTENA, REGISTRO),
    JSON.stringify({ itens }, null, 2)
  )
}
