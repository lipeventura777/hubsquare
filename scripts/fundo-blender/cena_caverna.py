# Caverna rasa (y ~40 a 60): a câmera está na boca de um túnel (caverna espaguete) e dá para um salão de caverna queijo
# com pilares. Uma ravina (carver canyon) corta o teto e o sol desce em feixes pela fenda. Uma mina abandonada cruza o salão:
# corredor 3x3, suporte a cada 5 blocos (duas cercas e viga de tábua em 3 de cada 4), piso de tábua sobre o vazio, pilares
# de cerca até o chão, trilho, teia e uma tocha (MineshaftPieces$MineShaftCorridor do jogo 26.3).
# Minérios pelas faixas de altura dos arquivos do jogo nessa profundidade: cobre (ore_copper), ferro (ore_iron_middle e small),
# carvão enterrado (ore_coal_lower, metade some quando encosta no ar). Granito, diorito, andesito, terra e cascalho em bolsões.
# Luz: céu que entra pela ravina e se espalha pelo ar (como o skylight do jogo), lava no fundo, líquen brilhante, tocha da mina.
# Uso: blender -b --factory-startup -P cena_caverna.py -- <texturas> <saida> <largura> <amostras>
import sys, os, random
from collections import deque
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .8   # blocos de cor lisa
from motor import *

blocos_da_planicie()
for n in ('granite', 'diorite', 'andesite'): cubo(n, n)
# Minérios com desenho próprio (nada de textura da Mojang): pedra do Pixel Perfection alisada + pintas
# em grupos de 2 a 4 pixels com 3 tons (claro em cima à esquerda, escuro embaixo à direita), no espírito do jogo.
def reg_tex(chave, t):
    i = len(M.IDX); M.IDX[chave] = i; r_, c_ = divmod(i, M.N_ATL)
    M.ATL[r_ * 16:(r_ + 1) * 16, c_ * 16:(c_ + 1) * 16] = t
    return i
def hexc(h): return np.array([int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)], np.float32)
CORES_MIN = dict(diamond_ore=('0e6f73', '3fd6cf', 'b8fff4'), copper_ore=('6e3a22', 'd2703f', 'f4b083'),
                 iron_ore=('7d5f4a', 'd3a789', 'f2dcc6'), coal_ore=('141414', '2e2e2e', '4c4c4c'),
                 lapis_ore=('12307a', '2c5ccc', '7398f2'), verde_cobre=('2f6e55', '4fa883', '8fd8b4'))
MASCARA = {}
def minerio_tex(nome, n_grupos, semente):
    base = M.ler_png(os.path.join(M.BLK, 'stone.png'))[:16].copy()
    base = M.alisar(base, .8); msk = np.zeros((16, 16), np.float32); Rg = random.Random(semente)
    ocup = set()
    for g in range(n_grupos):
        for _ in range(50):
            cx, cy = Rg.randint(1, 13), Rg.randint(1, 13)
            if all(abs(cx - a) > 2 or abs(cy - b) > 2 for a, b in ocup): break
        ocup.add((cx, cy))
        cores = CORES_MIN['verde_cobre' if nome == 'copper_ore' and g % 3 == 2 else nome]
        forma = Rg.choice((((0, 0), (1, 0), (0, 1), (1, 1)), ((0, 0), (1, 0), (1, 1)), ((0, 0), (0, 1), (1, 1), (1, 2)), ((0, 0), (1, 0), (2, 1), (1, 1))))
        for (dx, dy) in forma:
            x, y = cx + dx, cy + dy
            tom = 2 if dx + dy == 0 else 0 if dx + dy >= 2 else 1
            base[y, x, :3] = hexc(cores[tom]); msk[y, x] = 1
        x, y = cx + max(d[0] for d in forma) + 1, cy + max(d[1] for d in forma)   # sombra de 1 pixel embaixo à direita
        if x < 16 and y < 16 and not msk[y, x]: base[y, x, :3] *= .7
    MASCARA[nome] = msk
    return base
