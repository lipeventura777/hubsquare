import { existsSync } from 'fs'
import { mkdir, rename } from 'fs/promises'
import { basename, dirname, join } from 'path'
import type { InfoServidor, ModDesativado } from '../shared/tipos'
import { registrarAcao } from './acoes'
import { modApontado } from './causaTravamento'
import { ErroApp } from './erros'
import { tar } from './importarZip'
import { gravarEstado, lerEstadoPack } from './modpacks'
import { sha1 } from './mods'
import { gravarQuarentena, lerQuarentena, PASTA_QUARENTENA } from './quarentenaRegistro'
import { limpezaDoPc } from './relatorio'
import { limparTexto } from './relatorioRegras'
import { aoFalharAoLigar, lerEstado } from './servidor'
import { t } from '../shared/i18n'

// Passo 41: quando um servidor de modpack recém-criado trava ao ligar e o console aponta um mod
// que veio de overrides/mods, o app põe esse .jar em `mods-desativados` e liga de novo (até 5
// vezes). Só vale para o que o pack pôs (anotado em `modsDeOverrides`), nunca para mod que a pessoa
// colocou à mão, e só até o primeiro "Done" do servidor. Cada mod posto de lado vai para o
// Registro de eventos e pode ser devolvido pelo Painel.

// Pastas que têm classes dentro do .jar, escritas com ponto ("lumien.resourceloader").
async function pacotesDoJar(caminho: string): Promise<string[]> {
  const entradas = (await tar(['-tf', caminho])).split(/\r?\n/)
  const pastas = new Set<string>()
  for (const e of entradas) {
    const limpa = e.replaceAll('\\', '/')
    if (limpa.endsWith('.class') && limpa.includes('/') && !limpa.startsWith('META-INF/'))
      pastas.add(limpa.slice(0, limpa.lastIndexOf('/')).replaceAll('/', '.'))
  }
  return [...pastas]
}

aoFalharAoLigar(async (info, linhas) => {
  if (info.ligouUmaVez !== false) return []
  const estado = await lerEstadoPack(info)
  const presentes = (estado?.modsDeOverrides ?? []).filter((c) => existsSync(join(info.pasta, c)))
  if (!estado || !presentes.length) return []
  const candidatos = await Promise.all(
    presentes.map(async (arquivo) => ({
      arquivo,
      pacotes: await pacotesDoJar(join(info.pasta, arquivo)).catch(() => [])
    }))
  )
  const achado = modApontado(linhas, candidatos)
  if (!achado) return []

  const nome = basename(achado.arquivo)
  const destino = join(info.pasta, PASTA_QUARENTENA, achado.arquivo.slice('mods/'.length))
  await mkdir(dirname(destino), { recursive: true })
  await rename(join(info.pasta, achado.arquivo), destino)
  const itens = await lerQuarentena(info.pasta)
  itens.push({
    arquivo: nome,
    de: achado.arquivo,
    motivo: achado.motivo,
    linha: limparTexto(achado.linha, await limpezaDoPc()),
    quando: new Date().toISOString()
  })
  await gravarQuarentena(info.pasta, itens)
  // O pack deixa de "ser dono" do arquivo: uma atualização do pack não apaga nem refaz isso.
  delete estado.geridos[achado.arquivo]
  await gravarEstado(info.pasta, estado)
  const frase = t('p.quarentena.modPostoDeLado', {
    arquivo: nome,
    motivo: textoDoMotivo(achado.motivo)
  })
  await registrarAcao(info, frase)
  return [frase]
})

export function textoDoMotivo(motivo: ModDesativado['motivo']): string {
  return motivo === 'classeDeCliente'
    ? t('p.quarentena.motivoClasseDeCliente')
    : t('p.quarentena.motivoTravou')
}

export const modsDesativados = (info: InfoServidor): Promise<ModDesativado[]> =>
  lerQuarentena(info.pasta)

// "Devolver": o .jar volta para onde estava. Só com o servidor desligado (ligado, o jar estaria em uso).
export async function devolverMod(info: InfoServidor, arquivo: unknown): Promise<void> {
  if (lerEstado() !== 'desligado') throw new ErroApp(t('p.quarentena.desligueParaDevolver'))
  const itens = await lerQuarentena(info.pasta)
  const item = itens.find((i) => i.arquivo === arquivo)
  if (!item) throw new ErroApp(t('p.quarentena.essaModNaoEstaMaisDeLado'))
  const de = join(info.pasta, PASTA_QUARENTENA, item.de.slice('mods/'.length))
  const volta = join(info.pasta, item.de)
  if (!existsSync(de))
    throw new ErroApp(t('p.quarentena.oArquivoSumiuDaPasta', { arquivo: item.arquivo }))
  if (existsSync(volta))
    throw new ErroApp(t('p.quarentena.jaTemUmArquivoComEsseNome', { arquivo: item.arquivo }))
  await mkdir(dirname(volta), { recursive: true })
  await rename(de, volta)
  await gravarQuarentena(
    info.pasta,
    itens.filter((i) => i !== item)
  )
  const estado = await lerEstadoPack(info)
  if (estado) {
    estado.geridos[item.de] = await sha1(volta)
    await gravarEstado(info.pasta, estado)
  }
  await registrarAcao(info, t('p.quarentena.modDevolvido', { arquivo: item.arquivo }))
}
