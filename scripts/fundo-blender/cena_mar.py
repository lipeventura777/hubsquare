# Mar: a câmera sai de um recife de coral (warm_ocean) na beira do oceano morno profundo (deep_lukewarm_ocean)
# e dá de cara com o monumento. Tudo pelas regras do jogo 26.3:
#  - monumento: o casco é o que o código do jogo monta (MonumentBuilding.postProcess, rodado por executar.js -> monumento.json),
#    com os pilares de 4x4 a cada 9 blocos na borda; guardiões em volta (o monumento faz nascer 2 a 4).
#  - recife: corais em árvore, garra e cogumelo (CoralTree/Claw/Mushroom), uma cor por coral, 25% de coral em cima de cada bloco;
#    capim curto denso (seagrass_warm, 80 por chunk), discos de argila/cascalho, pepino-do-mar raro.
#  - fundo profundo: capim alto (seagrass_deep_warm), manchas de alga (kelp_warm), magma com coluna de bolhas (underwater_magma).
#  - água turquesa do oceano quente (#43d5ee); peixes tropicais em cardume.
# Uso: blender -b --factory-startup -P cena_mar.py -- <texturas> <saida> <largura> <amostras>
import sys, os, json, random
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .8   # blocos de cor lisa
from motor import *

cubo('prisma', 'prismarine'); cubo('prisma_tij', 'prismarine_bricks'); cubo('prisma_esc', 'dark_prismarine')
cubo('lanterna', 'sea_lantern', luz=15, fonte=.9)
cubo('areia', 'sand'); cubo('argila', 'clay'); cubo('cascalho', 'gravel'); cubo('pedra', 'stone'); cubo('arenito', ('sandstone_top', 'sandstone'))
cubo('magma', 'magma', luz=3, brilha=False)
CORAIS = ['tube', 'brain', 'bubble', 'fire', 'horn']
for c in CORAIS: cubo('coral_' + c, c + '_coral_block'); planta(c + '_coral'); planta(c + '_coral_fan')
VERDE_AGUA = np.array([.70, .86, .74], np.float32)
for n in ('seagrass', 'tall_seagrass_bottom', 'tall_seagrass_top', 'kelp', 'kelp_plant'): planta(n, VERDE_AGUA)
planta('sea_pickle')
def subsolo_mar(topo, prof): return ('arenito' if topo == 'areia' else 'pedra') if prof > 2 else topo
M.subsolo = subsolo_mar
M.LUZ.update(ceu=(.42, .80, .88), tocha=(.70, .95, 1.0), ambiente=(.02, .08, .10), dia=1.0, quente=0)
M.VENTO[:] = [.2, .05, .35]
R = random.Random(26)

# ---- terreno: recife raso (topo em y 49) e oceano profundo (topo em y ~35) ----
RECIFE, FUNDO = -13, -27   # ALT; o bloco de cima fica em ALT-1 (z 0 = y 63, o nível do mar)
def borda(x): return 12 + (fbm(x / 24, 5) - .5) * 10
for x in range(-110, 110):
    for y in range(-24, 190):
        b = borda(x)
        if y < b:   # recife: degraus de um bloco, como as dunas de areia do oceano quente
            h = RECIFE + math.floor((fbm(x / 16, y / 16) - .5) * 4 + .5); topo = 'areia'
        else:
            f = FUNDO + round((fbm(x / 28, y / 28) - .5) * 5)
            t = min(1, (y - b) / 9); h = round(RECIFE + (f - RECIFE) * (t * t * (3 - 2 * t)) + (fbm(x / 7, y / 7) - .5) * 1.5)
            topo = 'cascalho' if fbm(x / 18 + 9, y / 18) < .42 else 'areia'
        ALT[x, y] = h; TOPO[x, y] = topo
for _ in range(14):   # discos de argila e cascalho (disk_clay, disk_gravel)
    cx, cy, r = R.uniform(-60, 60), R.uniform(-10, 120), R.randint(2, 5); n = R.choice(['argila', 'cascalho'])
    for x in range(int(cx - r), int(cx + r) + 1):
        for y in range(int(cy - r), int(cy + r) + 1):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r and (x, y) in TOPO: TOPO[x, y] = n
CX, CY = 0, 5
for x in range(CX - 3, CX + 4):
    for y in range(CY - 3, CY + 4): ALT[x, y] = RECIFE; TOPO[x, y] = 'areia'

