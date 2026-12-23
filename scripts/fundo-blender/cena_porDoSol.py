# Pôr do sol na planície: beira de um lago grande, sol baixo sobre a água à esquerda, casas da vila da planície
# (NBT do jogo, village/plains) no barranco à direita, carvalhos e flores da planície perto da lente.
# Blocos de cor lisa (M.LISO), raios fortes, sombra fria, bloom e cor saturada.
# Uso: blender -b --factory-startup -P cena_por.py -- <texturas> <saida> <largura> <amostras>
import sys, os
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .8
from motor import *
import estruturas as E

blocos_da_planicie()
agua((0x2c, 0x56, 0x9a))
cubo('areia', 'sand'); cubo('argila', 'clay')
for n in ('short_grass', 'tall_grass_bottom', 'tall_grass_top'): planta(n, GRAMA_T)
for n in ('poppy', 'dandelion', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'allium', 'wheat_stage_full_7', 'sugar_cane'): planta(n)
M.VENTO[:] = [.6, .2, 0]
M.LUZ.update(ceu=(.85, .62, .48), dia=.6)
M.AGUA_TRANSP = .2

X0, X1, Y0, Y1 = -200, 120, -10, 340
def margem(y): return -5 + y * .32 + (fbm(y / 18, 3) - .5) * 8   # a margem do lago foge para a esquerda ao longe
for x in range(X0, X1):
    for y in range(Y0, Y1):
        m = margem(y); d = x - m
        if d < 0:   # lago: raso na beira, fundo no meio
            fundo = -2 - min(6, int(-d * .6)); ALT[x, y] = fundo; TOPO[x, y] = 'areia' if fbm(x / 5, y / 5) > .45 else 'cascalho'
            for z in range(fundo, 0): S[x, y, z] = ('agua', {})
            continue
        h = 1 + min(6, d * .18) + (fbm(x / 40, y / 40) - .5) * 3   # barranco suave que sobe da água
        if y > 150: h += max(0, y - 150) / 50 * 8 * fbm(x / 35 + 4, y / 35)
        ALT[x, y] = max(1, round(h)); TOPO[x, y] = 'areia' if d < 1.5 else 'grama'

