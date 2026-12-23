# Vila na planície, de dia. Uso: blender -b --factory-startup -P cena_dia.py -- <texturas> <saida> <largura> <amostras>
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])))
import motor as M
from motor import *

blocos_da_planicie()
for n in ('short_grass', 'tall_grass_bottom', 'tall_grass_top'): planta(n, GRAMA_T)
for n in ('poppy', 'dandelion', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'allium', 'wheat_stage7'): planta(n)

M.VENTO[:] = [.4, .25, 0]
NOITE = bool(os.environ.get('NOITE'))   # a mesma vila de noite: lua, estrelas, tochas e postes
if NOITE: M.LUZ.update(ceu=(.13, .17, .32), dia=.05)
X0, X1, Y0, Y1 = -110, 110, -8, 300
for x in range(X0, X1):
    for y in range(Y0, Y1):
        h = round((fbm(x / 22, y / 22) - .5) * 3)
        if y > 40: h += round(max(0, y - 40) / 30 * (fbm(x / 14 + 9, y / 14) * 1.6))
        h += round(max(0, fbm(x / 45 + 4, y / 45) - .4) * 30 * min(1, max(0, y - 60) / 60))   # planície ondulada no lugar da montanha do meio
        m2 = max(0, 1 - math.hypot((x - 70) / 60, (y - 210) / 50)); h += round(m2 ** 1.4 * 58 * (.8 + .4 * fbm(x / 7 + 3, y / 7)))
        m3 = max(0, 1 - math.hypot((x - 30) / 40, (y - 120) / 26)); h += round(m3 ** 1.6 * 16)
        if abs(x) < 30 and y < 44: h = 0 if (abs(x) < 24 and y < 40) else min(h, 1)
        ALT[x, y] = h
        t = 'grama'
        if h > 40 + 8 * fbm(x / 6, y / 6): t = 'neve' if (fbm(x / 3, y / 3) > .38 or h > 62) else 'neve_pedra'
        elif h > 14: t = 'andesito' if fbm(x / 5, y / 5 + 2) > .6 else 'pedra'
        TOPO[x, y] = t

for y in range(-8, 46):   # rua de terra batida, 3 de largura
    cx = round(math.sin(y / 14) * 1.5 + max(0, y - 20) * .18)
    for x in range(cx - 1, cx + 2):
        S[x, y, -1] = ('caminho', {}); ALT[x, y] = -1 if ALT[x, y] == 0 else ALT[x, y]