for k_, (n, g) in enumerate((('coal_ore', 5), ('iron_ore', 5), ('copper_ore', 6), ('lapis_ore', 5), ('diamond_ore', 5))):
    t = minerio_tex(n, g, 77 + k_); def_bloco(n, [reg_tex('#min' + n, t)] * 6)
cubo('lava', 'lava_still', np.array([.95, .40, .12], np.float32), luz=15, fonte=.5)   # laranja fundo, sem estourar no amarelo
def_bloco('trilho', faces6(tex('rail'), tex('rail')), forma='caixa', caixa=(0, 0, 0, 1, 1, 1 / 16), recorte=True)
def_bloco('teia', [tex('cobweb')] * 6, forma='cruz', recorte=True)
def_bloco('corrente', [tex('iron_chain')] * 6, forma='corrente', recorte=True)
def_bloco('liquen', [tex('glow_lichen')] * 6, forma='nada', luz=7)   # só a luz: o desenho vai colado na parede
R = random.Random(40)

# ---- ruído 3D em numpy (valor, trilinear) ----
def vruido(X, Y, Z, sem=0):
    xi, yi, zi = np.floor(X).astype(np.int64), np.floor(Y).astype(np.int64), np.floor(Z).astype(np.int64)
    fx, fy, fz = X - xi, Y - yi, Z - zi
    fx, fy, fz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
    def h(a, b, c):
        v = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ (sem * 2654435761)
        v = (v ^ (v >> 13)) * 1274126177
        return ((v ^ (v >> 16)) & 0xffff) / 65535.0
    s = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (fx if dx else 1 - fx) * (fy if dy else 1 - fy) * (fz if dz else 1 - fz)
                s = s + w * h(xi + dx, yi + dy, zi + dz)
    return s
def fbm3(X, Y, Z, esc, sem=0): return vruido(X / esc, Y / esc, Z / esc, sem) * .6 + vruido(X / esc * 2.1, Y / esc * 2.1, Z / esc * 2.1, sem + 1) * .3 + vruido(X / esc * 4.3, Y / esc * 4.3, Z / esc * 4.3, sem + 2) * .1

# ---- volume: x -40..43, y -14..89, z -44..13 (z 0 = y 70 do jogo) ----
X0, Y0, Z0 = -40, -14, -44; NX, NY, NZ = 84, 104, 58
X, Y, Z = np.meshgrid(np.arange(NX) + X0, np.arange(NY) + Y0, np.arange(NZ) + Z0, indexing='ij')
X, Y, Z = X.astype(np.float64), Y.astype(np.float64), Z.astype(np.float64)
SUP = 3 + (fbm3(X[..., :1], Y[..., :1], 0 * Z[..., :1], 30, 3) - .5) * 8          # superfície (topo da grama)
SOL = Z < SUP
n3 = fbm3(X, Y, Z, 9, 7)
# salão de caverna queijo: chão mais plano, teto em abóbada, borda irregular
cz = -23; rz = np.where(Z < cz, 8.5, 11.0)
q = ((X - 2) / 30) ** 2 + ((Y - 44) / 30) ** 2 + ((Z - cz) / rz) ** 2 + (n3 - .5) * 1.3
SALAO = q < 1
pil = fbm3(X, Y, 0 * Z, 7, 11)   # pilares do queijo: colunas que ficam de pé do chão ao teto
SALAO &= ~((pil > .70) & (np.abs(X - 1 - (Y - 12) * .05) > 9 + (Y - 12) * .45))   # pilares só fora do cone da câmera
# túnel espaguete da câmera até o salão
def segmento(ax, ay, az, bx, by, bz):
    vx, vy, vz = bx - ax, by - ay, bz - az; L2 = vx * vx + vy * vy + vz * vz
    t = np.clip(((X - ax) * vx + (Y - ay) * vy + (Z - az) * vz) / L2, 0, 1)
    return np.sqrt((X - ax - t * vx) ** 2 + (Y - ay - t * vy) ** 2 + (Z - az - t * vz) ** 2)
