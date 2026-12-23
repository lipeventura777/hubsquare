# Deserto ao pôr do sol: templo em degraus com duas torres na frente e casas de vila do deserto.
# Regras das casas (village/desert do jogo): caixa de arenito liso, cantos de arenito, janelas como vãos na parede,
# porta de selva, teto plano de arenito cortado ou laje com ameias de laje nos cantos e no meio das bordas.
# Regras do templo (wiki): base 21 x 21 em degraus de arenito, arenito cortado na estrutura, faixa de arenito lavrado,
# duas torres na frente com faixas de terracota laranja e detalhe azul, entrada no meio, piso com rosa dos ventos.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])))
import motor as M
from motor import *

cubo('areia', 'sand'); cubo('arenito', ('sandstone_top', 'sandstone', 'sandstone_bottom'))
cubo('liso', 'sandstone_top'); cubo('cortado', ('sandstone_top', 'cut_sandstone'))
cubo('lavrado', ('sandstone_top', 'chiseled_sandstone')); cubo('laranja', 'orange_terracotta')
cubo('azul', 'blue_terracotta'); cubo('terracota', 'terracotta'); cubo('branca', 'white_terracotta')
def_bloco('laje_a', todos('sandstone_top'), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
def_bloco('escada_a', todos('sandstone_top'), forma='escada')
def_bloco('cacto', faces6(tex('cactus_top'), tex('cactus_side'), tex('cactus_bottom')), forma='caixa', caixa=(1 / 16, 1 / 16, 0, 15 / 16, 15 / 16, 1), recorte=True)
def_bloco('porta_baixo', todos('jungle_door_bottom'), forma='porta', recorte=True)
def_bloco('porta_cima', todos('jungle_door_top'), forma='porta', recorte=True)
def_bloco('tocha', todos('torch'), forma='tocha', recorte=True, luz=14)
for n in ('dead_bush', 'short_dry_grass', 'tall_dry_grass'): planta(n)
M.subsolo = lambda topo, prof: 'areia' if prof < 3 else 'arenito'
M.LUZ.update(ceu=(.80, .60, .44), dia=.6)   # luz de fim de tarde: céu alaranjado

# ---- dunas ----
X0, X1, Y0, Y1 = -140, 140, -10, 320
for x in range(X0, X1):
    for y in range(Y0, Y1):
        n = fbm(x / 34, y / 26)
        h = round(1 + 7 * n + 5 * max(0, fbm(x / 13 + 3, y / 9) - .45) * 2)
        h += round(max(0, y - 120) / 40 * 10 * fbm(x / 20, y / 20 + 5))
        if y < 50 and x > 0: h = round(1 + (h - 1) * min(1, max(y - 10, 0) / 40 + x / 120))   # dunas baixas perto da câmera
        if -40 < x < 8 and y < 46: h = min(h, 3)                       # chão da vila
        d_t = max(abs(x - 24) - 13, abs(y - 58) - 13, 0)
        if d_t < 14: h = round(2 + (h - 2) * suave(d_t / 14))   # chão do templo emendado nas dunas                         # chão do templo
        ALT[x, y] = h; TOPO[x, y] = 'areia'
        if h > 8 and fbm(x / 4, y / 4) > .62: TOPO[x, y] = 'arenito'

def chao(x, y): return ALT[x, y]

# ---- templo do deserto, pela peça do jogo (DesertPyramidPiece): 21 x 21 ----
# Corpo em degraus: a camada i (1 a 9) é um anel recuado i blocos. Torres de 5 x 5 nos cantos da frente com
# paredes até 9, topo cheio em 10 e escadas no meio de cada borda. Entrada baixa de 5 de largura no meio
# da frente, com porta de 1 x 2. Terracota laranja nas faces das torres e acima da porta; azul só no centro do piso.
N = 21; CX, CY = 24, 58
X0t, Y0t = CX - N // 2, CY - N // 2
B = 2   # chão do templo
for x in range(X0t, X0t + N):
    for y in range(Y0t, Y0t + N): pos(x, y, B - 1, 'arenito')
pos(CX, CY, B - 1, 'azul')
for i in range(1, 10):
    z = B - 1 + i; a0, a1 = X0t + i, X0t + N - 1 - i; b0, b1 = Y0t + i, Y0t + N - 1 - i
    for x in range(a0, a1 + 1):
        for y in range(b0, b1 + 1):
            if x in (a0, a1) or y in (b0, b1): pos(x, y, z, 'cortado' if i == 9 else 'arenito')
            else: INTERIOR.add((x, y, z))
def torre(x0):
    cxm = x0 + 2
    for z in range(B, B + 10):
        for x in range(x0, x0 + 5):
            for y in range(Y0t, Y0t + 5):
                if not (x in (x0, x0 + 4) or y in (Y0t, Y0t + 4)): INTERIOR.add((x, y, z)); continue
                m = 'arenito'
                if x in (x0, x0 + 4) and y in (Y0t, Y0t + 4): m = 'cortado'          # quinas de arenito cortado
                pos(x, y, z, m)
    for x in range(x0, x0 + 5):
        for y in range(Y0t, Y0t + 5): pos(x, y, B + 10, 'cortado')
    for (x, y, f) in ((cxm, Y0t, '+y'), (cxm, Y0t + 4, '-y'), (x0, Y0t + 2, '+x'), (x0 + 4, Y0t + 2, '-x')):
        pos(x, y, B + 10, 'escada_a', facing=f)
    # faces de fora: faixa laranja, losango laranja com arenito lavrado no meio, faixa de arenito cortado
    for (fx, fy, ux, uy) in ((0, 0, 1, 0), (0, 0, 0, 1) if x0 == X0t else (4, 0, 0, 1)):
        bx, by = x0 + fx, Y0t + fy
        for k in range(5):
            px, py = bx + ux * k, by + uy * k
            pos(px, py, B + 8, 'laranja'); pos(px, py, B + 9, 'cortado')
        mx, my = bx + ux * 2, by + uy * 2
        for (dk, dz, m) in ((0, 3, 'laranja'), (-1, 4, 'laranja'), (1, 4, 'laranja'), (0, 4, 'lavrado'), (0, 5, 'laranja'), (0, 1, 'laranja'), (0, 6, 'laranja')):
            pos(mx + ux * dk, my + uy * dk, B + dz, m)
torre(X0t); torre(X0t + N - 5)
for z in range(B, B + 5):   # entrada
    for x in range(CX - 2, CX + 3):
        for y in range(Y0t, Y0t + 5):
            if x in (CX - 2, CX + 2) or y in (Y0t, Y0t + 4) or z == B + 4: pos(x, y, z, 'cortado' if z == B + 4 else 'arenito')
            else: INTERIOR.add((x, y, z))
for z in (B, B + 1): del S[CX, Y0t, z]; INTERIOR.add((CX, Y0t, z))
for x in range(CX - 1, CX + 2): pos(x, Y0t, B + 3, 'laranja')
pos(CX, Y0t, B + 2, 'lavrado')
for x in range(CX - 2, CX + 3): pos(x, Y0t, B + 5, 'laje_a')

# ---- casas da vila do deserto ----
def casa(x0, y0, w, d, alt=3, porta=None, teto='laje', faixa=None):
    z0 = max(chao(x, y) for x in range(x0, x0 + w) for y in range(y0, y0 + d))
    for x in range(x0 - 1, x0 + w + 1):
        for y in range(y0 - 1, y0 + d + 1):
            for z in range(chao(x, y), z0): pos(x, y, z, 'areia')
    for x in range(x0, x0 + w):
        for y in range(y0, y0 + d):
            pos(x, y, z0 - 1, 'liso')
            canto = x in (x0, x0 + w - 1) and y in (y0, y0 + d - 1); borda = x in (x0, x0 + w - 1) or y in (y0, y0 + d - 1)
            for z in range(z0, z0 + alt):
                if not borda: INTERIOR.add((x, y, z)); continue
                janela = z == z0 + 1 and not canto and ((x - x0) % 3 == 2 or (y - y0) % 3 == 2)
                if janela: INTERIOR.add((x, y, z)); continue
                m = 'arenito' if canto else 'liso'
                if faixa and z == z0 + alt - 1 and not canto: m = faixa
                pos(x, y, z, m)
            if teto == 'cortado':   # teto de arenito cortado com ameias de laje
                pos(x, y, z0 + alt, 'cortado')
                if borda and (canto or (x - x0) % 2 == 0 and (y - y0) % 2 == 0): pos(x, y, z0 + alt + 1, 'laje_a')
            else:                   # teto de laje; nos cantos a parede termina em laje, como na casa pequena do jogo
                if canto: S[x, y, z0 + alt - 1] = ('laje_a', {})
                pos(x, y, z0 + alt - (0 if not canto else 0), 'laje_a')
    if porta:
        px, py = porta
        pos(px, py, z0, 'porta_baixo', eixo='x' if py in (y0, y0 + d - 1) else 'y'); pos(px, py, z0 + 1, 'porta_cima', eixo='x' if py in (y0, y0 + d - 1) else 'y')
        pos(px - 1, py - 1, z0 + 2, 'tocha')
casa(-15, 10, 6, 6, 3, porta=(-13, 10), teto='laje')
casa(-30, 18, 7, 7, 4, porta=(-27, 18), teto='cortado', faixa='laranja')
casa(-9, 30, 5, 5, 3, porta=(-7, 30), teto='laje', faixa='branca')
casa(-24, 38, 9, 6, 5, porta=(-20, 38), teto='cortado')

# ---- cactos e arbustos secos ----
for i in range(160):
    x = int(X0 + h2(i, 1.7) * (X1 - X0)); y = int(Y0 + h2(i, 4.1) * 200)
    if (x, y) not in ALT or (x, y, ALT[x, y]) in S or (x, y, ALT[x, y] - 1) in S: continue
    if X0t - 3 < x < X0t + N + 3 and Y0t - 3 < y < Y0t + N + 3: continue
    if -36 < x < 2 and 4 < y < 46: continue
    for z in range(ALT[x, y], ALT[x, y] + 1 + int(h2(x, y) * 3)): pos(x, y, z, 'cacto')
pos(5, 7, ALT[5, 7], 'cacto'); pos(5, 7, ALT[5, 7] + 1, 'cacto'); pos(5, 7, ALT[5, 7] + 2, 'cacto')

M.VOLUMES += [dict(tipo='poeira', min=[-25, 8, 5], max=[30, 60, 14], n=60)]   # poeira levada pelo vento por cima das dunas (o chão fica entre z 5 e 8)
montar_malha()
for (x, y), h in ALT.items():
    if (x, y, h) in S or (x, y, h - 1) in S or TOPO[x, y] != 'areia': continue
    q = h2(x * 2.7, y * 1.3)
    if q < .025: cruz(x, y, h, CRUZ['dead_bush'])
    elif q < .045: cruz(x, y, h, CRUZ['short_dry_grass'])
    elif q < .055: cruz(x, y, h, CRUZ['tall_dry_grass'])
for (x, y, t, e) in ((-2.4, 2.0, 'dead_bush', 1.3), (1.6, 2.6, 'tall_dry_grass', 1.2), (-3.6, 3.4, 'short_dry_grass', 1.0)):
    cruz(x, y, ALT[math.floor(x), math.floor(y)], CRUZ[t], e)

zc = ALT[-2, 6] + 1.62   # de pé no fim da vila: templo à direita, sol baixo à esquerda dele
gerar((-1.5, 6.5, zc), (97, 1.5, -26), lente=22, foco=50, fstop=.35, sol_az=2, sol_el=9, nome='deserto',
      pos=dict(ceu='por', nuvens=True, semente=9, flare=.15, raios=.6, raios_cor=[1.0, .80, .55], sombra=.55, bloom=.6, saturacao=1.2,
               nuvem_baixo=[.42, .22, .30], nuvem_topo=[.95, .55, .32],
               nevoa=dict(cor='ceu', ini=90, fim=420, forca=.55)))
