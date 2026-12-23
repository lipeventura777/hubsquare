# Aurora v2: taiga nevada (snowy_taiga, um dos 3 biomas da tag has_structure/igloo) com o iglu do jogo (NBT igloo/top),
# abetos e pinheiros como as features spruce/pine do jar 26.3, samambaias, grama e arbustos de bagas, e ao fundo
# encostas nevadas e picos congelados. De noite, com lua, nevando de leve. A aurora e a Via Láctea são efeito de shader
# (pos.py): o jogo não tem nenhuma das duas.
# Do jar: snowy_taiga features = patch_large_fern, trees_taiga (pine 1/3, spruce o resto), patch_grass_taiga_2, patch_berry_rare,
#   depois freeze_top_layer: camada de neve no bloco mais alto de cada coluna (folhas inclusive). Onde há planta a camada não
#   entra (a posição não está vazia), por isso cada planta fica num buraquinho da neve, como no jogo.
# Picos e encostas com as regras de material_rule/overworld (íngreme como o SurfaceRules.Steep). Nenhum desses dois tem árvore.
# Mapa: a câmera olha para o oeste do jogo. Motor +y = oeste (-x do jogo), motor +x = norte (-z do jogo).
# Uso: blender -b --factory-startup -P cena_aurora.py -- <texturas> <saida> <largura> <amostras>
import sys, os, random
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .8
from motor import *
import estruturas as E

GRAMA_N = tom('grass', 255, 255)          # cor da grama na taiga nevada (temperatura -0,5 vira 0 no mapa de cores)
ABETO = np.array([0x61, 0x99, 0x61], np.float32) / 255   # folha de abeto: cor fixa do jogo
cubo('bneve', 'snow'); cubo('po', 'powder_snow'); cubo('gelo_c', 'packed_ice'); cubo('gelo', 'ice'); cubo('pedra', 'stone'); cubo('terra', 'dirt')
def_bloco('grama_n', faces6(tex('grass_block_top', GRAMA_N), tex('grass_block_snow'), tex('dirt')))
cubo('tronco_ab', ('spruce_log_top', 'spruce_log'))
M.LISO = .4
cubo('f_abeto', 'spruce_leaves', ABETO, folha=True)
M.LISO = .8
def_bloco('camada', todos('snow'), forma='caixa', caixa=(0, 0, 0, 1, 1, 2 / 16))
def_bloco('redstone_torch', [tex('redstone_torch')] * 6, forma='tocha', luz=7, recorte=True)
for c in ('white', 'light_gray', 'red'): def_bloco(c + '_carpet', todos(c + '_wool'), forma='caixa', caixa=(0, 0, 0, 1, 1, 1 / 16))
M.LISO = .3
for n in ('short_grass', 'fern', 'large_fern_bottom', 'large_fern_top'): planta(n, GRAMA_N)
planta('sweet_berry_bush_stage3')
M.LISO = .8
_trad = E.traduzir
def traduzir(nome, p, rot):
    if nome in ('redstone_torch', 'white_carpet', 'light_gray_carpet', 'red_carpet'): return nome, {}
    if nome == 'ice': return 'gelo', {}
    return _trad(nome, p, rot)
E.traduzir = traduzir
R = random.Random(26)

# ---- relevo ----
X0, X1, Y0, Y1 = -200, 200, -12, 420
def fb(x, y, e, s): return fbm(x / e + s * 7.3, y / e - s * 3.1)
ALTF, CRISTA = {}, {}
for x in range(X0, X1):
    for y in range(Y0, Y1):
        base = 3 + (fb(x, y, 24, 1) - .5) * 10 + (fb(x, y, 8, 8) - .5) * 2.5 + max(0, y - 90) * .09
        r = 1 - abs(2 * fb(x, y, 55, 2) - 1)
        m = min(1, max(0, (y - 170) / 110)) ** 1.3
        ALTF[x, y] = base + m * (15 + 125 * r ** 3 + 22 * fb(x, y, 20, 3)) + (fb(x, y, 6, 4) - .5) * 5 * m
        CRISTA[x, y] = r
IX, IY = 11, 19   # iglu
for x in range(IX - 4, IX + 5):
    for y in range(IY - 2, IY + 9): ALTF[x, y] = ALTF[IX, IY + 3]