TUNEL = segmento(0, -12, -25.5, 2, 18, -24.5) < 3.4 + (n3 - .5) * 2.2
# ravina (sobe inclinada, na direção do sol): fenda funda e estreita que corta o teto do salão e chega à superfície
ry = 44 + np.sin(X / 9) * 3 + np.clip(Z + 14, 0, None) * .62; larg = 2.8 +  (fbm3(X, 0 * Y, Z, 6, 21) - .5) * 2.5 + np.clip((Z + 20) / 25, 0, 1) * .8
RAVINA = (np.abs(Y - ry) < larg) & (Z > -26) & (np.abs(X - 1) < 13 - np.abs(Z + 8) * .2)
RAVINA &= ~((Z > -9) & (Z < -2) & (vruido(X / 2.6, 0 * Y + 3, 0 * Z, 31) > .5))   # pontes de rocha cortam o feixe em vários
SOL &= ~(SALAO | TUNEL | RAVINA)
# mina: corredor 3x3 ao longo de x, chão em z -21 (y 49), cortado na rocha de ponta a ponta
MY = (30, 31, 32); MZ = -21
for y in MY:
    for z in range(MZ, MZ + 3): SOL[:, y - Y0, z - Z0] = False

# ---- blocos da rocha ----
TIPO = np.full((NX, NY, NZ), 'pedra', dtype=object)
prof = SUP - Z
TIPO[prof <= 4] = 'terra'; TIPO[(prof <= 1) & (prof > 0)] = 'grama'
def bolsao(nome, n, raio, zmin, zmax):
    for _ in range(n):
        cx, cy, cz = R.uniform(X0, X0 + NX), R.uniform(Y0, Y0 + NY), R.uniform(zmin, zmax); r = R.uniform(*raio)
        i0, i1 = int(max(0, cx - r - X0)), int(min(NX, cx + r - X0 + 1)); j0, j1 = int(max(0, cy - r - Y0)), int(min(NY, cy + r - Y0 + 1))
        k0, k1 = int(max(0, cz - r - Z0)), int(min(NZ, cz + r - Z0 + 1))
        sub = TIPO[i0:i1, j0:j1, k0:k1]; xs, ys, zs = X[i0:i1, j0:j1, k0:k1], Y[i0:i1, j0:j1, k0:k1], Z[i0:i1, j0:j1, k0:k1]
        m = ((xs - cx) ** 2 + (ys - cy) ** 2 + ((zs - cz) * 1.3) ** 2 < r * r) & (sub == 'pedra')
        sub[m] = nome
bolsao('granite', 10, (4, 7), -44, -4); bolsao('diorite', 10, (4, 7), -44, -4); bolsao('andesite', 10, (4, 7), -44, -4)
bolsao('cascalho', 14, (2, 4), -44, -4); bolsao('terra', 10, (2, 4), -44, -4)
def minerio(nome, n, tam, zmin, zmax, some_no_ar=0.0):   # OreFeature: veio de "tam" blocos em volta de uma linha curta
    for _ in range(n):
        x, y, z = R.randrange(NX), R.randrange(NY), R.randint(zmin - Z0, zmax - Z0)
        for _ in range(R.randint(tam // 2, tam)):
            if 0 <= x < NX and 0 <= y < NY and 0 <= z < NZ and TIPO[x, y, z] in ('pedra', 'granite', 'diorite', 'andesite'):
                if some_no_ar and R.random() < some_no_ar and not all(SOL[x + a, y + b, z + c] for a, b, c in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)) if 0 <= x + a < NX and 0 <= y + b < NY and 0 <= z + c < NZ): pass
                else: TIPO[x, y, z] = nome
            x += R.randint(-1, 1); y += R.randint(-1, 1); z += R.randint(-1, 1)
