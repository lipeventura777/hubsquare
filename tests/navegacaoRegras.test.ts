import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ABAS_SERVIDOR,
  SECOES_CONFIGURACOES,
  abasDaPagina,
  areaDaRota,
  barraRecolhida,
  completarRota,
  deAntigo,
  itemAtivo,
  itensDaBarra,
  lerEscolhaDaBarra,
  rotaGuardada,
  telaAntiga,
  type AreaDaRota,
  type Rota
} from '../src/shared/navegacaoRegras.ts'

// As telas antigas com as abas delas (App.tsx antes do Passo 54).
const ANTIGAS_SERV: Record<string, string[]> = {
  Servidores: [],
  Painel: [],
  Opções: ['Gerais', 'Integrações', 'Avançado'],
  Console: [],
  Comandos: ['Mundo', 'Regras do jogo', 'Jogadores', 'Itens', 'Efeitos', 'Mensagens', 'Atalhos'],
  'Registro de eventos': ['Logs', 'Relatórios de travamento', 'Ações do app'],
  Jogadores: ['Todos', 'Online', 'Whitelist', 'Operadores', 'Banidos', 'IPs banidos'],
  Software: [],
  Mods: ['Instalados', 'Explorar', 'Atualizações', 'Proibidos para jogadores'],
  Arquivos: [],
  Mundos: [],
  'Cópias de segurança': [],
  Desempenho: ['Visão geral', 'Pré-gerar mundo', 'Diagnóstico', 'Mapa'],
  Automação: ['Desligar quando vazio', 'Reinício', 'Backup agendado'],
  Integrações: ['Celular'],
  Conexão: ['playit.gg', 'Radmin VPN', 'Rede local', 'Avançado', 'Convites'],
  Aparência: ['Tema', 'Fundo', 'Animações', 'Idioma / Language', 'Sobre']
}
const ANTIGAS_PLAY = [
  'Jogar',
  'Instalações',
  'Explorar',
  'Conteúdo',
  'Servidores',
  'Capturas de tela',
  'Ajustes do jogo',
  'Conta Microsoft',
  'Aparência'
]

// A rota completa existe no mapa novo (nenhum nome antigo cai no vazio).
function existe(r: Rota): boolean {
  return JSON.stringify(completarRota(r)) === JSON.stringify(r)
}

test('toda tela antiga do ServSquare, com cada aba, cai numa rota que existe', () => {
  for (const [pagina, abas] of Object.entries(ANTIGAS_SERV)) {
    for (const aba of abas.length ? abas : [undefined]) {
      const r = deAntigo('serv', pagina, aba)
      assert.notEqual(r.pagina, 'Início', `${pagina} › ${aba} ficou sem lugar`)
      assert.ok(existe(r), `${pagina} › ${aba} → ${JSON.stringify(r)}`)
    }
  }
})

test('toda tela antiga do PlaySquare cai numa rota que existe', () => {
  for (const pagina of ANTIGAS_PLAY) {
    const r = deAntigo('play', pagina)
    assert.notEqual(r.pagina, 'Início', pagina)
    assert.ok(existe(r), `${pagina} → ${JSON.stringify(r)}`)
  }
})

test('cada aba antiga leva à divisão de mesmo nome quando ela existe', () => {
  assert.deepEqual(deAntigo('serv', 'Comandos', 'Efeitos'), {
    pagina: 'Servidor',
    aba: 'Console',
    secao: 'Comandos',
    sub: 'Efeitos'
  })
  assert.deepEqual(deAntigo('serv', 'Conexão', 'Radmin VPN').sub, 'Radmin VPN')
  assert.deepEqual(deAntigo('serv', 'Jogadores', 'Banidos').secao, 'Banidos')
  // Passo 55: as abas antigas de Mods levam todas ao Conteúdo, que não tem divisões.
  for (const aba of [undefined, 'Instalados', 'Atualizações'])
    assert.deepEqual(deAntigo('serv', 'Mods', aba), { pagina: 'Servidor', aba: 'Conteúdo' })
  assert.deepEqual(deAntigo('serv', 'Software'), {
    pagina: 'Servidor',
    aba: 'Configurações',
    secao: 'Versão e loader'
  })
})

