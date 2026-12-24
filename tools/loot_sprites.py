"""
Generator sprite'ów łupów (krok 20): monety, mikstura, 12 przedmiotów i 7 relikwii bossów (krok 170), kapliczka, pocisk gracza,
znacznik celowania. Paleta C i narzędzia z tower_ruins_tiles.py (rampy, obrys, walidacja).

Użycie (z katalogu głównego repozytorium):
  python tools/loot_sprites.py                       # atlas do public/assets/sprites/loot.{png,json}
  python tools/loot_sprites.py --preview tools/out   # dodatkowo podgląd 6x

Ikony przedmiotów (16x16, tools/loot_icons.py) to siatki ASCII i szkice liniami (łatwe do poprawki). Litery = role kolorów:
  . przezroczyste   D B L H  rampa koloru przedmiotu (cień, baza, światło, blask)
  s S T  stal (cień, baza, światło)   g G Y  złoto   w W u  drewno   j K k  kość/szkło   f F  ogień
Obrys 1 px #1b1a22 dokładamy automatycznie; przedmioty z efektem dostają dodatkowo złotą obwódkę.
"""
import argparse
import json
import math
import os
import sys

import tower_ruins_tiles as trt
from loot_icons import ICONS_16
from loot_icons24 import tier_icon
from tower_ruins_tiles import BONE, DIRT, FLAME, GOLD, IRON, OUT, SLIME, Img, hx, ok, outline, to_hex

CELL = 16
ICON_CELL = 28  # krok 219: ikony 24x24 do HUD, kart nagrody i pauzy (ciało 24 + obrys 1 px + obwódka rzadkości 1 px)
ITEM_CELL = 20  # krok 217: ikony przedmiotów mają ciało 16x16 + obrys i obwódkę rzadkości
SHRINE = 32
PALETTE = trt.PALETTES['piaskowiec']
OUT_DIR = os.path.join(trt.ROOT, 'public', 'assets', 'sprites')

# Kolory przedmiotów — te same co w src/config/lootConfig.ts (HUD); test pilnuje zgodności.
ITEMS = {
    'blade': ('#d8dce8', 'stat'),
    'heart': ('#ff5a7a', 'stat'),
    'boots': ('#7fd36b', 'stat'),
    'gloves': ('#f0a040', 'stat'),
    'hourglass': ('#6ec6ff', 'stat'),
    'shuriken': ('#c8d0e0', 'effect'),
    'electric-arrow': ('#fff06a', 'effect'),
    'fire-fist': ('#ff6a2a', 'effect'),
    'quiver': ('#b07a40', 'effect'),
    'vampire-fang': ('#b0203a', 'effect'),
    'storm-dash': ('#9a86ff', 'effect'),
    'frost-shard': ('#a8f0ff', 'effect'),
    # Krok 170: relikwie bossów — karmazynowa obwódka i iskra.
    'slime-crown': ('#9a5ad8', 'relic'),
    'spider-silk': ('#e8e4f0', 'relic'),
    'devourer-tooth': ('#8fbf5a', 'relic'),
    'headsman-axe': ('#d23a3a', 'relic'),
    'baron-pipe': ('#9a8f84', 'relic'),
    'wet-mop': ('#5ab8d8', 'relic'),
    'stork-feather': ('#f0ece0', 'relic'),
}
RELIC_RIM = '#c8304a'
RELIC_SPARK = '#ff8aa0'
POTION_COLOR = '#ff4f5e'  # jaśniejsza od dawnego #d93a5a: na piaskowcu tamten miał tylko 1,44:1 (test WCAG)
SHOT_COLOR = '#5ee0c8'  # turkus jak ładunki w HUD

# Ikony przedmiotów (krok 217: 16x16 w komórce 20x20) są w tools/loot_icons.py.
ICONS = ICONS_16

POTION = [
    '....ww....',
    '....WW....',
    '....kk....',
    '...kBBk...',
    '..kLBBBk..',
    '.kLHBBBBk.',
    '.kLBBBBBk.',
    '.kBBBBBDk.',
    '.kBBBBDDk.',
    '..kDDDDk..',
    '...kkkk...',
]

AIM = [
    '...H...',
    '..HLH..',
    '.HL.LH.',
    'HL...LH',
]


