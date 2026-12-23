# Geodo de ametista, montado como o GeodeFeature do jogo (regras do feature amethyst_geode do jogo):
#   3..4 pontos de distribuição a 4..6 blocos da origem (outer_wall_distance), cada um com point_offset 1..2;
#   para cada bloco da caixa -16..16: s = soma de 1/sqrt(dist² + offset) + ruído*0,05, e as camadas por limite
#   1/sqrt(1,7) ar, 1/sqrt(2,2 + n/6) ametista (8,3% germinante), 1/sqrt(3,2 + n/6) calcita, 1/sqrt(4,2 + n/6) basalto liso.
#   Rachadura (95%): 3 pontos numa das 4 direções, com crack_point_offset 2 e tamanho 2 + sorteio/2 (+ n/6 se n > 3).
#   Cristais: 35% das ametistas germinantes ganham um broto (pequeno, médio, grande ou drusa) em cada face livre.
# O geodo nasce entre y -58 e 30 (height_range), então fica na ardósia profunda. A câmera está dentro da cavidade.
# Luz só dos cristais (drusa 5, broto grande 4, médio 2, pequeno 1), em roxo. O brilho e a névoa roxa são efeito de shader.
# Uso: blender -b --factory-startup -P cena_ametista.py -- <texturas> <saida> <largura> <amostras>
import sys, os, random
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .5
from motor import *

SEMENTE = int(os.environ.get('SEMENTE', '7'))
R = random.Random(SEMENTE)
cubo('ametista', 'amethyst_block', brilhante=True); cubo('germinante', 'budding_amethyst', brilhante=True); cubo('calcita', 'calcite')
cubo('basalto', 'smooth_basalt'); cubo('deepslate', ('deepslate_top', 'deepslate')); cubo('tufo', 'tuff')
CRISTAIS = [('small_amethyst_bud', 1), ('medium_amethyst_bud', 2), ('large_amethyst_bud', 4), ('amethyst_cluster', 5)]
M.LISO = 0
TXC = {n: tex(n) for n, _ in CRISTAIS}
M.LISO = .5
for n, l in CRISTAIS: def_bloco(n, [TXC[n]] * 6, forma='nada', luz=l)

# ---- o algoritmo do jogo ----
n = R.randint(3, 4)
PONTOS = [((R.randint(4, 6), R.randint(4, 6), R.randint(4, 6)), R.randint(1, 2)) for _ in range(n)]
d0 = n / 6
L_AR, L_IN, L_MEIO, L_FORA = 1 / math.sqrt(1.7), 1 / math.sqrt(2.2 + d0), 1 / math.sqrt(3.2 + d0), 1 / math.sqrt(4.2 + d0)
L_RACHA = 1 / math.sqrt(2 + R.random() / 2 + (d0 if n > 3 else 0))
racha = R.random() < .95
q = R.randint(0, 3); l = n * 2 + 1
RACHA = {0: [(l, 7, 0), (l, 5, 0), (l, 1, 0)], 1: [(0, 7, l), (0, 5, l), (0, 1, l)], 2: [(l, 7, l), (l, 5, l), (l, 1, l)]}.get(q, [(0, 7, 0), (0, 5, 0), (0, 1, 0)])
print('pontos', PONTOS, 'rachadura', racha, q)
G = {}; GERM = []; CAV = set()
for gx in range(-16, 17):
    for gy in range(-16, 17):
        for gz in range(-16, 17):
            rn = (vruido3(gx / 3.0, gy / 3.0, gz / 3.0) * 2 - 1) * .05 if 'vruido3' in dir(M) else (h3(gx, gy, gz) * 2 - 1) * .05
            s = sum(1 / math.sqrt((gx - p[0]) ** 2 + (gy - p[1]) ** 2 + (gz - p[2]) ** 2 + o) + rn for p, o in PONTOS)
            if s < L_FORA: continue
            c = (gx, gz, gy)   # motor: z para cima
            if s >= L_AR: G[c] = None; CAV.add(c); continue
            u = sum(1 / math.sqrt((gx - p[0]) ** 2 + (gy - p[1]) ** 2 + (gz - p[2]) ** 2 + 2) + rn for p in RACHA)
            if racha and u >= L_RACHA: G[c] = None; continue
            if s >= L_IN:
                if R.random() < .083:
                    G[c] = 'germinante'
                    if R.random() < .35: GERM.append(c)
                else: G[c] = 'ametista'
            elif s >= L_MEIO: G[c] = 'calcita'
            else: G[c] = 'basalto'
AR = {c for c, v in G.items() if v is None}
def solido(x, y, z):
    v = G.get((x, y, z), 'rocha')
    return v is not None