test('lugares novos da ESPEC: Painel, ações do app, Sobre, Ajustes do jogo e Explorar', () => {
  assert.deepEqual(deAntigo('serv', 'Painel'), { pagina: 'Servidor', aba: 'Visão geral' })
  assert.deepEqual(deAntigo('serv', 'Registro de eventos', 'Ações do app'), {
    pagina: 'Configurações',
    secao: 'Ajuda e problemas',
    sub: 'Ações do app'
  })
  assert.equal(deAntigo('play', 'Aparência', 'Sobre').sub, 'Sobre')
  assert.deepEqual(deAntigo('play', 'Ajustes do jogo'), { pagina: 'Configurações', secao: 'Jogo' })
  assert.deepEqual(deAntigo('play', 'Conta Microsoft'), {
    pagina: 'Configurações',
    secao: 'Conta Microsoft'
  })
  assert.deepEqual(deAntigo('serv', 'Mods', 'Explorar'), { pagina: 'Explorar', aba: 'servidor' })
  assert.deepEqual(deAntigo('play', 'Explorar'), { pagina: 'Explorar', aba: 'jogo' })
  assert.deepEqual(deAntigo('play', 'Servidores'), { pagina: 'Instalação', aba: 'Visão geral' })
  assert.deepEqual(deAntigo('serv', 'Servidores'), { pagina: 'Servidores' })
})

// Passo 57: telas antigas que viraram listas de configurações (sem tela antiga de volta).
const VIRARAM_LISTA = (area: AreaDaRota, pagina: string, aba?: string): boolean =>
  pagina === 'Ajustes do jogo' ||
  pagina === 'Conta Microsoft' ||
  pagina === 'Aparência' ||
  pagina === 'Automação' ||
  (pagina === 'Opções' && aba !== 'Integrações') ||
  (pagina === 'Registro de eventos' && aba === 'Ações do app') ||
  (area === 'play' && pagina === 'Aparência')

test('ida e volta: a tela antiga abre de novo a mesma tela (menos Explorar e as listas)', () => {
  const casos: [AreaDaRota, string, string | undefined][] = [
    ...Object.entries(ANTIGAS_SERV).flatMap(([p, abas]) =>
      (abas.length ? abas : [undefined]).map(
        (a) => ['serv', p, a] as [AreaDaRota, string, string | undefined]
      )
    ),
    ...ANTIGAS_PLAY.map((p) => ['play', p, undefined] as [AreaDaRota, string, undefined])
  ]
  for (const [area, pagina, aba] of casos) {
    const volta = telaAntiga(deAntigo(area, pagina, aba))
    if (VIRARAM_LISTA(area, pagina, aba)) {
      assert.equal(volta, null, `${pagina} › ${aba}`)
      continue
    }
    assert.ok(volta && 'pagina' in volta, `${pagina} › ${aba}`)
    // Painel é o padrão das telas do servidor; Opções sem aba abre em Gerais.
    const esperado = {
      area: pagina === 'Aparência' && area === 'play' ? 'serv' : area,
      pagina,
      aba
    }
    if (pagina === 'Integrações') esperado.aba = 'Celular'
    // Passo 55: Instalados e Atualizações viraram o Conteúdo, que abre sem aba.
    if (pagina === 'Mods' && (aba === 'Instalados' || aba === 'Atualizações'))
      esperado.aba = undefined
    if (area === 'play' && pagina === 'Explorar') esperado.aba = undefined
    // Passo 74: Jogar e Servidores (do jogo) viraram juntos a Visão geral da instalação.
    if (area === 'play' && pagina === 'Jogar') esperado.pagina = 'Servidores'
    assert.deepEqual(
      { ...volta, aba: volta.aba },
      esperado,
      `${area} ${pagina} › ${aba} → ${JSON.stringify(volta)}`
    )
  }
})

test('lugares sem tela antiga: Instalação › Mundos e as Configurações em lista', () => {
  assert.equal(telaAntiga({ pagina: 'Instalação', aba: 'Mundos' }), null)
  assert.equal(telaAntiga({ pagina: 'Início' }), null)
  assert.equal(telaAntiga({ pagina: 'Configurações', secao: 'Conta Microsoft' }), null)
  assert.equal(telaAntiga({ pagina: 'Instalação', aba: 'Configurações' }), null)
  assert.equal(telaAntiga({ pagina: 'Servidor', aba: 'Configurações', secao: 'Geral' }), null)
  assert.equal(telaAntiga({ pagina: 'Servidor', aba: 'Configurações', secao: 'Automação' }), null)
  // Os fluxos continuam na tela de antes.
  assert.deepEqual(
    telaAntiga({ pagina: 'Servidor', aba: 'Configurações', secao: 'Conexão', sub: 'Convites' }),
    { area: 'serv', pagina: 'Conexão', aba: 'Convites' }
  )
})