for (x, y), h in ALTF.items(): ALT[x, y] = int(math.floor(h))
BIOMA = {}
def ruido(x, y, e, s): return 2 * fb(x, y, e, s) - 1
for (x, y), h in ALT.items():
    b = 'tai'
    if h > 62: b = 'irr' if CRISTA[x, y] > .82 and h > 95 else 'cong'
    elif y > 130 or h > 26: b = 'enc'
    BIOMA[x, y] = b
    g = lambda a, c: ALT.get((a, c), h)
    ingreme = g(x, y + 1) >= g(x, y - 1) + 4 or g(x - 1, y) >= g(x + 1, y) + 4
    if b == 'cong': t = 'gelo_c' if ingreme or 0 <= ruido(x, y, 9, 5) <= .2 else 'gelo' if 0 <= ruido(x, y, 6, 6) <= .025 else 'bneve'
    elif b == 'irr': t = 'pedra' if ingreme else 'bneve'
    elif b == 'enc': t = 'pedra' if ingreme else 'po' if .35 <= ruido(x, y, 8, 7) <= .6 else 'bneve'
    else: t = 'grama_n'
    TOPO[x, y] = t
def bloco_neve(x, y, z):
    b = S.get((x, y, z))
    if b: return b[0]
    h = ALT.get((x, y))
    if h is not None and z < h:
        if z == h - 1: return TOPO[x, y]
        prof = h - 1 - z; bi = BIOMA[x, y]
        if bi == 'cong' and prof <= 5: return 'gelo_c' if ruido(x, y + z, 9, 5) <= .2 else 'bneve'
        if bi == 'enc' and prof <= 3: return 'pedra' if TOPO[x, y] == 'pedra' else 'bneve'
        if bi == 'tai' and prof <= 3: return 'terra'
        return 'pedra'
    return None
M.bloco = bloco_neve

J = E.ler(os.path.join(os.environ['HUBSQUARE_ESTRUTURAS'], 'iglu.json'))
E.colocar(J['structure__igloo__top'], IX - 3, IY - 1, ALT[IX, IY] - 1, 180)
for x in range(IX - 4, IX + 5):
    for y in range(IY - 1, IY + 9): TOPO[x, y] = 'grama_n'
CX, CY = 0, 0

# ---- árvores: trees_taiga (pine 1/3, spruce 2/3), ~10 por chunk; clareira em volta da câmera e do iglu ----
def folha(x, y, z):
    if (x, y, z) not in S: S[x, y, z] = ('f_abeto', {})
def linha(x, y, z, r):
    for dx in range(-r, r + 1):
        for dy in range(-r, r + 1):
            if r > 0 and abs(dx) == r and abs(dy) == r: continue   # shouldSkipLocation: sem os cantos
            folha(x + dx, y + dy, z)
def abeto(x, y):   # spruce: straight_trunk 5+0..2+0..1; spruce_foliage_placer radius 2..3, offset 0..2, trunk_height 1..2
    z0 = ALT[x, y]; h = 5 + R.randint(0, 2) + R.randint(0, 1)
    for z in range(z0, z0 + h): S[x, y, z] = ('tronco_ab', {})
    alt_f = max(4, h - R.randint(1, 2)); raio = R.randint(2, 3); off = R.randint(0, 2); topo = z0 + h
    i = R.randint(0, 1); j, k = 1, 0
    for l in range(off, -alt_f - 1, -1):
        linha(x, y, topo + l, i)
        if i >= j: i = k; k = 1; j = min(j + 1, raio)
        else: i += 1
def pinheiro(x, y):   # pine: straight_trunk 6+0..4; pine_foliage_placer height 3..4, offset 1, radius 1 (+ sorteio)
    z0 = ALT[x, y]; h = 6 + R.randint(0, 4)
    for z in range(z0, z0 + h): S[x, y, z] = ('tronco_ab', {})
    alt_f = R.randint(3, 4); raio = min(3, 1 + R.randint(0, max(h - alt_f, 0))); topo = z0 + h; i = 0
    for l in range(1, 1 - alt_f - 1, -1):
        linha(x, y, topo + l, i)
        if i >= 1 and l == 1 - alt_f + 1: i -= 1
        elif i < raio: i += 1
def livre(x, y):
    if BIOMA.get((x, y)) != 'tai': return False
    if math.hypot(x - CX, y - CY) < 15 or (IX - 7 <= x <= IX + 7 and IY - 5 <= y <= IY + 12): return False
    if abs(ALT[x + 1, y] - ALT[x - 1, y]) > 2 or abs(ALT[x, y + 1] - ALT[x, y - 1]) > 2: return False
    return True
NARV = 0
for cx in range(-12, 12):
    for cy in range(0, 12):
        for _ in range(10 + (1 if R.random() < .1 else 0)):
            x, y = cx * 16 + R.randint(0, 15), cy * 16 + R.randint(0, 15)
            if not livre(x, y) or (x, y, ALT[x, y]) in S: continue
            ang = math.degrees(math.atan2(x - CX, y - CY))   # clareira na frente da câmera: o jogo também deixa vazios
            if -20 < ang < 40 and y < 120 and R.random() < .85: continue
            (pinheiro if R.random() < 1 / 3 else abeto)(x, y); NARV += 1