# ---- monumento: casco tirado do código do jogo ----
MX0, MY0, Z0 = -27, 27, -24   # base (laje) em z -24 = y 39, como no jogo
MON = json.load(open(os.path.join(os.environ['HUBSQUARE_ESTRUTURAS'], 'monumento.json')))
NOMES = {'BASE_GRAY': 'prisma', 'BASE_LIGHT': 'prisma_tij', 'BASE_BLACK': 'prisma_esc', 'DOT_DECO_DATA': 'prisma_tij', 'LAMP_BLOCK': 'lanterna'}
def mpos(lx, ly, lz): return MX0 + lx, MY0 + lz, Z0 + ly   # x local -> x; z local (frente = 0) -> y; y local -> z
for x in range(MX0 - 2, MX0 + 60):
    for y in range(MY0 - 2, MY0 + 60): ALT[x, y] = min(ALT[x, y], Z0 - 2); TOPO[x, y] = 'cascalho' if h2(x, y) < .6 else 'areia'
TOPO_M = {}
for lx, ly, lz, n in MON['blocos']:
    p = mpos(lx, ly, lz); S[p] = (NOMES[n], {}); TOPO_M[p[:2]] = max(TOPO_M.get(p[:2], -99), p[2])
for lx, ly, lz, n in MON['colunas']:   # fillColumnDown: pilar até o fundo
    x, y, z = mpos(lx, ly, lz)
    while z >= ALT[x, y]: S[x, y, z] = (NOMES[n], {}); z -= 1

# ---- corais: as três formas do jogo, um tipo de coral por formação ----
PLANTAS = []   # (x, y, z, textura, escala)
def por_coral(x, y, z, c):
    if (x, y, z) in S and not S[x, y, z][0].startswith('coral') or (x, y, z + 1) in S and not S[x, y, z + 1][0].startswith('coral'): return False
    if z < ALT.get((x, y), -99) - 1: return False
    S[x, y, z] = ('coral_' + c, {})
    r = R.random()
    if r < .25: PLANTAS.append((x, y, z + 1, CRUZ[R.choice(CORAIS) + R.choice(['_coral', '_coral_fan'])], 1))
    elif r < .30: PLANTAS.append((x, y, z + 1, CRUZ['sea_pickle'], .7))
    return True
DIRS = [(1, 0), (-1, 0), (0, 1), (0, -1)]
def coral_arvore(x, y, z, c):
    for _ in range(R.randint(1, 3)):
        if not por_coral(x, y, z, c): return
        z += 1
    d = DIRS[:]; R.shuffle(d)
    for (dx, dy) in d[:R.randint(2, 4)]:
        px, py, pz = x + dx, y + dy, z; m = 0
        for k in range(R.randint(2, 6)):
            if not por_coral(px, py, pz, c): break
            m += 1; pz += 1
            if k == 0 or m >= 2 and R.random() < .25: px += dx; py += dy; m = 0
def coral_garra(x, y, z, c):
    if not por_coral(x, y, z, c): return
    dx, dy = R.choice(DIRS); lados = [(dx, dy), (-dy, dx), (dy, -dx)]; R.shuffle(lados)
    for (ex, ey) in lados[:R.randint(2, 3)]:
        px, py, pz = x + ex, y + ey, z
        if (ex, ey) == (dx, dy): mx, my, mz, k = ex, ey, 0, R.randint(2, 4)
        else:
            pz += 1; (mx, my, mz) = R.choice([(ex, ey, 0), (0, 0, 1)]); k = R.randint(3, 5)
        for _ in range(R.randint(1, 2)):
            if not por_coral(px, py, pz, c): break
            px += mx; py += my; pz += mz
        px -= mx; py -= my; pz -= mz; pz += 1
        for _ in range(k):
            px += dx; py += dy
            if not por_coral(px, py, pz, c): break
            if R.random() < .25: pz += 1
def coral_cogumelo(x, y, z, c):
    i, j, k, l = R.randint(3, 5), R.randint(3, 5), R.randint(3, 5), R.randint(1, 3)
    for a in range(j + 1):
        for b in range(i + 1):
            for e in range(k + 1):
                ba, bb, be = a in (0, j), b in (0, i), e in (0, k)
                if (ba and bb) or (be and bb) or (ba and be): continue   # sem as arestas
                if not (ba or bb or be) or R.random() < .1: continue    # oco, com falhas
                por_coral(x + a, y + e, z + b - l, c)
FORMAS = [coral_arvore, coral_garra, coral_cogumelo]
def janela(x, y): return abs(x - CX - (y - CY) * .06) < 2.5 + (y - CY) * .40 and y > CY + 2   # vista livre até o monumento
for cx in range(-64, 64, 16):   # warm_ocean_vegetation: várias formações por chunk no recife
    for cy in range(-16, 32, 16):
        for _ in range(9):
            x, y = cx + R.randrange(16), cy + R.randrange(16)
            if (x, y) not in ALT or y >= borda(x) - 1 or janela(x, y) or abs(x - CX) < 3 and abs(y - CY) < 3: continue
            R.choice(FORMAS)(x, y, ALT[x, y], R.choice(CORAIS))