# ---------------- kolory ----------------
def oklch_of(c):
    """sRGB → OKLCH (odwrotność trt.ok), do budowy ramp z koloru przedmiotu."""
    def lin(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(v) for v in c[:3])
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(a, bb), math.degrees(math.atan2(bb, a)) % 360


def ramp_from(hex_color):
    """Rampa 4 tonów z koloru przedmiotu: cień chłodniejszy i ciemniejszy, światło cieplejsze (STYLEGUIDE §4.1)."""
    L, C, h = oklch_of(hx(hex_color))
    clampL = lambda v: max(.18, min(.95, v))
    return {
        'D': ok(clampL(L - .17), C * .95, h - 12),
        'B': hx(hex_color),
        'L': ok(clampL(L + .08), C * .85, h + 8),
        'H': ok(clampL(L + .16), C * .45, h + 12),
    }


SHARED = {
    's': IRON[0], 'S': IRON[1], 'T': IRON[2],
    'g': GOLD[0], 'G': GOLD[1], 'Y': GOLD[2],
    'w': DIRT[2], 'W': DIRT[3], 'u': DIRT[4],
    'j': BONE[0], 'K': BONE[1], 'k': BONE[2],
    'f': FLAME[1], 'F': FLAME[2],
}


def from_ascii(rows, colors, size=CELL):
    img = Img(size, size)
    h, w = len(rows), len(rows[0])
    ox, oy = (size - w) // 2, (size - h) // 2
    for y, row in enumerate(rows):
        assert len(row) == w, f'wiersz o złej długości: {row!r}'
        for x, ch in enumerate(row):
            if ch != '.':
                img.put(ox + x, oy + y, colors[ch])
    return img


def rotate45(img, k):
    """Obrót o k·45° wokół środka, najbliższy sąsiad (STYLEGUIDE §1); obrys nakładamy po obrocie."""
    out = Img(img.w, img.h)
    a = -math.radians(45 * k)
    cx, cy = (img.w - 1) / 2, (img.h - 1) / 2
    for y in range(img.h):
        for x in range(img.w):
            dx, dy = x - cx, y - cy
            sx = round(cx + dx * math.cos(a) - dy * math.sin(a))
            sy = round(cy + dx * math.sin(a) + dy * math.cos(a))
            c = img.get(sx, sy)
            if c and c[3]:
                out.put(x, y, c)
    return out


# ---------------- sprite'y ----------------
ITEM_COLORS = {'o': IRON[0], 'r': hx('#a82a3a'), 'R': hx('#e8546a'), 'e': hx('#5a8a3a'), 'E': hx('#9ad25a')}
EVOLVED_RIM = '#9fe8ff'  # ta sama barwa co ramka przemiany w HUD (ItemSlotView)
EVOLVED_SPARK = '#e8faff'


