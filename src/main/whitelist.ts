import { readFile } from 'fs/promises'
import { join } from 'path'
import type { Amigo, InfoServidor, ListaId } from '../shared/tipos'
import { LISTAS } from '../shared/tipos'
import { validarIp, validarJogador } from './comandosJogador'
import { gravarComSeguranca, lerArquivoPropriedades, lerTexto } from './config'
import { mudarSoUmaPropriedade } from './propriedades'
import { RESPOSTA_DA_WHITELIST } from './linhaDeJogador'
import { ErroApp } from './erros'
import { buscarJsonOpcional } from './rede'
import {
  comServidorDesligado,
  enviarComando,
  esperarLinha,
  lerEstado,
  servidorAtual
} from './servidor'
import { t } from '../shared/i18n'

// As quatro listas em .json do servidor: whitelist, OPs, jogadores banidos e IPs banidos.
// Ligado: o servidor cuida do arquivo, então mandamos o comando. Desligado: o app edita o .json
// no mesmo formato que o Minecraft grava, mantendo os campos que ele colocou.

type Entrada = Record<string, unknown>

const LISTA: Record<ListaId, { arquivo: string; adicionar: string; remover: string }> = {
  whitelist: { arquivo: 'whitelist.json', adicionar: 'whitelist add', remover: 'whitelist remove' },
  ops: { arquivo: 'ops.json', adicionar: 'op', remover: 'deop' },
  banidos: { arquivo: 'banned-players.json', adicionar: 'ban', remover: 'pardon' },
  ipsBanidos: { arquivo: 'banned-ips.json', adicionar: 'ban-ip', remover: 'pardon-ip' }
}

function validarLista(valor: unknown): ListaId {
  if (!LISTAS.includes(valor as ListaId))
    throw new ErroApp(t('p.whitelist.listaDesconhecida'), String(valor))
  return valor as ListaId
}

const chave = (lista: ListaId): string => (lista === 'ipsBanidos' ? 'ip' : 'name')

async function lerJson(arquivo: string): Promise<Entrada[]> {
  const texto = await lerTexto(arquivo)
  if (!texto.trim()) return []
  // Arquivo ilegível ou que não é uma lista: erro. Tratar como vazio faria a próxima gravação
  // apagar o que estava lá.
  let lista: unknown = null
  try {
    lista = JSON.parse(texto)
  } catch {
    // cai no erro abaixo
  }
  if (!Array.isArray(lista)) {
    throw new ErroApp(t('p.whitelist.arquivoDeListaIlegivel'), arquivo)
  }
  return lista
}

const lerEntradas = (info: InfoServidor, lista: ListaId): Promise<Entrada[]> =>
  lerJson(join(info.pasta, LISTA[lista].arquivo))

function paraTela(entradas: Entrada[], lista: ListaId): Amigo[] {
  const k = chave(lista)
  return entradas
    .filter((e) => typeof e?.[k] === 'string')
    .map((e) => ({ name: e[k] as string, uuid: String(e.uuid ?? '') }))
}

function mesma(e: Entrada, lista: ListaId, valor: string): boolean {
  const v = e?.[chave(lista)]
  return typeof v === 'string' && v.toLowerCase() === valor.toLowerCase()
}

function servidorRodando(): boolean {
  const estado = lerEstado()
  if (estado === 'desligando') {
    throw new ErroApp(t('p.whitelist.oServidorEstaDesligandoEspere'))
  }
  return estado !== 'desligado'
}

// Todos que já entraram no servidor (nome e UUID), guardado pelo próprio Minecraft.
export async function lerUsercache(info: InfoServidor): Promise<Amigo[]> {
  return paraTela(await lerJson(join(info.pasta, 'usercache.json')), 'whitelist')
}

export async function lerLista(info: InfoServidor, lista: ListaId): Promise<Amigo[]> {
  return paraTela(await lerEntradas(info, lista), lista)
}

export function listar(info: InfoServidor, lista: unknown): Promise<Amigo[]> {
  return lerLista(info, validarLista(lista))
}

