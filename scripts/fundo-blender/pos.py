# Pós das cenas: céu, nuvens, astro, sombra do sol, névoa por distância e a curva de cor final.
# Os parâmetros vêm do pos.json que a cena grava. Uso: blender -b --factory-startup -P pos.py -- <pasta> <saida.png>
import bpy, sys, os, math, json
import numpy as np

a = sys.argv[sys.argv.index('--') + 1:]
PASTA, SAIDA = a[0], a[1]
P = dict(ceu='dia', nuvens=True, astro=True, astro_tam=.3, sombra_sol=True, sombra=.5, nevoa=None,
         final='dia', exposicao=1.0, saturacao=1.25, bloom=.5, ganhos=[1.5, 1.2, 1.1], semente=5, nuvem_alt=150.0,
         estrelas=False, agua_alfa=None)
P.update(json.load(open(os.path.join(PASTA, 'pos.json'))))

def exr(p):
    im = bpy.data.images.load(p); w, h = im.size
    px = np.array(im.pixels[:], np.float32).reshape(h, w, 4)[::-1]
    bpy.data.images.remove(im); return px
B = exr(os.path.join(PASTA, 'base.exr'))
d = np.load(os.path.join(PASTA, 'cam.npz'))
H, W = B.shape[:2]; alfa = B[..., 3]
DIST = exr(os.path.join(PASTA, 'dist.exr'))[..., 0] / np.maximum(alfa, 1e-4) * 1000
ID = exr(os.path.join(PASTA, 'id.exr'))[..., 0] / np.maximum(alfa, 1e-4) if os.path.exists(os.path.join(PASTA, 'id.exr')) else np.zeros((H, W))
AGUA = (ID > .75) & (alfa > .5)
if P.get('reflexo_raio') and os.path.exists(os.path.join(PASTA, 'refl.exr')):   # reflexo por raio (material espelho), somado à cor
    B[..., :3] += exr(os.path.join(PASTA, 'refl.exr'))[..., :3] * P['reflexo_raio']

# sombra do sol: cor *= 1 - sombra*força
geo = B[..., :3].copy(); lit = None
if P['sombra_sol'] and os.path.exists(os.path.join(PASTA, 'sol.exr')):
    L = exr(os.path.join(PASTA, 'sol.exr'))
    lr = L[..., 0] / np.maximum(alfa, 1e-4)
    k = max(np.percentile(lr[alfa > .99], 99.5), lr.max() * .5, 1e-4)   # sol baixo: quase tudo na sombra não pode zerar a escala
    lit = np.clip(lr / k, 0, 1)
    # sombra fria: o azul cai menos que o vermelho (razão sombra/sol medida 0,31 / 0,41 / 0,56)
    sc_ = np.array(P.get('sombra_cor', [1, 1, 1])) * P['sombra']
    geo *= 1 - (1 - lit)[..., None] * sc_
    geo *= 1 + lit[..., None] * (np.array(P.get('sol_cor', [1, 1, 1])) - 1)   # face no sol puxa para o quente

# direção de cada pixel no mundo
sw = float(d['sensor']); sh = sw * H / W; f = float(d['lens'])
u = (np.arange(W) + .5) / W; v = (np.arange(H) + .5) / H
cx = (u - .5) * sw; cy = (.5 - v) * sh
dc = np.stack(np.broadcast_arrays(cx[None, :], cy[:, None], np.full((H, W), -f)), -1)
dw = dc @ d['R'].T; dw /= np.linalg.norm(dw, axis=-1, keepdims=True)
cima = dw[..., 2]; c = np.clip(cima, 0, 1); ds = d['dsol']
# cáusticas: a luz do sol que passa pela superfície ondulada desenha linhas claras no que está no sol (só debaixo d'água)
if P.get('causticas') and lit is not None:
    pw = d['loc'][None, None, :] + dw * DIST[..., None]; x_, y_ = pw[..., 0] / 1.7, pw[..., 1] / 1.7
    v_ = np.sin(x_ * 1.3 + np.sin(y_ * .9) * 1.6) + np.sin(y_ * 1.1 + np.sin(x_ * .7 + 1.3) * 1.6)
    ca = np.clip(1 - np.abs(v_) * .7, 0, 1) ** 5 * np.clip(1 - DIST / 70, 0, 1) * (alfa > .5)
    geo *= 1 + (ca * lit * P['causticas'])[..., None] * np.array([.8, 1.0, 1.0])