minerio('copper_ore', 260, 10, -44, -6); minerio('iron_ore', 180, 6, -44, -6); minerio('coal_ore', 220, 17, -44, -6, some_no_ar=.5)   # o dobro: o recorte da cena tem 2 chunks de altura
minerio('lapis_ore', 6, 7, -44, -30, some_no_ar=.5)
# veios perto da lente, na parede do túnel (dentro das mesmas regras: cobre e carvão nessa altura)
for (x, y, z, nome) in ((-3, 13, -26, 'copper_ore'), (-3, 14, -25, 'copper_ore'), (-3, 14, -26, 'copper_ore'), (-2, 15, -23, 'coal_ore'), (5, 14, -24, 'iron_ore'), (5, 15, -24, 'iron_ore')):
    TIPO[x - X0, y - Y0, z - Z0] = nome

# ---- casca: só a rocha que encosta no ar vai para o motor; o resto conta como sólido ----
P = np.pad(SOL, 1, constant_values=False)
viz = ~P[2:, 1:-1, 1:-1] | ~P[:-2, 1:-1, 1:-1] | ~P[1:-1, 2:, 1:-1] | ~P[1:-1, :-2, 1:-1] | ~P[1:-1, 1:-1, 2:] | ~P[1:-1, 1:-1, :-2]
CASCA = SOL & viz
# veios nas paredes que a câmera vê (mesmos tamanhos de veio do jogo; só o lugar foi escolhido)
cand = [(i, j, k) for i, j, k in zip(*np.nonzero(CASCA)) if 12 < j + Y0 < 40 and 4 < math.hypot(i + X0 - 1, j + Y0 - 12) < 24 and abs(i + X0 - 1) < (j + Y0 - 10) * .9 and -33 < k + Z0 < -14]
R.shuffle(cand)
for (i, j, k), (nome, tam) in zip(cand[:16], [('copper_ore', 10), ('coal_ore', 12), ('iron_ore', 6)] * 6):
    for _ in range(tam):
        if 0 <= i < NX and 0 <= j < NY and 0 <= k < NZ and SOL[i, j, k]: TIPO[i, j, k] = nome
        i += R.randint(-1, 1); j += R.randint(-1, 1); k += R.randint(-1, 1)
# diamante (ore_diamond_small, veio de 4) nas duas paredes logo à frente da lente
for lado in (-1, 1):
    perto = [(i, j, k) for i, j, k in zip(*np.nonzero(CASCA)) if (i + X0 - 1) * lado > 1 and 14 <= j + Y0 <= 18 and (lado > 0 or not SOL[i + 1, j, k]) and -27 <= k + Z0 <= -23]
    perto.sort(key=lambda c: math.dist((c[0] + X0, c[1] + Y0, c[2] + Z0), (1, 14, -25)))
    if perto:
        i, j, k = perto[0]
        for (a, b, c) in ((0, 0, 0), (0, 1, 0), (0, 0, 1), (0, 1, 1), (0, 0, -1)):
            if SOL[i + a, j + b, k + c]: TIPO[i + a, j + b, k + c] = 'diamond_ore'
        if lado < 0: DIAM_E = (i + X0, j + Y0, k + Z0)
# diamante no quadro da câmera nova (4 blocos acima do chão do túnel): bloco à mostra mais perto de um ponto à direita e abaixo da lente
alvo = (4.5, 18.5, -25.5)
vis = [(i, j, k) for i, j, k in zip(*np.nonzero(CASCA)) if not SOL[i, j - 1, k] or not SOL[i, j, k + 1] or not SOL[i - 1, j, k]]
vis.sort(key=lambda c: math.dist((c[0] + X0 + .5, c[1] + Y0 + .5, c[2] + Z0 + .5), alvo))
i, j, k = vis[0]; print('DIAMANTE', i + X0, j + Y0, k + Z0)
for (a, b, c) in ((0, 0, 0), (0, 1, 0), (1, 0, 0), (0, 0, -1), (1, 1, 0)):
    if SOL[i + a, j + b, k + c]: TIPO[i + a, j + b, k + c] = 'diamond_ore'
