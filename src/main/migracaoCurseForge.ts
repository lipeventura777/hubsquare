import { app } from 'electron'
import { constants } from 'fs'
import { copyFile, mkdir, readFile, writeFile } from 'fs/promises'
import { basename, dirname, join } from 'path'
import { listarInstalacoes } from './instalacoes'
import { limparArquivo, type TipoDeArquivo } from './migracaoCurseForgeRegras'
import { registrarErro } from './registroErros'
import { ARQUIVO_INFO, lerIndice } from './servidores'

// Passo 37: na primeira abertura da versão nova, os arquivos salvos antes perdem o que veio da API
// do CurseForge (nome, tamanho, hash, página, descrição) e ficam só com os ids. Antes de mexer em
// cada arquivo, a cópia dele vai para backups-migracao/curseforge-passo-37 na pasta de dados (com
// o mesmo caminho relativo). Só reescreve o que muda, então rodar de novo não faz nada e não
// troca a cópia que já existe. A cópia guarda os dados antigos de propósito: é a volta da migração;
// quem quiser os dados fora do disco apaga essa pasta.

const PASTA_DA_COPIA = join('backups-migracao', 'curseforge-passo-37')

async function lerJson(arquivo: string): Promise<{ texto: string; dado: unknown } | null> {
  try {
    const texto = await readFile(arquivo, 'utf8')
    return { texto, dado: JSON.parse(texto) }
  } catch {
    return null // não existe ou está estragado: não é da migração
  }
}

async function reescrever(
  arquivo: string,
  tipo: TipoDeArquivo,
  relativo: string,
  quando: (dado: unknown) => boolean = () => true
): Promise<boolean> {
  const lido = await lerJson(arquivo)
  if (!lido || !quando(lido.dado)) return false
  const limpo = limparArquivo(tipo, lido.dado)
  if (JSON.stringify(limpo) === JSON.stringify(lido.dado)) return false
  const copia = join(app.getPath('userData'), PASTA_DA_COPIA, relativo)
  await mkdir(dirname(copia), { recursive: true })
  // COPYFILE_EXCL: se já existe uma cópia (de uma rodada anterior), a mais antiga é a que vale.
  await copyFile(arquivo, copia, constants.COPYFILE_EXCL).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'EEXIST') throw e
  })
  // O mesmo jeito de gravar do app: com recuo de 2 espaços, menos o do modpack (numa linha só).
  const recuo = tipo === 'modpack' ? undefined : 2
  await writeFile(arquivo, JSON.stringify(limpo, null, recuo))
  return true
}

export async function limparDadosDoCurseForge(): Promise<void> {
  const dados = app.getPath('userData')
  const tentar = async (onde: string, tarefa: () => Promise<unknown>): Promise<void> => {
    await tarefa().catch(
      registrarErro('migracaoCurseForge.ts', `limpar os dados do CurseForge de ${onde}`)
    )
  }
  await tentar('downloads-pendentes.json', () =>
    reescrever(join(dados, 'downloads-pendentes.json'), 'pendencias', 'downloads-pendentes.json')
  )
  await tentar('downloads-manuais/indice.json', () =>
    reescrever(
      join(dados, 'downloads-manuais', 'indice.json'),
      'indiceDeDownloads',
      join('downloads-manuais', 'indice.json'),
      (d) => !!d && typeof d === 'object' && Object.keys(d).length > 0
    )
  )

  const pastas: { pasta: string; grupo: string; servidor: boolean }[] = []
  for (const s of (await lerIndice().catch(() => ({ servidores: [] }))).servidores)
    pastas.push({ pasta: s.pasta, grupo: 'servidores', servidor: true })
  for (const i of await listarInstalacoes().catch(() => []))
    pastas.push({ pasta: i.pasta, grupo: 'jogo', servidor: false })

  for (const { pasta, grupo, servidor } of pastas) {
    const rel = (nome: string): string => join(grupo, basename(pasta), nome)
    const arquivos: [string, TipoDeArquivo][] = [
      ['hubsquare-mods.json', 'mods'],
      ['hubsquare-explorar.json', 'explorar'],
      ['hubsquare-organizacao.json', 'organizacao'],
      ['hubsquare-manifesto.json', 'manifesto'],
      ['hubsquare-manifesto-disponivel.json', 'manifesto']
    ]
    for (const [nome, tipo] of arquivos)
      await tentar(join(grupo, basename(pasta), nome), () =>
        reescrever(join(pasta, nome), tipo, rel(nome))
      )
    // Servidor feito de modpack do CurseForge: a descrição do pack também é da API.
    if (servidor) {
      const info = await lerJson(join(pasta, ARQUIVO_INFO))
      const doCurseForge =
        (info?.dado as { modpack?: { fonte?: string } } | undefined)?.modpack?.fonte ===
        'curseforge'
      if (doCurseForge)
        await tentar(join(grupo, basename(pasta), 'hubsquare-modpack.json'), () =>
          reescrever(
            join(pasta, 'hubsquare-modpack.json'),
            'modpack',
            rel('hubsquare-modpack.json')
          )
        )
    }
  }
}
