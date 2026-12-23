# Motor das cenas em blocos: texturas por nome, blocos e formas, luz do jogo (céu + bloco por propagação),
# malha com AO de vértice, materiais com três passes (cor, sol, distância) e o render.
# Cada cena importa este módulo, preenche S / ALT / TOPO e chama gerar().
import bpy, sys, os, math, json
from collections import deque
import numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

a = sys.argv[sys.argv.index('--') + 1:]
# <texturas>: a pasta textures do pacote (com block/, colormap/, particle/ e environment/ dentro).
# Sem ela no comando, vale a variável HUBSQUARE_TEXTURAS.
if not a or a[0] == '-': a = [os.environ.get('HUBSQUARE_TEXTURAS', '')] + a[1:]
if len(a) < 2 or not os.path.isdir(os.path.join(a[0], 'block')):
    raise SystemExit('uso: blender -b --factory-startup -P <cena>.py -- <pasta textures do pacote> <saida> [largura] [amostras]')
BLK, OUT = os.path.join(a[0], 'block'), a[1]
LARG = int(a[2]) if len(a) > 2 else 960
AMOSTRAS = int(a[3]) if len(a) > 3 else 32
MAPA = os.path.join(BLK, '..', 'colormap')
CELESTE = os.path.join(BLK, '..', 'environment', 'celestial')
# Nomes do jogo que o pacote guarda com outro nome (o modelo do bloco aponta para este).
APELIDOS = {'wheat_stage7': 'wheat_stage_full_7'}
os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)   # tira o cubo, a luz e a câmera da cena padrão

# ---------------- texturas por nome ----------------
def ler_png(p):
    if not os.path.exists(p): raise SystemExit('FALTA TEXTURA ' + os.path.basename(p))
    im = bpy.data.images.load(p); w, h = im.size
    px = np.array(im.pixels[:], np.float32).reshape(h, w, 4)[::-1]  # linhas de cima para baixo
    bpy.data.images.remove(im); return px
def tom(nome, x=51, y=173):   # posição no mapa de cores do bioma (planície: 51,173)
    return ler_png(os.path.join(MAPA, nome + '.png'))[y, x, :3]
