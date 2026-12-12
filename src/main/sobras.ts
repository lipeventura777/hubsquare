import { app } from 'electron'
import { readdir, readFile, rm } from 'fs/promises'
import { join } from 'path'
import { binsSemServidor } from '../shared/sobrasRegras'
import { esquecerDiscord } from './discord'
import { registrarErro } from './registroErros'
import { lerIndice } from './servidores'

// Passo 70 (C): o que o app guarda pelo id do servidor, fora da pasta dele: o link do Discord
// (`discord/<id>.bin`) e a janela do horário (`horario.json`, que traz o id dentro).
const dados = (): string => app.getPath('userData')
const arquivoHorario = (): string => join(dados(), 'horario.json')

async function idDoHorario(): Promise<string | null> {
  try {
    const g = JSON.parse(await readFile(arquivoHorario(), 'utf8')) as { id?: unknown }
    return typeof g.id === 'string' ? g.id : null
  } catch {
    return null
  }
}

// Quando um servidor sai do app (apagar ou tirar da lista).
export async function apagarSobrasDoServidor(id: string): Promise<void> {
  await esquecerDiscord(id).catch(registrarErro('sobras.ts', 'apagar o link do Discord'))
  if ((await idDoHorario()) === id) await rm(arquivoHorario(), { force: true })
}

// Na abertura: o que sobrou de servidores que já não existem. Se o índice não abrir, não apaga nada.
export async function limparSobras(): Promise<void> {
  const ids = (await lerIndice()).servidores.map((s) => s.id)
  const pasta = join(dados(), 'discord')
  const nomes = await readdir(pasta).catch(() => [] as string[])
  for (const n of binsSemServidor(nomes, ids)) await esquecerDiscord(n.slice(0, -4))
  const doHorario = await idDoHorario()
  if (doHorario && !ids.includes(doHorario)) await rm(arquivoHorario(), { force: true })
}
