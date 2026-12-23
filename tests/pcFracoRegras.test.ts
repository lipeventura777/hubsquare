import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  deixarLeve,
  falaDeVideo,
  juntarAntes,
  oferecerOpenGL,
  temOpenGL,
  usarOpenGL,
  voltarComoEstava
} from '../src/shared/pcFracoRegras'

// Passo 72 (B2): o botão "Deixar o jogo mais leve" muda só o options.txt da instalação.

const linhas = (texto: string): Record<string, string> =>
  Object.fromEntries(
    texto
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)])
  )

const ATUAL_264 = [
  'version:5136',
  'ao:true',
  'biomeBlendRadius:7',
  'fov:0.25',
  'graphicsPreset:"fancy"',
  'key_key.jump:key.keyboard.space',
  'maxFps:120',
  'particles:0',
  'renderClouds:"true"',
  'renderDistance:32',
  'simulationDistance:12',
  'soundCategory_master:0.5',
  'preferredGraphicsBackend:"default"'
].join('\n')

test('26.4: escreve o "fast" um por um, preset em custom e as duas distâncias', () => {
  const r = deixarLeve(ATUAL_264, '26.4')
  const novo = linhas(r.texto)
  assert.equal(novo.graphicsPreset, '"custom"')
  assert.equal(novo.renderDistance, '8')
  assert.equal(novo.simulationDistance, '5')
  assert.equal(novo.ao, 'false')
  assert.equal(novo.renderClouds, '"fast"')
  assert.equal(novo.particles, '1')
  assert.equal(novo.biomeBlendRadius, '1')
  assert.equal(novo.textureFiltering, '0')
  assert.equal(novo.cutoutLeaves, 'false')
  // Nunca mexe em teclas, som, FOV, limite de FPS nem no vídeo.
  for (const k of [
    'fov',
    'key_key.jump',
    'maxFps',
    'soundCategory_master',
    'preferredGraphicsBackend'
  ])
    assert.equal(novo[k], linhas(ATUAL_264)[k])
  assert.equal(novo.version, '5136')
  // Antes: o valor de cada chave que mudou; null para a que não existia.
  assert.equal(r.antes.renderDistance, '32')
  assert.equal(r.antes.graphicsPreset, '"fancy"')
  assert.equal(r.antes.cutoutLeaves, null)
  assert.equal(r.antes.fov, undefined)
  assert.equal(r.postos.renderDistance, '8')
})

test('1.21.1: modo gráfico rápido e só as chaves que existem nessa versão', () => {
  const r = deixarLeve('version:3955\ngraphicsMode:1\nrenderDistance:12\nao:true\n', '1.21.1')
  const novo = linhas(r.texto)
  assert.equal(novo.graphicsMode, '0')
  assert.equal(novo.renderDistance, '8')
  assert.equal(novo.simulationDistance, '5')
  assert.equal(novo.ao, 'false')
  for (const k of ['graphicsPreset', 'cutoutLeaves', 'textureFiltering', 'cloudRange'])
    assert.equal(novo[k], undefined)
})

test('versão sem tabela: só as duas distâncias, e o resto fica igual', () => {
  const antes = 'version:4000\nao:true\nrenderDistance:16\nsimulationDistance:10\nfov:0.0'
  const r = deixarLeve(antes, '1.20.6')
  assert.deepEqual(Object.keys(r.postos).sort(), ['renderDistance', 'simulationDistance'])
  assert.equal(linhas(r.texto).ao, 'true')
  assert.equal(r.texto, 'version:4000\nao:true\nrenderDistance:8\nsimulationDistance:5\nfov:0.0')
})

test('arquivo vazio: cria só as linhas do botão, com a versão dos dados quando conhecida', () => {
  const r = deixarLeve('', '26.4')
  const novo = linhas(r.texto)
  assert.equal(novo.version, '5136')
  assert.equal(novo.renderDistance, '8')
  assert.equal(r.antes.renderDistance, null)
  assert.equal(r.antes.version, undefined) // a linha da versão não volta: o jogo precisa dela
  assert.deepEqual(linhas(deixarLeve('', '1.20.6').texto), {
    renderDistance: '8',
    simulationDistance: '5'
  })
})

test('nunca aumenta: o valor que já é mais leve fica o da pessoa', () => {
  const r = deixarLeve(
    'renderDistance:4\nsimulationDistance:5\nparticles:2\nrenderClouds:"false"\nao:false\ngraphicsPreset:"fancy"',
    '26.4'
  )
  const novo = linhas(r.texto)
  assert.equal(novo.renderDistance, '4')
  assert.equal(novo.particles, '2')
  assert.equal(novo.renderClouds, '"false"')
  assert.equal(r.antes.renderDistance, undefined)
  assert.equal(r.antes.simulationDistance, undefined) // igual ao alvo: nada muda
  assert.equal(r.postos.renderDistance, undefined)
})