J = E.ler(os.path.join(os.environ['HUBSQUARE_ESTRUTURAS'], 'planicie.json'))
CULT, PLANT = [], []
def casa(nome, x0, y0, rot):
    X, Y, Z = J[nome]['size']; w, d = (X, Z) if rot % 180 == 0 else (Z, X)
    xs = range(x0, x0 + w) if rot in (0, 270) else range(x0 - w + 1, x0 + 1)
    ys = range(y0 - d + 1, y0 + 1) if rot in (0, 90) else range(y0, y0 + d)
    hs = sorted(ALT[x, y] for x in xs for y in ys); H = hs[len(hs) * 4 // 10]   # assenta na altura média (40%), sem pedestal
    for x in xs:
        for y in ys: ALT[x, y] = H; TOPO[x, y] = 'grama'
    E.colocar(J[nome], x0, y0, H - 1, rot, cultivos=CULT, plantas=PLANT)
casa('plains_small_house_1', 12, 18, 0)
casa('plains_medium_house_2', 22, 40, 0)
casa('plains_small_house_5', 11, 50, 0)
casa('plains_masons_house_1', 26, 66, 0)
casa('plains_meeting_point_1', 34, 30, 0)

def arvore(x, y, h=None):   # carvalho do jogo: tronco de 4 a 6 e copa em bolha (2 camadas de raio 2, 2 de raio 1)
    z0 = ALT[x, y]; h = h or 4 + int(h2(x, y) * 3)
    for z in range(z0, z0 + h): pos(x, y, z, 'tronco')
    topo = z0 + h
    for dz, r in ((-3, 2), (-2, 2), (-1, 1), (0, 1)):
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                if abs(dx) == r and abs(dy) == r and (dz >= -1 or h2(x + dx * 3, y + dy + dz) < .5): continue
                if (x + dx, y + dy, topo + dz) not in S: pos(x + dx, y + dy, topo + dz, 'folha')
def arvore_grande(x, y, h=9):   # carvalho grande (fancy oak): tronco alto e copa larga
    z0 = ALT[x, y]
    for z in range(z0, z0 + h): pos(x, y, z, 'tronco')
    for (dx, dy, dz, r) in ((0, 0, 0, 4), (0, 0, 1, 4), (0, 0, 2, 3), (0, 0, 3, 2), (2, 1, -1, 2), (-2, -1, -1, 2)):
        for ex in range(-r, r + 1):
            for ey in range(-r, r + 1):
                if ex * ex + ey * ey > r * r + .5 or h2(x + ex, y + ey + dz) < .08: continue
                p = (x + dx + ex, y + dy + ey, z0 + h - 2 + dz)
                if p not in S: pos(*p, 'folha')
arvore_grande(12, 6, 10)   # copa no alto à direita, perto da lente
for gx in range(-4, 116, 7):
    for gy in range(0, 300, 7):
        x = gx + int((h2(gx, gy) - .5) * 6); y = gy + int((h2(gy, gx) - .5) * 6)
        if (x, y) not in ALT or ALT[x, y] < 1 or TOPO[x, y] != 'grama' or (x, y, ALT[x, y]) in S: continue
        if x - margem(y) < 4 or (x < 40 and 10 < y < 75 and h2(x, y * 2) < .7): continue
        if h2(x * 1.7, y * .9) > .22: continue
        arvore(x, y)

CX, CY = 7, -3   # câmera no barranco, acima da água
montar_malha()
print('SEM DESENHO', sorted(E.PULAR))
for (x, y, z, n, idade) in CULT: cerquilha(x, y, z - 1 + 15 / 16, CRUZ['wheat_stage_full_7'])
for (x, y, z, n) in PLANT:
    if n == 'tall_grass': cruz(x, y, z, CRUZ['tall_grass_bottom']); cruz(x, y, z + 1, CRUZ['tall_grass_top'])
    elif n in CRUZ: cruz(x, y, z, CRUZ[n])
FLORES = ['poppy', 'dandelion', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'allium']
for (x, y), h in ALT.items():
    if h < 1 or (x, y, h - 1) in S or (x, y, h) in S or (x, y, h) in INTERIOR: continue
    if TOPO[x, y] == 'areia':
        if h2(x * 2.3, y) < .12: cruz(x, y, h, CRUZ['sugar_cane']); cruz(x, y, h + 1, CRUZ['sugar_cane'])
        continue
    q = h2(x * 3.1, y * 1.7); dens = .2 * min(1, math.hypot(x - CX, y - CY) / 10)
    if q < dens * .5: cruz(x, y, h, CRUZ['short_grass'])
    elif q < dens * .7: cruz(x, y, h, CRUZ['tall_grass_bottom']); cruz(x, y, h + 1, CRUZ['tall_grass_top'])
    elif q < dens: cruz(x, y, h, CRUZ[FLORES[int(h2(x, y * 2) * len(FLORES))]])
for (dx, dy, t, e) in [(-1.6, 2.2, 'poppy', 1.0), (-2.4, 1.6, 'dandelion', .9), (1.9, 2.6, 'oxeye_daisy', .9)]:
    x, y = CX + dx, CY + dy; cruz(x, y, ALT[math.floor(x), math.floor(y)], CRUZ[t], e)
POLEN = [tex('particle/generic_%d' % k, np.array([1, .9, .7], np.float32)) for k in (6, 7)]
for i in range(50):
    d = 14 + (h2(i, 1.3) ** 1.4) * 40; a = math.radians(-50 + h2(i, 2.2) * 80)
    x = math.sin(a) * d; y = math.cos(a) * d
    particula(x, y, max(0, ALT.get((math.floor(x), math.floor(y)), 0)) + .5 + h2(i, 3.3) * 4, POLEN[i % 2], .045, esp=.045, brilho=.7)
M.VOLUMES += [dict(tipo='polen', min=[-10, 14, 1], max=[20, 60, 7], n=40)]

zc = ALT[CX, CY] + 1.62
gerar((CX + .5, CY + .5, zc), (93, 0, 18), lente=16, foco=30, fstop=.3, sol_az=-30, sol_el=6, nome='porDoSol',
      pos=dict(ceu='por', nuvens=True, semente=12, flare=.1, raios=.9, raios_cor=[1.0, .78, .5], astro_tam=.6, sombra=.75, sombra_cor=[1.0, .8, .5],
               sol_cor=[1.15, 1.0, .82], bloom=.75, saturacao=1.35, exposicao=.95, reflexo=True, reflexo_forca=.4, rastro_sol=1.8,
               nuvem_baixo=[.48, .26, .36], nuvem_topo=[1.0, .62, .38], nevoa=dict(cor='ceu', ini=80, fim=400, forca=.5)))
