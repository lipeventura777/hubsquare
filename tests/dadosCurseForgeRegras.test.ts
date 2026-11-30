import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  idDoArquivoNaUrl,
  manifestoParaDisco,
  manualPorId,
  pendenciaParaDisco,
  semDadosDaApi
} from '../src/shared/dadosCurseForgeRegras'
import { validarManifesto, hashDoConteudo } from '../src/main/conviteRegras'
import { validarPacote } from '../src/main/passarRegras'
import { reconhecivel } from '../src/main/downloadsRegras'
import { limparArquivo } from '../src/main/migracaoCurseForgeRegras'
import type { Manifesto } from '../src/shared/tipos'

const SHA1 = 'a'.repeat(40)
const PAGINA = 'https://www.curseforge.com/minecraft/mc-mods/jei/files/6075301'

// Um manual no formato antigo (1.5.x): nome, tamanho, hashes e página.
const antigo = {
  titulo: 'Just Enough Items',
  url: PAGINA,
  arquivo: 'jei-1.21.4-19.0.0.jar',
  tamanho: 1234,
  sha1: SHA1,
  md5: 'c'.repeat(32)
}

const registroCF = {
  projetoId: '238222',
  versaoId: '6075301',
  arquivo: 'jei-1.21.4-19.0.0.jar',
  sha1: SHA1,
  titulo: 'Just Enough Items',
  versao: 'jei-19.0.0',
  icone: 'https://media.forgecdn.net/avatars/thumbnails/1/2/64/64/x.png',
  fonte: 'curseforge' as const
}

test('registro do CurseForge: só os ids e o nome do arquivo; Modrinth e Hangar ficam como estão', () => {
  const limpo = semDadosDaApi(registroCF)
  assert.deepEqual(limpo, {
    projetoId: '238222',
    versaoId: '6075301',
    arquivo: 'jei-1.21.4-19.0.0.jar',
    sha1: '',
    titulo: '',
    versao: '',
    icone: null,
    fonte: 'curseforge'
  })
  const modrinth = { ...registroCF, fonte: undefined }
  assert.equal(semDadosDaApi(modrinth), modrinth)
  const hangar = { ...registroCF, fonte: 'hangar' as const }
  assert.equal(semDadosDaApi(hangar), hangar)
})

test('limpar duas vezes dá o mesmo resultado (e não cria objeto novo)', () => {
  const uma = semDadosDaApi(registroCF)
  assert.equal(semDadosDaApi(uma), uma)
  const datapack = {
    projetoId: '1',
    versaoId: '2',
    arquivo: 'x.zip',
    titulo: 'X',
    data: '2026-01-01',
    fonte: 'curseforge'
  }
  const limpo = semDadosDaApi(datapack)
  assert.equal(limpo.titulo, '')
  assert.equal(limpo.data, '')
  assert.equal(semDadosDaApi(limpo), limpo)
})

test('o id do arquivo no fim da página do CurseForge', () => {
  assert.equal(idDoArquivoNaUrl(PAGINA), '6075301')
  assert.equal(idDoArquivoNaUrl(`${PAGINA}/`), '6075301')
  assert.equal(idDoArquivoNaUrl(`${PAGINA}?x=1`), '6075301')
  assert.equal(idDoArquivoNaUrl('https://www.curseforge.com/minecraft'), null)
  assert.equal(idDoArquivoNaUrl('https://www.curseforge.com/files/abc'), null)
  assert.equal(idDoArquivoNaUrl(undefined), null)
})

test('manual: o formato novo (só ids) e o antigo (tira o id da página e guarda o resto em extras)', () => {
  assert.deepEqual(manualPorId({ projetoId: '238222', versaoId: '6075301' }, reconhecivel), {
    projetoId: '238222',
    versaoId: '6075301'
  })
  assert.deepEqual(manualPorId({ versaoId: '6075301' }, reconhecivel), {
    projetoId: '',
    versaoId: '6075301'
  })
  const velho = manualPorId(antigo, reconhecivel)
  assert.equal(velho?.versaoId, '6075301')
  assert.equal(velho?.projetoId, '')
  assert.equal(velho?.extras?.arquivo, antigo.arquivo)
  // Dado do formato antigo que não passa na conferência perde os extras, mas o id fica.
  assert.equal(manualPorId({ ...antigo, arquivo: '../x.jar' }, reconhecivel)?.extras, undefined)
  // Sem id nenhum, nada.
  assert.equal(
    manualPorId({ ...antigo, url: 'https://www.curseforge.com/minecraft' }, reconhecivel),
    null
  )
  assert.equal(manualPorId({ projetoId: 'abc', versaoId: 'xyz' }, reconhecivel), null)
  assert.equal(manualPorId('texto', reconhecivel), null)
})

test('pendência em disco: do CurseForge só os ids; a do Modrinth segue completa', () => {
  const cf = {
    id: 'a',
    alvo: 's',
    nomeAlvo: 'Servidor',
    projetoId: '1',
    versaoId: '2',
    fonte: 'curseforge' as const,
    pronto: false,
    titulo: 'JEI',
    arquivo: 'jei.jar',
    tamanho: 10,
    sha1: SHA1,
    md5: 'c'.repeat(32),
    url: PAGINA,
    icone: null,
    versao: '1'
  }
  const esperado = {
    id: 'a',
    alvo: 's',
    nomeAlvo: 'Servidor',
    projetoId: '1',
    versaoId: '2',
    fonte: 'curseforge',
    pronto: false
  }
  assert.deepEqual(pendenciaParaDisco(cf), esperado)
  assert.deepEqual(pendenciaParaDisco(pendenciaParaDisco(cf)), esperado)
  const modrinth = { ...cf, fonte: 'modrinth' as const }
  assert.equal(pendenciaParaDisco(modrinth), modrinth)
})

