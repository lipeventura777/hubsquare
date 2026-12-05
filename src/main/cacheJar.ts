import { app } from 'electron'
import { readFile } from 'fs/promises'
import { join } from 'path'
import {
  MAXIMO_GUARDADOS,
  guardadoServe,
  lerGuardados,
  paraGravar,
  type GuardadoJar
} from '../shared/cacheJarRegras'
import { gravarComSeguranca } from './config'
import { registrarErro } from './registroErros'

// O SHA-1 e os metadados de cada .jar, guardados pelo caminho, tamanho e data de modificação em
// cache-jars.json na pasta de dados (regra em src/shared/cacheJarRegras.ts). Só dado tirado do
// próprio arquivo; nenhuma resposta de API.

const arquivo = (): string => join(app.getPath('userData'), 'cache-jars.json')
let guardados: Promise<Map<string, GuardadoJar>> | null = null
let gravando: ReturnType<typeof setTimeout> | null = null

const carregar = (): Promise<Map<string, GuardadoJar>> =>
  (guardados ??= readFile(arquivo(), 'utf8')
    .then(lerGuardados)
    .catch(() => new Map())) // sem arquivo ainda: começa vazio

type Atual = { tamanho: number; mtimeMs: number }

export async function guardado(caminho: string, atual: Atual): Promise<GuardadoJar | null> {
  const m = await carregar()
  const g = m.get(caminho)
  if (!guardadoServe(g, atual)) return null
  m.delete(caminho) // o usado por último vai para o fim (é o que fica ao podar)
  m.set(caminho, g)
  return g
}

export async function guardar(
  caminho: string,
  atual: Atual,
  dados: Pick<GuardadoJar, 'sha1' | 'meta'>
): Promise<void> {
  const m = await carregar()
  const antes = m.get(caminho)
  m.delete(caminho)
  m.set(caminho, { ...(guardadoServe(antes, atual) ? antes : {}), ...dados, ...atual })
  // Na memória também fica no máximo o que vai para o disco.
  if (m.size > MAXIMO_GUARDADOS) m.delete(m.keys().next().value!)
  // Grava uma vez só, um pouco depois da última mudança (uma lista de 150 mods muda 150 vezes).
  if (gravando) clearTimeout(gravando)
  gravando = setTimeout(() => {
    gravando = null
    gravarComSeguranca(arquivo(), JSON.stringify(paraGravar(m))).catch(
      registrarErro('cacheJar.ts', 'gravar o cache dos .jar')
    )
  }, 1000)
}