// Primeiro quem já entrou (funciona também em servidor offline); senão, a conta na Mojang.
async function acharPerfil(info: InfoServidor, nome: string): Promise<Amigo> {
  const conhecido = (await lerUsercache(info)).find(
    (a) => a.name.toLowerCase() === nome.toLowerCase()
  )
  if (conhecido) return conhecido
  const perfil = await buscarJsonOpcional<{ id: string; name: string }>(
    `https://api.mojang.com/users/profiles/minecraft/${nome}`
  )
  if (!perfil) {
    throw new ErroApp(t('p.whitelist.naoExisteContaDoMinecraft', { nome }))
  }
  // A Mojang devolve o UUID sem tracinhos; os .json usam com tracinhos.
  return {
    uuid: perfil.id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'),
    name: perfil.name
  }
}

// Data no formato que o Minecraft grava: "2026-11-09 18:30:00 +0000".
const agora = (): string => `${new Date().toISOString().replace('T', ' ').slice(0, 19)} +0000`

async function novaEntrada(info: InfoServidor, lista: ListaId, valor: string): Promise<Entrada> {
  const ban = {
    created: agora(),
    source: 'Server',
    expires: 'forever',
    reason: 'Banned by an operator.'
  }
  if (lista === 'ipsBanidos') return { ip: valor, ...ban }
  const perfil = await acharPerfil(info, valor)
  const base = { uuid: perfil.uuid, name: perfil.name }
  if (lista === 'banidos') return { ...base, ...ban }
  if (lista === 'ops') {
    const nivel = Number((await lerArquivoPropriedades(info.pasta)).get('op-permission-level'))
    return { ...base, level: nivel >= 1 && nivel <= 4 ? nivel : 4, bypassesPlayerLimit: false }
  }
  return base
}

export async function adicionar(
  info: InfoServidor,
  lista: unknown,
  valor: unknown
): Promise<Amigo[]> {
  const id = validarLista(lista)
  const texto = id === 'ipsBanidos' ? validarIp(valor) : validarJogador(valor)
  const nova = await novaEntrada(info, id, texto)
  const juntar = (atuais: Entrada[]): Entrada[] =>
    atuais.some(
      (e) => (nova.uuid && e?.uuid === nova.uuid) || mesma(e, id, nova[chave(id)] as string)
    )
      ? atuais
      : [...atuais, nova]

  if (servidorRodando()) {
    enviarComando(`${LISTA[id].adicionar} ${nova[chave(id)]}`)
    return paraTela(juntar(await lerEntradas(info, id)), id)
  }
  return comServidorDesligado(async () => {
    const atuais = juntar(await lerEntradas(info, id))
    await gravarComSeguranca(join(info.pasta, LISTA[id].arquivo), JSON.stringify(atuais, null, 2))
    return paraTela(atuais, id)
  })
}

export async function remover(
  info: InfoServidor,
  lista: unknown,
  valor: unknown
): Promise<Amigo[]> {
  const id = validarLista(lista)
  const texto = id === 'ipsBanidos' ? validarIp(valor) : validarJogador(valor)
  if (servidorRodando()) {
    enviarComando(`${LISTA[id].remover} ${texto}`)
    return paraTela(
      (await lerEntradas(info, id)).filter((e) => !mesma(e, id, texto)),
      id
    )
  }
  return comServidorDesligado(async () => {
    const atuais = (await lerEntradas(info, id)).filter((e) => !mesma(e, id, texto))
    await gravarComSeguranca(join(info.pasta, LISTA[id].arquivo), JSON.stringify(atuais, null, 2))
    return paraTela(atuais, id)
  })
}