GRAMA_T, FOLHA_T = tom('grass'), tom('foliage')
USADAS = set()   # todas as texturas usadas: é a lista do trabalho de texturas próprias
N_ATL = 24; ATL = np.zeros((16 * N_ATL, 16 * N_ATL, 4), np.float32); IDX = {}
# Bloco de cor quase lisa. 0 = textura do pacote; 1 = só os tons principais.
# Agrupa os pixels em até 3 tons (k-médias) e puxa cada um para o seu tom: a faixa da grama, os anéis
# do tronco e o desenho da porta ficam; o granulado some. Defina M.LISO antes de criar os blocos.
LISO = float(os.environ.get('LISO', 0))
def alisar(t, forca, k=3):
    t = t.copy(); a = t[..., 3] > .5
    if a.sum() < 4: return t
    px = t[a, :3]; lum = px @ np.array([.3, .59, .11], np.float32)
    c = np.stack([px[lum <= np.percentile(lum, q)].mean(0) if (lum <= np.percentile(lum, q)).any() else px.mean(0) for q in (20, 55, 90)])[:k]
    for _ in range(6):
        g = ((px[:, None] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(len(c)):
            if (g == j).any(): c[j] = px[g == j].mean(0)
    # tons parecidos viram um só (grama, terra, pedra, folha ficam lisas); diferença grande fica (faixa da grama, veio da tábua)
    for i in range(len(c)):
        for j in range(i + 1, len(c)):
            if np.linalg.norm(c[i] - c[j]) < .2 and (g == i).any() and (g == j).any():
                m = (g == i) | (g == j); c[i] = c[j] = px[m].mean(0)
    t[a, :3] = px * (1 - forca) + c[g] * forca
    return t
def tex(nome, tinta=None, quadro=0):
    chave = nome + ('' if tinta is None else '#%.3f%.3f%.3f' % tuple(tinta))
    if chave in IDX: return IDX[chave]
    USADAS.add(nome)
    if nome == 'grass_block_side':
        t = ler_png(os.path.join(BLK, 'grass_block_side.png'))[:16].copy()
        ov = ler_png(os.path.join(BLK, 'grass_block_side_overlay.png'))[:16]
        al = ov[..., 3:4]; t[..., :3] = t[..., :3] * (1 - al) + ov[..., :3] * (GRAMA_T if tinta is None else tinta) * al
    else:
        arq = APELIDOS.get(nome, nome)
        im = ler_png(os.path.join(BLK, '..', arq + '.png') if '/' in arq else os.path.join(BLK, arq + '.png'))   # 'particle/x': textura de partícula
        w = im.shape[1]; t = im[quadro * w:(quadro + 1) * w].copy()   # texturas animadas: um quadro
        if w != 16: ii = np.arange(16) * w // 16; t = t[ii][:, ii]   # vizinho mais próximo (partículas de 3x3 e 8x8)
        if nome.endswith('_leaves') and not FOLHA_FURADA:   # folha vazada: o furo vira o tom médio da folha, mais escuro (copa cheia)
            ch = t[..., 3] > .5
            if ch.any(): t[~ch, :3] = t[ch, :3].mean(0) * .62; t[~ch, 3] = 1
        if tinta is not None: t[..., :3] *= tinta
    if LISO > 0: t = alisar(t, LISO)
    i = len(IDX); IDX[chave] = i; r, c = divmod(i, N_ATL)
    ATL[r * 16:(r + 1) * 16, c * 16:(c + 1) * 16] = t
    return i

def cor_tex(rgb):   # textura de cor lisa: corpo dos bichos (peixe, guardião)
    chave = '#cor%.3f%.3f%.3f' % tuple(rgb)
    if chave in IDX: return IDX[chave]
    i = len(IDX); IDX[chave] = i; r, c = divmod(i, N_ATL)
    ATL[r * 16:(r + 1) * 16, c * 16:(c + 1) * 16] = (*rgb, 1)
    return i

# faces: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z (cima), 5 -z (baixo). Sombreado do jogo: cima 1, baixo 0,5, N/S 0,8, L/O 0,6
SOMBRA_FACE = [0.6, 0.6, 0.8, 0.8, 1.0, 0.5]
NORM = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
def faces6(cima, lado, baixo=None): return [lado, lado, lado, lado, cima, baixo if baixo is not None else cima]
BLOCOS = {}
FOLHA_FURADA = False   # True: mantém os furos da folha (gráfico detalhado), para a luz passar na névoa
def def_bloco(nome, f, forma='cubo', **k): BLOCOS[nome] = dict(f=f, forma=forma, **k)
def todos(n, tinta=None): return faces6(tex(n, tinta), tex(n, tinta))
def cubo(nome, png, tinta=None, **k):
    """png: nome único, ou (cima, lado) ou (cima, lado, baixo)."""
    if isinstance(png, str): f = todos(png, tinta)
    else: f = faces6(*[tex(p, tinta) for p in png])
    def_bloco(nome, f, **k)
CRUZ = {}
def planta(nome, tinta=None): CRUZ[nome] = tex(nome, tinta); return CRUZ[nome]

def blocos_da_planicie():
    def_bloco('grama', faces6(tex('grass_block_top', GRAMA_T), tex('grass_block_side'), tex('dirt')))
    cubo('terra', 'dirt'); cubo('pedra', 'stone'); cubo('andesito', 'andesite'); cubo('cascalho', 'gravel')
    cubo('neve', 'snow'); cubo('neve_pedra', ('snow', 'stone'))
    cubo('pedregulho', 'cobblestone'); cubo('pedregulho_musgo', 'mossy_cobblestone'); cubo('tabua', 'oak_planks')
    cubo('tronco', ('oak_log_top', 'oak_log'), eixo='z'); cubo('tronco_x', ('oak_log_top', 'oak_log'), eixo='x')
    cubo('tronco_y', ('oak_log_top', 'oak_log'), eixo='y')
    cubo('descascado', ('stripped_oak_log_top', 'stripped_oak_log'), eixo='z'); cubo('lenho_descascado', 'stripped_oak_log')
    cubo('betula', ('birch_log_top', 'birch_log'), eixo='z')
    cubo('folha', 'oak_leaves', FOLHA_T, folha=True)
    cubo('folha_betula', 'birch_leaves', np.array([0x80, 0xa7, 0x55], np.float32) / 255, folha=True)
    cubo('feno', ('hay_block_top', 'hay_block_side'), eixo='z')
    def_bloco('caminho', faces6(tex('dirt_path_top'), tex('dirt_path_side'), tex('dirt')), forma='caixa', caixa=(0, 0, 0, 1, 1, 15 / 16))
    def_bloco('cultivo', faces6(tex('farmland_moist'), tex('dirt')), forma='caixa', caixa=(0, 0, 0, 1, 1, 15 / 16))
    def_bloco('escada', todos('oak_planks'), forma='escada')
    def_bloco('laje', todos('oak_planks'), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
    def_bloco('cerca', todos('oak_planks'), forma='cerca')
    def_bloco('vidraca', faces6(tex('glass_pane_top'), tex('glass')), forma='vidraca', recorte=True)
    def_bloco('porta_baixo', todos('oak_door_bottom'), forma='porta', recorte=True)
    def_bloco('porta_cima', todos('oak_door_top'), forma='porta', recorte=True)
    def_bloco('tocha', todos('torch'), forma='tocha', recorte=True, luz=14)
    agua()
def agua(cor=(0x3f, 0x76, 0xe4)):
    # cor da água do bioma vezes um tom de água mais verde-azulado; metade transparente no pós
    t = np.array(cor, np.float32) / 255 * np.array([.15, .75, .85], np.float32) * 2.2
    def_bloco('agua', todos('water_still', t), forma='caixa', caixa=(0, 0, 0, 1, 1, 14 / 16), agua=True)

# ---------------- ruído ----------------
def h2(x, y):
    v = math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - math.floor(v)
def h3(x, y, z): return h2(x + z * 57.3, y - z * 21.9)
def suave(t): return t * t * (3 - 2 * t)
def r2(x, y):
    xi, yi = math.floor(x), math.floor(y); fx, fy = suave(x - xi), suave(y - yi)
    l = lambda p, q, t: p + (q - p) * t
    return l(l(h2(xi, yi), h2(xi + 1, yi), fx), l(h2(xi, yi + 1), h2(xi + 1, yi + 1), fx), fy)
def fbm(x, y): return r2(x, y) * .6 + r2(x * 2.1, y * 2.1) * .3 + r2(x * 4.3, y * 4.3) * .1
def r3(x, y, z):
    zi = math.floor(z); fz = suave(z - zi)
    return r2(x + zi * 17.13, y + zi * 9.71) * (1 - fz) + r2(x + (zi + 1) * 17.13, y + (zi + 1) * 9.71) * fz

# ---------------- mundo ----------------
S = {}          # blocos postos: (x,y,z) -> (nome, props)
ALT, TOPO = {}, {}   # terreno por coluna: altura e bloco do topo
INTERIOR = set()
def pos(x, y, z, nome, **p): S[x, y, z] = (nome, p)
EMISSORES = []   # pontos do mundo de onde saem partículas na camada animada: (x, y, z, tipo)
def subsolo(topo, prof):   # o que fica embaixo do topo; a cena pode trocar
    if topo in ('grama', 'neve') and prof <= 3: return 'terra'
    return 'pedra'
def bloco(x, y, z):
    b = S.get((x, y, z))
    if b: return b[0]
    h = ALT.get((x, y))
    if h is not None and z < h:
        if z == h - 1: return TOPO[x, y]
        return subsolo(TOPO[x, y], h - 1 - z)
    return None
def opaco(x, y, z):
    n = bloco(x, y, z)
    return n is not None and BLOCOS[n]['forma'] == 'cubo' and not BLOCOS[n].get('folha_vaza')

# ---------------- luz ----------------
LUZ = dict(ceu=(1, 1, 1), tocha=(1.0, .82, .62), ambiente=(0, 0, 0), ceu_aberto=True, dia=1.0)
TAMPA = {}
LUZB = {}
def curva(l):   # brilho do mapa de luz do jogo para o nível 0..15
    f = l / 15; return f / (3 * (1 - f) + 1)
def propagar_luz():
    """Luz de bloco como no jogo: nível da fonte, menos 1 por bloco, parada por blocos opacos."""
    LUZB.clear(); fila = [deque() for _ in range(16)]
    for (x, y, z), (n, p) in S.items():
        l = BLOCOS[n].get('luz')
        if l: LUZB[x, y, z] = l; fila[l].append((x, y, z))
    for l in range(15, 0, -1):
        q = fila[l]
        while q:
            c = q.popleft()
            if LUZB.get(c, 0) != l: continue
            for n in NORM:
                v = (c[0] + n[0], c[1] + n[1], c[2] + n[2])
                if LUZB.get(v, 0) >= l - 1 or opaco(*v): continue
                LUZB[v] = l - 1; fila[l - 1].append(v)
    print('luz de bloco em', len(LUZB), 'posições')
def luz_ceu(x, y, z):
    if not LUZ['ceu_aberto']: return 0.0
    if (x, y, z) in INTERIOR: return .42
    if TAMPA.get((x, y), -99) > z: return .78
    return 1.0
def luz_rgb(x, y, z, sombra=1.0):
    s = luz_ceu(x, y, z); b = curva(LUZB.get((x, y, z), 0))
    # luz de tocha quente: soma luz laranja acima do nível 8, mais forte de noite e dentro de casa
    extra = max(b - curva(7.5), 0) * (1 - .75 * LUZ['dia']) * LUZ.get('quente', 1)   # 0: luz de bloco fria (lanterna do mar)
    r = []
    for i in range(3):
        v = min(1.0, s * LUZ['ceu'][i] + b * LUZ['tocha'][i] + LUZ['ambiente'][i])
        v += extra * (1.5, .42, .045)[i] * 1.6
        r.append(v * sombra)
    return tuple(r)

# ---------------- malha ----------------
V, F, UV, COR, MAT = [], [], [], [], []
EIXOS = [(1, 2), (1, 2), (0, 2), (0, 2), (0, 1), (0, 1)]
def uv_tile(t, u, v):
    r, c = divmod(t, N_ATL); e = 1e-4
    u = min(max(u, e), 1 - e); v = min(max(v, e), 1 - e)
    return ((c + u) / N_ATL, 1 - (r + 1 - v) / N_ATL)
def quad(pts, uvs, cores, t, mat):
    s = [sum(c) for c in cores]   # diagonal como o jogo, para o AO não ficar torto
    ordem = ((0, 1, 2), (0, 2, 3)) if s[0] + s[2] < s[1] + s[3] else ((1, 2, 3), (1, 3, 0))
    for tri in ordem:
        k = len(V)
        for i in tri:
            V.append(pts[i]); UV.append(uv_tile(t, *uvs[i])); COR.append(cores[i])
        F.append((k, k + 1, k + 2)); MAT.append(mat)
def caixa(x, y, z, b0, b1, faces, mat=0, eixo=None, ao=False, ceu=True, cull_cheio=True, cheia=False, fonte=1.0):
    for i in range(6):
        n = NORM[i]; ax = 0 if i < 2 else 1 if i < 4 else 2; s = 1 if i % 2 == 0 else 0
        plano = b1[ax] if s else b0[ax]
        nb = (x + n[0], y + n[1], z + n[2])
        if cull_cheio and ((s and plano == 1) or (not s and plano == 0)) and opaco(*nb): continue
        if cheia and bloco(*nb) == bloco(x, y, z): continue   # água e folhas iguais lado a lado
        ua, va = EIXOS[i]
        if eixo is not None and i // 2 != 'xyz'.index(eixo) and 'xyz'[ua] == eixo: ua, va = va, ua
        cs = []
        for (cu, cv) in ((0, 0), (1, 0), (1, 1), (0, 1)):
            p = [0, 0, 0]; p[ax] = plano
            p[ua] = b1[ua] if cu else b0[ua]; p[va] = b1[va] if cv else b0[va]
            cs.append(p)
        pts = [(x + p[0], y + p[1], z + p[2]) for p in cs]
        uvs = []
        for p in cs:
            u, v = p[ua], p[va]
            if i in (1, 2): u = 1 - u if ua != 2 else u
            uvs.append((u, v))
        if ceu is None: base = (fonte, fonte, fonte)   # fonte de luz: brilho próprio
        else:
            lc = nb if (plano in (0, 1) and ((s and plano == 1) or (not s and plano == 0))) else (x, y, z)
            base = luz_rgb(*lc, SOMBRA_FACE[i])
        if ao:
            cores = []
            for p in cs:
                du = [0, 0, 0]; dv = [0, 0, 0]
                du[ua] = 1 if p[ua] >= .5 else -1; dv[va] = 1 if p[va] >= .5 else -1
                a1 = opaco(nb[0] + du[0], nb[1] + du[1], nb[2] + du[2])
                a2 = opaco(nb[0] + dv[0], nb[1] + dv[1], nb[2] + dv[2])
                c = (a1 and a2) or opaco(nb[0] + du[0] + dv[0], nb[1] + du[1] + dv[1], nb[2] + du[2] + dv[2])
                k = (1 + (.2 if a1 else 1) + (.2 if a2 else 1) + (.2 if c else 1)) / 4
                cores.append(tuple(q * k for q in base))
        else:
            cores = [base] * 4
        quad(pts, uvs, cores, faces[i], mat)
FACING = {'+x': 0, '-x': 1, '+y': 2, '-y': 3}
def emitir(x, y, z, nome, p):
    B = BLOCOS[nome]; f = B['f']; forma = B['forma']
    mat = 2 if B.get('recorte') else 3 if B.get('agua') else 4 if B.get('luz') and B.get('brilha', True) else 5 if B.get('brilhante') else 0
    ceu = None if (B.get('luz') and B.get('brilha', True)) else True
    if forma == 'cubo':
        caixa(x, y, z, (0, 0, 0), (1, 1, 1), f, mat, eixo=B.get('eixo'), ao=ceu is not None, ceu=ceu, cheia=B.get('folha', False) or B.get('luz', 0) == 15 and B.get('fonte', 1) < 1, fonte=B.get('fonte', 1.0))
    elif forma == 'caixa':
        b = B['caixa']; caixa(x, y, z, b[:3], b[3:], f, mat, ao=ceu is not None, ceu=ceu, cheia=B.get('agua', False))
    elif forma == 'escada':
        meia = p.get('half', 'b'); fa = p['facing']
        if meia == 'b': caixa(x, y, z, (0, 0, 0), (1, 1, .5), f, mat, ao=True)
        else: caixa(x, y, z, (0, 0, .5), (1, 1, 1), f, mat, ao=True)
        lo = [0, 0, .5 if meia == 'b' else 0]; hi = [1, 1, 1 if meia == 'b' else .5]
        k = FACING[fa]; ax = 0 if k < 2 else 1
        if k % 2 == 0: lo[ax] = .5
        else: hi[ax] = .5
        caixa(x, y, z, tuple(lo), tuple(hi), f, mat, ao=True)
    elif forma == 'cerca':
        caixa(x, y, z, (6 / 16, 6 / 16, 0), (10 / 16, 10 / 16, 1), f, mat, cull_cheio=False)
        for k, (dx, dy) in enumerate(((1, 0), (-1, 0), (0, 1), (0, -1))):
            nn = bloco(x + dx, y + dy, z)
            if nn != nome and not opaco(x + dx, y + dy, z): continue
            for (z0b, z1b) in ((6 / 16, 9 / 16), (12 / 16, 15 / 16)):
                if dx: lo = (10 / 16 if dx > 0 else 0, 7 / 16, z0b); hi = (1 if dx > 0 else 6 / 16, 9 / 16, z1b)
                else: lo = (7 / 16, 10 / 16 if dy > 0 else 0, z0b); hi = (9 / 16, 1 if dy > 0 else 6 / 16, z1b)
                caixa(x, y, z, lo, hi, f, mat, cull_cheio=False)
    elif forma == 'vidraca':
        if p.get('eixo', 'x') == 'x': caixa(x, y, z, (0, 7 / 16, 0), (1, 9 / 16, 1), f, mat)
        else: caixa(x, y, z, (7 / 16, 0, 0), (9 / 16, 1, 1), f, mat)
    elif forma == 'porta':
        if p.get('eixo', 'x') == 'x': caixa(x, y, z, (0, 0, 0), (1, 3 / 16, 1), f, mat, ceu=None)
        else: caixa(x, y, z, (0, 0, 0), (3 / 16, 1, 1), f, mat, ceu=None)
    elif forma == 'tocha':
        caixa(x, y, z, (7 / 16, 7 / 16, 0), (9 / 16, 9 / 16, 10 / 16), f, mat, cull_cheio=False, ceu=None)
    elif forma == 'lanterna':
        caixa(x, y, z, (5 / 16, 5 / 16, 0), (11 / 16, 11 / 16, 7 / 16), f, mat, cull_cheio=False, ceu=None)
    elif forma == 'corrente':
        cruz(x, y, z, f[0], 1.0, None, larg=3 / 16)
    elif forma == 'cruz':
        cruz(x, y, z, f[0], p.get('esc', 1.0))

# partículas dentro da cena: lâmina ou cubo pequeno em posição e giro livres, com a luz do lugar.
# O desfoque e a sombra do sol vêm do próprio render. brilho: emite luz própria (brasa, fagulha).
VENTO = [1.2, 0.3, 0.0]   # blocos por segundo; a cena pode trocar
TAXA = 0   # partículas por segundo que nascem dos emissores na camada animada
VOLUMES = []   # caixas do mundo onde a camada animada solta partículas ambientes: dict(tipo, min=[x,y,z], max=[x,y,z], n)
def particula(x, y, z, t, tam, esp=None, giro=(0, 0, 0), brilho=None, e3=None, recorte=False):
    from mathutils import Euler
    R = Euler(giro).to_matrix()
    e = e3 or (tam, tam, esp if esp is not None else tam)   # e3: caixa de bicho (largura, comprimento, altura)
    cantos = {}
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                v = R @ Vector(((i - .5) * e[0], (j - .5) * e[1], (k - .5) * e[2]))
                cantos[i, j, k] = (x + v.x, y + v.y, z + v.z)
    if brilho is not None: base = (brilho, brilho, brilho); mat = 2 if recorte else 4   # recorte: brilha mas respeita o vazado da textura
    else: base = luz_rgb(math.floor(x), math.floor(y), math.floor(z)); mat = 2
    faces = (((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)), ((0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)),
             ((1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)), ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)),
             ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), ((0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0)))
    for n, f in enumerate(faces):
        s = SOMBRA_FACE[n] if brilho is None else 1
        quad([cantos[c] for c in f], ((0, 0), (1, 0), (1, 1), (0, 1)), [tuple(q * s for q in base)] * 4, t, mat)