test('Passo 57: o grupo antigo das Configurações só vale quando pedido', () => {
  assert.deepEqual(completarRota({ pagina: 'Configurações', secao: 'Aparência', sub: 'Fundo' }), {
    pagina: 'Configurações',
    secao: 'Aparência',
    sub: 'Fundo'
  })
  assert.deepEqual(completarRota({ pagina: 'Configurações', secao: 'Aparência', sub: 'X' }), {
    pagina: 'Configurações',
    secao: 'Aparência'
  })
  assert.deepEqual(deAntigo('serv', 'Opções', 'Avançado'), {
    pagina: 'Configurações',
    secao: 'Conta Microsoft'
  })
  assert.deepEqual(deAntigo('serv', 'Automação', 'Reinício'), {
    pagina: 'Servidor',
    aba: 'Configurações',
    secao: 'Automação'
  })
  assert.deepEqual(completarRota({ pagina: 'Instalação', aba: 'Configurações' }).secao, 'Geral')
})

test('nome desconhecido vai para o Início', () => {
  assert.deepEqual(deAntigo('serv', 'Play'), { pagina: 'Início' })
})

test('completarRota escolhe a primeira de cada nível e Jogadores abre em Online', () => {
  assert.deepEqual(completarRota({ pagina: 'Servidor' }), {
    pagina: 'Servidor',
    aba: 'Visão geral'
  })
  assert.deepEqual(completarRota({ pagina: 'Servidor', aba: 'Jogadores' }).secao, 'Online')
  assert.deepEqual(
    completarRota({ pagina: 'Servidor', aba: 'Console', secao: 'Comandos' }).sub,
    'Mundo'
  )
  assert.deepEqual(completarRota({ pagina: 'Servidor', aba: 'Nada' }).aba, 'Visão geral')
  assert.deepEqual(completarRota({ pagina: 'Configurações' }), {
    pagina: 'Configurações',
    secao: 'Aparência'
  })
  assert.deepEqual(completarRota({ pagina: 'Início', aba: 'x' }), { pagina: 'Início' })
  assert.deepEqual(completarRota({ pagina: 'Explorar' }), { pagina: 'Explorar', aba: 'jogo' })
  // Passo 60: o modo travado (vindo do Adicionar conteúdo) fica; outra seção some.
  assert.deepEqual(completarRota({ pagina: 'Explorar', aba: 'servidor', secao: 'travado' }), {
    pagina: 'Explorar',
    aba: 'servidor',
    secao: 'travado'
  })
  assert.deepEqual(completarRota({ pagina: 'Explorar', secao: 'outra' }), {
    pagina: 'Explorar',
    aba: 'jogo'
  })
})

test('as abas do servidor e as seções das configurações seguem a ESPEC', () => {
  assert.deepEqual(Object.keys(ABAS_SERVIDOR), [
    'Visão geral',
    'Conteúdo',
    'Console',
    'Jogadores',
    'Mundos e backups',
    'Arquivos',
    'Desempenho',
    'Configurações'
  ])
  assert.deepEqual(Object.keys(SECOES_CONFIGURACOES), [
    'Aparência',
    'Jogo',
    'Pastas e downloads',
    'Conta Microsoft',
    'Atualizações',
    'Ajuda e problemas'
  ])
})

test('barra: modo amigo sem o grupo ServSquare, e item ativo das páginas de dentro', () => {
  assert.ok(itensDaBarra(false).some((i) => i.pagina === 'Servidores'))
  assert.ok(!itensDaBarra(true).some((i) => i.grupo === 'serv'))
  assert.equal(itemAtivo({ pagina: 'Servidor', aba: 'Console' }), 'Servidores')
  assert.equal(itemAtivo({ pagina: 'Instalação', aba: 'Conteúdo' }), 'Instalações')
})