// Pedido aprovado (Fase M4): o nick e o UUID já vieram conferidos na Mojang pelo amigo.
// Servidor ativo e ligado: "whitelist add"; senão, direto no whitelist.json com o UUID.
export async function aprovarNaWhitelist(info: InfoServidor, perfil: Amigo): Promise<void> {
  const nome = validarJogador(perfil.name)
  const gravar = async (): Promise<void> => {
    const arquivo = join(info.pasta, LISTA.whitelist.arquivo)
    const atuais = await lerJson(arquivo)
    if (atuais.some((e) => e?.uuid === perfil.uuid || mesma(e, 'whitelist', nome))) return
    await gravarComSeguranca(
      arquivo,
      JSON.stringify([...atuais, { uuid: perfil.uuid, name: nome }], null, 2)
    )
  }
  if ((await servidorAtual())?.id !== info.id) return gravar()
  if (servidorRodando()) return enviarComando(`${LISTA.whitelist.adicionar} ${nome}`)
  return comServidorDesligado(gravar)
}

// ---------- Passo 61: "Só quem está na lista pode entrar" ----------

export async function whitelistLigada(info: InfoServidor): Promise<boolean> {
  return (await lerArquivoPropriedades(info.pasta)).get('white-list') === 'true'
}

export async function ligarWhitelist(info: InfoServidor, valor: unknown): Promise<boolean> {
  const ligar = valor === true
  if (servidorRodando()) {
    const modo = ligar ? 'on' : 'off'
    const resposta = esperarLinha(RESPOSTA_DA_WHITELIST[modo], null, 10_000)
    try {
      enviarComando(`whitelist ${modo}`)
    } catch (e) {
      resposta.catch(() => {})
      throw e
    }
    await resposta.catch((e) => {
      throw new ErroApp(t('p.whitelist.oServidorNaoConfirmou'), String(e))
    })
    return ligar
  }
  return comServidorDesligado(async () => {
    const arquivo = join(info.pasta, 'server.properties')
    // latin1 lê e devolve cada byte como estava; só a linha white-list muda.
    const antes = await readFile(arquivo, 'latin1')
    const depois = mudarSoUmaPropriedade(antes, 'white-list', String(ligar))
    await gravarComSeguranca(arquivo, depois, 'latin1')
    return ligar
  })
}

// Quem já entrou e ainda não está na lista. UUID de versão 3 é de quando o servidor não conferia a
// conta (online-mode desligado) e não vale para entrar agora.
export async function quemJaEntrou(info: InfoServidor): Promise<Amigo[]> {
  const naLista = await lerLista(info, 'whitelist')
  const vistos = new Set(naLista.flatMap((a) => [a.uuid, a.name.toLowerCase()]))
  return (await lerUsercache(info)).filter((a) => {
    if (!/^[A-Za-z0-9_]{1,16}$/.test(a.name) || !UUID.test(a.uuid) || a.uuid[14] === '3')
      return false
    if (vistos.has(a.uuid) || vistos.has(a.name.toLowerCase())) return false
    vistos.add(a.uuid).add(a.name.toLowerCase())
    return true
  })
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A tela manda só os nomes; o UUID vem do usercache.json do próprio servidor.
export async function adicionarQuemJaEntrou(info: InfoServidor, nomes: unknown): Promise<Amigo[]> {
  if (!Array.isArray(nomes)) throw new ErroApp(t('p.whitelist.listaDesconhecida'))
  const pedidos = new Set(nomes.map((n) => validarJogador(n)))
  const escolhidos = (await quemJaEntrou(info)).filter((a) => pedidos.has(a.name))
  if (servidorRodando()) {
    // Lida antes dos comandos: depois, o servidor pode já ter gravado e o nome sairia em dobro.
    const antes = await lerLista(info, 'whitelist')
    for (const a of escolhidos) enviarComando(`${LISTA.whitelist.adicionar} ${a.name}`)
    return [...antes, ...escolhidos]
  }
  return comServidorDesligado(async () => {
    const atuais = await lerEntradas(info, 'whitelist')
    const novas = [...atuais, ...escolhidos.map((a) => ({ uuid: a.uuid, name: a.name }))]
    if (escolhidos.length) {
      await gravarComSeguranca(
        join(info.pasta, LISTA.whitelist.arquivo),
        JSON.stringify(novas, null, 2)
      )
    }
    return paraTela(novas, 'whitelist')
  })
}