# a câmera sai do meio dos corais: uma árvore alta à direita e garra/cogumelo à esquerda, perto da lente
R2 = R.getstate(); R.seed(7); coral_arvore(CX + 7, CY + 4, ALT[CX + 7, CY + 4], 'horn')
R.seed(11); coral_cogumelo(CX - 9, CY + 1, ALT[CX - 9, CY + 1], 'tube'); R.seed(3); coral_garra(CX - 4, CY + 4, ALT[CX - 4, CY + 4], 'fire')
R.seed(5); coral_arvore(CX + 8, CY + 7, ALT[CX + 8, CY + 7], 'bubble'); R.setstate(R2)
# magma no fundo com coluna de bolhas (underwater_magma + bubble_column)
MAGMA = [(-13, 24), (17, 27)]
for (x, y) in MAGMA: S[x, y, ALT[x, y] - 1] = ('magma', {})

M.montar_malha()
for (x, y, z, t, e) in PLANTAS: cruz(x, y, z, t, e)
for (x, y), h in ALT.items():
    if (x, y, h) in S or (x, y, h - 1) in S and S[x, y, h - 1][0] != TOPO.get((x, y)): continue
    if MX0 <= x < MX0 + 58 and MY0 <= y < MY0 + 58: continue
    d = math.hypot(x - CX, y - CY)
    if d < 2 or d > 100: continue
    q = h2(x * 1.9, y * 2.3); rec = y < borda(x)
    if rec:   # seagrass_warm: capim curto denso
        if q < .32: cruz(x, y, h, CRUZ['seagrass'])
        elif q < .33: cruz(x, y, h, CRUZ['sea_pickle'], .7)
    else:     # seagrass_deep_warm (capim alto) e kelp_warm (alga em manchas)
        mancha = fbm(x / 9 + 40, y / 9) > .58 and not janela(x, y)
        if mancha and q < .30:
            n = R.randint(4, 10) + (R.randint(0, 10) if R.random() < .5 else 0)   # 1 a 10 na geração; a mais velha cresce
            for k in range(min(n, -h - 2)): cruz(x, y, h + k, CRUZ['kelp_plant' if k < n - 1 else 'kelp'])
        elif q < .22:
            cruz(x, y, h, CRUZ['tall_seagrass_bottom']); cruz(x, y, h + 1, CRUZ['tall_seagrass_top'])
for (x, y), z in TOPO_M.items():   # capim em cima do monumento (as plantas nascem depois da estrutura)
    if h2(x * 3.1, y * 1.7) < .06: cruz(x, y, z + 1, CRUZ['seagrass'])
for (x, y, n) in ((-9, 15, 13), (-11, 17, 18), (-7, 19, 15), (11, 16, 16), (13, 18, 19), (9, 21, 12)):   # algas que emolduram a vista
    h = ALT[x, y]
    for k in range(n): cruz(x, y, h + k, CRUZ['kelp_plant' if k < n - 1 else 'kelp'])

# ---- bichos: caixas com as medidas dos modelos do jogo (1 px = 1/16) ----
PX = 1 / 16
def parte(x, y, z, yaw, off, tam, t):
    ox, oy, oz = off; c, s = math.cos(yaw), math.sin(yaw)
    particula(x + ox * c - oy * s, y + ox * s + oy * c, z + oz, t, 0, giro=(0, 0, yaw), e3=tam)
def peixe_tropical(x, y, z, yaw, base, padrao):   # modelo A: corpo 2x6x3, cauda de 4, barbatana de cima
    b, p = cor_tex(base), cor_tex(padrao)
    parte(x, y, z, yaw, (0, 0, 0), (2 * PX, 2 * PX, 3 * PX), b)
    parte(x, y, z, yaw, (0, -2 * PX, 0), (2.05 * PX, 1 * PX, 3.05 * PX), p)   # faixa
    parte(x, y, z, yaw, (0, 1.5 * PX, 0), (2 * PX, 1 * PX, 3 * PX), b)
    parte(x, y, z, yaw, (0, 2.5 * PX, 0), (2.05 * PX, 1 * PX, 3.05 * PX), p)
    parte(x, y, z, yaw, (0, -4.5 * PX, 0), (.3 * PX, 3 * PX, 3 * PX), p)      # cauda
    parte(x, y, z, yaw, (0, 0, 2.5 * PX), (.3 * PX, 4 * PX, 2 * PX), p)       # barbatana de cima
TROPICAIS = [((.95, .45, .08), (.97, .95, .90)),   # peixe-palhaço
             ((.97, .85, .15), (.97, .85, .15)),   # tangue amarelo
             ((.55, .85, .25), (.35, .65, .95)),   # anjo-rainha
             ((.95, .55, .75), (.45, .75, .95)),   # betta algodão-doce
             ((.85, .15, .12), (.97, .95, .90))]   # palhaço-tomate