for i, j, k in zip(*np.nonzero(CASCA)): S[i + X0, j + Y0, k + Z0] = (TIPO[i, j, k], {})
print('casca', int(CASCA.sum()), 'ar', int((~SOL).sum()), 'minerio', {n: sum(1 for v in S.values() if v[0] == n) for n in ('coal_ore', 'copper_ore', 'iron_ore', 'lapis_ore')}, 'tipo', {n: int((TIPO == n).sum()) for n in ('coal_ore', 'copper_ore', 'iron_ore')})
def opaco_cav(x, y, z):
    b = S.get((x, y, z))
    if b: return BLOCOS[b[0]]['forma'] == 'cubo' and not BLOCOS[b[0]].get('folha_vaza')
    i, j, k = x - X0, y - Y0, z - Z0
    return 0 <= i < NX and 0 <= j < NY and 0 <= k < NZ and bool(SOL[i, j, k])
def bloco_cav(x, y, z):
    b = S.get((x, y, z))
    if b: return b[0]
    i, j, k = x - X0, y - Y0, z - Z0
    return TIPO[i, j, k] if 0 <= i < NX and 0 <= j < NY and 0 <= k < NZ and SOL[i, j, k] else None
M.opaco = opaco_cav; M.bloco = bloco_cav

# ---- lago de lava no fundo do salão, à direita (lake_lava: bacia rasa cheia até a borda) ----
def chao(x, y):
    for z in range(-12, -40, -1):
        if opaco_cav(x, y, z - 1) and not opaco_cav(x, y, z): return z
    return None
LAGO = [(x, y) for x in range(-6, 24) for y in range(26, 48) if (x - 9) ** 2 / 169 + (y - 37) ** 2 / 81 + (h2(x, y) - .5) * .6 < 1]
fundos = [chao(x, y) for (x, y) in LAGO]
NIVEL = sorted(z for z in fundos if z is not None)[len(LAGO) * 3 // 4]   # enche a bacia até a borda mais baixa, como o lake_lava
print('lago', len(LAGO), 'nivel', NIVEL, 'celulas', sum(1 for z in fundos if z is not None and z < NIVEL))
for (x, y), z in zip(LAGO, fundos):
    if z is None or z > NIVEL: continue
    for k in range(z, NIVEL): S[x, y, k] = ('lava', {})
# cascatas de lava (spring_lava: fonte na parede ou no teto que escorre até o chão)
QUEDAS = []
for (x, y) in ((-2, 43), (17, 41), (12, 30)):
    z = NIVEL + 1
    while z < 0 and not opaco_cav(x, y, z): z += 1
    if z < 0:
        for k in range(NIVEL, z): S.setdefault((x, y, k), ('lava', {}))
        QUEDAS.append((x, y, NIVEL, z))
print('quedas', QUEDAS)

# poça de lava no chão do túnel, à frente da lente: acende o diamante e o minério de perto
for (x, y) in ():   # tirada: o primeiro plano fica no escuro, como nas referências
    pass

# ---- mina abandonada (MineShaftCorridor) ----
MX0_, MX1_ = -38, 41
def pos_mina(x, y, z, n, **p): S[x, y, z] = (n, p); SOL[x - X0, y - Y0, z - Z0] = n in ('tabua',)
for x in range(MX0_, MX1_):
    for y in MY:   # piso de tábua onde o corredor passa sobre o vazio (setPlanksBlock)
        if not opaco_cav(x, y, MZ - 1): pos_mina(x, y, MZ - 1, 'tabua')
    if R.random() < (.9 if not opaco_cav(x, 31, MZ - 1) else .7): S[x, 31, MZ] = ('trilho', {})
for x in range(MX0_ + 2, MX1_, 5):   # suporte: cerca dos dois lados, viga de tábua em 3 de cada 4
    for y in (MY[0], MY[2]):
        for z in (MZ, MZ + 1): pos_mina(x, y, z, 'cerca')
    if R.randrange(4):
        for y in MY: pos_mina(x, y, MZ + 2, 'tabua')
        if x in (-3, 12): S[x - 1, 31, MZ + 2] = ('tocha', {})   # a tocha de 5% do suporte (wall_torch na viga)
    else:
        pos_mina(x, MY[0], MZ + 2, 'tabua'); pos_mina(x, MY[2], MZ + 2, 'tabua')
    for y in (MY[0], MY[2]):   # pilar: cerca até o chão, ou corrente até o teto se o chão estiver longe
        z = MZ - 2
        if not opaco_cav(x, y, MZ - 1) or S.get((x, y, MZ - 1), ('',))[0] != 'tabua': continue
        fundo = next((k for k in range(z, z - 20, -1) if opaco_cav(x, y, k)), None)
        if fundo is not None and z - fundo < 12:
            for k in range(fundo + 1, z + 1): pos_mina(x, y, k, 'cerca')
        else:
            topo = next((k for k in range(MZ + 3, MZ + 20) if opaco_cav(x, y, k)), None)
            if topo:
                for k in range(MZ + 3, topo): S[x, y, k] = ('corrente', {})
    for (dy, dz) in ((0, 2), (2, 2)):   # teias nos cantos de cima (10%)
        if R.random() < .10: S[x + R.choice((-1, 1)), MY[0] + dy, MZ + dz] = ('teia', {})

# ---- líquen brilhante: nas paredes e no teto, longe da superfície (glow_lichen) ----
LIQ = []
for (x, y, z), (n, p) in list(S.items()):
    if abs(x - 1) + abs(y - 12) < 10: continue   # nada de líquen colado na lente
    if n not in ('pedra', 'granite', 'diorite', 'andesite', 'coal_ore', 'copper_ore', 'iron_ore') or z > -14: continue
    for (dx, dy, dz) in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, -1)):
        a = (x + dx, y + dy, z + dz)
        if a in S or opaco_cav(*a): continue
        if fbm(x / 6 + dz, y / 6 + z / 5) > .78 and h3(x * 3 + dx, y * 2 + dy, z) < .5:
            S[a] = ('liquen', {}); LIQ.append((x, y, z, dx, dy, dz))

