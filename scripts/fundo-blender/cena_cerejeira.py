# Bosque de cerejeiras ao entardecer, visto pelo jogador: de pé na margem de um rio que some na névoa rosa,
# encostas em degraus dos dois lados, ponte de tábuas cruzando o rio, uma copa por cima da câmera e um
# acampamento do jogo (barraca de lã e fogueira acesa) na outra margem.
# Geração do jogo (worldgen 26.3, feature cherry): tronco de 7 a 8, 1 a 3 galhos de 2 a 4 na horizontal que
# começam 3 a 4 abaixo do topo; copa de raio 4 e altura 5, cantos vazados (25%), camada de baixo larga com
# buracos (25%), folhas penduradas (1 em 6, e 1 em 3 de descer mais um). Céu do bioma #7ba4ff, água #5db7ef.
# Acampamento (structure abandoned_camp/cherry_grove): barraca 8 x 8 de escadas de lã branca em "A",
# estacas de cerca de cerejeira, fogueira, baú e pétalas no chão.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])))
import motor as M
from motor import *

M.GRAMA_T = np.array([0xb6, 0xdb, 0x61], np.float32) / 255 * np.array([.82, 1, .95], np.float32)   # tom calibrado para a curva quente
blocos_da_planicie()
agua((0x3a, 0x6c, 0xb0))   # tom calibrado: o #5db7ef do bioma estourava em ciano depois da curva
cubo('cerejeira', ('cherry_log_top', 'cherry_log'), eixo='z')
cubo('cerejeira_x', ('cherry_log_top', 'cherry_log'), eixo='x'); cubo('cerejeira_y', ('cherry_log_top', 'cherry_log'), eixo='y')
cubo('folha_c', 'cherry_leaves', folha=True)
def_bloco('laje_c', todos('cherry_planks'), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
def_bloco('cerca_c', todos('cherry_planks'), forma='cerca')
def_bloco('escada_la', todos('white_wool'), forma='escada')
cubo('bau', ('crafting_table_top', 'crafting_table_side'))
def_bloco('fogueira', faces6(tex('campfire_log_lit'), tex('campfire_log')), forma='caixa', caixa=(0, 0, 0, 1, 1, 7 / 16), luz=15, fonte=.7)
def_bloco('petalas', faces6(tex('pink_petals'), tex('pink_petals')), forma='caixa', caixa=(0, 0, 0, 1, 1, 1 / 16), recorte=True)
for n in ('short_grass', 'tall_grass_bottom', 'tall_grass_top'): planta(n, M.GRAMA_T)
for n in ('pink_tulip', 'allium', 'oxeye_daisy', 'campfire_fire'): planta(n)
M.VENTO[:] = [1.1, .35, 0]
M.AGUA_TRANSP = .55   # água clara: dá para ver o fundo perto da margem
cubo('areia', 'sand'); cubo('argila', 'clay'); cubo('pedra_lisa', 'smooth_stone'); cubo('musgo', 'moss_block')
cubo('tijolo', 'stone_bricks'); cubo('tijolo_musgo', 'mossy_stone_bricks'); cubo('tijolo_rachado', 'cracked_stone_bricks')
def_bloco('escada_tijolo', todos('stone_bricks'), forma='escada')
def_bloco('laje_tijolo', todos('stone_bricks'), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
def_bloco('lanterna', todos('lantern'), forma='caixa', caixa=(5 / 16, 5 / 16, 0, 11 / 16, 11 / 16, 9 / 16), luz=15, fonte=.8)
def_bloco('vitoria', faces6(tex('lily_pad', np.array([.22, .62, .26], np.float32)), tex('lily_pad', np.array([.22, .62, .26], np.float32))), forma='caixa', caixa=(0, 0, 0, 1, 1, 1 / 16), recorte=True)
planta('sugar_cane', M.GRAMA_T)
for n in ('seagrass', 'tall_seagrass_bottom', 'tall_seagrass_top', 'kelp_plant', 'fern'): planta(n, M.GRAMA_T if n == 'fern' else None)

X0, X1, Y0, Y1 = -110, 110, -20, 320
RIO = lambda y: 7 * math.sin(y / 38) + .04 * y   # serpenteia e some na névoa
LARG = lambda y: 8 + 2.5 * math.sin(y / 23 + 1)   # meia largura: o rio abre e fecha
BEIRA = []   # colunas de terra no nível da água, encostadas nela
for x in range(X0, X1):
    for y in range(Y0, Y1):
        dr = abs(x - RIO(y)) - LARG(y)
        if dr < 0:   # água no nível do bloco (como no jogo): rasa na beira, funda no meio, fundo de areia, cascalho e argila
            fundo = min(4, 1 + int(-dr / 2.2) + (1 if fbm(x / 6, y / 6) > .62 else 0))
            ALT[x, y] = -fundo
            for z in range(-fundo, 0): S[x, y, z] = ('agua', {})
            q = fbm(x / 5 + 11, y / 5)
            TOPO[x, y] = 'areia' if q < .45 else 'cascalho' if q < .6 else 'argila'
            continue
        praia = 1.2 + 2.4 * fbm(x / 14 + 5, y / 14)
        if dr < praia: h = 0
        else:
            d2 = dr - praia
            degrau = 2.6 + 1.4 * fbm(x / 30, y / 30)          # terraços como os da encosta do bioma
            h = 1 + math.floor((d2 ** 1.15) / degrau) + round(fbm(x / 9, y / 9) * 1.4)
            h = min(h, 4 + round(d2 * .22) + round(10 * fbm(x / 40 + 3, y / 40)))
        h += max(0, y - 200) * .12 * fbm(x / 30, y / 30)
        ALT[x, y] = max(0, round(h)); TOPO[x, y] = 'grama'
# perto da câmera a faixa alta cai 2 blocos direto na praia: um degrau de 1 no meio mostra grama, não parede de terra
_cx = round(RIO(0) - LARG(0)) - 3
for y in range(-2, 18):   # faixa de 1 contínua: nada sobe de frente para a lente
    for dx in (1, 2):
        if ALT.get((_cx + dx, y), -1) >= 0 and (dx == 1 or ALT[_cx + dx, y] > 1): ALT[_cx + dx, y] = 1 if dx == 1 or ALT.get((_cx + dx + 1, y), -1) < 2 else ALT[_cx + dx, y]
# beira enfeitada como nas pontes e rios montados: pedra lisa, pedregulho e musgo encostados na água, alguns degraus
for (x, y), h in list(ALT.items()):
    if h != 0: continue
    if not any(ALT.get((x + a, y + b), 0) < 0 for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): continue
    BEIRA.append((x, y))
    q = h2(x * 1.9, y * 2.3)
    if q < .22: TOPO[x, y] = ('pedra_lisa', 'pedregulho', 'pedregulho_musgo', 'musgo')[int(h2(y, x) * 4)]
    elif q < .27 and y > 20: pos(x, y, 0, 'pedregulho_musgo' if h2(x, y * 5) < .5 else 'pedra_lisa')

def cerejeira(x, y, i):
    """Cerejeira pelas regras do jogo. Devolve os pontos onde as pétalas nascem."""
    z0 = ALT[x, y]; H = 7 + int(h2(i, 1) * 2)
    for z in range(z0, z0 + H): pos(x, y, z, 'cerejeira')
    pontas = [(x, y, z0 + H)]
    nb = 1 + int(h2(i, 2) * 3)
    dirs = [(1, 0), (-1, 0), (0, 1), (0, -1)]
    for b in range(nb):
        dx, dy = dirs[int(h2(i, 3 + b) * 4)]
        L = 2 + int(h2(i, 7 + b) * 3); zb = z0 + H - 3 - int(h2(i, 11 + b) * 2)
        px, py = x, y
        for k in range(L):
            px += dx; py += dy
            pos(px, py, zb, 'cerejeira_x' if dx else 'cerejeira_y')
        zt = z0 + H - int(h2(i, 13 + b) * 2)
        for z in range(zb + 1, zt): pos(px, py, z, 'cerejeira')
        pontas.append((px, py, zt))
    emis = []
    for (cx, cy, cz) in pontas:
        for (dz, r) in ((-2, 4), (-1, 4), (0, 3.6), (1, 3), (2, 2)):   # 5 camadas, raio 4
            ri = math.ceil(r)
            for ax in range(-ri, ri + 1):
                for ay in range(-ri, ri + 1):
                    canto = abs(ax) == ri and abs(ay) == ri
                    if ax * ax + ay * ay > r * r + 1.5: continue
                    if canto and h2(cx + ax, cy + ay + dz) < .25: continue                 # canto vazado
                    if dz == -2 and h2(cx * 3 + ax, cy + ay) < .25 and abs(ax) + abs(ay) > 3: continue   # camada de baixo com buracos
                    p = (cx + ax, cy + ay, cz + dz)
                    if p not in S: pos(*p, 'folha_c')
                    if dz == -2 and abs(ax) + abs(ay) >= 4 and h2(cx + ax * 7, cy + ay * 5) < 1 / 6:   # folha pendurada
                        for k in range(1, 3 if h2(ax, ay + cx) < 1 / 3 else 2):
                            q = (p[0], p[1], p[2] - k)
                            if q not in S: pos(*q, 'folha_c')
        for k in range(8): emis.append((cx + (h2(k, cx) - .5) * 7, cy + (h2(cy, k) - .5) * 7, cz - 2.6))
    return emis

CAM = (round(RIO(0) - LARG(0)) - 3, 0)
# acampamento na outra margem: barraca em "A" de escadas de lã, estacas de cerejeira, fogueira acesa na frente
TX, TY = round(RIO(18) + LARG(18)) + 5, 14
zt = sorted(ALT[x, y] for x in range(TX - 1, TX + 9) for y in range(TY - 3, TY + 9))[40]   # assenta a barraca no degrau
for x in range(TX - 1, TX + 9):
    for y in range(TY - 3, TY + 9):
        ALT[x, y] = zt; TOPO[x, y] = 'caminho' if abs(x - TX - 3.5) + abs(y - TY + 1.5) < 5 else 'grama'
for k in range(4):   # duas águas: linhas de escadas subindo até a cumeeira
    for x in range(TX, TX + 8):
        if not (k == 3 and x in (TX + 2, TX + 3)): pos(x, TY + k, zt + k, 'escada_la', facing='+y')
        if not (k == 3 and x == TX + 4): pos(x, TY + 7 - k, zt + k, 'escada_la', facing='-y')
for (x, y) in ((TX, TY + 2), (TX + 7, TY + 2), (TX, TY + 5), (TX + 7, TY + 5)):
    for z in (zt, zt + 1): pos(x, y, z, 'cerca_c')
pos(TX + 1, TY + 3, zt, 'bau')
FX, FY = TX + 3, TY - 2
pos(FX, FY, zt, 'fogueira')
INTERIOR.update((x, y, z) for x in range(TX + 1, TX + 7) for y in range(TY + 1, TY + 7) for z in range(zt, zt + 3))

# ponte de pedra em arco: rampa de escadas, deck de tijolo de pedra com musgo e
# rachaduras, mureta de laje, dois pilares na água e lanternas no alto e nas pontas
PY = 27
XA, XB = round(RIO(PY) - LARG(PY + 1)) - 5, round(RIO(PY) + LARG(PY + 1)) + 5
Lp = XB - XA + 1
def tijolo(x, y, z): return 'tijolo_musgo' if h2(x * 3 + z, y) < .22 else 'tijolo_rachado' if h2(y + z, x * 2) < .12 else 'tijolo'
for i in range(Lp):
    x = XA + i; s = min(i + 1, Lp - i, 4)   # altura do topo: sobe 1 por bloco até 4
    sobe = '+x' if i + 1 < Lp - i else '-x'
    for y in range(PY - 1, PY + 4):
        borda = y in (PY - 1, PY + 3)
        chao = ALT.get((x, y), 0)
        if s < 4 and not borda: pos(x, y, s - 1, 'escada_tijolo', facing=sobe)
        else: pos(x, y, s - 1, tijolo(x, y, s - 1))
        if chao >= 0:
            for z in range(chao, s - 1): pos(x, y, z, tijolo(x, y, z))
        if borda and s == 4: pos(x, y, s, 'laje_tijolo')
pilares = [XA + Lp // 3, XA + 2 * Lp // 3]
for px in pilares:
    for y in range(PY - 1, PY + 4):
        for z in range(ALT.get((px, y), 0), 3): pos(px, y, z, tijolo(px, y, z))
        for (dx, f) in ((-1, '+x'), (1, '-x')):   # arco: escada de cabeça para baixo encostada no pilar
            if (px + dx, y, 2) not in S: pos(px + dx, y, 2, 'escada_tijolo', facing=f, half='t')
topo = [XA + 3, XB - 3]
for x in topo:
    for y in (PY - 1, PY + 3):
        pos(x, y, 4, tijolo(x, y, 4)); pos(x, y, 5, 'lanterna')
for (x, y) in ((XA - 1, PY - 1), (XB + 1, PY + 3)):
    pos(x, y, ALT[x, y], 'lanterna')

# cerejeiras: a da moldura (copa por cima da câmera) e as das encostas
EMP = []
ARV = [(CAM[0] - 6, CAM[1] + 7)]
for gx in range(X0 + 4, X1 - 4, 9):
    for gy in range(-6, 260, 9):
        x = gx + int((h2(gx, gy) - .5) * 6); y = gy + int((h2(gy, gx) - .5) * 6)
        if (x, y) not in ALT or abs(x - RIO(y)) < LARG(y) + 4: continue
        if abs(y - PY - 1) < 6 and XA - 3 < x < XB + 3: continue
        if abs(x - TX - 4) < 9 and abs(y - TY - 3) < 10: continue
        if math.hypot(x - CAM[0], y - CAM[1]) < 10: continue
        if h2(x * .7, y * 1.3) < .2: continue
        ARV.append((x, y))
for i, (x, y) in enumerate(ARV):
    if (x, y) in ALT and (x, y, ALT[x, y]) not in S: EMP += cerejeira(x, y, i * 17 + 3)
# pétalas no chão, mais densas perto das árvores
for (x, y), h in ALT.items():
    if TOPO[x, y] != 'grama' or (x, y, h) in S or (x, y, h - 1) in S or y > 140 or h < 0: continue
    perto = min(math.hypot(x - ax, y - ay) for (ax, ay) in ARV[:60])
    if h2(x * 1.3, y * 2.9) < .45 * max(0, 1 - perto / 7) + .06: pos(x, y, h, 'petalas')

BS = set(BEIRA)
# na água: vitórias-régias perto da margem e pétalas boiando
for (x, y), h in list(ALT.items()):
    if h >= 0 or y > 160 or (x, y, 0) in S: continue
    q = h2(x * 2.3, y * 1.1)
    if h >= -2 and q < .09 and fbm(x / 7 + 2, y / 7) > .48: pos(x, y, 0, 'vitoria')
    elif q > .97: pos(x, y, 0, 'petalas')

montar_malha()
# pétala no ar: quadradinho rosa (o pacote não tem a partícula de pétala)
PET = [tex('white_wool', np.array(c, np.float32)) for c in ([.98, .72, .82], [.92, .55, .70], [1, .84, .89], [.95, .64, .77])]
FUMACA = [tex('particle/big_smoke_%d' % k, np.array([.55, .52, .55], np.float32)) for k in (2, 5, 8)]
for i in range(140):   # pétalas no ar perto da câmera, vindas da copa de cima: a lente desfoca as mais próximas
    d = 2.5 + h2(i, 2.1) * 22; a = math.radians(-40 + h2(i, 3.3) * 80)
    x = CAM[0] + math.sin(a - .2) * d; y = CAM[1] + math.cos(a - .2) * d
    z = max(0, ALT.get((math.floor(x), math.floor(y)), 0)) + .4 + h2(i, 5.5) * 6
    particula(x, y, z, PET[i % 4], .14 + h2(i, 9) * .05, esp=.01, giro=(h2(i, 5) * 6, h2(i, 6) * 6, h2(i, 7) * 6), brilho=.6)   # pétala fina: a luz atravessa
for i in range(1400):   # pétalas caindo das copas, levadas pelo vento
    (ex, ey, ez) = EMP[int(h2(i, 1.7) * len(EMP))]
    cai = h2(i, 3.1) * (ez - 1)
    x = ex + M.VENTO[0] * cai * .9 + (h2(i, 4) - .5); y = ey + M.VENTO[1] * cai * .9 + (h2(4, i) - .5)
    z = ez - cai
    if z <= max(0, ALT.get((math.floor(x), math.floor(y)), 0)) + .1 or math.hypot(x - CAM[0], y - CAM[1]) > 120: continue
    particula(x, y, z, PET[i % 4], .16 + h2(i, 9) * .06, esp=.01, giro=(h2(i, 5) * 6, h2(i, 6) * 6, h2(i, 7) * 6), brilho=.6)   # pétala fina: a luz atravessa
for k in range(26):   # coluna de fumaça da fogueira, abrindo e indo com o vento
    t = k / 25
    particula(FX + .5 + M.VENTO[0] * t * 5 + (h2(k, 1) - .5) * .5, FY + .5 + M.VENTO[1] * t * 5, zt + .6 + t * 9,
              FUMACA[k % 3], .35 + t * 1.1, esp=.01, giro=(math.pi / 2, 0, -.2 + h2(k, 2) * .4))
M.TAXA = 22
M.VOLUMES += [dict(tipo='petala', min=[CAM[0] - 20, CAM[1] + 3, 2], max=[CAM[0] + 30, CAM[1] + 60, 14], n=120)]
EMISSORES.extend([(x, y, z, 'petala') for (x, y, z) in EMP[::3]])
EMISSORES.append((FX + .5, FY + .5, zt + .6, 'fumaca'))

for (x, y), h in ALT.items():
    if TOPO[x, y] != 'grama' or (x, y, h) in S or (x, y, h - 1) in S or y > 120 or h < 0 or (x, y) in BS: continue
    if math.hypot(x - CAM[0], y - CAM[1]) < 6: continue   # perto da câmera só as plantas escolhidas
    q = h2(x * 3.1, y * 1.7)
    if q < .16: cruz(x, y, h, CRUZ['short_grass'])
    elif q < .22: cruz(x, y, h, CRUZ['tall_grass_bottom']); cruz(x, y, h + 1, CRUZ['tall_grass_top'])
    elif q < .24: cruz(x, y, h, CRUZ[('pink_tulip', 'allium', 'oxeye_daisy')[int(h2(x, y * 2) * 3)]])
# fundo do rio com capim-marinho e alga, cana e samambaia na beira
BS = set(BEIRA)
for (x, y), h in ALT.items():
    if h >= 0 or y > 140: continue
    q = h2(x * 1.7, y * 3.1)
    if q < .28: cruz(x, y, h, CRUZ['seagrass'])
    elif q < .36 and h <= -2: cruz(x, y, h, CRUZ['tall_seagrass_bottom']); cruz(x, y, h + 1, CRUZ['tall_seagrass_top'])
    elif q < .39 and h <= -3:
        for z in range(h, -1): cruz(x, y, z, CRUZ['kelp_plant'])
for (x, y) in BEIRA:
    if y > 140 or (x, y, 0) in S or TOPO[x, y] != 'grama': continue
    q = h2(x * 4.1, y * .7)
    if q < .2:
        for k in range(2 + int(h2(y, x) * 2)): cruz(x, y, k, CRUZ['sugar_cane'])
    elif q < .3: cruz(x, y, 0, CRUZ['fern'])
cruz(FX, FY, zt + 7 / 16, CRUZ['campfire_fire'], luz=None)
# perto da câmera, grandes e desfocados
for (dx, dy, t, e) in ((-1.8, 2.2, 'tall_grass_bottom', 1.3), (2.0, 1.8, 'short_grass', 1.1), (-3.2, 3.6, 'pink_tulip', 1.0), (1.2, 3.4, 'short_grass', 1.0)):
    x, y = CAM[0] + dx, CAM[1] + dy
    cruz(x, y, ALT[math.floor(x), math.floor(y)], CRUZ[t], e)

zc = max(0, ALT[CAM]) + 1.62
gerar((CAM[0] + .5, CAM[1] + .5, zc), (91, -1.5, -18), lente=15, foco=22, fstop=.15, sol_az=22, sol_el=13, nome='cerejeira',
      pos=dict(ceu='rosa', nuvens=True, nuvem_baixo=[.55, .32, .42], nuvem_topo=[.98, .70, .62], semente=13,
               astro=True, sombra=.6, sombra_cor=[1, .95, .9], sol_cor=[1.06, 1.0, .9],
               exposicao=1.35, saturacao=1.27, bloom=.5, reflexo_forca=.5, rastro_sol=1.6, astro_tam=.55, raios=.45, raios_cor=[1.0, .78, .62],
               nevoa=dict(cor='ceu', ini=40, fim=330, forca=.6)))