def guardiao(x, y, z, yaw):   # cabeça 12x16x12, olho, espinhos e cauda em três partes
    corpo, esp, olho, pup = cor_tex((.36, .62, .56)), cor_tex((.85, .62, .38)), cor_tex((.92, .92, .86)), cor_tex((.25, .12, .10))
    parte(x, y, z, yaw, (0, 0, 0), (12 * PX, 16 * PX, 12 * PX), corpo)
    parte(x, y, z, yaw, (0, 8.2 * PX, 0), (4 * PX, .5 * PX, 4 * PX), olho); parte(x, y, z, yaw, (0, 8.5 * PX, 0), (2 * PX, .5 * PX, 2 * PX), pup)
    for (ex, ey, ez) in ((7, 0, 7), (-7, 0, 7), (7, 0, -7), (-7, 0, -7), (7, 6, 0), (-7, 6, 0), (0, 6, 7), (0, 6, -7), (7, -6, 0), (-7, -6, 0), (0, -6, 7), (0, -6, -7)):
        parte(x, y, z, yaw, (ex * PX, ey * PX, ez * PX), (2 * PX, 2 * PX, 2 * PX), esp)
    for k, (tam, dy) in enumerate(((4, -12), (3, -19), (2, -25))):
        parte(x, y, z, yaw, (0, dy * PX, 0), (tam * PX, (8 - k) * PX, tam * PX), corpo)
    parte(x, y, z, yaw, (0, -29 * PX, 1 * PX), (.4 * PX, 6 * PX, 6 * PX), esp)
# cardume cruzando a vista entre a câmera e o monumento, nadando para a esquerda
for i in range(34):
    a = R.random(); x = -14 + a * 26 + R.gauss(0, 1.5); y = 14 + R.random() * 10; z = -11 + math.sin(a * 5) * 1.2 + R.gauss(0, .9)
    base, pad = TROPICAIS[int(h2(i, 3) * len(TROPICAIS))]
    peixe_tropical(x, y, z, math.radians(90 + R.gauss(0, 12)), base, pad)
for (x, y, z, yaw, k) in ((2.2, 11.5, -10.4, 100, 0), (-2.6, 12.5, -9.8, 75, 4), (3.4, 13, -11.0, 95, 0)):   # peixes perto da lente
    peixe_tropical(x, y, z, math.radians(yaw), *TROPICAIS[k])
for (x, y, z, yaw) in ((5, 23, -17.5, 200), (-12, 35, -12, 140), (15, 42, -6, 250)):   # guardiões rondando o monumento
    guardiao(x, y, z, math.radians(yaw))
BOLHA = tex('particle/bubble', np.array([.85, .97, 1.0], np.float32))
for (x, y) in MAGMA:   # coluna de bolhas subindo do magma até a superfície
    for k in range(60):
        particula(x + .5 + R.gauss(0, .18), y + .5 + R.gauss(0, .18), ALT[x, y] + k * (-ALT[x, y] / 60), BOLHA, .1, esp=.1, brilho=.7)
    M.EMISSORES.append((x + .5, y + .5, ALT[x, y], 'bolha'))
for i in range(80):   # bolhas soltas na água, longe da lente
    d = 13 + (h2(i, 1.3) ** 1.3) * 40; a = math.radians(-55 + h2(i, 2.2) * 110)
    x = CX + math.sin(a) * d; y = CY + math.cos(a) * d
    particula(x, y, ALT.get((math.floor(x), math.floor(y)), FUNDO) + 1 + h2(i, 3.3) * 16, BOLHA, .07, esp=.07, brilho=.6)
M.VOLUMES += [dict(tipo='bolha', min=[CX - 25, CY + 13, FUNDO], max=[CX + 30, CY + 70, -2], n=70)]

zc = ALT[CX, CY] + 2.4   # nadando logo acima do recife
gerar((CX + .5, CY + .5, zc), (93, 4, -2), lente=14, foco=26, fstop=.3, sol_az=8, sol_el=64, nome='mar', astro=None,
      pos=dict(ceu='agua', nuvens=False, astro=False, raios_agua=1.4, raios_cor=[.55, .95, 1.0], causticas=2.6, sombra=.55,
               sombra_cor=[.45, .75, 1.0], sol_cor=[.92, 1.05, 1.06], bloom=.8, saturacao=1.4, exposicao=.8, final='dia',
               ganhos=[1.0, 1.12, 1.15], semente=7, nevoa=dict(cor=[.02, .17, .25], ini=4, fim=115, forca=.78)))