test('ida e volta: voltar devolve só o que ainda tem o valor que o app pôs', () => {
  const r = deixarLeve(ATUAL_264, '26.4')
  // Depois, a pessoa mudou a distância no jogo: essa fica.
  const mexido = r.texto.replace('renderDistance:8', 'renderDistance:12')
  const volta = linhas(voltarComoEstava(mexido, r.antes, r.postos))
  assert.equal(volta.renderDistance, '12')
  assert.equal(volta.simulationDistance, '12')
  assert.equal(volta.graphicsPreset, '"fancy"')
  assert.equal(volta.ao, 'true')
  assert.equal(volta.cutoutLeaves, undefined) // não existia antes: a linha sai
  assert.deepEqual(linhas(voltarComoEstava(r.texto, r.antes, r.postos)), linhas(ATUAL_264))
})

test('aplicar duas vezes não perde os valores de antes', () => {
  const um = deixarLeve(ATUAL_264, '26.4')
  const dois = deixarLeve(um.texto.replace('renderDistance:8', 'renderDistance:20'), '26.4')
  const antes = juntarAntes(um.antes, dois.antes)
  assert.equal(antes.renderDistance, '32')
  assert.equal(antes.graphicsPreset, '"fancy"')
})

test('OpenGL: só nas versões que têm a chave; desligar devolve o valor de antes', () => {
  assert.equal(temOpenGL('26.4'), true)
  assert.equal(temOpenGL('1.21.1'), false)
  const ligado = usarOpenGL(ATUAL_264, true)
  assert.equal(linhas(ligado.texto).preferredGraphicsBackend, '"opengl"')
  assert.equal(ligado.antes, '"default"')
  const desligado = usarOpenGL(ligado.texto, false, ligado.antes)
  assert.equal(linhas(desligado.texto).preferredGraphicsBackend, '"default"')
  // Sem a linha antes: desligar tira a linha.
  const semLinha = usarOpenGL('renderDistance:8', true)
  assert.equal(semLinha.antes, null)
  assert.deepEqual(linhas(usarOpenGL(semLinha.texto, false, null).texto), { renderDistance: '8' })
})

test('"Tentar com OpenGL": só com travamento de vídeo nos 2 primeiros minutos e a chave desligada', () => {
  const base = { versao: '26.4', openGL: false, duracaoMs: 30_000, travou: true, video: true }
  assert.equal(oferecerOpenGL(base), true)
  assert.equal(oferecerOpenGL({ ...base, duracaoMs: 125_000 }), false)
  assert.equal(oferecerOpenGL({ ...base, openGL: true }), false)
  assert.equal(oferecerOpenGL({ ...base, video: false }), false)
  assert.equal(oferecerOpenGL({ ...base, travou: false }), false)
  assert.equal(oferecerOpenGL({ ...base, versao: '1.21.1' }), false)
})

test('relatório que fala de vídeo: Vulkan, OpenGL, driver ou GPU', () => {
  assert.equal(
    falaDeVideo('java.lang.IllegalStateException: Failed to create Vulkan instance'),
    true
  )
  assert.equal(
    falaDeVideo('GLFW error 65542: WGL: The driver does not appear to support OpenGL'),
    true
  )
  assert.equal(falaDeVideo('Description: Rendering overlay\nGPU: Intel(R) UHD'), true)
  assert.equal(falaDeVideo('java.lang.NullPointerException at net.minecraft.world.entity'), false)
  // Travamento de mod na linha de renderização: as linhas "at" citam o pacote do OpenGL, mas o motivo é o mod.
  assert.equal(
    falaDeVideo(
      [
        'java.lang.RuntimeException: Mixin apply failed meumod.mixins.json:RenderMixin from mod meumod',
        '\tat com.mojang.blaze3d.opengl.GlDevice.createBuffer(GlDevice.java:120)',
        '    at net.minecraft.client.renderer.GameRenderer.render(GameRenderer.java:900)'
      ].join('\n')
    ),
    false
  )
  // Todo relatório lista a placa de vídeo nos detalhes do sistema: isso não conta.
  assert.equal(
    falaDeVideo(
      'java.lang.NullPointerException\n\n-- System Details --\nGraphics card #0: Intel GPU, OpenGL 4.6'
    ),
    false
  )
})