test('área segue a página; Início e Configurações mantêm a anterior', () => {
  assert.equal(areaDaRota({ pagina: 'Servidor' }, 'play'), 'serv')
  assert.equal(areaDaRota({ pagina: 'Instalação' }, 'serv'), 'play')
  assert.equal(areaDaRota({ pagina: 'Explorar', aba: 'servidor' }, 'play'), 'serv')
  assert.equal(areaDaRota({ pagina: 'Início' }, 'play'), 'play')
  assert.equal(areaDaRota({ pagina: 'Configurações' }, 'serv'), 'serv')
})

test('barra recolhe sozinha abaixo de 1180 px e a escolha da pessoa vence', () => {
  assert.equal(barraRecolhida(null, 1024), true)
  assert.equal(barraRecolhida(null, 1179), true)
  assert.equal(barraRecolhida(null, 1180), false)
  assert.equal(barraRecolhida(false, 1024), false)
  assert.equal(barraRecolhida(true, 1920), true)
  assert.equal(lerEscolhaDaBarra('1'), true)
  assert.equal(lerEscolhaDaBarra('0'), false)
  assert.equal(lerEscolhaDaBarra(null), null)
  assert.equal(lerEscolhaDaBarra('x'), null)
})

// Passo 74: a página Jogar saiu. O atalho --jogar=<id>, o "Testar no meu jogo" e os endereços
// antigos (Jogar) abrem a Visão geral da instalação; a escolhida é a que o pedido gravou.
test('Jogar antigo abre a Visão geral da instalação', () => {
  assert.deepEqual(deAntigo('play', 'Jogar'), { pagina: 'Instalação', aba: 'Visão geral' })
  assert.deepEqual(deAntigo('serv', 'Jogar'), { pagina: 'Início' })
})

test('a barra não tem mais o item Jogar', () => {
  for (const amigo of [false, true])
    assert.ok(!itensDaBarra(amigo).some((i) => (i.pagina as string) === 'Jogar'))
  assert.deepEqual(
    itensDaBarra(false).map((i) => i.pagina),
    ['Início', 'Servidores', 'Instalações', 'Explorar', 'Visual', 'Configurações']
  )
})

// Passo 75: a página Visual (Skins é a primeira divisão), num grupo próprio logo depois do
// PlaySquare. Fica também no modo amigo: a skin é da pessoa, não do servidor.
test('Visual: grupo próprio, abre em Skins e vale no modo amigo', () => {
  for (const amigo of [false, true])
    assert.deepEqual(
      itensDaBarra(amigo).filter((i) => i.grupo === 'visual'),
      [{ pagina: 'Visual', grupo: 'visual' }]
    )
  assert.deepEqual(completarRota({ pagina: 'Visual' }), { pagina: 'Visual', aba: 'Skins' })
  assert.deepEqual(completarRota({ pagina: 'Visual', aba: 'Capas' }), {
    pagina: 'Visual',
    aba: 'Skins'
  })
  assert.deepEqual(abasDaPagina('Visual'), ['Skins'])
  assert.equal(itemAtivo({ pagina: 'Visual', aba: 'Skins' }), 'Visual')
  assert.deepEqual(rotaGuardada({ pagina: 'Visual', aba: 'Skins' }), {
    pagina: 'Visual',
    aba: 'Skins'
  })
  assert.equal(areaDaRota({ pagina: 'Visual' }, 'serv'), 'serv')
  assert.equal(telaAntiga({ pagina: 'Visual' }), null)
})

test('rota guardada antes da atualização: Jogar vira a instalação; o resto fica como estava', () => {
  assert.deepEqual(rotaGuardada({ pagina: 'Jogar' }), { pagina: 'Instalação', aba: 'Visão geral' })
  assert.deepEqual(rotaGuardada({ pagina: 'Instalação', aba: 'Conteúdo' }), {
    pagina: 'Instalação',
    aba: 'Conteúdo'
  })
  assert.deepEqual(rotaGuardada({ pagina: 'Servidor', aba: 'Console', secao: 'Logs' }), {
    pagina: 'Servidor',
    aba: 'Console',
    secao: 'Logs'
  })
  for (const lixo of [null, 1, 'Jogar', {}, { pagina: 'Painel' }])
    assert.deepEqual(rotaGuardada(lixo), { pagina: 'Início' })
})
