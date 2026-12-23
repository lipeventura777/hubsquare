# Nether visto pelo jogador: de pé numa margem de basalto, delta de lava na frente, floresta carmesim subindo
# à esquerda, teto baixo com cipós à direita e a ponte da fortaleza cruzando o lago de lava ao fundo.
# Geração do jogo (worldgen 26.3): delta = poça de lava de 3 a 7 com borda de magma de 0 a 2; colunas de basalto
# em degraus (pequenas 1 a 4, grandes 5 a 10); névoa do delta #685f70 com cinza branca no ar (chance 0,118);
# floresta carmesim com névoa #330303 e esporos carmesim (0,025); fungo gigante de caule 4 a 13 com chapéu de
# verruga, shroomlight dentro e cipós chorões pendurados.
# Fortaleza: tijolo do Nether, ponte de 5 de largura, mureta com cerca, pilares até a lava, arcos entre eles.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])))
import motor as M
from motor import *

cubo('netherrack', 'netherrack'); cubo('tijolo', 'nether_bricks')
def_bloco('cerca_n', todos('nether_bricks'), forma='cerca')
cubo('nylium', ('crimson_nylium', 'crimson_nylium_side', 'netherrack'))
cubo('caule', ('crimson_stem_top', 'crimson_stem'), eixo='z')
cubo('verruga', 'nether_wart_block', np.array([.82, .9, .9], np.float32))   # tom calibrado: o vermelho saturava
cubo('lava', 'lava_still', np.array([1, .66, .40], np.float32), luz=15, fonte=.5)   # tom calibrado: a curva puxa laranja para amarelo
cubo('glowstone', 'glowstone', luz=15, fonte=.8)
cubo('shroomlight', 'shroomlight', luz=15, fonte=.5)
cubo('magma', 'magma', luz=3, brilha=False)
cubo('basalto', ('basalt_top', 'basalt_side'), eixo='z')
cubo('pedra_negra', ('blackstone_top', 'blackstone'))
cubo('pedra_negra_dourada', 'gilded_blackstone')
for n in ('crimson_roots', 'crimson_fungus', 'weeping_vines', 'weeping_vines_plant'): planta(n)
def_bloco('fogo', [tex('fire_0')] * 6, forma='cruz', recorte=True, luz=15)
M.subsolo = lambda topo, prof: 'netherrack' if topo in ('nylium', 'netherrack') else 'basalto' if topo == 'basalto' else 'pedra_negra'
M.LUZ.update(ceu=(0, 0, 0), ceu_aberto=False, dia=0.0, ambiente=(.15, .12, .15), tocha=(1.0, .78, .55))
M.VENTO[:] = [.35, .15, 0]

X0, X1, Y0, Y1 = -120, 120, -16, 250
LAGO = -6
def floresta(x, y): return max(0, (-x - 10) / 30) * (1 if y < 120 else 0)   # 0 no delta, sobe para a esquerda
POCAS = []
for i in range(70):   # poças do delta: centro, raio 1,5 a 3,5
    px = -10 + h2(i, 2.2) * 70; py = 4 + h2(i, 8.8) * 80
    if math.hypot(px - 1, py - 2) > 5: POCAS.append((px, py, 1.5 + h2(i, 4.4) * 2))
for x in range(X0, X1):
    for y in range(Y0, Y1):
        n = fbm(x / 14, y / 14)
        f = floresta(x, y)
        h = 1 + 2.5 * n + round(fbm(x / 3, y / 3) * 2)
        h += f * 26 * (.7 + .5 * fbm(x / 20 + 3, y / 20))
        h -= (min(4, max(0, y - 3) * .14) + max(0, (y - 60) / 6)) * (1 - min(1, f * 2))   # o delta desce da câmera até o lago
        if abs(x) <= 2 and -2 <= y <= 2: h = max(h, 4)   # saliência onde o jogador está
        fundo = max(0, y - 180) * 1.6 + 26 * n * min(1, max(0, y - 170) / 20)
        h = max(h, fundo)
        h = round(h)
        t = 'nylium' if f > .15 and fbm(x / 8, y / 8 + 5) > .3 else 'netherrack' if f > .1 else ('basalto' if fbm(x / 6 + 9, y / 6) > .5 else 'pedra_negra')
        if t == 'pedra_negra' and h2(x * 1.7, y * 2.3) < .04: t = 'pedra_negra_dourada'
        if h <= LAGO:
            h = LAGO; S[x, y, LAGO - 1] = ('lava', {})
        ALT[x, y] = h; TOPO[x, y] = t