def degrade(zen, meio, hor, corte=.25):
    zen, meio, hor = map(np.array, (zen, meio, hor))
    t1 = np.clip((c - corte) / (1 - corte), 0, 1)[..., None] ** .7
    t2 = np.clip(c / corte, 0, 1); t2 = (t2 * t2 * (3 - 2 * t2))[..., None]
    return np.where((c > corte)[..., None], meio * (1 - t1) + zen * t1, hor * (1 - t2) + meio * t2)
# céus calibrados por fotos de referência do jogo (valores antes da curva de cor)
if P['ceu'] == 'dia':
    ceu = degrade([.045, .13, .62], [.10, .30, .82], [.30, .58, .96])
elif P['ceu'] == 'por':
    ceu = degrade([.025, .07, .34], [.07, .19, .50], [.85, .42, .16], .3)
    hz = np.array([ds[0], ds[1], 0]); hz /= np.linalg.norm(hz)
    perto = np.clip(dw @ hz, 0, 1) ** 3 * (1 - c) ** 2.5
    ceu = ceu + np.array([.75, .30, .06]) * perto[..., None]   # brilho do pôr do sol do lado do sol, como a cor de nascente do jogo
elif P['ceu'] == 'rosa':   # fim de tarde rosado da arte das cerejeiras: medido (243,186,219) no alto e (253,205,201) no horizonte
    ceu = degrade([.62, .45, .70], [.82, .58, .66], [.86, .56, .60], .35)
    hz = np.array([ds[0], ds[1], 0]); hz /= np.linalg.norm(hz)
    perto = np.clip(dw @ hz, 0, 1) ** 4 * (1 - c) ** 3
    ceu = ceu + np.array([.25, .16, .02]) * perto[..., None]
elif P['ceu'] == 'agua':   # debaixo d'água: claro em cima (a superfície), azul fundo no horizonte e embaixo
    ceu = degrade([.22, .70, .76], [.07, .36, .46], [.02, .17, .25], .2)   # oceano quente: turquesa
elif P['ceu'] == 'neblina':   # manhã enevoada do pântano: céu claro e lavado, quase sem azul
    ceu = degrade([.20, .27, .30], [.42, .50, .48], [.70, .74, .62], .3)
elif P['ceu'] == 'noite':
    ceu = degrade([.004, .007, .03], [.010, .018, .06], [.03, .05, .11])
else:   # cor chapada: Nether, cavernas, End
    ceu = np.broadcast_to(np.array(P['ceu'], np.float64), (H, W, 3)).copy()

if P['estrelas']:
    rng0 = np.random.default_rng(3)
    ang = np.arctan2(dw[..., 1], dw[..., 0]); el = np.arcsin(np.clip(cima, -1, 1))
    gx = np.floor(ang * 260).astype(np.int64); gy = np.floor(el * 260).astype(np.int64)
    hsh = ((gx * 73856093) ^ (gy * 19349663)) & 0xFFFF
    est = (hsh < 60) & (cima > .05)
    ceu = ceu + est[..., None] * .35
if P.get('via_lactea'):   # Via Láctea: faixa de estrelas densas e brilho difuso (efeito de shader)
    nv_ = np.array([.55, -.35, .76]); nv_ /= np.linalg.norm(nv_); dist_ = np.abs(dw @ nv_)
    az2 = np.arctan2(dw[..., 0], dw[..., 1]); el2 = np.arcsin(np.clip(cima, -1, 1))
    nuv_ = .55 + .45 * np.sin(az2 * 7 + np.sin(el2 * 9) * 2) * np.sin(el2 * 11 + az2 * 3)
    faixa_ = np.exp(-(dist_ / .13) ** 2) * nuv_ * (cima > 0)
    gx2 = np.floor(az2 * 420).astype(np.int64); gy2 = np.floor(el2 * 420).astype(np.int64)
    h2_ = ((gx2 * 83492791) ^ (gy2 * 2654435761)) & 0xFFFF
    ceu = ceu + (faixa_[..., None] * np.array([.035, .030, .055]) + ((h2_ < 900 * faixa_) * .22)[..., None]) * P['via_lactea']