# plantas e coisas em X
PV, PF, PU, PC = [], [], [], []
def plano(p0, p1, z0, alt, t, luz):
    k = len(PV)
    PV.extend([(p0[0], p0[1], z0), (p1[0], p1[1], z0), (p1[0], p1[1], z0 + alt), (p0[0], p0[1], z0 + alt)])
    PF.append((k, k + 1, k + 2, k + 3)); PU.extend([uv_tile(t, 0, 0), uv_tile(t, 1, 0), uv_tile(t, 1, 1), uv_tile(t, 0, 1)]); PC.extend([luz] * 4)
def cruz(x, y, z, t, esc=1.0, luz=.9, larg=None):
    if luz is None: luz = (1.0, 1.0, 1.0)
    elif not isinstance(luz, tuple): luz = luz_rgb(math.floor(x), math.floor(y), math.floor(z), luz)
    h = (larg or .9) / 2 * esc if larg else .5 * esc * .9
    a0, a1 = .5 - h, .5 + h
    plano((x + a0, y + a0), (x + a1, y + a1), z, esc, t, luz); plano((x + a0, y + a1), (x + a1, y + a0), z, esc, t, luz)
def cerquilha(x, y, z, t, luz=.9):
    luz = luz_rgb(math.floor(x), math.floor(y), math.floor(z), luz)
    for o in (4 / 16, 12 / 16):
        plano((x + o, y), (x + o, y + 1), z, 1, t, luz); plano((x, y + o), (x + 1, y + o), z, 1, t, luz)