# poças de lava no delta com borda de magma
for (px, py, r) in POCAS:
    for x in range(int(px - r - 2), int(px + r + 3)):
        for y in range(int(py - r - 2), int(py + r + 3)):
            if (x, y) not in ALT or ALT[x, y] <= LAGO or floresta(x, y) > .1: continue
            d = math.hypot(x - px, y - py) * (.8 + .4 * h2(x, y))
            if d < r:
                ALT[x, y] = min(ALT[x, y], round(py / 40)); S[x, y, ALT[x, y] - 1] = ('lava', {})
                EMISSORES.append((x + .5, y + .5, ALT[x, y] + .1, 'brasa'))
            elif d < r + 1.6 and (x, y, ALT[x, y] - 1) not in S: TOPO[x, y] = 'magma'
# colunas de basalto em degraus: aglomerados pequenos (1 a 4) e alguns grandes (5 a 10)
for i in range(160):
    cx = -14 + h2(i, 6.1) * 90; cy = -4 + h2(i, 3.7) * 140
    if math.hypot(cx, cy) < 3.5 or floresta(cx, cy) > .1: continue
    grande = h2(i, 9.3) < .18
    for k in range(14 if grande else 7):
        x = int(cx + (h2(i, k) - .5) * (6 if grande else 4)); y = int(cy + (h2(k, i) - .5) * (6 if grande else 4))
        d_ = math.hypot(x, y)
        if d_ < 6 or (d_ < 14 and x > 0) or (d_ < 45 and (x * .14 + y * .99) / d_ > .8) or (x, y) not in ALT or ALT[x, y] <= LAGO or (x, y, ALT[x, y] - 1) in S and S[x, y, ALT[x, y] - 1][0] == 'lava': continue
        alt = (5 + int(h2(x, y) * 6)) if grande else (1 + int(h2(x, y) * 4))
        for z in range(ALT[x, y], ALT[x, y] + alt): pos(x, y, z, 'basalto')
        ALT[x, y] += alt; TOPO[x, y] = 'basalto'

for (x, y, a) in ((-4, 3, 4), (-5, 3, 3), (-4, 4, 2)):   # coluna perto da câmera, na borda: fica desfocada
    for z in range(ALT[x, y], ALT[x, y] + a): pos(x, y, z, 'basalto')
    ALT[x, y] += a; TOPO[x, y] = 'basalto'
# teto: baixo e perto em cima à direita (moldura, como a copa na vila), alto no meio
TETO = {}
for x in range(X0, X1):
    for y in range(Y0 + 4, Y1):
        t = round(64 + 14 * fbm(x / 26, y / 26) - 30 * max(0, fbm(x / 10 + 2, y / 10) - .55) * 3)
        if x > 4 and y < 22: t = min(t, round(12 + (y - 4) * .6 + 3 * fbm(x / 4, y / 4) + max(0, 16 - x) * .8))
        TETO[x, y] = t
        if t > ALT[x, y] + 2:
            for dz in range(3): pos(x, y, t + dz, 'netherrack')
CIPOS = []
for (x, y), t in TETO.items():
    if t < ALT[x, y] + 4: continue
    perto = x > 4 and y < 22
    if h2(x * 2.7, y * 1.9) < (.08 if perto else .006):
        CIPOS.append((x, y, t - 1, 2 + int(h2(y, x) * (9 if perto else 14))))