if P.get('aurora'):   # aurora boreal: efeito de shader (não existe no jogo), cortinas que sobem de uma borda verde viva para o roxo
    az = np.arctan2(dw[..., 0], dw[..., 1]); el_ = np.arcsin(np.clip(cima, -1, 1)); aur = np.zeros((H, W, 3))
    for (e0, amp, fase, peso, larg) in P.get('aurora_faixas', ((.42, .08, 0.0, 1.0, 1.0), (.60, .06, 2.1, .55, .8))):
        borda = e0 + amp * np.sin(az * 2.3 + 1 + fase) + .035 * np.sin(az * 5.1 + fase * 2)
        dd = el_ - borda
        vert = np.where(dd < 0, np.exp(-(dd / .018) ** 2), np.exp(-dd / .22))
        fio = (.7 + .3 * np.sin(az * 38 + 4 * np.sin(az * 7 + fase) + el_ * 6)) ** 1.6 * (.55 + .45 * np.sin(az * 11 + 2 + fase)) * 1.5 + .5 * np.exp(-(dd / .012) ** 2)   # raios finos e a fita viva da borda
        jan = np.exp(-((az + .1 - fase * .1) / larg) ** 2)
        t_ = np.clip(dd / .28, 0, 1)[..., None]
        cor_ = np.array(P.get('aurora_base', [.12, 1.0, .45])) * (1 - t_) + np.array(P.get('aurora_topo', [.55, .18, .95])) * t_
        aur = aur + (vert * fio * jan * peso * (cima > 0))[..., None] * cor_
    ceu = ceu + aur * .40 * P['aurora']