# (o diamante agora brilha sozinho: ver minério brilhante)
''': luz fria e fraca (7), o bastante para as pintas aparecerem
pos_l = [(x, y, z) for (x, y, z), (n, p) in S.items() if n == 'diamond_ore' and x < 1]
print('DIAM_E', pos_l)
for (x, y, z) in pos_l:
    for (vy, vz) in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1)):
        c = (x, y + vy, z + vz); a = (x + 1, y + vy, z + vz)
        if S.get(c, ('',))[0] != 'diamond_ore' and opaco_cav(*c) and a not in S and not opaco_cav(*a):
            S[a] = ('liquen', {}); LIQ.append((*c, 1, 0, 0))
'''

# ---- luz do céu: 15 a céu aberto, cai 1 por bloco pelo ar (como o skylight do jogo) ----
CEU = np.zeros((NX, NY, NZ), np.int8); fila = deque()
for i in range(NX):
    for j in range(NY):
        for k in range(NZ - 1, -1, -1):
            if SOL[i, j, k] or opaco_cav(i + X0, j + Y0, k + Z0): break
            CEU[i, j, k] = 15; fila.append((i, j, k))
while fila:
    i, j, k = fila.popleft(); l = CEU[i, j, k] - 1
    if l <= 0: continue
    for (a, b, c) in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
        u, v, w = i + a, j + b, k + c
        if 0 <= u < NX and 0 <= v < NY and 0 <= w < NZ and CEU[u, v, w] < l and not opaco_cav(u + X0, v + Y0, w + Z0):
            CEU[u, v, w] = l; fila.append((u, v, w))
def luz_ceu_cav(x, y, z):
    i, j, k = x - X0, y - Y0, z - Z0
    if 0 <= i < NX and 0 <= j < NY and 0 <= k < NZ: return curva(int(CEU[i, j, k]))
    return 1.0
