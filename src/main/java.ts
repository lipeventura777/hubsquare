import { app } from 'electron'
import { spawn } from 'child_process'
import { existsSync, renameSync } from 'fs'
import { mkdir, readdir, rename, rm } from 'fs/promises'
import { join } from 'path'
import { ErroApp } from './erros'
import { baixar, buscarJson, type AoProgredir } from './rede'
import { t } from '../shared/i18n'

export interface PacoteAdoptium {
  binary: { package: { link: string; checksum: string } }
  version?: { openjdk_version?: string }
}

export const pastaDosJavas = (): string => join(app.getPath('userData'), 'java')

export function buscarPacotes(versao: number): Promise<PacoteAdoptium[]> {
  const arquitetura = process.arch === 'arm64' ? 'aarch64' : 'x64'
  return buscarJson<PacoteAdoptium[]>(
    `https://api.adoptium.net/v3/assets/latest/${versao}/hotspot?architecture=${arquitetura}&image_type=jre&os=windows&vendor=eclipse`
  )
}

// Passo 73: quem usa um Java reserva a versão até terminar. Com reserva, a pasta não é trocada.
const reservas = new Map<number, number>()
let aoSoltar: (versao: number) => void = () => {}

export function aoLiberarJava(f: (versao: number) => void): void {
  aoSoltar = f
}

export const javaReservado = (versao: number): boolean => reservas.has(versao)

export function reservarJava(versao: number): () => void {
  reservas.set(versao, (reservas.get(versao) ?? 0) + 1)
  let solto = false
  return () => {
    if (solto) return
    solto = true
    const resto = (reservas.get(versao) ?? 1) - 1
    if (resto > 0) reservas.set(versao, resto)
    else {
      reservas.delete(versao)
      aoSoltar(versao)
    }
  }
}

// Devolve o caminho do java.exe da versão pedida, baixando o Temurin JRE se faltar.
export async function garantirJava(versao: number, aoProgredir: AoProgredir): Promise<string> {
  const base = pastaDosJavas()
  const pasta = join(base, String(versao))
  const exe = join(pasta, 'bin', 'java.exe')
  if (existsSync(exe)) return exe
  // Uma troca de versão interrompida entre os dois renames: volta a anterior.
  const antiga = `${pasta}.antiga`
  if (existsSync(join(antiga, 'bin', 'java.exe')) && !existsSync(pasta)) {
    renameSync(antiga, pasta)
    return exe
  }

  const pacotes = await buscarPacotes(versao)
  const pacote = pacotes[0]?.binary.package
  if (!pacote) {
    throw new ErroApp(t('p.java.naoEncontreiOJavaPara', { versao }))
  }

  await mkdir(base, { recursive: true })
  const zip = join(base, `${versao}.zip`)
  const extraindo = join(base, `${versao}.extraindo`)
  await baixar(
    pacote.link,
    zip,
    { algoritmo: 'sha256', valor: pacote.checksum },
    `Baixando o Java ${versao}`,
    aoProgredir,
    undefined,
    { tipo: 'java', versao }
  )

  aoProgredir({ etapa: t('p.java.instalandoOJava', { versao }), recebido: 0, total: 0 })
  await rm(extraindo, { recursive: true, force: true })
  await mkdir(extraindo)
  await extrair(zip, extraindo)
  // O zip tem uma pasta só, por exemplo "jdk-25.0.5+8-jre".
  const [raiz] = await readdir(extraindo)
  await rename(join(extraindo, raiz), pasta)
  await rm(extraindo, { recursive: true, force: true })
  await rm(zip, { force: true })

  if (!existsSync(exe)) throw new ErroApp(t('p.java.oJavaFoiBaixadoMas', { versao }))
  return exe
}

// Usa o tar que vem no Windows 10/11, que também abre .zip.
export function extrair(zip: string, destino: string): Promise<void> {
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  return new Promise((resolver, falhar) => {
    const processo = spawn(tar, ['-xf', zip, '-C', destino], { windowsHide: true })
    let saida = ''
    processo.stderr.on('data', (d) => (saida += d))
    processo.on('error', (e) =>
      falhar(new ErroApp(t('p.java.naoConseguiDescompactarOJava'), String(e)))
    )
    processo.on('close', (codigo) =>
      codigo === 0
        ? resolver()
        : falhar(
            new ErroApp(
              t('p.java.naoConseguiDescompactarOJava'),
              t('p.java.tarSaiuComCodigo', { codigo, saida })
            )
          )
    )
  })
}