# nuvens em bloco, arredondadas nos cantos, mais grossas no meio e finas na borda
nuv_cor = np.zeros((H, W, 3)); nuv_a = np.zeros((H, W))
if P['nuvens']:
    rng = np.random.default_rng(P['semente'])
    def ruido_mapa(n=256):
        m = np.zeros((n, n))
        for oit, peso in ((8, .6), (4, .28), (2, .12)):
            g = rng.random((n // oit + 2, n // oit + 2))
            xs = np.arange(n) / oit; i = xs.astype(int); f_ = xs - i; f_ = f_ * f_ * (3 - 2 * f_)
            a_ = g[i][:, i] * (1 - f_)[None, :] + g[i][:, i + 1] * f_[None, :]
            b_ = g[i + 1][:, i] * (1 - f_)[None, :] + g[i + 1][:, i + 1] * f_[None, :]
            m += peso * (a_ * (1 - f_)[:, None] + b_ * f_[:, None])
        m = (m - m.min()) / (m.max() - m.min())
        return np.clip((m - P.get('nuvem_corte', .50)) / .35, 0, 1)   # corte maior: menos nuvem
    MAPA_N = ruido_mapa(); NM = MAPA_N.shape[0]; TEXEL = 12.0; ARRED = .07
    def amostra(px_, py_):
        def arred(c_):
            cc = c_ / TEXEL + .5; i_ = np.floor(cc); f_ = cc - i_
            f_ = np.clip((f_ - (.5 - ARRED)) / (2 * ARRED), 0, 1); f_ = f_ * f_ * (3 - 2 * f_)
            return i_ + f_ - .5
        gx, gy = arred(px_), arred(py_)
        x0 = np.floor(gx).astype(int); y0 = np.floor(gy).astype(int); fx = gx - x0; fy = gy - y0
        g = lambda yy, xx: MAPA_N[yy % NM, xx % NM]
        return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy
    ALT_N, ESP = P['nuvem_alt'], 6.0
    camL = d['loc']
    BAIXO, TOPO = np.array(P.get('nuvem_baixo', [.36, .48, .68])), np.array(P.get('nuvem_topo', [.66, .82, .94]))
    LIM = 2600.0
    for r0 in range(0, H, 60):
        dv = dw[r0:r0 + 60]; up = dv[..., 2]; ok = up > .015
        if not ok.any(): continue
        t_lo = (ALT_N - ESP - camL[2]) / np.maximum(up, 1e-4); t_hi = (ALT_N + ESP - camL[2]) / np.maximum(up, 1e-4)
        achou = np.zeros(up.shape, bool); cor_r = np.zeros(up.shape + (3,)); a_r = np.zeros(up.shape)
        for kk in range(20):
            t = t_lo + (t_hi - t_lo) * (kk + .5) / 20
            p = camL + dv * t[..., None]
            nz = amostra(p[..., 0], p[..., 1])
            lim = np.clip(np.abs(p[..., 2] - ALT_N) / ESP, .001, .999) ** 8
            hit = ok & ~achou & (nz > lim * .5 + .25)
            if hit.any():
                s = np.clip((p[..., 2] - (ALT_N - ESP)) / (2 * ESP), 0, 1) ** .8; sm = 1 - s
                q = p + ds * 9; luz = 2 - amostra(q[..., 0], q[..., 1]) * sm
                q = p + ds * 18; luz -= amostra(q[..., 0], q[..., 1]) * sm
                vds = np.maximum(dv @ ds, 0)
                shd = (vds * .25 + .5 * s + .08) * luz
                k_ = np.clip((shd - .25) / 1.1, 0, 1)[..., None] ** 1.3
                col = BAIXO * (1 - k_) + TOPO * k_
                dist = np.hypot(p[..., 0] - camL[0], p[..., 1] - camL[1])
                rz = np.clip((LIM - dist) / LIM, 0, 1) ** .5
                col = ceu[r0:r0 + 60] * (1 - rz)[..., None] + col * rz[..., None]
                al = np.sqrt(np.clip(rz, 0, .75) * 1.3333)
                cor_r[hit] = col[hit]; a_r[hit] = al[hit]; achou |= hit
        nuv_cor[r0:r0 + 60] = cor_r; nuv_a[r0:r0 + 60] = a_r

# astro: textura do pacote num quadrado girado 40° (sunPathRotation)
astro = np.zeros((H, W, 3))
if P['astro'] and d['sol_tex'].shape[0] > 1:
    e1 = np.cross(ds, [0, 0, 1]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, ds)
    ang = math.radians(40); e1, e2 = e1 * math.cos(ang) + e2 * math.sin(ang), -e1 * math.sin(ang) + e2 * math.cos(ang)
    dd = np.maximum(dw @ ds, 1e-4); tam = P['astro_tam']
    sa = (dw @ e1) / dd; sb = (dw @ e2) / dd
    st = d['sol_tex']; n = st.shape[0]
    ix = np.clip(((sa / tam + 1) / 2 * n).astype(int), 0, n - 1); iy = np.clip(((1 - (sb / tam + 1) / 2) * n).astype(int), 0, n - 1)
    dentro = (np.abs(sa) < tam) & (np.abs(sb) < tam) & (dw @ ds > 0)
    astro = np.where(dentro[..., None], st[iy, ix, :3] * st[iy, ix, 3:4], 0) * P.get('astro_brilho', 1.0)

fundo = ceu + astro
fundo = fundo * (1 - nuv_a[..., None]) + nuv_cor * nuv_a[..., None]
# névoa por distância, como a do jogo (começa em ini, cobre tudo em fim)
NEVT = np.zeros(DIST.shape, np.float32)
if P['nevoa']:
    nv = P['nevoa']; t = np.clip((DIST - nv['ini']) / (nv['fim'] - nv['ini']), 0, 1); t = t * t * (3 - 2 * t)
    t = t * nv.get('forca', 1.0); NEVT = t
    cn = np.array(nv['cor']) if nv['cor'] != 'ceu' else None
    alvo = cn if cn is not None else ceu
    geo = geo * (1 - t[..., None]) + (alvo * alfa[..., None] if cn is None else alvo * alfa[..., None]) * t[..., None]
gcolor = geo + (1 - alfa)[..., None] * fundo
# reflexo na água: o céu (com nuvens e sol) espelhado na linha do horizonte de cada coluna, com Fresnel.
# Mistura pela fração de água do pixel, para a borda desfocada das plantas não ganhar contorno.
if AGUA.any() and P.get('reflexo', True):
    fres = np.clip((.04 + .96 * (1 - np.abs(cima)) ** 5) * 1.6 + .25, 0, .85)
    rh = np.argmin(np.abs(cima), 0)                     # linha do horizonte em cada coluna
    rr = np.clip(2 * rh[None, :] - np.arange(H)[:, None], 0, H - 1)
    espelho = fundo[rr, np.arange(W)[None, :]]
    pa = np.clip(ID, 0, 1) * (alfa > .5) * P.get('reflexo_forca', .8)
    gcolor = gcolor * (1 - (fres * pa)[..., None]) + espelho * (fres * pa)[..., None]
# rastro do sol na água: faixa de cintilação embaixo do sol, abrindo para perto da câmera
if AGUA.any() and P.get('rastro_sol', 0) and float(d['sol_tela'][2]) > 0:
    sx_ = float(d['sol_tela'][0]) * W
    rh_ = np.argmin(np.abs(cima), 0)[None, :]; yy_ = np.arange(H)[:, None]; xx_ = np.arange(W)[None, :]
    baixo = np.clip((yy_ - rh_) / (H * .5), 0, 1)
    faixa = np.exp(-((xx_ - sx_) / (W * (.015 + .09 * baixo))) ** 2) * (yy_ > rh_)
    rng = np.random.default_rng(3); ci = rng.random((H // 2 + 1, W // 6 + 1))
    ci = np.repeat(np.repeat(ci, 2, 0), 6, 1)[:H, :W]   # cintilação em tracinhos deitados, como ondinhas
    ci = np.where(ci > .78, 1.0, .18)
    pa_ = np.clip(ID, 0, 1) * (alfa > .5)
    gcolor = gcolor + (faixa * ci * pa_ * (1 - .45 * baixo))[..., None] * np.array(P.get('rastro_cor', [1.0, .86, .7])) * P['rastro_sol']
gcolor *= P['exposicao']

def borrar(img, r):
    out = img.copy()
    for _ in range(3):
        for eixo in (0, 1):
            c_ = np.cumsum(np.pad(out, [(r + 1, r) if i == eixo else (0, 0) for i in range(out.ndim)], mode='edge'), axis=eixo)
            sl = lambda s, e: tuple(slice(s, e) if i == eixo else slice(None) for i in range(out.ndim))
            n_ = out.shape[eixo]
            out = (c_[sl(2 * r + 1, 2 * r + 1 + n_)] - c_[sl(0, n_)]) / (2 * r + 1)
    return out
if os.path.exists(os.path.join(PASTA, 'vol.exr')):   # raios de luz de verdade: névoa iluminada pelo sol
    VOL = borrar(exr(os.path.join(PASTA, 'vol.exr'))[..., :3], 2)   # tira o grão do volume
    gcolor = gcolor + VOL * np.array(P.get('volume_cor', [1.0, .9, .75])) * P.get('volume_forca', 1.0)
if P.get('halo'):   # névoa de caverna iluminada pelas luzes de bloco: brilho largo em volta das fontes, mais forte dentro da névoa
    fonte = np.clip(gcolor.max(-1, keepdims=True) - P.get('halo_limiar', .6), 0, None) * gcolor
    hl = borrar(fonte, max(2, int(.025 * W))) + .6 * borrar(fonte, max(2, int(.07 * W)))
    gcolor = gcolor + hl * np.array(P.get('halo_cor', [.5, .9, 1.0])) * P['halo'] * (.4 + .6 * NEVT)[..., None]
bl = borrar(gcolor, max(2, int(.02 * W * .55)))
if P['final'] == 'nether':   # final do Nether: ganhos e bloom, sem curva
    cor = gcolor * np.array(P['ganhos']) + bl * bl.mean(-1, keepdims=True) * P['bloom']
    cor = np.clip(cor, 0, 1)
else:
    cor = gcolor * np.array(P['ganhos'])
    spx, spy, spz = d['sol_tela']; asp = W / H
    if P['astro'] and P['ceu'] in ('dia', 'por', 'rosa', 'neblina') and spz > 0 and 0 <= spx <= 1 and 0 <= spy <= 1:
        px, py = int(spx * W), int((1 - spy) * H)
        jan = alfa[max(0, py - 4):py + 5, max(0, px - 4):px + 5]
        vis = float((jan < .01).mean()) if jan.size else 0
        borda = min(spx, 1 - spx, spy, 1 - spy); vis *= np.clip(borda / .2, 0, 1) ** 2 * (3 - 2 * np.clip(borda / .2, 0, 1))
        LF = [(-1, .4, (1, 1, .9, .15)), (-1, .6, (.9, 1, .7, .15)), (-1, .5, (1, .7, 0, .15)), (-1, .7, (.9, .1, 0, .15)),
              (.99, .4, (.2, .06, .6, .4)), (.49, .5, (.4, .03, 1, .2)), (.39, .02, (.4, .9, .9, 1)), (.45, .01, (.4, .4, 1, 1)),
              (.20, .03, (.3, .4, 1, 1)), (-.10, .05, (1.5, .85, .45, .3)), (-.19, .01, (1.3, .8, .4, .5)), (.20, .1, (1.3, 1, 1, .4)), (.40, .1, (1, 1, 1, .1))]
        uu, vv = np.meshgrid(u, 1 - v)
        for (p_, tam, cc) in LF:
            lx = .5 + (.5 - spx) * p_; ly = .5 + (.5 - spy) * p_
            dx = (uu - lx) * asp; dy = vv - ly
            if not (np.abs(dx) + np.abs(dy) < tam * 2).any(): continue
            dist = np.sqrt(dx * dx + dy * dy); q = np.maximum(tam - dist, 0)
            t = np.clip(q / tam, 0, 1); sm = t * t * (3 - 2 * t)
            cor += (np.array(cc[:3]) * cc[3] * vis * (.35 if p_ < 0 else 1) * P.get('flare', 1.0))[None, None] * sm[..., None]
    cor += bl * bl.mean(-1, keepdims=True) * P['bloom']
    # raios de sol: borrão radial do céu claro a partir do sol
    if P.get('raios', 0) and spz > 0:
        sxp, syp = spx * W, (1 - spy) * H
        luzc = np.clip(((1 - alfa)[..., None] * fundo).mean(-1) - P.get('raios_limiar', .35), 0, None)   # de noite o limiar desce para a lua gerar raios
        yy, xx = np.mgrid[0:H:2, 0:W:2].astype(np.float32)
        acc = np.zeros(yy.shape, np.float32); NR = 48
        for i in range(NR):
            t = i / NR * .85
            sx_ = np.clip((xx + (sxp - xx) * t).astype(int), 0, W - 1); sy_ = np.clip((yy + (syp - yy) * t).astype(int), 0, H - 1)
            acc += luzc[sy_, sx_] * (.965 ** i)
        acc /= NR
        acc = np.repeat(np.repeat(acc, 2, 0), 2, 1)[:H, :W]
        cor += acc[..., None] * np.array(P.get('raios_cor', [1.0, .85, .6])) * P['raios']
    # raios debaixo d'água: feixes que descem da superfície, cortados pelo que fica no caminho (algas, monumento)
    if P.get('raios_agua', 0):
        sxp, syp = spx * W, (1 - spy) * H
        yy, xx = np.mgrid[0:H:2, 0:W:2].astype(np.float32)
        ang = np.arctan2(xx - sxp, yy - syp); rng_ = np.random.default_rng(P.get('semente', 5))
        fe = sum(np.sin(ang * k + rng_.uniform(0, 6.3)) * a_ for k, a_ in ((23, .5), (41, .35), (67, .25), (103, .2)))
        fonte = (1 - alfa[::2, ::2]) * np.clip(fe, 0, None) * np.clip(1 - yy / H * 1.4, 0, 1)
        acc = np.zeros(yy.shape, np.float32); NR = 64
        for i in range(NR):
            t = i / NR * .9
            sx_ = np.clip(((xx + (sxp - xx) * t) / 2).astype(int), 0, xx.shape[1] - 1); sy_ = np.clip(((yy + (syp - yy) * t) / 2).astype(int), 0, yy.shape[0] - 1)
            acc += fonte[sy_, sx_] * (.985 ** i)
        acc /= NR; acc = np.repeat(np.repeat(acc, 2, 0), 2, 1)[:H, :W]
        cor += acc[..., None] * np.array(P.get('raios_cor', [.6, .9, 1.0])) * P['raios_agua']
    cor = np.power(np.maximum(cor, 0), 1.4) * (15 * .7 * .8)
    A, Bc, C, D, E, F_ = .2, .5, .1, .2, .02, .3
    u2 = lambda x: ((x * (A * x + C * Bc) + D * E) / (x * (A * x + Bc) + D * F_)) - E / F_
    cor = np.clip(u2(cor) / u2(13.134), 0, 1)
lum_ = (cor @ np.array([.299, .587, .114]))[..., None]
cor = np.clip(lum_ + (cor - lum_) * P['saturacao'], 0, 1)

im = bpy.data.images.new('final', W, H, alpha=False)
im.pixels.foreach_set(np.concatenate([cor, np.ones((H, W, 1))], -1)[::-1].astype(np.float32).ravel())
im.filepath_raw = SAIDA; im.file_format = 'PNG'; im.save()
# a cópia que entra no app: JPG (a de PNG fica para a folha de comparação)
im.file_format = 'JPEG'; im.save(filepath=os.path.splitext(SAIDA)[0] + '.jpg', quality=int(os.environ.get('JPG_QUALIDADE', '86')), save_copy=True)
y8 = cor * 255; lum = y8 @ np.array([.299, .587, .114])
mx, mn = y8.max(-1), y8.min(-1); sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
print('MEDIDAS brilho', round(float(np.median(lum))), 'contraste', round(float(np.percentile(lum, 98) - np.percentile(lum, 2))),
      'saturacao', round(float(sat.mean()), 2), 'quente', round(float((y8[..., 0] > y8[..., 2]).mean()) * 100), '%')
# camada animada: câmera, pontos de origem visíveis, mapa de profundidade e mapa de luz pequenos
_em = os.path.join(PASTA, 'emissores.json'); _cam = os.path.join(PASTA, 'camera.json')
if os.path.exists(_cam):
    cj = json.load(open(_cam)); vis = []
    for e in (json.load(open(_em)) if os.path.exists(_em) else []):
        u, v, dd = e[:3]
        px_, py_ = min(int(u * W), W - 1), min(int(v * H), H - 1)
        if 0 <= px_ and 0 <= py_ and (alfa[py_, px_] < .5 or dd <= DIST[py_, px_] + 3): vis.append([e[4], e[5], e[6], e[3]])
    cj['emissores'] = vis
    cj['cor'] = '#%02x%02x%02x' % tuple(int(round(x * 255)) for x in cor.reshape(-1, 3).mean(0))   # cor de base enquanto a imagem carrega
    base_ = os.path.splitext(SAIDA)[0]
    json.dump(cj, open(base_ + '.json', 'w'))
    # O alfa leva o mesmo valor e o Blender multiplica os dois: o PNG guarda o quadrado de a. O app conta com isso (valorDoMapa).
    def salvar_cinza(a, arq):
        h_, w_ = a.shape
        im_ = bpy.data.images.new('m', w_, h_, alpha=False)
        im_.pixels.foreach_set(np.repeat(a[::-1, :, None], 4, 2).astype(np.float32).ravel())
        im_.filepath_raw = arq; im_.file_format = 'PNG'; im_.save()
    k_ = 4
    prof = np.where(alfa > .5, DIST, 1e4)[::k_, ::k_]
    salvar_cinza(np.clip(np.log(np.maximum(prof, .5) / .5) / np.log(2000), 0, 1), base_ + '_prof.png')   # d = .5 * 2000^v
    salvar_cinza(np.clip(lum[::k_, ::k_] / 255, 0, 1), base_ + '_luz.png')
    print('CAMADA', len(vis), 'emissores')
