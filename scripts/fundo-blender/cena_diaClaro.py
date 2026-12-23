# Dia claro: planície de girassóis de manhã, vista pelo jogador do alto de uma ondulação. Mata de bétulas antigas
# na borda direita, campo de girassóis virados para o leste (como no jogo), flores da planície, um laguinho e
# morros baixos ao longe. Céu limpo com poucas nuvens. Folhas de bétula caindo e pólen no ar.
# Do jogo: girassol de 2 blocos com a flor virada para o leste; bétula de tronco 5 a 7 (as antigas, 10 a 14)
# com copa como a do carvalho; planície de girassóis com lilás, roseira e peônia.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])))
import motor as M
M.LISO = .8   # blocos de cor lisa
from motor import *

blocos_da_planicie()
for n in ('short_grass', 'tall_grass_bottom', 'tall_grass_top', 'fern'): planta(n, GRAMA_T)
for n in ('poppy', 'dandelion', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'lily_of_the_valley', 'sunflower_bottom', 'sunflower_top',
          'lilac_bottom', 'lilac_top', 'rose_bush_bottom', 'rose_bush_top', 'peony_bottom', 'peony_top'): planta(n)
def_bloco('vitoria', faces6(tex('lily_pad', np.array([.22, .62, .26], np.float32)), tex('lily_pad', np.array([.22, .62, .26], np.float32))), forma='caixa', caixa=(0, 0, 0, 1, 1, 1 / 16), recorte=True)
cubo('colmeia', ('bee_nest_top', 'bee_nest_front_honey', 'bee_nest_bottom'))
M.VENTO[:] = [-.6, .5, 0]

X0, X1, Y0, Y1 = -160, 120, -20, 320
LAGO = (-22, 52)
for x in range(X0, X1):
    for y in range(Y0, Y1):
        h = 1.5 + (fbm(x / 70, y / 70) - .5) * 5   # planície de girassóis: quase plana, ondas largas (sem degraus de 1 bloco em fila)
        h += max(0, y - 150) / 40 * 9 * fbm(x / 30 + 2, y / 30)             # morros baixos ao longe
        dl = math.hypot((x - LAGO[0]) / 1.4, y - LAGO[1])
        if dl < 7: h = min(h, -1 - (1 if dl < 4 else 0))
        ALT[x, y] = round(h); TOPO[x, y] = 'grama'
        if dl < 7:
            for z in range(ALT[x, y], 0): S[x, y, z] = ('agua', {})
            TOPO[x, y] = 'areia' if False else 'terra'
cubo('areia', 'sand')
for (x, y), h in ALT.items():
    if h < 0: TOPO[x, y] = 'areia' if h2(x, y) < .6 else 'cascalho'
ALT[0, 0] = max(ALT[0, 0], 3)
def betula(x, y, h):
    z0 = ALT[x, y]
    for z in range(z0, z0 + h): pos(x, y, z, 'betula')
    topo = z0 + h; folhas = []
    for dz, r in ((-3, 2), (-2, 2), (-1, 1), (0, 1)):
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                if abs(dx) == r and abs(dy) == r and (dz >= -1 or h2(x + dx * 3, y + dy + dz) < .5): continue
                if (x + dx, y + dy, topo + dz) not in S: pos(x + dx, y + dy, topo + dz, 'folha_betula'); folhas.append((x + dx + .5, y + dy + .5, topo + dz))
    if h >= 10 and h2(x, y * 7) < .5:   # bétula antiga: um anel a mais de folha no alto
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if (x + dx, y + dy, topo + 1) not in S and abs(dx) + abs(dy) < 2: pos(x + dx, y + dy, topo + 1, 'folha_betula')
    return folhas
CAMp = (0, 0)
FOLHAS = []
# mata de bétulas antigas à direita e ao fundo
for gx in range(X0 + 3, X1 - 3, 4):
    for gy in range(-10, 300, 4):
        x = gx + int((h2(gx, gy) - .5) * 3); y = gy + int((h2(gy, gx) - .5) * 3)
        if (x, y) not in ALT or ALT[x, y] < 0: continue
        dens = min(1, max(0, (x - 4 + y * .3) / 8)) * .85 + (.35 if y > 120 else 0) + (.12 if fbm(x / 20, y / 20) > .6 else 0)
        if h2(x * 1.3, y * .7) > dens: continue
        if math.hypot(x, y) < 9: continue
        FOLHAS += betula(x, y, 10 + int(h2(y, x) * 5) if x > 20 else 5 + int(h2(y, x) * 3))
