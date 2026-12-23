# Pântano com a cabana da bruxa (jar 26.3). A cabana segue a peça swamp_hut do jogo, bloco por bloco:
#   piso de tábua de abeto (1,1,1)-(5,1,7), teto (1,4,2)-(5,4,7), varanda (2,1,0)-(4,1,0), paredes, toras de carvalho nos 4 cantos
#   (0..3) e descendo até o chão (fillColumnDown), cercas na varanda e nas janelas, vaso com cogumelo vermelho, bancada e caldeirão,
#   beiral de escadas de abeto em volta (y 4). A altura vem da média do chão, que no pântano é a superfície da água.
# Árvore: swamp_oak (tronco reto 5 + 0..3, copa blob raio 3 altura 3, cipó em 25% dos lados das folhas), 2 ou 3 por chunk,
#   nasce em água de até 2 de fundo. Cores do bioma: grama #6a7039 / #4c763c (modificador swamp), folha #6a7039, água #617b64.
# Plantas: vitória-régia (patch_waterlily), orquídea azul (flower_swamp), grama, arbusto seco, cogumelos, cana, arbusto de vaga-lume,
#   capim marinho na água. A bruxa e o gato ficam de fora (o motor não desenha bichos).
# Uso: blender -b --factory-startup -P cena_pantano.py -- <texturas> <saida> <largura> <amostras>
import sys, os
AQUI = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, AQUI)
import motor as M
M.LISO = .8
from motor import *
import estruturas as E

C = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
G1, G2, FOL = C(0x6a7039), C(0x4c763c), C(0x6a7039)
def_bloco('grama', faces6(tex('grass_block_top', G1), tex('grass_block_side'), tex('dirt')))
def_bloco('grama2', faces6(tex('grass_block_top', G2), tex('grass_block_side'), tex('dirt')))
cubo('terra', 'dirt'); cubo('pedra', 'stone'); cubo('argila', 'clay'); cubo('lama', 'mud')
cubo('tronco', ('oak_log_top', 'oak_log'), eixo='z')
M.FOLHA_FURADA = True
cubo('folha', 'oak_leaves', FOL, recorte=True, folha_vaza=True)
M.FOLHA_FURADA = False   # furos da folha deixam a lua passar: raios recortados na névoa
cubo('caldeirao', ('cauldron_top', 'cauldron_side', 'cauldron_bottom'))
def_bloco('agua', todos('water_still', C(0x617b64) * .45), forma='caixa', caixa=(0, 0, 0, 1, 1, 14 / 16), agua=True)   # cor do bioma direto: o tom azul do agua() some com o verde turvo
M.subsolo = lambda topo, prof: 'terra' if prof <= 3 else 'pedra'
M.LISO = .3
for n in ('short_grass', 'blue_orchid', 'dead_bush', 'red_mushroom', 'brown_mushroom', 'sugar_cane', 'firefly_bush', 'seagrass'):
    planta(n, G2 if n in ('short_grass', 'seagrass') else None)
VINHA = tex('vine', FOL); LIRIO = tex('lily_pad', C(0x208030)); VASO = tex('flower_pot')
M.LISO = .8
M.AGUA_TRANSP = .12
R = __import__('random').Random(9)

# ---- terreno: chão no nível do mar, poças largas (surface_swamp) ----
X0, X1, Y0, Y1 = -110, 110, -8, 220
CX, CY = 0, 0
HX, HY = 3, 20   # cabana (canto da varanda)
for x in range(X0, X1):
    for y in range(Y0, Y1):
        n = fbm(x / 16 + 3.1, y / 16 - 1.7) + (fbm(x / 5, y / 5) - .5) * .25
        perto = math.hypot(x - CX, y - CY - 1)
        if perto < 4.5: n -= .4                                  # ilhota da câmera
        if HX - 9 <= x <= HX + 3 and HY - 3 <= y <= HY + 11: n += .35   # a cabana fica na água, sobre as estacas
        if math.hypot(x - CX, y - CY - 8) < 9 and perto >= 4.5: n += .3   # água aberta entre a ilhota e a cabana
        if n > .47:
            fundo = -1 - (1 if n > .6 else 0); ALT[x, y] = fundo
            TOPO[x, y] = 'argila' if fbm(x / 4 + 9, y / 4) > .62 else 'lama' if fbm(x / 6, y / 6 + 5) > .6 else 'terra'
            for z in range(fundo, 0): S[x, y, z] = ('agua', {})
        else:
            ALT[x, y] = 0   # chão na altura da água, como no jogo (grama em y 62 ao lado da água em y 62)
            TOPO[x, y] = 'grama2' if fbm(x / 9 + 2, y / 9 - 4) < .42 else 'grama'

