import { test } from 'node:test'
import assert from 'node:assert/strict'
import { causaProvavel, modApontado } from '../src/main/causaTravamento.ts'
import { niveisDasLinhas } from '../src/shared/logs.ts'

test('explica as causas comuns de travamento e devolve null quando não sabe', () => {
  assert.match(causaProvavel('java.lang.OutOfMemoryError: Java heap space')!, /sem memória/)
  assert.match(causaProvavel('java.net.BindException: Address already in use')!, /porta/)
  assert.match(
    causaProvavel("Could not load 'plugins\\Essentials.jar' in folder 'plugins'")!,
    /"Essentials\.jar"/
  )
  assert.match(causaProvavel('Error occurred while enabling WorldEdit v7')!, /"WorldEdit"/)
  assert.match(causaProvavel('Incompatible mods found!')!, /mod incompatível/)
  assert.match(causaProvavel('A single server tick took 60.00 seconds')!, /parado tempo demais/)
  assert.equal(causaProvavel('java.lang.NullPointerException'), null)
})

test('nível de cada linha do log, com as linhas de continuação herdando o de cima', () => {
  assert.deepEqual(
    niveisDasLinhas([
      '[12:00:01] [Server thread/INFO]: Starting minecraft server',
      '[12:00:02] [Server thread/WARN]: Cuidado',
      '[12:00:03] [Server thread/ERROR]: Deu ruim',
      'java.lang.RuntimeException: x',
      '\tat a.b.C(C.java:1)',
      '[12:00:04 INFO]: Done (3.2s)!',
      '[12:00:05 WARN]: Paper aviso'
    ]),
    ['INFO', 'WARN', 'ERROR', 'ERROR', 'ERROR', 'INFO', 'WARN']
  )
})

// ---------- Qual mod de overrides apareceu no erro (passo 41) ----------

const candidatos = [
  {
    arquivo: 'mods/Resource Loader.jar',
    pacotes: ['lumien.resourceloader', 'lumien.resourceloader.asm']
  },
  { arquivo: 'mods/Chisel2.jar', pacotes: ['com.cricketcraft.chisel'] }
]

test('modApontado: acha o mod pela primeira classe dele na pilha e diz que usa classe de cliente', () => {
  const linhas = [
    '[10:00:01] [Server thread/ERROR]: Exception caught during firing event',
    'java.lang.NoClassDefFoundError: net/minecraft/client/Minecraft',
    '\tat lumien.resourceloader.ResourceLoader.preInit(ResourceLoader.java:42)',
    '\tat cpw.mods.fml.common.FMLModContainer.handleModStateEvent(FMLModContainer.java:549)'
  ]
  assert.deepEqual(modApontado(linhas, candidatos), {
    arquivo: 'mods/Resource Loader.jar',
    motivo: 'classeDeCliente',
    linha: 'java.lang.NoClassDefFoundError: net/minecraft/client/Minecraft'
  })
})

test('modApontado: erro de outro tipo vira "travou" com a linha da exceção', () => {
  const linhas = [
    'java.lang.IllegalStateException: sem mundo',
    '\tat com.cricketcraft.chisel.Chisel.init(Chisel.java:9)'
  ]
  const r = modApontado(linhas, candidatos)
  assert.equal(r?.arquivo, 'mods/Chisel2.jar')
  assert.equal(r?.motivo, 'travou')
  assert.equal(r?.linha, 'java.lang.IllegalStateException: sem mundo')
})

test('modApontado: sem classe de candidato na pilha, ninguém é apontado', () => {
  const linhas = [
    'java.lang.NoClassDefFoundError: net/minecraft/client/Minecraft',
    '\tat cpw.mods.fml.common.Loader.loadMods(Loader.java:300)',
    '\tat net.minecraft.server.dedicated.DedicatedServer.startServer(DedicatedServer.java:1)'
  ]
  assert.equal(modApontado(linhas, candidatos), null)
  assert.equal(modApontado([], candidatos), null)
  // Pacote parecido não conta: "lumien.resourceloaderx" não é "lumien.resourceloader".
  assert.equal(modApontado(['\tat lumien.resourceloaderx.Coisa.m(A.java:1)'], candidatos), null)
})