print('árvores', NARV)

# ---- plantas (antes da neve): patch_grass_taiga_2 (grama e samambaia), patch_large_fern, patch_berry_rare ----
PLANTAS = {}
for (x, y), h in ALT.items():
    if BIOMA[x, y] != 'tai' or math.hypot(x - CX, y - CY) > 90 or (x, y, h) in S: continue
    if math.hypot(x - CX, y - CY) < 22 and -25 < math.degrees(math.atan2(x - CX, y - CY)) < 45: continue   # caminho limpo até o iglu
    q = h2(x * 3.1, y * 1.7)
    if q < .035: PLANTAS[x, y] = 'fern'
    elif q < .07: PLANTAS[x, y] = 'short_grass'
    elif q < .078: PLANTAS[x, y] = 'large_fern'
    elif q < .082: PLANTAS[x, y] = 'sweet_berry_bush_stage3'
for (dx, dy, n) in ((-3, 3, 'sweet_berry_bush_stage3'), (-4, 5, 'sweet_berry_bush_stage3'), (-2, 6, 'fern'), (5, 5, 'sweet_berry_bush_stage3'), (6, 8, 'short_grass'), (-5, 8, 'fern')):
    PLANTAS[CX + dx, CY + dy] = n

# ---- freeze_top_layer: camada de neve no topo de cada coluna, menos onde há planta, gelo ou neve em pó ----
TOPZ = {}
for (x, y, z), (n, p) in S.items():
    if z > TOPZ.get((x, y), (-999, ''))[0]: TOPZ[x, y] = (z, n)
for (x, y), h in ALT.items():
    if math.hypot(x - CX, y - CY) > 130: continue
    z, n = TOPZ.get((x, y), (h - 1, TOPO[x, y]))
    if z < h - 1: z, n = h - 1, TOPO[x, y]
    if n in ('gelo', 'gelo_c', 'po', 'camada') or (n not in ('f_abeto', 'tronco_ab') and n in M.BLOCOS and M.BLOCOS[n]['forma'] != 'cubo'): continue
    if z == h - 1 and (x, y) in PLANTAS: continue
    if (x, y, z + 1) not in S: S[x, y, z + 1] = ('camada', {})
print('sem desenho', sorted(E.PULAR))

M.LUZ.update(ceu=(.30, .36, .50), tocha=(1.0, .22, .12), ambiente=(.030, .038, .060), dia=.08, quente=0)
montar_malha()
for (x, y), n in PLANTAS.items():
    z = ALT[x, y]
    if n == 'large_fern': cruz(x, y, z, CRUZ['large_fern_bottom']); cruz(x, y, z + 1, CRUZ['large_fern_top'])
    else: cruz(x, y, z, CRUZ[n])
NEVE = [tex('particle/generic_%d' % k, np.array([.9, .95, 1.0], np.float32)) for k in (0, 1)]
for i in range(260):   # nevando de leve
    d = 2.5 + (h2(i, 1.3) ** 1.6) * 45; a = math.radians(-55 + h2(i, 2.2) * 110)
    x = CX + math.sin(a) * d; y = CY + math.cos(a) * d
    particula(x, y, ALT.get((math.floor(x), math.floor(y)), 0) + .3 + h2(i, 3.3) * 12, NEVE[i % 2], .07, esp=.07, brilho=.55, recorte=True)
M.VOLUMES += [dict(tipo='neve', min=[-20, 2, 0], max=[30, 50, 16], n=120)]

zc = ALT[CX, CY] + 1.62
gerar((CX + .5, CY + .5, zc), (95, 0, -16), lente=15, foco=10, fstop=.35, sol_az=40, sol_el=30, nome='aurora', astro='moon/full_moon',
      pos=dict(ceu='noite', estrelas=True, via_lactea=1.0, aurora=1.1, aurora_base=[.10, .95, .62], aurora_topo=[.50, .22, .95],
               aurora_faixas=[[.34, .09, 0.0, 1.0, 1.2], [.52, .07, 2.1, .7, .9], [.70, .05, 4.0, .45, .8]], nuvens=False, astro=True, astro_tam=.13, astro_brilho=2.5,
               sombra=.6, sol_cor=[.75, .82, 1.0], exposicao=1.5, bloom=.8, saturacao=1.05, ganhos=[.95, 1.0, 1.06], brilho_fonte=2.0,
               nevoa=dict(cor='ceu', ini=60, fim=420, forca=.6)))