for i in range(60):   # glowstone pendurado
    x = int(X0 + h2(i, 3.3) * (X1 - X0)); y = int(30 + h2(i, 7.1) * (Y1 - 40))
    if (x, y) not in TETO: continue
    r = 1 + int(h2(i, 9) * 3)
    for dx in range(-r, r + 1):
        for dy in range(-r, r + 1):
            if (x + dx, y + dy) not in TETO: continue
            prof = round((r + .5 - math.hypot(dx, dy)) * 1.6 * (.6 + .8 * h2(x + dx, y + dy)))
            for dz in range(1, prof + 1): pos(x + dx, y + dy, TETO[x + dx, y + dy] - dz, 'glowstone')
# cachoeiras de lava do teto e do paredão
for (lx, ly) in ((38, 150), (-46, 175), (70, 120), (14, 205), (-8, 132)):
    for z in range(ALT.get((lx, ly), LAGO), TETO.get((lx, ly), 70)):
        if (lx, ly, z) not in S: pos(lx, ly, z, 'lava')
    EMISSORES.append((lx + .5, ly + .5, LAGO + .2, 'respingo'))
for i in range(400):
    x = -60 + h2(i, 1.7) * 130; y = 60 + h2(i, 5.3) * 150
    if ALT.get((int(x), int(y))) == LAGO: EMISSORES.append((x, y, LAGO + .1, 'brasa'))

# ponte da fortaleza cruzando o lago ao fundo
DECK = 20; YB = 118; XA, XB = -110, 110
for x in range(XA, XB + 1):
    for y in range(YB, YB + 5): pos(x, y, DECK, 'tijolo')
    for y in (YB, YB + 4): pos(x, y, DECK + 1, 'tijolo'); pos(x, y, DECK + 2, 'cerca_n')
    fase = (x - XA) % 11; dist = min(fase, 11 - fase)
    for y in range(YB, YB + 5):
        for dz in range(1, 4):
            if dist <= 3 - dz: pos(x, y, DECK - dz, 'tijolo')
    if fase == 0:
        for k in (0, 1):
            for y in range(YB, YB + 5):
                for z in range(DECK - 1, ALT.get((x + k, y), LAGO) - 1, -1):
                    if (x + k, y, z) not in S or S[x + k, y, z][0] == 'lava': pos(x + k, y, z, 'tijolo')
for x in range(-20, 6):   # trecho coberto com janelas de cerca
    for y in range(YB, YB + 5): pos(x, y, DECK + 5, 'tijolo')
    for y in (YB, YB + 4):
        for z in range(DECK + 1, DECK + 5): pos(x, y, z, 'cerca_n' if z in (DECK + 2, DECK + 3) and (x + 20) % 5 else 'tijolo')

# floresta carmesim: fungos gigantes com shroomlight e cipós
def fungo(x, y, h):
    z0 = ALT[x, y]
    for z in range(z0, z0 + h): pos(x, y, z, 'caule')
    topo = z0 + h; R0 = 2 + h // 4
    for dz in range(-R0, 2):
        r = R0 if dz < 0 else R0 - 1 - dz
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                if abs(dx) == r and abs(dy) == r and h2(x + dx, y + dy + dz) < .6: continue
                if dz < 0 and abs(dx) < r and abs(dy) < r: continue   # chapéu oco por baixo
                p = (x + dx, y + dy, topo + dz)
                if p in S: continue
                pos(*p, 'shroomlight' if h2(p[0] * 1.7, p[1] + p[2]) < .08 else 'verruga')
                if dz == -R0 and h2(p[0], p[1] * 3) < .35: CIPOS.append((p[0], p[1], p[2] - 1, 1 + int(h2(p[1], p[0]) * 5)))
for i in range(90):
    x = int(-110 + h2(i, 1.1) * 100); y = int(-6 + h2(i, 2.9) * 120)
    if (x, y) not in ALT or floresta(x, y) < .12 or TOPO[x, y] != 'nylium': continue
    if math.hypot(x, y) < 9: continue
    fungo(x, y, 5 + int(h2(i, 4.4) * 9))