M.luz_ceu = luz_ceu_cav
M.LUZ.update(ceu=(.70, .80, .98), tocha=(.80, .40, .15), ambiente=(.016, .019, .028), dia=.6)

CX, CY = 1, 12
zc = chao(CX, CY) + 4.2   # de cima da borda, para ver o lago lá embaixo
M.montar_malha()
# líquen colado na face da rocha: lâmina fina que brilha
LT = tex('glow_lichen')
for (x, y, z, dx, dy, dz) in LIQ:
    c = (x + .5 + dx * .53, y + .5 + dy * .53, z + .5 + dz * .53)
    e = (.02 if dx else 1, .02 if dy else 1, .02 if dz else 1)
    particula(*c, LT, 0, e3=e, brilho=.1, recorte=True)
# minério brilhante (como o "glowing ores" dos shaders): só as pintas do minério emitem, a pedra em volta não
def tex_pintas(nome):   # a mesma textura do minério, só com as pintas opacas
    r_, c_ = divmod(M.IDX['#min' + nome], M.N_ATL)
    t = M.ATL[r_ * 16:(r_ + 1) * 16, c_ * 16:(c_ + 1) * 16].copy(); t[..., 3] = MASCARA[nome]
    return reg_tex('#pintas' + nome, t)
BRILHO_MIN = dict(diamond_ore=1.4, copper_ore=1.0, iron_ore=.9, lapis_ore=1.1)
PINTAS = {n: tex_pintas(n) for n in BRILHO_MIN}
nb = 0
for (x, y, z), (n, p) in list(S.items()):
    if n not in PINTAS: continue
    for (dx, dy, dz) in NORM:
        if opaco_cav(x + dx, y + dy, z + dz): continue
        c = (x + .5 + dx * .505, y + .5 + dy * .505, z + .5 + dz * .505)
        e = (.004 if dx else 1, .004 if dy else 1, .004 if dz else 1)
        perto = max(.45 if n == 'diamond_ore' else 0, min(1, math.dist(c, (CX + .5, CY + .5, zc)) / 12) ** 2)   # de perto brilha menos, senão vira borrão no desfoque
        particula(*c, PINTAS[n], 0, e3=e, brilho=BRILHO_MIN[n] * perto, recorte=True); nb += 1
print('pintas', nb)
# poeira nos feixes de sol (longe da lente) e pingos de lava
PO = [tex('particle/generic_%d' % k, np.array([1, .95, .85], np.float32)) for k in (6, 7)]
for i in range(90):
    x = R.uniform(-22, 26); y = R.uniform(36, 58); z = R.uniform(-28, -10)
    if opaco_cav(math.floor(x), math.floor(y), math.floor(z)): continue
    particula(x, y, z, PO[i % 2], .05, esp=.05, brilho=.55)
M.VOLUMES += [dict(tipo='poeira', min=[-20, 34, -28], max=[24, 60, -10], n=60)]
M.EMISSORES += [(9, 37, NIVEL, 'brasa'), (5, 33, NIVEL, 'brasa')] + [(x, y, (a + b) / 2, 'brasa') for (x, y, a, b) in QUEDAS]

CX, CY = 1, 12
zc = chao(CX, CY) + 4.2   # de cima da borda, para ver o lago lá embaixo
gerar((CX + .5, CY + .5, zc), (86, 3, -3), lente=15, foco=34, fstop=.3, sol_az=12, sol_el=58, nome='caverna', astro=None,
      pos=dict(ceu='dia', nuvens=False, astro=False, sombra=.0, volume=.09, volume_caixa=[[-30, 20, -34], [34, 70, 6]],
               volume_cor=[.82, .90, 1.0], volume_forca=800, bloom=1.0, saturacao=1.15, exposicao=3.8, final='dia',
               ganhos=[.98, 1.0, 1.06], nevoa=dict(cor=[.015, .02, .03], ini=10, fim=90, forca=.55)))
