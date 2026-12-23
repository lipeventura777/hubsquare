# Põe na cena as estruturas do próprio jogo (NBT de data/minecraft/structure, convertidas por nbt2json.js).
# Jogo: x leste, y para cima, z sul. Motor: x direita, y frente, z para cima. Por isso (gx, gy, gz) -> (gx, -gz, gy).
import json, math
import numpy as np
import motor as M
from motor import tex, todos, faces6, def_bloco, cubo, planta, pos, S, INTERIOR, CRUZ

DIR = {'north': '+y', 'south': '-y', 'east': '+x', 'west': '-x'}
GIRO = ['north', 'east', 'south', 'west']   # rot=90 gira no sentido horário visto de cima
PULAR = set()   # blocos do jogo sem desenho no motor (móveis de dentro das casas)

def ler(arq): return json.load(open(arq, encoding='utf-8'))

def _madeira(m):   # escada, laje, cerca, porta e tábuas de uma madeira
    pl = m + '_planks'
    if m + '_tabua' in M.BLOCOS: return
    cubo(m + '_tabua', pl)
    def_bloco(m + '_escada', todos(pl), forma='escada')
    def_bloco(m + '_laje', todos(pl), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
    def_bloco(m + '_laje_t', todos(pl), forma='caixa', caixa=(0, 0, .5, 1, 1, 1))
    def_bloco(m + '_cerca', todos(pl), forma='cerca')
    def_bloco(m + '_porta_baixo', todos(m + '_door_bottom'), forma='porta', recorte=True)
    def_bloco(m + '_porta_cima', todos(m + '_door_top'), forma='porta', recorte=True)
    for e in 'xyz': cubo(m + '_tronco_' + e, (m + '_log_top', m + '_log'), eixo=e)
    cubo(m + '_lenho', m + '_log')
    for e in 'xyz': cubo(m + '_desc_' + e, ('stripped_' + m + '_log_top', 'stripped_' + m + '_log'), eixo=e)

def _pedra(nome, png):
    if nome in M.BLOCOS: return
    cubo(nome, png)
    def_bloco(nome + '_laje', todos(png if isinstance(png, str) else png[0]), forma='caixa', caixa=(0, 0, 0, 1, 1, .5))
    def_bloco(nome + '_laje_t', todos(png if isinstance(png, str) else png[0]), forma='caixa', caixa=(0, 0, .5, 1, 1, 1))
    def_bloco(nome + '_escada', todos(png if isinstance(png, str) else png[0]), forma='escada')

def girar_dir(d, rot): return GIRO[(GIRO.index(d) + rot // 90) % 4] if d in GIRO else d

def traduzir(nome, p, rot):
    """Nome do jogo + propriedades -> (bloco do motor, props) ou None."""
    fac = DIR.get(girar_dir(p.get('facing', 'north'), rot), '+y')
    for m in ('acacia', 'oak', 'spruce', 'birch', 'jungle', 'dark_oak', 'cherry', 'mangrove'):
        if nome.startswith(m + '_') or nome.startswith('stripped_' + m + '_'):
            _madeira(m); resto = nome.replace('stripped_', '')[len(m) + 1:]
            eixo = p.get('axis', 'y'); eixo = {'y': 'z', 'x': 'x' if rot % 180 == 0 else 'y', 'z': 'y' if rot % 180 == 0 else 'x'}[eixo]
            if resto == 'planks': return m + '_tabua', {}
            if resto == 'stairs': return m + '_escada', dict(facing=fac, half='t' if p.get('half') == 'top' else 'b')
            if resto == 'slab':
                t = p.get('type', 'bottom'); return (m + '_tabua' if t == 'double' else m + '_laje_t' if t == 'top' else m + '_laje'), {}
            if resto in ('fence',): return m + '_cerca', {}
            if resto == 'door':
                e = 'x' if fac in ('+y', '-y') else 'y'
                return (m + '_porta_cima' if p.get('half') == 'upper' else m + '_porta_baixo'), dict(eixo=e)
            if resto == 'log': return (m + '_desc_' if nome.startswith('stripped') else m + '_tronco_') + eixo, {}
            if resto == 'wood': return (m + '_lenho'), {}
            return None
    if nome.endswith('terracotta') and 'glazed' not in nome:
        _pedra(nome, nome); return nome, {}
    simples = {'smooth_stone': 'smooth_stone', 'cobblestone': 'cobblestone', 'dirt': 'dirt', 'clay': 'clay',
               'bookshelf': ('oak_planks', 'bookshelf'), 'stone_bricks': 'stone_bricks', 'mossy_stone_bricks': 'mossy_stone_bricks',
               'cracked_stone_bricks': 'cracked_stone_bricks', 'prismarine': 'prismarine', 'prismarine_bricks': 'prismarine_bricks',
               'dark_prismarine': 'dark_prismarine', 'sandstone': ('sandstone_top', 'sandstone', 'sandstone_bottom'),
               'stone': 'stone', 'gravel': 'gravel', 'sand': 'sand', 'snow_block': 'snow', 'packed_ice': 'packed_ice',
               'deepslate_bricks': 'deepslate_bricks', 'deepslate_tiles': 'deepslate_tiles', 'cobbled_deepslate': 'cobbled_deepslate',
               'polished_deepslate': 'polished_deepslate', 'chiseled_deepslate': 'chiseled_deepslate', 'gray_wool': 'gray_wool',
               'cracked_deepslate_bricks': 'cracked_deepslate_bricks', 'cracked_deepslate_tiles': 'cracked_deepslate_tiles',
               'polished_basalt': ('polished_basalt_top', 'polished_basalt_side'), 'smooth_basalt': 'smooth_basalt',
               'yellow_glazed_terracotta': 'yellow_glazed_terracotta', 'orange_glazed_terracotta': 'orange_glazed_terracotta',
               'hay_block': ('hay_block_top', 'hay_block_side'), 'melon': ('melon_top', 'melon_side'),
               'crafting_table': ('crafting_table_top', 'crafting_table_front', 'oak_planks'), 'barrel': ('barrel_top', 'barrel_side', 'barrel_bottom'),
               'white_wool': 'white_wool', 'mossy_cobblestone': 'mossy_cobblestone', 'sculk': 'sculk', 'soul_sand': 'soul_sand',
               'blue_ice': 'blue_ice', 'snow': 'snow'}
    simples.update({'yellow_wool': 'yellow_wool', 'bricks': 'bricks', 'white_terracotta': 'white_terracotta'})
    if nome in simples: _pedra(nome, simples[nome]); return nome, {}
    if nome.endswith('_leaves'):
        k = 'f_' + nome
        if k not in M.BLOCOS: cubo(k, nome, M.FOLHA_T if nome in ('oak_leaves', 'jungle_leaves', 'dark_oak_leaves') else None, folha=True)
        return k, {}
    if nome == 'sea_lantern':
        if nome not in M.BLOCOS: cubo(nome, 'sea_lantern', luz=15, fonte=.9)
        return nome, {}
    if nome in ('smooth_stone_slab', 'cobblestone_slab', 'stone_brick_slab', 'prismarine_slab', 'dark_prismarine_slab', 'prismarine_brick_slab',
                'sandstone_slab', 'deepslate_brick_slab', 'deepslate_tile_slab', 'cobbled_deepslate_slab', 'polished_deepslate_slab'):
        base = {'smooth_stone_slab': ('smooth_stone', 'smooth_stone'), 'cobblestone_slab': ('cobblestone', 'cobblestone'),
                'stone_brick_slab': ('stone_bricks', 'stone_bricks'), 'prismarine_slab': ('prismarine', 'prismarine'),
                'dark_prismarine_slab': ('dark_prismarine', 'dark_prismarine'), 'prismarine_brick_slab': ('prismarine_bricks', 'prismarine_bricks'),
                'sandstone_slab': ('sandstone', ('sandstone_top', 'sandstone', 'sandstone_bottom')),
                'deepslate_brick_slab': ('deepslate_bricks', 'deepslate_bricks'), 'deepslate_tile_slab': ('deepslate_tiles', 'deepslate_tiles'),
                'cobbled_deepslate_slab': ('cobbled_deepslate', 'cobbled_deepslate'), 'polished_deepslate_slab': ('polished_deepslate', 'polished_deepslate')}[nome]
        _pedra(*base); t = p.get('type', 'bottom')
        return (base[0] if t == 'double' else base[0] + ('_laje_t' if t == 'top' else '_laje')), {}
    if nome.endswith('_stairs'):
        b = {'cobblestone_stairs': ('cobblestone', 'cobblestone'), 'stone_brick_stairs': ('stone_bricks', 'stone_bricks'),
             'prismarine_stairs': ('prismarine', 'prismarine'), 'dark_prismarine_stairs': ('dark_prismarine', 'dark_prismarine'),
             'prismarine_brick_stairs': ('prismarine_bricks', 'prismarine_bricks'), 'deepslate_brick_stairs': ('deepslate_bricks', 'deepslate_bricks'),
             'deepslate_tile_stairs': ('deepslate_tiles', 'deepslate_tiles'), 'cobbled_deepslate_stairs': ('cobbled_deepslate', 'cobbled_deepslate'),
             'polished_deepslate_stairs': ('polished_deepslate', 'polished_deepslate'), 'sandstone_stairs': ('sandstone', ('sandstone_top', 'sandstone', 'sandstone_bottom')),
             'mossy_cobblestone_stairs': ('mossy_cobblestone', 'mossy_cobblestone')}.get(nome)
        if b: _pedra(*b); return b[0] + '_escada', dict(facing=fac, half='t' if p.get('half') == 'top' else 'b')
    if nome in ('glass_pane', 'iron_bars') or nome.endswith('stained_glass_pane'):
        png = 'iron_bars' if nome == 'iron_bars' else nome.replace('_pane', '')
        k = 'v_' + nome
        if k not in M.BLOCOS: def_bloco(k, faces6(tex(png), tex(png)), forma='vidraca', recorte=True)
        ew = p.get('east') == 'true' or p.get('west') == 'true'
        e = 'x' if ew else 'y'
        if rot % 180: e = 'y' if e == 'x' else 'x'
        return k, dict(eixo=e)
    if nome in ('torch', 'wall_torch'):
        if 'tocha' not in M.BLOCOS: def_bloco('tocha', todos('torch'), forma='tocha', recorte=True, luz=14)
        return 'tocha', {}
    if nome in ('lantern', 'soul_lantern'):
        if nome not in M.BLOCOS: def_bloco(nome, todos(nome), forma='lanterna', recorte=True, luz=15 if nome == 'lantern' else 10)
        return nome, {}
    if nome == 'cobblestone_wall':
        if 'muro_pedregulho' not in M.BLOCOS: def_bloco('muro_pedregulho', todos('cobblestone'), forma='cerca')
        return 'muro_pedregulho', {}
    if nome == 'dirt_path':
        if 'caminho' not in M.BLOCOS: def_bloco('caminho', faces6(tex('dirt_path_top'), tex('dirt_path_side'), tex('dirt')), forma='caixa', caixa=(0, 0, 0, 1, 1, 15 / 16))
        return 'caminho', {}
    if nome == 'farmland':
        if 'cultivo' not in M.BLOCOS: def_bloco('cultivo', faces6(tex('farmland_moist'), tex('dirt')), forma='caixa', caixa=(0, 0, 0, 1, 1, 15 / 16))
        return 'cultivo', {}
    if nome == 'water': return 'agua', {}
    PULAR.add(nome); return None

PLANTAS = {'short_grass': ('short_grass', True), 'poppy': ('poppy', False), 'dandelion': ('dandelion', False), 'acacia_sapling': ('acacia_sapling', False)}

def colocar(est, x0, y0, z0, rot=0, grama=None, cultivos=None, plantas=None):
    """Põe a estrutura com o canto (0,0,0) do NBT em (x0, y0, z0) do motor. rot em 0/90/180/270.
    grama: função (x, y, z) chamada no lugar de grass_block (o terreno da cena decide). cultivos/plantas: listas que recebem posições."""
    X, Y, Z = est['size']
    cheio = {(b[0], b[1], b[2]) for b in est['blocos'] if b[3] not in PLANTAS and b[3] not in ('tall_grass', 'wheat')}
    for gx in range(X):   # ar coberto por telhado = dentro da casa (a luz do céu não entra)
        for gz in range(Z):
            topo = max((gy for gy in range(Y) if (gx, gy, gz) in cheio), default=-1)
            for gy in range(1, topo):
                if (gx, gy, gz) in cheio: continue
                a, b = gx, gz
                for _ in range((rot // 90) % 4): a, b = -b, a
                INTERIOR.add((x0 + a, y0 - b, z0 + gy))
    for gx, gy, gz, nome, p in est['blocos']:
        a, b = gx, gz
        for _ in range((rot // 90) % 4): a, b = -b, a   # giro horário de 90° visto de cima (z do jogo para baixo na tela)
        x, y, z = x0 + a, y0 - b, z0 + gy
        if nome == 'grass_block':
            if grama: grama(x, y, z)
            continue
        if nome in ('wheat', 'carrots', 'potatoes', 'beetroots'):
            if cultivos is not None: cultivos.append((x, y, z, nome, int(p.get('age', 7))))
            continue
        if nome in ('tall_grass',):
            if plantas is not None and p.get('half') == 'lower': plantas.append((x, y, z, 'tall_grass'))
            continue
        if nome in PLANTAS:
            if plantas is not None: plantas.append((x, y, z, nome))
            continue
        r = traduzir(nome, p, rot)
        if r: pos(x, y, z, r[0], **r[1])
    return X, Y, Z