pos(31, 24, ALT[31, 24] + 7, 'colmeia') if (31, 24, ALT[31, 24] + 7) not in S else None

montar_malha()
FRENTE = []
for (x, y), h in ALT.items():
    if h < 0 or (x, y, h) in S or (x, y, h - 1) in S or y > 160: continue
    if abs(x) < 2 and abs(y) < 2: continue
    q = h2(x * 3.1, y * 1.7)
    campo = -24 <= x <= 6 and 10 <= y <= 48 and fbm(x / 9, y / 9) > .38   # campo de girassóis
    if campo and q < .42:
        cruz(x, y, h, CRUZ['sunflower_bottom']); cruz(x, y, h + 1, CRUZ['sunflower_top'])
        FRENTE.append((x, y, h))
    elif q < .16: cruz(x, y, h, CRUZ['short_grass'])
    elif q < .21: cruz(x, y, h, CRUZ['tall_grass_bottom']); cruz(x, y, h + 1, CRUZ['tall_grass_top'])
    elif q < .245:
        f = ('oxeye_daisy', 'cornflower', 'azure_bluet', 'dandelion', 'poppy', 'lily_of_the_valley')[int(h2(x, y * 2) * 6)]
        cruz(x, y, h, CRUZ[f])
    elif q < .258:
        f = ('lilac', 'rose_bush', 'peony')[int(h2(y, x * 2) * 3)]
        cruz(x, y, h, CRUZ[f + '_bottom']); cruz(x, y, h + 1, CRUZ[f + '_top'])
# cabeça do girassol: virada para o leste (+x), um pouco para cima
CAB = tex('sunflower_front')
for (x, y, h) in FRENTE:
    particula(x + .62, y + .5, h + 1.55, CAB, 1.0, esp=.03, giro=(0, math.pi / 2 - .35, 0))
# folhas de bétula caindo e pólen
FOL = [tex('birch_leaves', np.array([.50, .65, .33], np.float32))] * 4   # o pacote não tem particle/leaf_*: usa a textura da folha
POLEN = [tex('particle/generic_%d' % k, np.array([1, .96, .8], np.float32)) for k in (6, 7)]
for i in range(500):
    (ex, ey, ez) = FOLHAS[int(h2(i, 1.7) * len(FOLHAS))]
    cai = h2(i, 3.1) * (ez - 1)
    x = ex + M.VENTO[0] * cai * .9; y = ey + M.VENTO[1] * cai * .9; z = ez - cai
    if z <= max(0, ALT.get((math.floor(x), math.floor(y)), 0)) + .1 or math.hypot(x, y) > 90: continue
    particula(x, y, z, FOL[i % 4], .2, esp=.01, giro=(h2(i, 5) * 6, h2(i, 6) * 6, h2(i, 7) * 6))
for i in range(60):
    d = 4 + (h2(i, 1.3) ** 1.6) * 30; a = math.radians(-20 + h2(i, 2.2) * 70)
    x = -math.sin(a) * d; y = math.cos(a) * d
    particula(x, y, max(0, ALT.get((math.floor(x), math.floor(y)), 0)) + .3 + h2(i, 3.3) * 3, POLEN[i % 2], .045, esp=.045, brilho=.6)
EMISSORES.extend([(x, y, z, 'folha') for (x, y, z) in FOLHAS[::4] if math.hypot(x, y) < 70])
M.VOLUMES += [dict(tipo='polen', min=[-20, 4, 0], max=[8, 36, 6], n=40)]
# perto da câmera, grandes e desfocados
for (dx, dy, t, e) in ((-1.6, 2.0, 'oxeye_daisy', 1.1), (1.8, 2.4, 'tall_grass_bottom', 1.3), (-2.8, 3.2, 'cornflower', 1.0), (.9, 2.9, 'short_grass', 1.1)):
    x, y = dx, dy
    cruz(x, y, ALT[math.floor(x), math.floor(y)], CRUZ[t], e)

zc = ALT[0, 0] + 1.62
gerar((.5, .5, zc), (94, -1, 22), lente=17, foco=20, fstop=.15, sol_az=80, sol_el=26, nome='diaClaro',
      pos=dict(ceu='dia', nuvens=True, nuvem_corte=.64, semente=21, flare=0, sombra=.65, sombra_cor=[1.0, .85, .6], sol_cor=[1.05, 1.0, .92], bloom=.45, exposicao=.95, saturacao=1.2,
               nevoa=dict(cor='ceu', ini=70, fim=380, forca=.5)))