def montar_malha(prof_terreno=200, z_min=-60):
    for (x, y, z), (n, p) in S.items():
        if BLOCOS[n]['forma'] in ('cubo', 'escada', 'caixa') and not BLOCOS[n].get('agua'):
            TAMPA[x, y] = max(TAMPA.get((x, y), -999), z)
    propagar_luz()
    for (x, y), h in ALT.items():
        lo = min(ALT.get((x + dx, y + dy), h) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))   # desce até o vizinho mais baixo: penhasco sem buraco
        for z in range(max(min(h - 2, lo - 1), h - prof_terreno, z_min), h):
            if (x, y, z) in S: continue
            if all(opaco(x + n[0], y + n[1], z + n[2]) for n in NORM): continue
            emitir(x, y, z, bloco(x, y, z), {})
    for (x, y, z), (n, p) in S.items():
        if BLOCOS[n]['forma'] == 'cubo' and all(opaco(x + q[0], y + q[1], z + q[2]) for q in NORM): continue
        emitir(x, y, z, n, p)
    print('triangulos', len(F), 'plantas', len(PF))

# ---------------- materiais: Modo 0 cor, 1 sol, 2 distância ----------------
MODO = bpy.data.node_groups.new('Modo', 'ShaderNodeTree')
MODO.interface.new_socket('Valor', in_out='OUTPUT', socket_type='NodeSocketFloat')
vmodo = MODO.nodes.new('ShaderNodeValue'); vmodo.outputs[0].default_value = 0
MODO.links.new(vmodo.outputs[0], MODO.nodes.new('NodeGroupOutput').inputs[0])
DSOL = Vector((0, 0, 1))
AGUA_TRANSP = 0.0   # fração da água que deixa ver o fundo (só nas passagens de cor e de sol)
def material(nome, img, recorte=False, emissor=False, ganho=1.0, ident=0.0, transp=0.0, espelho=None):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    try: m.cycles.emission_sampling = 'NONE'   # os blocos são emissores: sem isso o reflexo trataria cada face como lâmpada
    except Exception: pass
    N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'cor'
    tx = N.new('ShaderNodeTexImage'); tx.image = img; tx.interpolation = 'Closest'
    mu = N.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY'
    L.new(tx.outputs['Color'], mu.inputs[0]); L.new(vc.outputs['Color'], mu.inputs[1])
    em = N.new('ShaderNodeEmission'); L.new(mu.outputs[0], em.inputs['Color']); em.inputs['Strength'].default_value = ganho
    if emissor:   # fonte de luz conta como iluminada pelo sol (1/pi = difuso branco de frente)
        sol = N.new('ShaderNodeEmission'); sol.inputs['Strength'].default_value = 1 / math.pi
    else:
        sol = N.new('ShaderNodeBsdfDiffuse'); sol.inputs['Color'].default_value = (1, 1, 1, 1)
        nv = N.new('ShaderNodeCombineXYZ')
        for i in range(3): nv.inputs[i].default_value = DSOL[i]
        L.new(nv.outputs[0], sol.inputs['Normal'])   # só a visibilidade do sol: vira o mapa de sombra no pós
    lp = N.new('ShaderNodeLightPath'); dv = N.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = 1000
    L.new(lp.outputs['Ray Length'], dv.inputs[0])
    dist = N.new('ShaderNodeEmission'); L.new(dv.outputs[0], dist.inputs['Strength']); dist.inputs['Color'].default_value = (1, 1, 1, 1)
    gm = N.new('ShaderNodeGroup'); gm.node_tree = MODO
    g1 = N.new('ShaderNodeMath'); g1.operation = 'GREATER_THAN'; g1.inputs[1].default_value = .5; L.new(gm.outputs[0], g1.inputs[0])
    g2 = N.new('ShaderNodeMath'); g2.operation = 'GREATER_THAN'; g2.inputs[1].default_value = 1.5; L.new(gm.outputs[0], g2.inputs[0])
    m1 = N.new('ShaderNodeMixShader'); L.new(g1.outputs[0], m1.inputs[0]); L.new(em.outputs[0], m1.inputs[1]); L.new(sol.outputs[0], m1.inputs[2])
    m2 = N.new('ShaderNodeMixShader'); L.new(g2.outputs[0], m2.inputs[0]); L.new(m1.outputs[0], m2.inputs[1]); L.new(dist.outputs[0], m2.inputs[2])
    # Modo 3: identidade do material (água 1, fonte de luz 0,5) para o reflexo e o brilho no pós
    idm = N.new('ShaderNodeEmission'); idm.inputs['Strength'].default_value = ident; idm.inputs['Color'].default_value = (1, 1, 1, 1)
    g3 = N.new('ShaderNodeMath'); g3.operation = 'GREATER_THAN'; g3.inputs[1].default_value = 2.5; L.new(gm.outputs[0], g3.inputs[0])
    m4 = N.new('ShaderNodeMixShader'); L.new(g3.outputs[0], m4.inputs[0]); L.new(m2.outputs[0], m4.inputs[1]); L.new(idm.outputs[0], m4.inputs[2])
    # Modo 4: blocos pretos, só a névoa iluminada pelo sol aparece (passagem dos raios de luz)
    g4 = N.new('ShaderNodeMath'); g4.operation = 'GREATER_THAN'; g4.inputs[1].default_value = 3.5; L.new(gm.outputs[0], g4.inputs[0])
    preto = N.new('ShaderNodeEmission'); preto.inputs['Strength'].default_value = 0
    m5 = N.new('ShaderNodeMixShader'); L.new(g4.outputs[0], m5.inputs[0]); L.new(m4.outputs[0], m5.inputs[1]); L.new(preto.outputs[0], m5.inputs[2])
    # Modo 5: reflexo por raio. Na câmera só o material espelho aparece (brilho com relevo do desenho e Fresnel);
    # nos raios refletidos todo material mostra a própria cor, então o reflexo vê a cena como ela é.
    g5 = N.new('ShaderNodeMath'); g5.operation = 'GREATER_THAN'; g5.inputs[1].default_value = 4.5; L.new(gm.outputs[0], g5.inputs[0])
    lp2 = N.new('ShaderNodeLightPath'); preto2 = N.new('ShaderNodeEmission'); preto2.inputs['Strength'].default_value = 0
    if espelho is not None:
        bw = N.new('ShaderNodeRGBToBW'); L.new(tx.outputs['Color'], bw.inputs[0])
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = espelho[1]; bp.inputs['Distance'].default_value = .03; L.new(bw.outputs[0], bp.inputs['Height'])
        gl = N.new('ShaderNodeBsdfGlossy'); L.new(bp.outputs[0], gl.inputs['Normal'])
        ru = N.new('ShaderNodeMath'); ru.operation = 'MULTIPLY_ADD'; ru.inputs[1].default_value = -espelho[0]; ru.inputs[2].default_value = espelho[0] * 1.2
        L.new(bw.outputs[0], ru.inputs[0]); L.new(ru.outputs[0], gl.inputs['Roughness'])   # pixel claro do desenho fica mais liso, como o mapa de lisura do labPBR
        lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = .5; L.new(bp.outputs[0], lw.inputs['Normal'])
        fr = N.new('ShaderNodeMath'); fr.operation = 'MULTIPLY_ADD'; piso = espelho[2] if len(espelho) > 2 else .25; fr.inputs[1].default_value = 1 - piso; fr.inputs[2].default_value = piso; L.new(lw.outputs['Fresnel'], fr.inputs[0])
        mg = N.new('ShaderNodeMixShader'); L.new(fr.outputs[0], mg.inputs[0]); L.new(preto2.outputs[0], mg.inputs[1]); L.new(gl.outputs[0], mg.inputs[2]); cam5 = mg.outputs[0]
    else: cam5 = preto2.outputs[0]
    m5c = N.new('ShaderNodeMixShader'); L.new(lp2.outputs['Is Camera Ray'], m5c.inputs[0]); L.new(em.outputs[0], m5c.inputs[1]); L.new(cam5, m5c.inputs[2])
    m6 = N.new('ShaderNodeMixShader'); L.new(g5.outputs[0], m6.inputs[0]); L.new(m5.outputs[0], m6.inputs[1]); L.new(m5c.outputs[0], m6.inputs[2])
    sai = m6.outputs[0]
    if transp:   # vê o fundo do rio na cor e no sol; distância e identidade ficam na superfície
        s1 = N.new('ShaderNodeMath'); s1.operation = 'SUBTRACT'; s1.inputs[0].default_value = 1; L.new(g2.outputs[0], s1.inputs[1])
        f2 = N.new('ShaderNodeMath'); f2.operation = 'MULTIPLY'; f2.inputs[1].default_value = transp; L.new(s1.outputs[0], f2.inputs[0])
        tw = N.new('ShaderNodeBsdfTransparent'); mw = N.new('ShaderNodeMixShader')
        L.new(f2.outputs[0], mw.inputs[0]); L.new(sai, mw.inputs[1]); L.new(tw.outputs[0], mw.inputs[2]); sai = mw.outputs[0]
    if recorte:
        gt = N.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .5
        L.new(tx.outputs['Alpha'], gt.inputs[0])
        tr = N.new('ShaderNodeBsdfTransparent'); m3 = N.new('ShaderNodeMixShader')
        L.new(gt.outputs[0], m3.inputs[0]); L.new(tr.outputs[0], m3.inputs[1]); L.new(sai, m3.inputs[2]); sai = m3.outputs[0]
    L.new(sai, N.new('ShaderNodeOutputMaterial').inputs[0])
    return m