def casa(x0, y0, w, d, andares=1, cumeeira='y', porta=(None, None), madeira_parede='pedregulho'):
    """Gramática das vilas de planície: base de pedregulho, troncos nos cantos, vidraça no meio de cada parede,
    viga de tronco, telhado de escadas com beiral e cumeeira de laje."""
    x1, y1 = x0 + w - 1, y0 + d - 1
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            pos(x, y, -1, 'pedregulho')
            for z in range(0, 3 * andares + 1): INTERIOR.add((x, y, z))
    H = 3 * andares
    for z in range(0, H):
        nivel = z % 3
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                bx, by = x in (x0, x1), y in (y0, y1)
                if not (bx or by): continue
                INTERIOR.discard((x, y, z))
                if bx and by: pos(x, y, z, 'tronco'); continue
                if nivel == 2: pos(x, y, z, 'tronco_y' if bx else 'tronco_x'); continue
                pos(x, y, z, 'pedregulho' if (z == 0 or madeira_parede == 'pedregulho' and andares == 1) else 'tabua')
        if nivel == 1:
            for (x, y, eixo) in [((x0 + x1) // 2, y0, 'x'), ((x0 + x1) // 2, y1, 'x'), (x0, (y0 + y1) // 2, 'y'), (x1, (y0 + y1) // 2, 'y')]:
                pos(x, y, z, 'vidraca', eixo=eixo)
                if w >= 7 and eixo == 'x':
                    for dx in (-2, 2): pos(x + dx, y, z, 'vidraca', eixo=eixo)
                if d >= 7 and eixo == 'y':
                    for dy in (-2, 2): pos(x, y + dy, z, 'vidraca', eixo=eixo)
    px, py = porta
    if px is not None:
        e = 'x' if py in (y0, y1) else 'y'
        pos(px, py, 0, 'porta_baixo', eixo=e); pos(px, py, 1, 'porta_cima', eixo=e)
        if py == y0: pos(px, py - 1, -1, 'caminho')
    if cumeeira == 'y':
        a0, a1 = x0 - 1, x1 + 1; meio = (a0 + a1) / 2; nl = int(math.ceil((a1 - a0) / 2))
        for i in range(nl + 1):
            z = H + i; xa, xb = a0 + i, a1 - i
            for y in range(y0 - 1, y1 + 2):
                if xa < xb: pos(xa, y, z, 'escada', facing='+x'); pos(xb, y, z, 'escada', facing='-x')
                elif xa == xb: pos(xa, y, z, 'laje')
            if xa + 1 <= xb - 1:
                for x in range(xa + 1, xb):
                    if x0 <= x <= x1:
                        for y in (y0, y1):
                            if (x, y, z) not in S: pos(x, y, z, 'tabua' if x not in (x0, x1) else 'tronco')
                        for y in range(y0 + 1, y1): INTERIOR.add((x, y, z))
        if w >= 5: pos(int(meio), y0, H + 1, 'vidraca', eixo='x')
    else:
        a0, a1 = y0 - 1, y1 + 1; nl = int(math.ceil((a1 - a0) / 2))
        for i in range(nl + 1):
            z = H + i; ya, yb = a0 + i, a1 - i
            for x in range(x0 - 1, x1 + 2):
                if ya < yb: pos(x, ya, z, 'escada', facing='+y'); pos(x, yb, z, 'escada', facing='-y')
                elif ya == yb: pos(x, ya, z, 'laje')
            if ya + 1 <= yb - 1:
                for y in range(ya + 1, yb):
                    if y0 <= y <= y1:
                        for x in (x0, x1):
                            if (x, y, z) not in S: pos(x, y, z, 'tabua' if y not in (y0, y1) else 'tronco')
                        for x in range(x0 + 1, x1): INTERIOR.add((x, y, z))

casa(4, 9, 5, 7, 1, 'y', porta=(6, 9))
casa(-15, 14, 7, 9, 2, 'y', porta=(-12, 14), madeira_parede='tabua')
casa(11, 30, 7, 5, 1, 'x', porta=(14, 30))
casa(-6, 38, 5, 5, 1, 'x', porta=(-4, 38))
pos(-3, 24, 0, 'cerca'); pos(-3, 24, 1, 'cerca'); pos(-3, 24, 2, 'lenho_descascado'); pos(-3, 24, 3, 'tocha')

CULTIVOS = set()
def plantacao(x0, y0, w, d):
    for x in range(x0, x0 + w):
        for y in range(y0, y0 + d):
            if x in (x0, x0 + w - 1) or y in (y0, y0 + d - 1): pos(x, y, -1, 'tronco_y' if x in (x0, x0 + w - 1) else 'tronco_x')
            elif x == x0 + w // 2: pos(x, y, -1, 'agua')
            else: pos(x, y, -1, 'cultivo'); CULTIVOS.add((x, y))
plantacao(-13, 1, 9, 9); plantacao(10, 16, 7, 9)
for x in range(14, 21):
    for y in (6, 12): pos(x, y, 0, 'cerca')
for y in range(6, 13): pos(14, y, 0, 'cerca'); pos(20, y, 0, 'cerca')
for (x, y, z) in [(4, 3, 0), (5, 3, 0), (4, 4, 0), (4, 3, 1), (-6, 13, 0), (-6, 12, 0), (17, 9, 0)]: pos(x, y, z, 'feno')

def arvore(x, y, h=None, tipo='carvalho'):
    z0 = ALT[x, y]; h = h or 5 + int(h2(x, y) * 2)
    tr, fo = ('tronco', 'folha') if tipo == 'carvalho' else ('betula', 'folha_betula')
    for z in range(z0, z0 + h): pos(x, y, z, tr)
    topo = z0 + h
    for dz, r in ((-3, 2), (-2, 2), (-1, 1), (0, 1)):
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                if abs(dx) == r and abs(dy) == r and (dz >= -1 or h2(x + dx * 3, y + dy + dz) < .5): continue
                if (x + dx, y + dy, topo + dz) not in S: pos(x + dx, y + dy, topo + dz, fo)
def arvore_grande(x, y, h=9):
    z0 = ALT[x, y]
    for z in range(z0, z0 + h): pos(x, y, z, 'tronco')
    for (dx, dy, dz, r) in ((0, 0, 0, 4), (0, 0, 1, 4), (0, 0, 2, 3), (0, 0, 3, 2), (2, 1, -1, 2), (-2, -1, -1, 2)):
        for ex in range(-r, r + 1):
            for ey in range(-r, r + 1):
                if ex * ex + ey * ey > r * r + .5 or h2(x + ex, y + ey + dz) < .08: continue
                p = (x + dx + ex, y + dy + ey, z0 + h - 2 + dz)
                if p not in S: pos(*p, 'folha')
arvore_grande(-5, 8, 9)
for (x, y, t) in [(-22, 9, 'betula'), (-24, 30, 'carvalho'), (24, 24, 'carvalho'), (27, 40, 'betula'), (-18, 48, 'carvalho'),
                  (34, 58, 'carvalho'), (-34, 62, 'betula'), (18, 70, 'carvalho'), (-8, 78, 'carvalho'), (44, 80, 'betula'),
                  (-46, 34, 'carvalho'), (40, 16, 'betula'), (-30, 90, 'carvalho'), (6, 96, 'betula'), (52, 100, 'carvalho')]:
    if (x, y) in ALT and ALT[x, y] < 18 and (x, y, ALT[x, y]) not in S: arvore(x, y, tipo=t)
# planície do jogo: carvalhos e bétulas soltos, alguns em grupos, e um carvalho grande de vez em quando
for gx in range(-104, 104, 7):
    for gy in range(46, 260, 7):
        x = gx + int((h2(gx, gy) - .5) * 6); y = gy + int((h2(gy, gx) - .5) * 6)
        if (x, y) not in ALT or ALT[x, y] > 16 or TOPO[x, y] != 'grama' or (x, y, ALT[x, y]) in S: continue
        grupo = fbm(x / 26 + 7, y / 26)
        if h2(x * 1.7, y * .9) > .12 + .55 * max(0, grupo - .45): continue
        if abs(x - 5) < 4 and y < 56: continue   # fim da rua livre
        if h2(x, y * 3) < .07: arvore_grande(x, y, 8 + int(h2(y, x) * 3))
        else: arvore(x, y, tipo='betula' if h2(x * 5, y) < .3 else 'carvalho')

if NOITE:   # tocha numa estaca do lado de fora de cada porta e postes de luz na rua
    for (x, y, z), (n, p) in list(S.items()):
        if n != 'porta_baixo': continue
        for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            fx, fy = x + dx, y + dy
            if (fx, fy, z) in S or (fx, fy, z) in INTERIOR: continue
            for s in (1, -1):
                px_, py_ = fx + dy * s, fy + dx * s
                if (px_, py_, z) not in S and (px_, py_, z) not in INTERIOR and (px_, py_, z + 1) not in S:
                    pos(px_, py_, z, 'cerca'); pos(px_, py_, z + 1, 'tocha'); break
            break
    for i_, y in enumerate(range(14, 50, 10)):
        cx = round(math.sin(y / 14) * 1.5 + max(0, y - 20) * .18)
        for x in ((cx - 3,) if i_ % 2 else (cx + 3,)):
            z0 = max(0, ALT.get((x, y), 0))
            if any((x, y, z) in S or (x, y, z) in INTERIOR for z in range(z0, z0 + 4)): continue
            for z in range(z0, z0 + 2): pos(x, y, z, 'cerca')
            pos(x, y, z0 + 2, 'lenho_descascado'); pos(x, y, z0 + 3, 'tocha')

montar_malha()
POLEN = [tex('particle/generic_%d' % k, np.array([1, .96, .8], np.float32)) for k in (6, 7)]
for i in range(0 if NOITE else 80):   # pólen e poeira de luz no ar da vila, mais denso perto
    d = 2.5 + (h2(i, 1.3) ** 1.6) * 45; a = math.radians(-45 + h2(i, 2.2) * 90)
    x = math.sin(a) * d; y = math.cos(a) * d
    particula(x, y, ALT.get((math.floor(x), math.floor(y)), 0) + .3 + h2(i, 3.3) * 4, POLEN[i % 2], .045, esp=.045, brilho=.6)
if not NOITE: M.VOLUMES += [dict(tipo='polen', min=[-18, 2, 0], max=[18, 40, 6], n=40)]
for (x, y) in CULTIVOS: cerquilha(x, y, -1 + 15 / 16, CRUZ['wheat_stage7'])
FLORES = ['poppy', 'dandelion', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'allium']
for (x, y), h in ALT.items():
    if TOPO[x, y] != 'grama' or h > 18 or (x, y, h - 1) in S or (x, y, h) in S: continue
    if abs(x) < 3 and y < 46: continue
    q = h2(x * 3.1, y * 1.7); perto = max(0, 1 - math.hypot(x, y) / 30)
    dens = .16 + .25 * min(1, abs(x) / 12) * perto
    if q < dens * .55: cruz(x, y, h, CRUZ['short_grass'])
    elif q < dens * .75: cruz(x, y, h, CRUZ['tall_grass_bottom']); cruz(x, y, h + 1, CRUZ['tall_grass_top'])
    elif q < dens: cruz(x, y, h, CRUZ[FLORES[int(h2(x, y * 2) * len(FLORES))]])
for (x, y, t, e) in [(-2.6, .6, 'tall_grass_bottom', 1.2), (-3.4, 1.4, 'poppy', 1.0), (2.3, .8, 'short_grass', 1.1), (3.0, 1.7, 'dandelion', .9),
                     (-1.8, 1.9, 'oxeye_daisy', .9), (1.6, 2.4, 'short_grass', .9), (-4.2, .4, 'short_grass', 1.3), (4.4, .2, 'tall_grass_bottom', 1.3)]:
    cruz(x, y, 0, CRUZ[t], e)

if NOITE:
    gerar((.4, -1.2, 1.25), (100, -2.5, -6), lente=18, foco=18, fstop=.15, sol_az=30, sol_el=26, astro='moon/full_moon', nome='vila_noite',
          pos=dict(ceu='noite', estrelas=True, astro_tam=.22, sombra=.75, sol_cor=[.5, .6, .9], nuvem_baixo=[.02, .03, .06], nuvem_topo=[.10, .12, .20],
                   exposicao=1.4, bloom=.9, brilho_fonte=1.5))
else:
    gerar((.4, -1.2, 1.25), (100, -2.5, -6), lente=18, foco=18, fstop=.15, sol_az=38, sol_el=31, nome='dia', pos=dict(ceu='dia', exposicao=1.35, saturacao=1.5))