# fogo sobre netherrack perto do delta
for (x, y), h in list(ALT.items()):
    if TOPO[x, y] in ('netherrack', 'pedra_negra') and h2(x * 2.3, y) < .004 and (x, y, h) not in S and h > LAGO: pos(x, y, h, 'fogo')

# ---- partículas dentro da cena (paradas no render; a camada animada solta as mesmas) ----
CINZA = tex('white_wool', np.array([.75, .72, .78], np.float32)); ESPORO = tex('white_wool', np.array([.75, .08, .06], np.float32))
BRASA = tex('white_wool', np.array([1, .55, .15], np.float32))
CAM = (0, 0)
montar_malha()
for i in range(700):   # cinza branca do delta, mais densa perto
    d = 13 + (h2(i, 1.3) ** 1.3) * 65   # nada perto da lente: perto do foco não vira borrão
    a = math.radians(-50 + h2(i, 4.1) * 100); x = CAM[0] + math.sin(a) * d; y = CAM[1] + math.cos(a) * d
    z = ALT.get((int(x), int(y)), 0) + .5 + h2(i, 7.7) * 22
    if z >= TETO.get((int(x), int(y)), 99): continue
    particula(x, y, z, CINZA, .06 + h2(i, 2.2) * .05, giro=(h2(i, 3) * 6, h2(i, 5) * 6, h2(i, 6) * 6), brilho=.45)   # cinza clara, como no jogo
for i in range(260):   # esporos carmesim na floresta
    x = -70 + h2(i, 8.1) * 60; y = h2(i, 9.4) * 80
    if floresta(x, y) < .1 or math.hypot(x - CAM[0], y - CAM[1]) < 13: continue
    z = ALT.get((int(x), int(y)), 0) + 1 + h2(i, 2.6) * 12
    particula(x, y, z, ESPORO, .05 + h2(i, 1.9) * .04, brilho=.5)
for i, (x, y, z, t) in enumerate(EMISSORES):   # brasas logo acima das poças
    if t == 'brasa' and h2(i, 3.3) < .25: particula(x + h2(i, 1) - .5, y + h2(1, i) - .5, z + .3 + h2(i, 2) * 2.5, BRASA, .07, brilho=1.4)
M.TAXA = 45
M.VOLUMES += [dict(tipo='cinza', min=[-30, 13, 0], max=[40, 70, 24], n=200),
              dict(tipo='esporo', min=[-70, 12, 1], max=[-12, 80, 14], n=50)]
for (x, y, z, n) in CIPOS:
    if (x, y, z) in S: continue
    for k in range(n):
        if (x, y, z - k) in S: break
        cruz(x, y, z - k, CRUZ['weeping_vines_plant' if k < n - 1 else 'weeping_vines'], luz=.9)
for (x, y), h in ALT.items():
    if TOPO[x, y] != 'nylium' or (x, y, h) in S: continue
    q = h2(x * 3.1, y * 1.7)
    if q < .25: cruz(x, y, h, CRUZ['crimson_roots'])
    elif q < .3: cruz(x, y, h, CRUZ['crimson_fungus'])
# perto da câmera, grandes e desfocados: raízes e fungo do lado esquerdo
for (dx, dy, t, e) in ((-2.4, 2.6, 'crimson_roots', 1.2), (-3.4, 3.8, 'crimson_fungus', 1.0), (2.6, 2.2, 'crimson_roots', .9)):
    x, y = CAM[0] + dx, CAM[1] + dy
    cruz(x, y, ALT[math.floor(x), math.floor(y)], CRUZ[t], e)

zc = ALT[CAM] + 1.62
gerar((CAM[0] + .5, CAM[1] + .5, zc), (94, -2.5, -8), lente=18, foco=22, fstop=.15, nome='nether', astro=None,
      pos=dict(ceu=[.16, .12, .17], nuvens=False, astro=False, sombra_sol=False, final='dia', ganhos=[1.2, 1.1, 1.05],
               bloom=.7, saturacao=1.1, exposicao=2.4, brilho_fonte=.9,
               nevoa=dict(cor=[.16, .12, .17], ini=20, fim=220, forca=.7)))