FACES = [((0, 0, 1), 'up'), ((0, 0, -1), 'down'), ((1, 0, 0), 'e'), ((-1, 0, 0), 'w'), ((0, 1, 0), 'n'), ((0, -1, 0), 's')]
CR = []
for c in GERM:
    nome, luz = R.choice(CRISTAIS)
    for (d, f) in FACES:
        a = (c[0] + d[0], c[1] + d[1], c[2] + d[2])
        if a in AR and a not in S: S[a] = (nome, {}); CR.append((a, d, nome))
print('ar', len(AR), 'germinantes com cristal', len(GERM), 'cristais', len(CR))

def opaco_g(x, y, z):
    b = S.get((x, y, z))
    if b: return M.BLOCOS[b[0]]['forma'] == 'cubo'
    return solido(x, y, z)
def bloco_g(x, y, z):
    b = S.get((x, y, z))
    if b: return b[0]
    v = G.get((x, y, z), 'rocha')
    if v is None: return None
    if v == 'rocha': return 'tufo' if fbm(x / 6 + .3, y / 6 + z / 9) > .62 else 'deepslate'
    return v
M.opaco = opaco_g; M.bloco = bloco_g
for c in AR:   # casca: todo bloco sólido que encosta no ar
    for (d, f) in FACES:
        a = (c[0] + d[0], c[1] + d[1], c[2] + d[2])
        if a not in AR and a not in S: S[a] = (bloco_g(*a), {})
M.luz_ceu = lambda x, y, z: 0.0
M.LUZ.update(ceu=(0, 0, 0), tocha=(.88, .72, 1.0), ambiente=(.045, .040, .060), dia=1.0, quente=0)
M.montar_malha()

# cristais: dois planos cruzados que contêm a direção da face; a ponta do desenho (v) aponta para fora
GIRO = {(0, 0, 1): (0, 0, 0), (0, 0, -1): (math.pi, 0, 0), (1, 0, 0): (0, math.pi / 2, 0), (-1, 0, 0): (0, -math.pi / 2, 0),
        (0, 1, 0): (-math.pi / 2, 0, 0), (0, -1, 0): (math.pi / 2, 0, 0)}
BRILHO = {'small_amethyst_bud': .25, 'medium_amethyst_bud': .35, 'large_amethyst_bud': .5, 'amethyst_cluster': .65}
for (x, y, z), d, nome in CR:
    for e3 in ((1, .01, 1), (.01, 1, 1)):
        particula(x + .5, y + .5, z + .5, TXC[nome], 0, e3=e3, giro=GIRO[d], brilho=BRILHO[nome], recorte=True)
PO = [tex('particle/generic_%d' % k, np.array([.85, .6, 1.0], np.float32)) for k in (6, 7)]
ARL = sorted(AR)
for i in range(70):
    x, y, z = ARL[int(h2(i, 4.4) * len(ARL))]
    particula(x + h2(i, 1.1), y + h2(i, 2.2), z + h2(i, 3.3), PO[i % 2], .04, esp=.04, brilho=.5)

# câmera: no ar mais longe do centro numa das pontas, olhando o meio da cavidade
cen = [sum(c[i] for c in CAV) / len(CAV) for i in range(3)]
def folga(c): return min(math.dist(c, b) for b in S if b not in AR) if False else 0
cand = [c for c in CAV if all((c[0] + a, c[1] + b, c[2] + e) in AR and (c[0] + a, c[1] + b, c[2] + e) not in S for a in (-1, 0, 1) for b in (-1, 0, 1) for e in (-1, 0, 1))]
RC = [sum(p[i] for p in RACHA) / 3 for i in (0, 2, 1)]   # centro da rachadura em coordenadas do motor
cam = max(cand, key=lambda c: math.dist(c, RC) - abs(c[2] - cen[2]) * 1.5)
cen = [(RC[i] * 2 + cen[i]) / 3 for i in range(3)]   # olha para a rachadura, onde as camadas aparecem
CAM = (cam[0] + .5, cam[1] + .5, cam[2] + .5)
dx, dy, dz = cen[0] - CAM[0], cen[1] - CAM[1], cen[2] - CAM[2]
yaw = math.degrees(math.atan2(-dx, dy)); pitch = 90 + math.degrees(math.atan2(dz, math.hypot(dx, dy)))
print('camera', CAM, 'centro', [round(v, 1) for v in cen], 'giro', round(pitch, 1), round(yaw, 1))
gerar(CAM, (pitch, 0, yaw), lente=12, foco=max(2.0, math.dist(CAM, cen)), fstop=.5, sol_az=0, sol_el=60, nome='ametista', astro=None,
      pos=dict(reflexo_raio=1.4, espelho=(.22, .7), ceu=[0, 0, 0], nuvens=False, astro=False, sombra_sol=False, sombra=0, bloom=.6, saturacao=.95, exposicao=3.4,
               final='dia', ganhos=[1.0, .95, 1.08], halo=.35, halo_limiar=.6, halo_cor=[.8, .5, 1.0],
               nevoa=dict(cor=[.012, .006, .020], ini=3, fim=30, forca=.5)))