const manifestoBase = (manuais: unknown, formato: number): Record<string, unknown> => ({
  formato,
  conviteId: 'convite-123456',
  versao: 3,
  servidor: 'Meu',
  minecraft: '1.21.4',
  loader: 'fabric',
  versaoLoader: '0.16.0',
  arquivos: [],
  proibidos: [],
  semLink: [],
  manuais,
  enderecos: ['26.1.2.3:25565'],
  geradoEm: '2026-11-28'
})

test('manifesto antigo (formato 1): lê, usa os dados em extras e não grava', () => {
  const m = validarManifesto(manifestoBase([antigo], 1))
  assert.equal(m.formato, 2)
  assert.equal(m.manuais?.length, 1)
  assert.equal(m.manuais![0].versaoId, '6075301')
  assert.equal(m.manuais![0].extras?.sha1, SHA1)
  const disco = manifestoParaDisco(m)
  assert.deepEqual(disco.manuais, [{ projetoId: '', versaoId: '6075301' }])
  assert.equal(JSON.stringify(disco).includes(SHA1), false)
  assert.equal(JSON.stringify(disco).includes('jei-1.21.4'), false)
})

test('manifesto novo (formato 2): só os ids, e a versão do conteúdo não depende do formato', () => {
  const novo = validarManifesto(manifestoBase([{ projetoId: '238222', versaoId: '6075301' }], 2))
  assert.deepEqual(novo.manuais, [{ projetoId: '238222', versaoId: '6075301' }])
  const velho = validarManifesto(manifestoBase([antigo], 1))
  const semFora = (m: Manifesto): Omit<Manifesto, 'versao' | 'geradoEm' | 'enderecos'> => m
  assert.equal(hashDoConteudo(semFora(novo)), hashDoConteudo(semFora(velho)))
  assert.throws(() => validarManifesto(manifestoBase([], 3)), /formato/)
})

test('.hubserver antigo e novo: manuais viram ids', () => {
  const base = {
    idFixo: '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b',
    nome: 'Mundo',
    tipo: 'fabric',
    versao: '1.21.4',
    versaoLoader: '0.16.9',
    mods: [],
    semLink: [],
    geradoEm: '2026-11-28T10:00:00Z'
  }
  const velho = validarPacote({ ...base, formato: 1, manuais: [antigo] })
  assert.equal(velho.formato, 2)
  assert.equal(velho.manuais[0].versaoId, '6075301')
  const novo = validarPacote({
    ...base,
    formato: 2,
    manuais: [{ projetoId: '238222', versaoId: '6075301' }]
  })
  assert.deepEqual(novo.manuais, [{ projetoId: '238222', versaoId: '6075301' }])
})

test('migração: cada tipo de arquivo perde os dados da API e rodar de novo não muda nada', () => {
  const casos: [Parameters<typeof limparArquivo>[0], unknown, string[]][] = [
    [
      'pendencias',
      {
        itens: [
          {
            id: 'a',
            alvo: 's',
            nomeAlvo: 'S',
            projetoId: '1',
            versaoId: '',
            pronto: false,
            ...antigo
          }
        ]
      },
      [SHA1, antigo.arquivo, 'Just Enough Items']
    ],
    [
      'indiceDeDownloads',
      { [SHA1]: { titulo: 'JEI', arquivo: antigo.arquivo, tamanho: 1, md5: 'c', url: PAGINA } },
      [antigo.arquivo]
    ],
    [
      'mods',
      {
        itens: [registroCF],
        pendentes: [
          { acao: 'instalar', pasta: 'mods', arquivo: registroCF.arquivo, registro: registroCF }
        ]
      },
      ['Just Enough Items', 'jei-19.0.0', 'forgecdn', SHA1]
    ],
    [
      'explorar',
      {
        datapacks: [
          {
            projetoId: '1',
            versaoId: '2',
            titulo: 'Pack',
            data: '2026',
            arquivo: 'p.zip',
            fonte: 'curseforge',
            mundo: 'world'
          }
        ]
      },
      ['Pack', '2026']
    ],
    [
      'organizacao',
      {
        anteriores: {
          'curseforge:1': {
            arquivo: 'a.jar',
            versao: null,
            versaoId: '2',
            registro: registroCF,
            quando: 'x'
          }
        }
      },
      ['Just Enough Items', SHA1]
    ],
    ['manifesto', manifestoBase([antigo], 1), [SHA1, antigo.arquivo, 'Just Enough Items']],
    [
      'modpack',
      { indice: { name: 'Pack', summary: 'Descrição da API', files: [] }, geridos: {} },
      ['Descrição da API']
    ]
  ]
  for (const [tipo, entrada, proibidos] of casos) {
    const limpo = limparArquivo(tipo, entrada)
    const texto = JSON.stringify(limpo)
    for (const p of proibidos) assert.equal(texto.includes(p), false, `${tipo} ainda tem ${p}`)
    assert.deepEqual(limparArquivo(tipo, limpo), limpo, `${tipo} não é idempotente`)
  }
  // O que não é do CurseForge não muda.
  const modrinth = { itens: [{ ...registroCF, fonte: undefined }], pendentes: [] }
  assert.deepEqual(limparArquivo('mods', modrinth), modrinth)
  // Manifesto sem manuais antigos não é tocado (nem o formato).
  const semManuais = manifestoBase(undefined, 1)
  assert.equal(limparArquivo('manifesto', semManuais), semManuais)
})
