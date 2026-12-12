import { randomUUID } from 'crypto'
import { existsSync } from 'fs'
import { cp, lstat, readdir, readFile, rename, rm, statfs, writeFile } from 'fs/promises'
import { basename, join, relative } from 'path'
import type { PreviaDuplicar } from '../shared/tipos'
import { nomeDaCopia, proximaPorta, vaiNaCopia } from '../shared/duplicarRegras'
import { portaDe } from '../shared/redeRegras'
import { t } from '../shared/i18n'
import { gravarPropriedades, lerArquivoPropriedades } from './config'
import { ErroApp, detalhar } from './erros'
import { dentroDe } from './mundo'
import { registrarErro } from './registroErros'
import { comServidorDesligado, lerEstado, pastaServidores } from './servidor'
import {
  ARQUIVO_INFO,
  acharItem,
  lerIndice,
  lerInfo,
  registrar,
  type ItemIndice
} from './servidores'

// Passo 65 (D): "Duplicar" cria "<nome> (teste)", desligado, na próxima porta livre. Copia a pasta
// do servidor sem logs, caches e mundos guardados (os backups já ficam fora dela). Só com o
// servidor desligado. O original não muda.

async function exigirDesligado(item: ItemIndice): Promise<void> {
  const { ativo } = await lerIndice()
  if (item.id === ativo && lerEstado() !== 'desligado') {
    throw new ErroApp(t('p.duplicar.desligueAntes'))
  }
}

async function origemDe(id: unknown): Promise<{ item: ItemIndice; pasta: string; nome: string }> {
  const item = await acharItem(id)
  const info = item ? await lerInfo(item) : null
  if (!item || !info) throw new ErroApp(t('p.listaServidores.esseServidorNaoEstaMais'))
  if (info.jogador) throw new ErroApp(t('p.listaServidores.esseServidorNaoEstaMais'))
  return { item, pasta: info.pasta, nome: info.nome }
}

// Tamanho do que vai para a cópia. Atalhos (links) não contam e não são copiados.
async function tamanhoDaCopia(raiz: string, pasta = raiz): Promise<number> {
  let total = 0
  for (const e of await readdir(pasta, { withFileTypes: true }).catch(() => [])) {
    const caminho = join(pasta, e.name)
    if (!vaiNaCopia(relative(raiz, caminho)) || e.isSymbolicLink()) continue
    if (e.isDirectory()) total += await tamanhoDaCopia(raiz, caminho)
    else if (e.isFile()) total += (await lstat(caminho).catch(() => null))?.size ?? 0
  }
  return total
}

async function portasEmUso(): Promise<number[]> {
  const { servidores } = await lerIndice()
  return Promise.all(
    servidores.map(async (s) =>
      portaDe((await lerArquivoPropriedades(s.pasta).catch(() => new Map())).get('server-port'))
    )
  )
}

async function planejar(id: unknown): Promise<PreviaDuplicar & { origem: string }> {
  const { item, pasta, nome } = await origemDe(id)
  await exigirDesligado(item)
  const { servidores } = await lerIndice()
  const base = portaDe((await lerArquivoPropriedades(pasta)).get('server-port'))
  const porta = proximaPorta(base, await portasEmUso())
  if (porta === null) throw new ErroApp(t('p.duplicar.semPortaLivre'))
  const [tamanho, disco] = await Promise.all([tamanhoDaCopia(pasta), statfs(pastaServidores())])
  return {
    origem: pasta,
    // O nome também é o da pasta: não pode repetir nem um servidor nem uma pasta que já existe.
    nome: nomeDaCopia(nome, t('p.duplicar.sufixo'), [
      ...servidores.map((s) => s.nome),
      ...(await readdir(pastaServidores()).catch(() => []))
    ]),
    porta,
    tamanho,
    livre: disco.bavail * disco.bsize
  }
}

export async function previaDuplicar(id: unknown): Promise<PreviaDuplicar> {
  const p = await planejar(id)
  return { nome: p.nome, porta: p.porta, tamanho: p.tamanho, livre: p.livre }
}

let duplicando = false

// Devolve o id do servidor novo.
export async function duplicarServidor(id: unknown): Promise<string> {
  if (duplicando) throw new ErroApp(t('p.duplicar.jaDuplicando'))
  duplicando = true
  try {
    const { item } = await origemDe(id)
    const { ativo } = await lerIndice()
    // O ativo fica travado (ninguém liga) enquanto copia; os outros já estão desligados.
    const tarefa = (): Promise<string> => copiar(id)
    return await (item.id === ativo ? comServidorDesligado(tarefa) : tarefa())
  } finally {
    duplicando = false
  }
}

async function copiar(id: unknown): Promise<string> {
  const plano = await planejar(id)
  if (plano.livre < plano.tamanho) {
    throw new ErroApp(t('p.duplicar.semEspaco'))
  }
  const pasta = join(pastaServidores(), plano.nome)
  // O nome vira nome de pasta: tem que ficar logo dentro da pasta dos servidores.
  if (
    basename(pasta) !== plano.nome ||
    !dentroDe(pastaServidores(), pasta) ||
    /[<>:"/\\|?*]/.test(plano.nome)
  ) {
    throw new ErroApp(t('p.servidor.nomeInvalidoUseAte32'))
  }
  if (existsSync(pasta)) {
    throw new ErroApp(t('p.importarZip.jaExisteUmaPastaChamada', { nome: plano.nome }))
  }
  const provisoria = join(pastaServidores(), `.duplicando-${randomUUID()}`)
  try {
    try {
      await cp(plano.origem, provisoria, {
        recursive: true,
        errorOnExist: true,
        filter: async (de) => {
          if (!dentroDe(plano.origem, de)) return false
          if (!vaiNaCopia(relative(plano.origem, de))) return false
          return !(await lstat(de)).isSymbolicLink()
        }
      })
    } catch (e) {
      throw new ErroApp(t('p.duplicar.naoConseguiCopiar'), detalhar(e))
    }
    await gravarPropriedades(provisoria, { 'server-port': String(plano.porta) })
    // Outro servidor: id próprio, sem empréstimo e sem a cópia extra do original.
    const info = JSON.parse(await readFile(join(provisoria, ARQUIVO_INFO), 'utf8'))
    delete info.idFixo
    delete info.emprestado
    delete info.copiaExtra
    // O horário de ligar e desligar não vai ligado: a cópia não pode ligar sozinha no horário do original.
    if (info.automacao?.horario) info.automacao.horario.ligado = false
    delete info.id
    delete info.pasta
    info.nome = plano.nome
    await writeFile(join(provisoria, ARQUIVO_INFO), JSON.stringify(info, null, 2))
    await rename(provisoria, pasta)
    return await registrar({ nome: plano.nome, pasta, tipo: info.tipo, versao: info.versao }, false)
  } finally {
    await rm(provisoria, { recursive: true, force: true }).catch(
      registrarErro('duplicar.ts', 'apagar a pasta provisória da cópia')
    )
  }
}