# ---- cabana: os blocos do postProcess, nas coordenadas da peça ----
B = []
def caixa_(x0, y0, z0, x1, y1, z1, nome, **p):
    for gx in range(x0, x1 + 1):
        for gy in range(y0, y1 + 1):
            for gz in range(z0, z1 + 1): B.append([gx, gy, gz, nome, p])
caixa_(1, 1, 1, 5, 1, 7, 'spruce_planks'); caixa_(1, 4, 2, 5, 4, 7, 'spruce_planks'); caixa_(2, 1, 0, 4, 1, 0, 'spruce_planks')
caixa_(2, 2, 2, 3, 3, 2, 'spruce_planks'); caixa_(1, 2, 3, 1, 3, 6, 'spruce_planks'); caixa_(5, 2, 3, 5, 3, 6, 'spruce_planks')
caixa_(2, 2, 7, 4, 3, 7, 'spruce_planks')
for (x, z) in ((1, 2), (5, 2), (1, 7), (5, 7)): caixa_(x, 0, z, x, 3, z, 'oak_log', axis='y')
B.append([2, 3, 2, 'oak_fence', {}]); B.append([3, 3, 7, 'oak_fence', {}])
B = [b for b in B if (b[0], b[1], b[2]) not in ((1, 3, 4), (5, 3, 4), (5, 3, 5))]   # janelas (ar)
B += [[1, 2, 1, 'oak_fence', {}], [5, 2, 1, 'oak_fence', {}], [3, 2, 6, 'crafting_table', {}]]
caixa_(0, 4, 1, 6, 4, 1, 'spruce_stairs', facing='north'); caixa_(0, 4, 2, 0, 4, 7, 'spruce_stairs', facing='east')
caixa_(6, 4, 2, 6, 4, 7, 'spruce_stairs', facing='west'); caixa_(0, 4, 8, 6, 4, 8, 'spruce_stairs', facing='south')
J = dict(size=[7, 5, 9], blocos=B)
E.colocar(J, HX + 6, HY, 0, 180)   # giro 180: a varanda olha para a câmera
def local(gx, gy, gz): return HX + 6 - gx, HY + gz, gy
S[local(4, 2, 6)] = ('caldeirao', {})
for (gx, gz) in ((1, 2), (5, 2), (1, 7), (5, 7)):   # estacas até o chão
    x, y, _ = local(gx, 0, gz)
    for z in range(ALT[x, y], 0): S[x, y, z] = ('tronco', {})
VASO_P = local(1, 3, 5)

# ---- carvalhos do pântano ----
VINHAS = []
def carvalho(x, y):
    z0 = ALT[x, y]; h = 5 + R.randint(0, 3)
    for z in range(z0, z0 + h): S[x, y, z] = ('tronco', {})
    topo = z0 + h
    for i in range(0, -4, -1):   # blob: raio max(3 - 1 - i//2, 0) nas camadas topo+0..-3
        r = max(3 - 1 - int(i / 2), 0)
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                if abs(dx) == r and abs(dy) == r and (R.random() < .5 or i == 0): continue
                p = (x + dx, y + dy, topo + i - 1)
                if p not in S: S[p] = ('folha', {})
def cipos():
    for (x, y, z), (n, _) in list(S.items()):
        if n != 'folha': continue
        for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy, z) in S or R.random() >= .25: continue
            for k in range(1 + R.randint(0, 3)):   # leave_vine: desce até 4 blocos
                q = (x + dx, y + dy, z - k)
                if q in S or z - k < ALT.get((q[0], q[1]), 0): break
                VINHAS.append((q, (dx, dy)))