def _body(item_id):
    """Mała ikona 16x16 (przedmioty leżące na ziemi) w środku komórki 20x20, bez obrysu."""
    color, _ = ITEMS[item_id]
    img = Img(ITEM_CELL, ITEM_CELL)
    body = from_ascii(ICONS[item_id], {**SHARED, **ITEM_COLORS, **ramp_from(color)}, size=CELL)
    img.blit(body, (ITEM_CELL - CELL) // 2, (ITEM_CELL - CELL) // 2)
    return img


def _sparkle(img, cx, cy, color):
    for x, y in ((cx, cy - 1), (cx - 1, cy), (cx, cy), (cx + 1, cy), (cx, cy + 1)):
        img.put(x, y, color)
    img.put(cx, cy, BONE[2])


def item_frames(item_id):
    """Klatki małej ikony (świat): bazowy 1 (statyczny), z efektem i relikwia 4 (iskra w rogu)."""
    color, kind = ITEMS[item_id]
    base = _body(item_id)
    outline(base, OUT)
    if kind == 'stat':
        return [base]
    # złota obwódka = przedmiot z efektem, karmazynowa = relikwia (krok 170)
    outline(base, hx(RELIC_RIM) if kind == 'relic' else GOLD[2])
    spark = hx(RELIC_SPARK) if kind == 'relic' else GOLD[3]
    frames = []
    for f in range(4):  # iskra w prawym górnym rogu: brak, punkt, krzyżyk, punkt
        img = Img(ITEM_CELL, ITEM_CELL)
        img.blit(base, 0, 0)
        if f in (1, 3):
            img.put(18, 1, spark)
        elif f == 2:
            for x, y in ((18, 0), (17, 1), (18, 1), (19, 1), (18, 2)):
                img.put(x, y, spark)
            img.put(18, 1, BONE[2])
        frames.append(img)
    return frames


BIG_COLORS = {**ITEM_COLORS, 'z': OUT, 'p': hx('#6a3a9a'), 'P': hx('#b88ae8'), 'c': hx('#6ab8d8'), 'C': hx('#d8f8ff')}


def big_icon(item_id, tier=1):
    """Ikona 28x28 (krok 219): ciało 24x24 z tools/loot_icons24.py, obrys i obwódka rzadkości. Krok 220: forma rośnie z tierem
    (1 = kopia 1, 2 = kopia 2 z dodatkowymi detalami, 3 = przemiana: największa forma, jaśniejsza rampa, błękitna obwódka
    i dwie iskry — statyczna klatka)."""
    color, kind = ITEMS[item_id]
    ramp = ramp_from(color)
    evolved = tier >= 3
    if evolved:
        ramp = {'D': ramp['B'], 'B': ramp['L'], 'L': ramp['H'], 'H': BONE[2]}
    body = from_ascii(tier_icon(item_id, tier), {**SHARED, **BIG_COLORS, **ramp}, size=24)
    img = Img(ICON_CELL, ICON_CELL)
    img.blit(body, (ICON_CELL - 24) // 2, (ICON_CELL - 24) // 2)
    outline(img, OUT)
    if evolved:
        outline(img, hx(EVOLVED_RIM))
        for cx, cy in ((ICON_CELL - 3, 2), (2, ICON_CELL - 3)):
            _sparkle(img, cx, cy, hx(EVOLVED_SPARK))
    elif kind == 'relic':
        outline(img, hx(RELIC_RIM))
    elif kind == 'effect':
        outline(img, GOLD[2])
    return img


def coin_frames():
    frames = []
    for half_w in (4, 3, 1, 3):  # obrót: pełna tarcza, skos, krawędź, skos
        img = Img(CELL, CELL)
        for y in range(4, 12):
            for x in range(8 - half_w, 8 + half_w):
                dx = (x + .5 - 8) / half_w
                dy = (y + .5 - 8) / 4
                if dx * dx + dy * dy > 1.05:
                    continue
                c = GOLD[2]
                if dy < -.45 and dx < .2:
                    c = GOLD[3]
                elif dx > .55 or dy > .6:
                    c = GOLD[1]
                img.put(x, y, c)
        if half_w == 4:
            for y in range(6, 10):
                img.put(8, y, GOLD[1])
        outline(img, OUT)
        frames.append(img)
    return frames


def potion_frame():
    img = from_ascii(POTION, {**SHARED, **ramp_from(POTION_COLOR)})
    outline(img, OUT)
    return img


def shot_frames():
    ramp = ramp_from(SHOT_COLOR)
    frames = []
    for f in range(4):  # blask krąży po obwodzie — orb „toczy się”
        img = Img(CELL, CELL)
        for y in range(CELL):
            for x in range(CELL):
                d = math.hypot(x + .5 - 8, y + .5 - 8)
                if d <= 3.6:
                    img.put(x, y, ramp['B'] if d > 2 else ramp['L'])
        ang = math.radians(225 + 90 * f)
        img.put(round(8 + 2 * math.cos(ang) - .5), round(8 + 2 * math.sin(ang) - .5), ramp['H'])
        outline(img, OUT)
        frames.append(img)
    return frames


def pierce_frames():
    """Przebijający strzał (Szuriken): gwiazdka w turkusie, obrót co 45° (bez obrotu o dowolny kąt)."""
    ramp = ramp_from(SHOT_COLOR)
    star = Img(CELL, CELL)
    for i in range(-4, 5):
        star.put(8 + i, 8, ramp['B'])
        star.put(8, 8 + i, ramp['B'])
    for i in (-1, 0, 1):
        star.put(8 + i, 8, ramp['L'])
        star.put(8, 8 + i, ramp['L'])
    star.put(8, 8, ramp['H'])
    frames = []
    for k in (0, 1, 0, 1):
        img = rotate45(star, k)
        outline(img, OUT)
        frames.append(img)
    return frames


def aim_frames():
    """Znacznik celowania w 8 kierunkach (N, NE, … NW — kolejność jak wiersze postaci)."""
    arrow = from_ascii(AIM, {'H': BONE[2], 'L': BONE[1]})
    frames = []
    for k in range(8):
        img = rotate45(arrow, k)
        outline(img, OUT)
        frames.append(img)
    return frames


def column_frames():
    """Rzymska kolumna pod nagrodę (32x32, krok 244): plinta, baza, żłobkowany trzon, głowica i abakus z marmuru."""
    dark, mid, light, shine = BONE[0], BONE[0], BONE[1], BONE[2]
    img = Img(SHRINE, SHRINE)

    def slab(x0, x1, y0, y1, top=shine, body=light, shade=mid):
        for y in range(y0, y1):
            for x in range(x0, x1):
                img.put(x, y, top if y == y0 else (shade if x >= x1 - 3 or y == y1 - 1 else body))

    slab(6, 26, 28, 31)  # plinta
    slab(8, 24, 26, 28)  # torus bazy
    # Trzon: żłobki co 3 px, światło z lewej.
    for y in range(12, 26):
        for x in range(10, 22):
            groove = (x - 10) % 3 == 2
            if x >= 19:
                c = IRON[2] if groove else dark
            else:
                c = mid if groove else (shine if x < 13 else light)
            img.put(x, y, c)
    slab(9, 23, 10, 12)  # szyjka
    slab(8, 24, 8, 10)  # echinus
    slab(6, 26, 5, 8)  # abakus
    # Pęknięcie — ruiny pamiętają upadek.
    for x, y in ((15, 14), (15, 15), (14, 16), (14, 17), (13, 18)):
        img.put(x, y, IRON[1])
    outline(img, OUT)
    return [('column_0', img)]


def shrine_frames():
    """Kapliczka 32x32: kamienny postument w palecie C i kula — aktywna (puls 4 klatki) albo zgasła."""
    W = PALETTE.wall_top

    def pedestal():
        img = Img(SHRINE, SHRINE)
        for y in range(20, 29):
            for x in range(7, 25):
                img.put(x, y, W[3] if y == 20 else (W[1] if y >= 27 else W[2]))
        for y in range(14, 20):
            for x in range(11, 21):
                img.put(x, y, W[4] if y == 14 else (W[1] if x == 20 else W[2]))
        for x in range(9, 23, 4):
            img.put(x, 24, W[1])
        return img

    def orb(img, ramp):
        for y in range(SHRINE):
            for x in range(SHRINE):
                d = math.hypot(x + .5 - 16, y + .5 - 9)
                if d <= 4.6:
                    c = ramp[2] if d < 2.5 else ramp[1]
                    if d < 1.6 and x < 16 and y < 9:
                        c = ramp[3]
                    img.put(x, y, c)

    frames = []
    for f in range(4):
        img = pedestal()
        orb(img, (GOLD[0], GOLD[1], GOLD[2], GOLD[3]))
        outline(img, OUT)
        rad = (6, 7, 8, 7)[f]
        for a in range(0, 360, 30):  # przerywany pierścień blasku po obrysie: blask nie ma konturu
            ang = math.radians(a + 15 * f)
            x, y = round(16 + rad * math.cos(ang) - .5), round(9 + rad * math.sin(ang) - .5)
            if not img.get(x, y)[3]:
                img.put(x, y, GOLD[3] if f == 2 else GOLD[2])
        frames.append(('shrine_active_%d' % f, img))
    used = pedestal()
    orb(used, (IRON[0], IRON[0], IRON[1], IRON[2]))
    outline(used, OUT)
    frames.append(('shrine_used_0', used))
    return frames


def purse_frames():
    """Sakiewka na nóżkach (krok U8a, „złoto ucieka”): skórzany worek z monetami u wylotu, 4 klatki biegu."""
    leather = (hx('#5e3a20'), hx('#93602f'), hx('#c48a4a'))  # jaśniejsza skóra niż drewno: czytelna na ciemnej posadzce
    frames = []
    for f in range(4):
        img = Img(CELL, CELL)
        bob = 1 if f in (1, 3) else 0
        top = 3 + bob
        # worek: elipsa 10x8
        for y in range(top + 3, top + 11):
            for x in range(3, 13):
                dx = (x + .5 - 8) / 5
                dy = (y + .5 - (top + 7)) / 4
                if dx * dx + dy * dy > 1.0:
                    continue
                c = leather[1]
                if dx < -.3 and dy < 0:
                    c = leather[2]
                elif dx > .45 or dy > .55:
                    c = leather[0]
                img.put(x, y, c)
        # szyjka ze sznurkiem
        for x in range(6, 10):
            img.put(x, top + 2, leather[1])
            img.put(x, top + 3, GOLD[1])
        # monety wystające z wylotu
        for x, y, c in ((6, top, GOLD[2]), (7, top, GOLD[3]), (8, top + 1, GOLD[2]), (9, top, GOLD[2]), (7, top + 1, GOLD[2])):
            img.put(x, y, c)
        # nóżki: na zmianę
        legs = ((5, 10), (10, 5))[f % 2]
        for i, lx in enumerate((5, 10)):
            length = 2 if (f % 2 == 0) == (i == 0) else 1
            for d in range(length):
                img.put(lx, top + 11 + d, leather[0])
        _ = legs
        # oczko-połysk złota na worku
        img.put(9, top + 6, GOLD[2])
        outline(img, OUT)
        frames.append(img)
    return frames


def cursed_chest_frames():
    """Przeklęta skrzynia (krok U8b) 32x32: drewno, żelazne okucia, fioletowa poświata klątwy (puls 4 klatki) + otwarta."""
    wood = (DIRT[2], DIRT[3], DIRT[4])

    def chest(open_lid):
        img = Img(SHRINE, SHRINE)
        x0, x1, y0, y1 = 6, 26, 15, 28
        for y in range(y0, y1):
            for x in range(x0, x1):
                c = wood[1] if (y - y0) % 4 else wood[0]
                if x in (x0, x1 - 1) or y == y1 - 1:
                    c = wood[0]
                img.put(x, y, c)
        for x in (x0 + 3, x1 - 4):  # okucia
            for y in range(y0, y1):
                img.put(x, y, IRON[1])
        if open_lid:
            for y in range(7, 12):
                for x in range(x0, x1):
                    img.put(x, y, wood[0] if y in (7, 11) else wood[2])
            for x in range(x0 + 1, x1 - 1):  # wnętrze — pustka
                img.put(x, y0, SLIME[0])
                img.put(x, y0 + 1, SLIME[1])
        else:
            for y in range(10, y0):
                for x in range(x0, x1):
                    c = wood[2] if y == 10 else wood[1]
                    img.put(x, y, c)
            for x in (x0 + 3, x1 - 4):
                for y in range(10, y0):
                    img.put(x, y, IRON[2] if y == 10 else IRON[1])
            # zamek z czaszką klątwy
            for x, y, c in ((15, 14, BONE[1]), (16, 14, BONE[1]), (15, 15, SLIME[3]), (16, 15, SLIME[3]), (15, 16, BONE[0]), (16, 16, BONE[0])):
                img.put(x, y, c)
        return img

    frames = []
    for f in range(4):
        img = chest(False)
        outline(img, OUT)
        rad = (12, 13, 14, 13)[f]
        curse = (hx('#9a5ad8'), hx('#c890ff'))
        for x, y in ((15, 15), (16, 15)):
            img.put(x, y, curse[1] if f == 2 else curse[0])
        for a in range(0, 360, 15):  # przerywany fioletowy pierścień klątwy (jak blask kapliczki)
            ang = math.radians(a + 7 * f)
            x, y = round(16 + rad * math.cos(ang) - .5), round(19 + rad * .7 * math.sin(ang) - .5)
            if 0 <= x < SHRINE and 0 <= y < SHRINE and not img.get(x, y)[3]:
                img.put(x, y, curse[1] if (a // 15 + f) % 2 else curse[0])
        frames.append(('cursed_chest_%d' % f, img))
    opened = chest(True)
    outline(opened, OUT)
    frames.append(('cursed_chest_open_0', opened))
    return frames


# ---------------- atlas ----------------
def build():
    small = [(f'coin_{i}', img) for i, img in enumerate(coin_frames())]
    small.append(('potion_0', potion_frame()))
    icons = []
    for item_id, (_, kind) in ITEMS.items():
        icons.append((f'icon_{item_id}', big_icon(item_id)))
        if kind != 'relic':
            icons.append((f'icon_{item_id}_t2', big_icon(item_id, 2)))
            icons.append((f'icon_{item_id}_evo', big_icon(item_id, 3)))
    mid = []
    for item_id, (_, kind) in ITEMS.items():
        mid += [(f'item_{item_id}_{i}', img) for i, img in enumerate(item_frames(item_id))]
    small += [(f'shot_{i}', img) for i, img in enumerate(shot_frames())]
    small += [(f'shot_pierce_{i}', img) for i, img in enumerate(pierce_frames())]
    small += [(f'aim_{i}', img) for i, img in enumerate(aim_frames())]
    small += [(f'purse_{i}', img) for i, img in enumerate(purse_frames())]
    big = shrine_frames() + cursed_chest_frames() + column_frames()

    cols = 16
    small_rows = (len(small) + cols - 1) // cols
    mid_cols = 16
    mid_rows = (len(mid) + mid_cols - 1) // mid_cols
    icon_cols = 11
    icon_rows = (len(icons) + icon_cols - 1) // icon_cols
    width = max(cols * CELL, mid_cols * ITEM_CELL, icon_cols * ICON_CELL, len(big) * SHRINE)
    height = small_rows * CELL + mid_rows * ITEM_CELL + icon_rows * ICON_CELL + SHRINE
    sheet = Img(width, height)
    frames = {}
    for i, (name, img) in enumerate(small):
        x, y = (i % cols) * CELL, (i // cols) * CELL
        sheet.blit(img, x, y)
        frames[name] = (x, y, CELL, CELL)
    mid_top = small_rows * CELL
    for i, (name, img) in enumerate(mid):
        x, y = (i % mid_cols) * ITEM_CELL, mid_top + (i // mid_cols) * ITEM_CELL
        sheet.blit(img, x, y)
        frames[name] = (x, y, ITEM_CELL, ITEM_CELL)
    icon_top = mid_top + mid_rows * ITEM_CELL
    for i, (name, img) in enumerate(icons):
        x, y = (i % icon_cols) * ICON_CELL, icon_top + (i // icon_cols) * ICON_CELL
        sheet.blit(img, x, y)
        frames[name] = (x, y, ICON_CELL, ICON_CELL)
    for i, (name, img) in enumerate(big):
        x, y = i * SHRINE, icon_top + icon_rows * ICON_CELL
        sheet.blit(img, x, y)
        frames[name] = (x, y, SHRINE, SHRINE)

    atlas = {
        'frames': {
            name: {'frame': {'x': x, 'y': y, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                   'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h}}
            for name, (x, y, w, h) in frames.items()
        },
        'meta': {
            'app': 'tools/loot_sprites.py', 'version': '1', 'image': 'loot.png', 'format': 'RGBA8888',
            'size': {'w': width, 'h': height}, 'scale': '1',
            'items': {item_id: color for item_id, (color, _) in ITEMS.items()},
        },
    }
    return sheet, atlas, small + mid + icons + big


def validate(named):
    errors = []
    for name, img in named:
        opaque = [c for row in img.p for c in row if c[3]]
        if not opaque:
            errors.append(f'{name}: pusta klatka')
        if any(c[3] != 255 for c in opaque):
            errors.append(f'{name}: półprzezroczyste piksele')
        if any(c[:3] in ((0, 0, 0), (255, 255, 255)) for c in opaque):
            errors.append(f'{name}: czysta czerń/biel')
    return errors


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description='Generator sprite\'ów łupów (krok 20)')
    ap.add_argument('--out', default=OUT_DIR)
    ap.add_argument('--preview', default=None, help='katalog na podgląd 6x')
    a = ap.parse_args()
    sheet, atlas, named = build()
    errors = validate(named)
    if errors:
        for e in errors:
            print('BŁĄD:', e)
        return 1
    os.makedirs(a.out, exist_ok=True)
    sheet.pil().save(os.path.join(a.out, 'loot.png'))
    with open(os.path.join(a.out, 'loot.json'), 'w', encoding='utf-8') as f:
        json.dump(atlas, f, indent=1, ensure_ascii=False)
    print(f"zapisano loot.png {atlas['meta']['size']['w']}x{atlas['meta']['size']['h']}: {len(atlas['frames'])} klatek")
    if a.preview:
        from PIL import Image
        os.makedirs(a.preview, exist_ok=True)
        im = sheet.pil()
        bg = Image.new('RGBA', im.size, PALETTE.floor[2])
        bg.alpha_composite(im)
        bg.resize((im.width * 6, im.height * 6), Image.NEAREST).save(os.path.join(a.preview, 'loot_preview.png'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