def malha(nome, verts, faces, uvs, cores, mats, mlist):
    me = bpy.data.meshes.new(nome); me.from_pydata(verts, [], faces)
    me.uv_layers.new(name='UV').data.foreach_set('uv', np.array(uvs, np.float32).ravel())
    ca = me.color_attributes.new('cor', 'FLOAT_COLOR', 'CORNER')
    c = np.ones((len(cores), 4), np.float32); c[:, :3] = np.array(cores, np.float32).reshape(-1, 3)
    ca.data.foreach_set('color', c.ravel())
    if mats is not None: me.polygons.foreach_set('material_index', mats)
    for m in mlist: me.materials.append(m)
    ob = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(ob); return ob

# ---------------- render ----------------
def gerar(cam_loc, cam_rot, lente=18, foco=18, fstop=.15, sol_az=38, sol_el=31, pos=None, astro='sun', nome='cena'):
    """pos: parâmetros do pós (céu, névoa, cor); vão para pos.json ao lado das imagens."""
    global DSOL
    AZ, EL = math.radians(sol_az), math.radians(sol_el)
    DSOL = Vector((math.sin(AZ) * math.cos(EL), math.cos(AZ) * math.cos(EL), math.sin(EL)))
    img = bpy.data.images.new('atlas', ATL.shape[1], ATL.shape[0], alpha=True, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'; img.pixels.foreach_set(ATL[::-1].ravel()); img.pack()
    pos = dict(pos or {}); tem_sol = pos.get('sombra_sol', True)
    mB = material('blocos', img); mR = material('recorte', img, recorte=True)
    mA = material('agua', img, ident=1.0, transp=AGUA_TRANSP, espelho=pos.get('agua_espelho')); mL = material('luz', img, emissor=True, ganho=pos.get('brilho_fonte', 1.6), ident=.5)
    mE = material('espelho', img, espelho=pos.get('espelho', (.12, .35)))
    mundo = malha('mundo', V, F, UV, COR, MAT, [mB, mB, mR, mA, mL, mE])
    if PF: malha('plantas', PV, PF, PU, PC, None, [mR])
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('preto'); sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    if tem_sol:
        sl = bpy.data.lights.new('sol', 'SUN'); sl.energy = 1; sl.angle = math.radians(1.2)
        so = bpy.data.objects.new('sol', sl); sc.collection.objects.link(so); so.rotation_euler = (-DSOL).to_track_quat('-Z', 'Y').to_euler()
    cd = bpy.data.cameras.new('cam'); cd.lens = lente; cd.sensor_width = 36; cd.clip_end = 3000
    cd.dof.use_dof = fstop is not None
    if fstop: cd.dof.focus_distance = foco; cd.dof.aperture_fstop = fstop
    cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = cam_loc; cam.rotation_euler = tuple(math.radians(r) for r in cam_rot)
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    for tipo in ('OPTIX', 'CUDA'):
        try: pr.compute_device_type = tipo; pr.get_devices(); break
        except Exception: pass
    for d in pr.devices: d.use = d.type != 'CPU'
    sc.cycles.device = 'GPU'; sc.cycles.samples = AMOSTRAS; sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 16
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0
    sc.render.resolution_x = LARG; sc.render.resolution_y = LARG * 9 // 16
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
    sc.render.use_compositing = False
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, nome + '.blend'))
    passes = [(0, 'base.exr'), (2, 'dist.exr'), (3, 'id.exr')] + ([(1, 'sol.exr')] if tem_sol else []) + ([(5, 'refl.exr')] if pos.get('reflexo_raio') else [])
    for modo, arq in passes:
        vmodo.outputs[0].default_value = modo
        sc.cycles.max_bounces = sc.cycles.glossy_bounces = 1 if modo == 5 else 0   # só o reflexo precisa de um quique
        sc.cycles.samples = AMOSTRAS * (3 if modo == 5 else 1)
        fundo = sc.world.node_tree.nodes['Background']   # o reflexo vê o céu nessa cor (a câmera continua vendo o fundo transparente)
        cr = pos.get('ceu_reflexo') if modo == 5 else None
        fundo.inputs[1].default_value = 1 if cr else 0
        if cr: fundo.inputs[0].default_value = (*cr, 1)
        sc.render.filepath = os.path.join(OUT, arq)
        bpy.ops.render.render(write_still=True)
    if tem_sol and pos.get('volume'):   # raios de verdade: névoa fina numa caixa, iluminada só pelo sol (sombras dos blocos incluídas)
        v0, v1 = pos.get('volume_caixa', [[-90, -40, -60], [90, 140, 60]])
        bpy.ops.mesh.primitive_cube_add(location=[(a + b) / 2 for a, b in zip(v0, v1)], scale=[(b - a) / 2 for a, b in zip(v0, v1)])
        cv = bpy.context.active_object; mv = bpy.data.materials.new('nevoa_sol'); mv.use_nodes = True; nv_ = mv.node_tree.nodes; nv_.clear()
        pv = nv_.new('ShaderNodeVolumePrincipled'); pv.inputs['Density'].default_value = pos['volume']; pv.inputs['Anisotropy'].default_value = pos.get('volume_aniso', .55)
        mv.node_tree.links.new(pv.outputs[0], nv_.new('ShaderNodeOutputMaterial').inputs['Volume']); cv.data.materials.append(mv)
        sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0   # o reflexo deixava o céu aceso e 1 quique: só a lua ilumina a névoa
        sc.cycles.max_bounces = sc.cycles.glossy_bounces = 0; sc.cycles.samples = AMOSTRAS
        sc.cycles.volume_step_rate = 2.0; vmodo.outputs[0].default_value = 4
        sc.render.filepath = os.path.join(OUT, 'vol.exr'); bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cv)
    sp = world_to_camera_view(sc, cam, cam.location + DSOL * 1000)
    R = cam.matrix_world.to_3x3()
    astro_png = os.path.join(CELESTE, astro + '.png') if astro else None
    at = ler_png(astro_png) if astro_png and os.path.exists(astro_png) else np.zeros((1, 1, 4), np.float32)
    if astro == 'moon_phases': at = at[:at.shape[0] // 2, :at.shape[1] // 4]   # lua cheia: primeiro quadro
    np.savez(os.path.join(OUT, 'cam.npz'), loc=np.array(cam.location), sol_tela=np.array(sp), R=np.array(R), lens=cd.lens,
             sensor=cd.sensor_width, dsol=np.array(DSOL), sol_tex=at)
    with open(os.path.join(OUT, 'pos.json'), 'w') as fh: json.dump(pos, fh)
    em = []
    for (x, y, z, t) in EMISSORES:
        p = Vector((x, y, z)); v = world_to_camera_view(sc, cam, p)
        if v.z > 0 and -.05 < v.x < 1.05 and -.05 < v.y < 1.05: em.append([round(v.x, 4), round(1 - v.y, 4), round((p - cam.location).length, 2), t, round(x, 2), round(y, 2), round(z, 2)])
    with open(os.path.join(OUT, 'emissores.json'), 'w') as fh: json.dump(em, fh)
    # câmera para a camada animada projetar as partículas no mesmo espaço 3D
    with open(os.path.join(OUT, 'camera.json'), 'w') as fh:
        json.dump(dict(loc=list(cam.location), R=[list(r) for r in R], lente=cd.lens, sensor=cd.sensor_width, foco=foco, fstop=fstop or 0,
                       vento=VENTO, volumes=VOLUMES, taxa=TAXA), fh)
    with open(os.path.join(OUT, 'texturas.txt'), 'w') as fh: fh.write('\n'.join(sorted(USADAS)))
    print('PRONTO', len(USADAS), 'texturas')
