# Deep Dark com a cidade antiga inteira, montada pelo jigsaw do jogo (jigsaw.js, jar 26.3, semente 5 -> cidade.json):
# começa na city_center pelo city_anchor em y -27, profundidade 7, até 116 blocos do centro, com os processadores
# de degradação. A câmera está na rua de entrada (entrance_path/connector), na altura dos olhos, olhando o centro e o portal.
# Sculk como no jogo: sculk_patch_deep_dark (10 cargas de 32 que andam pelas superfícies, catalisador em 50%) em todo o
# chão e nas construções (a tag sculk_replaceable_world_gen inclui tijolo, ladrilho e pedregulho de deepslate), e as
# manchas do pool ancient_city/sculk nos pontos de jigsaw da cidade, com 1 a 3 shriekers cada.
# Luz só de bloco: lanternas e fogo das almas (10), catalisador (6), velas acesas da entrada (3 por vela).
# Uso: blender -b --factory-startup -P cena_deepdark.py -- <texturas> <saida> <largura> <amostras>
import sys, os, random, json
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .8
from motor import *
import estruturas as E

R = random.Random(52)
cubo('deepslate', ('deepslate_top', 'deepslate'))
cubo('reinforced_deepslate', ('reinforced_deepslate_top', 'reinforced_deepslate_side', 'reinforced_deepslate_bottom'))
cubo('soul_sand', 'soul_sand')
M.LISO = 0   # sculk com o desenho inteiro: as pintas que brilham não podem sumir
cubo('sculk', 'sculk')
cubo('catalisador', ('sculk_catalyst_top', 'sculk_catalyst_side', 'sculk_catalyst_bottom'), luz=6, brilha=False)
def_bloco('shrieker', faces6(tex('sculk_shrieker_top'), tex('sculk_shrieker_side'), tex('sculk_shrieker_bottom')), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
M.LISO = .8
def_bloco('fogo_alma', [tex('soul_fire_0')] * 6, forma='nada', luz=10)
for n in range(1, 5):
    def_bloco('vela%d' % n, todos('candle'), forma='caixa', caixa=(7 / 16, 7 / 16, 0, 9 / 16, 9 / 16, 6 / 16))
    def_bloco('vela_acesa%d' % n, todos('candle_lit'), forma='caixa', caixa=(7 / 16, 7 / 16, 0, 9 / 16, 9 / 16, 6 / 16), luz=3 * n, brilha=False)
for cor in ('gray', 'light_blue', 'cyan', 'blue'):
    cubo(cor + '_wool', cor + '_wool')
    def_bloco(cor + '_carpet', todos(cor + '_wool'), forma='caixa', caixa=(0, 0, 0, 1, 1, 1 / 16))
for n, png in (('deepslate_tile_wall', 'deepslate_tiles'), ('deepslate_brick_wall', 'deepslate_bricks'),
               ('polished_deepslate_wall', 'polished_deepslate'), ('cobbled_deepslate_wall', 'cobbled_deepslate')):
    def_bloco(n, todos(png), forma='caixa', caixa=(.25, .25, 0, .75, .75, 1))   # mureta: o poste do meio, 8 px como no jogo
E._pedra('cobbled_deepslate', 'cobbled_deepslate')
# lanterna das almas: a textura do jogo é um mapa (corpo 6x7 em y 2..8, tampa 6x6 em y 9..14, corrente à direita).
# A caixa do motor (5..11 em x/y, 0..7 em z) lê a textura nas mesmas coordenadas, então cada face recebe o recorte no lugar certo.
def reg_tex(chave, t):
    i = len(M.IDX); M.IDX[chave] = i; r_, c_ = divmod(i, M.N_ATL)
    M.ATL[r_ * 16:(r_ + 1) * 16, c_ * 16:(c_ + 1) * 16] = t
    return i
_sl = M.ler_png(os.path.join(M.BLK, 'soul_lantern.png'))[:16].copy()
_nucleo = (_sl[..., 3] > .5) & (_sl[..., :3].mean(-1) > .45)
_sl[_nucleo, :3] = np.array([.42, .95, 1.0]) * _sl[_nucleo, :3].mean(-1, keepdims=True) * 1.6   # chama das almas em ciano
_lado = np.zeros((16, 16, 4), np.float32); _lado[9:16, 5:11] = _sl[2:9, 0:6]
_topo = np.zeros((16, 16, 4), np.float32); _topo[5:11, 5:11] = _sl[9:15, 0:6]
def_bloco('soul_lantern', faces6(reg_tex('#sl_topo', _topo), reg_tex('#sl_lado', _lado)), forma='lanterna', recorte=True, luz=10, fonte=2.2)

_trad = E.traduzir
def traduzir(nome, p, rot):
    if nome in ('deepslate', 'reinforced_deepslate', 'soul_sand', 'deepslate_tile_wall', 'deepslate_brick_wall',
                'polished_deepslate_wall', 'cobbled_deepslate_wall') or nome.endswith('_wool') or nome.endswith('_carpet'):
        return (nome if nome in M.BLOCOS else None), {}
    if nome == 'soul_fire': return 'fogo_alma', {}
    if nome in ('candle', 'white_candle'): return ('vela_acesa' if p.get('lit') == 'true' else 'vela') + p.get('candles', '1'), {}
    return _trad(nome, p, rot)
E.traduzir = traduzir

# ---- a cidade: jogo (gx, gy, gz) -> motor (gz, gx, gy + 50). Olhando para +gx (leste), a direita é o sul (+gz).
# No traduzir isso é o giro 270 (norte vira -x, leste +y).
CID = json.load(open(os.path.join(os.environ['HUBSQUARE_ESTRUTURAS'], 'cidade.json')))
for gx, gy, gz, n, p in CID['blocos']:
    r = traduzir(n, p, 270)
    if r and r[0] and r[0] in M.BLOCOS: S[gz, gx, gy + 50] = (r[0], r[1])   # água do ice_box e afins ficam de fora
print('sem desenho:', sorted(E.PULAR), 'blocos', len(S))

# ---- caverna: chão, teto e paredes por mapas 2D (o salão do deep dark que a cidade ocupa) ----
X0, Y0 = -128, -128; NX = NY = 257
gX, gY = np.meshgrid(np.arange(NX) + X0, np.arange(NY) + Y0, indexing='ij')
def vr2(X, Y, sem):
    xi, yi = np.floor(X).astype(np.int64), np.floor(Y).astype(np.int64); fx, fy = X - xi, Y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    def h(a, b):
        v = (a * 73856093) ^ (b * 19349663) ^ (sem * 83492791); v = (v ^ (v >> 13)) * 1274126177
        return ((v ^ (v >> 16)) & 0xffff) / 65535.0
    return h(xi, yi) * (1 - fx) * (1 - fy) + h(xi + 1, yi) * fx * (1 - fy) + h(xi, yi + 1) * (1 - fx) * fy + h(xi + 1, yi + 1) * fx * fy
def fbm2(X, Y, esc, sem): return vr2(X / esc, Y / esc, sem) * .6 + vr2(X / esc * 2.2, Y / esc * 2.2, sem + 1) * .3 + vr2(X / esc * 4.7, Y / esc * 4.7, sem + 2) * .1
fora = np.clip((np.hypot(gX, gY) - 112) / 18, 0, 1)
CHAO = np.floor(1 + (fbm2(gX, gY, 16, 3) - .5) * 4 * fora).astype(int)   # topo do chão: z 0 (y -50) dentro da cidade
TETO = np.floor(44 + (fbm2(gX, gY, 20, 7) - .5) * 26).astype(int)
PAREDE = np.hypot(gX * 1.0, gY * 1.0) + (fbm2(gX, gY, 12, 11) - .5) * 30 > 132
PIL = fbm2(gX, gY, 9, 17) > .74
OCUP = np.zeros((NX, NY), bool)
for p in CID['pecas']:
    mn, mx = p[4]['mn'], p[4]['mx']
    OCUP[mn[2] - X0:mx[2] - X0 + 1, mn[0] - Y0:mx[0] - Y0 + 1] = True
PIL &= ~OCUP   # pilares de rocha só onde não há peça da cidade (beard_box limpa o resto)
Z0 = -4
def sol_terreno(x, y, z):
    i, j = x - X0, y - Y0
    if not (0 <= i < NX and 0 <= j < NY): return True
    return z < CHAO[i, j] or z >= TETO[i, j] or PAREDE[i, j] or (PIL[i, j] and z >= 0)
def opaco_dd(x, y, z):
    b = S.get((x, y, z))
    if b: return BLOCOS[b[0]]['forma'] == 'cubo' and not BLOCOS[b[0]].get('folha_vaza')
    return z < Z0 or sol_terreno(x, y, z)
def bloco_dd(x, y, z):
    b = S.get((x, y, z))
    if b: return b[0]
    return 'deepslate' if sol_terreno(x, y, z) else None
M.opaco = opaco_dd; M.bloco = bloco_dd

# casca da rocha: chão (onde a cidade não pôs bloco), teto e paredes, só as faces que dão para o ar
for i in range(NX):
    for j in range(NY):
        x, y = i + X0, j + Y0
        if PAREDE[i, j]:
            if any(0 <= i + a < NX and 0 <= j + b < NY and not PAREDE[i + a, j + b] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                for z in range(CHAO[i, j] - 1, TETO[i, j] + 1):
                    if (x, y, z) not in S: S[x, y, z] = ('deepslate', {})
            continue
        if (x, y, CHAO[i, j] - 1) not in S: S[x, y, CHAO[i, j] - 1] = ('deepslate' if h2(x, y) < .8 else 'cobbled_deepslate', {})
        if (x, y, TETO[i, j]) not in S: S[x, y, TETO[i, j]] = ('deepslate', {})
        if PIL[i, j]:
            borda = any(0 <= i + a < NX and 0 <= j + b < NY and not PIL[i + a, j + b] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if borda:
                for z in range(CHAO[i, j], TETO[i, j]): S.setdefault((x, y, z), ('deepslate', {}))
print('com a caverna', len(S))

# ---- sculk: manchas que andam pelas superfícies (blocos que tocam o ar), trocando o que é substituível ----
TROCA = {'deepslate', 'cobbled_deepslate', 'deepslate_bricks', 'deepslate_tiles', 'cracked_deepslate_bricks',
         'cracked_deepslate_tiles', 'polished_deepslate', 'soul_sand', 'smooth_basalt'}
VIZ = [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) != (0, 0, 0)]
def superficie(c):
    n = S.get(c)
    return n is not None and n[0] in TROCA and any(not opaco_dd(c[0] + a, c[1] + b, c[2] + d) for a, b, d in NORM)
def mancha(c0, cargas=10, por_carga=32):
    feitos = 0
    for _ in range(cargas):
        c = c0
        for _ in range(por_carga):
            if superficie(c): S[c] = ('sculk', {}); feitos += 1
            viz = [(c[0] + a, c[1] + b, c[2] + d) for a, b, d in VIZ]
            viz = [v for v in viz if superficie(v) or S.get(v, ('',))[0] == 'sculk']
            if not viz: break
            c = R.choice(viz)
    return feitos
def chao_em(x, y):
    for z in range(40, -5, -1):
        if opaco_dd(x, y, z) and not opaco_dd(x, y, z + 1): return z
    return None
nm = 0
for _ in range(620):   # sculk_patch_deep_dark: 256 tentativas por chunk, a maioria falha; aqui só as que pegam
    x, y = R.randint(-110, 110), R.randint(-110, 110)
    z = chao_em(x, y)
    if z is None or not superficie((x, y, z)): continue
    nm += mancha((x, y, z))
    if R.random() < .5 and math.dist((x, y, z), (0, -49, 0)) > 12 and not opaco_dd(x, y, z + 1) and (x, y, z + 1) not in S: S[x, y, z + 1] = ('catalisador', {})
GRITOS = 0
for gx, gy, gz in CID['sculk']:   # pool ancient_city/sculk: mancha + 1 a 3 shriekers
    c = (gz, gx, gy + 50 - 1)
    if c not in S: continue
    mancha(c)
    for _ in range(R.randint(1, 3)):
        a = (c[0] + R.randint(-2, 2), c[1] + R.randint(-2, 2), c[2] + R.randint(-1, 2))
        if a not in S and math.dist(a, (0, -49, 0)) > 12 and opaco_dd(a[0], a[1], a[2] - 1): S[a] = ('shrieker', {}); GRITOS += 1
print('sculk trocados', nm, 'shriekers', GRITOS)
SCULK = [c for c, v in S.items() if v[0] == 'sculk']

M.luz_ceu = lambda x, y, z: 0.0
M.LUZ.update(ceu=(0, 0, 0), tocha=(.50, .88, 1.0), ambiente=(.030, .032, .040), dia=1.0, quente=0)

# luz rebatida do fogo das almas na névoa: um ciano fraco que cai devagar em volta da fachada do portal (efeito de shader)
_luz0 = M.luz_rgb
def _luz_portal(x, y, z, sombra=1.0):
    b = _luz0(x, y, z, sombra)
    k = .16 * math.exp(-((x - .5) ** 2 + ((y + 3) * 1.6) ** 2 + ((z - 15) * .8) ** 2) / 120) * sombra
    return (b[0] + .40 * k, b[1] + .85 * k, b[2] + 1.0 * k)
M.luz_rgb = _luz_portal
M.montar_malha()
t = M.ler_png(os.path.join(M.BLK, 'sculk.png'))[:16].copy()
lum = t[..., :3].mean(-1); t[..., 3] = (lum >= np.percentile(lum, 98)).astype(np.float32)
PINTA = reg_tex('#pintas_sculk', t)
CAM = (2.5, -60.5, 21.5)   # no alto do muro esquerdo da entrada, olhando em diagonal para o centro
for (x, y, z) in SCULK:   # pintas que brilham: só perto da câmera e nas faces que dão para o ar
    if math.dist((x, y, z), CAM) > 75 or h3(x, y, z) < .4: continue
    for (dx, dy, dz) in NORM:
        if opaco_dd(x + dx, y + dy, z + dz): continue
        e = (.004 if dx else 1, .004 if dy else 1, .004 if dz else 1)
        particula(x + .5 + dx * .504, y + .5 + dy * .504, z + .5 + dz * .504, PINTA, 0, e3=e, brilho=.3 + .6 * h3(x, y, z + 9), recorte=True)
FA = tex('soul_fire_0')
for (x, y, z), (n, p) in list(S.items()):
    if n != 'fogo_alma': continue
    for g in (.785, -.785):
        particula(x + .5, y + .5, z + .6, FA, 0, e3=(1.2, .02, 1.25), giro=(0, 0, g), brilho=1.7, recorte=True)
LA = None
CH = tex('particle/flame')
for (x, y, z), (n, p) in list(S.items()):   # chama das velas acesas (as do centro já vêm acesas no NBT)
    if not n.startswith('vela_acesa'): continue
    particula(x + .5, y + .5, z + .48, CH, .16, esp=.01, brilho=2.4, recorte=True)
for (x, y, z), (n, p) in list(S.items()):   # vidro da lanterna das almas acende (o desenho do bloco sozinho sai apagado)
    if LA is None or n != 'soul_lantern': continue   # o corpo já acende sozinho
    zc = z + (.35 if p.get('hanging') == 'true' else .28)
    for g in (.785, -.785):
        particula(x + .5, y + .5, zc, LA, 0, e3=(.5, .02, .6), giro=(0, 0, g), brilho=3.2, recorte=True)
PO = [tex('particle/generic_%d' % k, np.array([.6, .9, 1.0], np.float32)) for k in (6, 7)]
for i in range(140):
    x, y, z = R.uniform(-20, 20), R.uniform(-44, 10), R.uniform(2, 20)
    if not opaco_dd(math.floor(x), math.floor(y), math.floor(z)): particula(x, y, z, PO[i % 2], .06, esp=.06, brilho=.45)
M.VOLUMES += [dict(tipo='poeira', min=[-20, -44, 2], max=[20, 10, 20], n=80)]

gerar(CAM, (82, 1.5, 1.5), lente=14, foco=58, fstop=1.6, sol_az=0, sol_el=60, nome='deepDark', astro=None,
      pos=dict(ceu=[.004, .006, .010], nuvens=False, astro=False, sombra_sol=False, sombra=0, bloom=1.4, saturacao=1.2,
               exposicao=5.6, final='dia', ganhos=[.97, 1.0, 1.06], halo=.8, halo_limiar=.5, halo_cor=[.45, .88, 1.0],
               nevoa=dict(cor=[.0025, .005, .009], ini=16, fim=105, forca=.9)))   # valores aprovados na v7 (antes só no pos.json da prévia)