for cx in range(X0 // 16, X1 // 16):
    for cy in range(Y0 // 16, Y1 // 16 + 1):
        for _ in range(3 if R.random() < .1 else 2):
            x, y = cx * 16 + R.randint(0, 15), cy * 16 + R.randint(0, 15)
            if (x, y) not in ALT or ALT[x, y] < -1 or (x, y, ALT[x, y]) in S and S[x, y, ALT[x, y]][0] != 'agua': continue
            if math.hypot(x - CX, y - CY) < 6 or HX - 4 <= x <= HX + 11 and HY - 4 <= y <= HY + 13: continue
            if -6 < math.degrees(math.atan2(x - CX, y - CY)) < 14 and y < HY + 2: continue   # deixa a cabana à vista
            carvalho(x, y)
for (x, y) in ((-7, 6), (11, 9), (-12, 16), (16, 18), (-5, 27), (17, 31), (-14, 38), (-4, 13), (-9, 22), (-3, 33)): carvalho(x, y)   # moldura: corredor de árvores até a cabana
cipos()

M.LUZ.update(ceu=(.34, .42, .52), dia=.12, ambiente=(.008, .010, .013))
montar_malha()
print('SEM DESENHO', sorted(E.PULAR), 'cipos', len(VINHAS))
for ((x, y, z), (dx, dy)) in VINHAS:   # cipó colado no lado da folha, virado para ela
    e3 = (.02, 1, 1) if dx else (1, .02, 1)
    particula(x + .5 - dx * .47, y + .5 - dy * .47, z + .5, VINHA, 0, e3=e3)
x, y, z = VASO_P; cruz(x, y, z, CRUZ['red_mushroom'], .6)
NV = 0
for (x, y), h in ALT.items():
    d = math.hypot(x - CX, y - CY)
    if d > 120: continue
    if h <= -1:   # água: vitória-régia na superfície, capim no fundo
        if (x, y, 0) in S: continue
        q = h2(x * 1.9, y * 2.3)
        if q < .07 and d > 1.5:
            particula(x + .5, y + .5, -.1, LIRIO, 0, e3=(1, 1, .01), giro=(0, 0, math.pi / 2 * int(h2(y, x) * 4))); NV += 1
        elif q > .9 and d < 60: cruz(x, y, h, CRUZ['seagrass'])
        continue
    if (x, y, h) in S or (x, y, h - 1) in S: continue
    q = h2(x * 3.1, y * 1.7); dens = .3 * min(1, d / 6)
    if d < 7 and q > dens * .62: continue   # perto da lente só grama e orquídea
    if q < dens * .55: cruz(x, y, h, CRUZ['short_grass'])
    elif q < dens * .62: cruz(x, y, h, CRUZ['blue_orchid'])
    elif q < dens * .66: cruz(x, y, h, CRUZ['dead_bush'])
    elif q < dens * .69: cruz(x, y, h, CRUZ['brown_mushroom' if h2(y, x) < .5 else 'red_mushroom'], .7)
    elif q < dens * .72: cruz(x, y, h, CRUZ['firefly_bush'])
    elif q < dens * .74 and any(ALT.get((x + a, y + b), 1) <= -1 for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
        for k in range(1 + int(h2(x, y * 3) * 3)): cruz(x, y, h + k, CRUZ['sugar_cane'])
for (dx, dy, t) in ((-2.2, 2.4, 'blue_orchid'), (1.8, 2.0, 'blue_orchid'), (-1.2, 3.4, 'short_grass'), (2.4, 3.6, 'blue_orchid')):
    x, y = CX + dx, CY + dy; cruz(x, y, ALT[math.floor(x), math.floor(y)], CRUZ[t])
print('vitorias', NV)
VAGA = [tex('particle/generic_%d' % k, np.array([.85, 1.0, .45], np.float32)) for k in (0, 1)]
for i in range(170):   # vaga-lumes sobre a água e os arbustos, baixos para o reflexo aparecer
    d = 4 + (h2(i, 1.3) ** 1.2) * 38; a = math.radians(-50 + h2(i, 2.2) * 100)
    x = CX + math.sin(a) * d; y = CY + math.cos(a) * d
    particula(x, y, max(0, ALT.get((math.floor(x), math.floor(y)), 0)) + .25 + h2(i, 3.3) ** 1.5 * 2.6, VAGA[i % 2], .07 + h2(i, 4.4) * .05, esp=.07, brilho=7.0, recorte=True)
for i in range(60):   # nuvem de vaga-lumes rente à água na frente da cabana: é aí que o reflexo aparece
    x = CX - 6 + h2(i, 7.7) * 15; y = CY + 6 + h2(i, 8.8) * 13
    particula(x, y, .15 + h2(i, 9.9) ** 1.6 * 1.4, VAGA[i % 2], .07 + h2(i, 5.5) * .05, esp=.07, brilho=7.0, recorte=True)
M.VOLUMES += [dict(tipo='esporo', min=[-15, 4, 0], max=[20, 45, 5], n=50)]

zc = ALT[CX, CY] + 1.62
gerar((CX + .5, CY + .5, zc + .4), (87, 0, -4), lente=20, foco=22, fstop=.3, sol_az=-55, sol_el=50, nome='pantano', astro='moon/full_moon',
      pos=dict(reflexo_raio=1.4, agua_espelho=(.015, .01, .5), ceu_reflexo=[.03, .05, .04], ceu=[.016, .03, .026], estrelas=True, nuvens=False, semente=4, flare=0, raios=0, volume=.04, volume_caixa=[[-35, -4, -1], [35, 60, 7]], volume_aniso=.35, volume_cor=[.55, .85, .68], raios_cor=[.5, .66, .95], volume_forca=8, astro=True, astro_tam=.08, astro_brilho=.8, sombra=.88,
               sombra_cor=[.30, .45, .36], sol_cor=[.55, .68, .8], bloom=1.5, saturacao=1.0, exposicao=1.0, ganhos=[.86, 1.06, .9], reflexo=False, brilho_fonte=2.0,
               halo=1.4, halo_limiar=.55, halo_cor=[.75, 1.0, .35],
               rastro_sol=0, nevoa=dict(cor=[.012, .022, .016], ini=6, fim=90, forca=.85)))
