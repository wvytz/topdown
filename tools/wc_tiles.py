"""Zatopione toalety biurowca (krok 234): kafle podwodnego poziomu zamiast kamienia ruin.

Moduł pomocniczy generatora `tower_ruins_tiles.py` (biom `flooded_wc`, dodatek `wc`). Uwaga właściciela (24.12):
podwodny biom leży w starej wieży, więc ma wyglądać jak budynek — łazienki zalanego biurowca. Podmienia posadzkę
(płytki 16×16 w szachownicę, w korytarzach drobna mozaika, kratka ściekowa, wyrwane płytki), mury (beton, a od
południa lico z białych kafelków z niebieskim paskiem) i detale lic (podajnik ręczników, kratka, lusterko, ubytek).

Generator wywołuje `apply(entries, Entry, kit)`; `kit` podaje płótno, obrys i stałe arkusza.
"""
import dataclasses
import math

K = None  # zestaw z generatora: Img, outline, T, FACE, CLR

# Indeksy rampy `Palette.junk` (kolejność jak w palecie `kafelki_wc`).
ST0, ST1 = 0, 1          # niebieski pasek: cień, pasek
CH0, CH1, CH2 = 2, 3, 4  # chrom
MO0, MO1 = 5, 6          # grzyb
RU0, RU1 = 7, 8          # rdza
PA0, PA1 = 9, 10         # papier: cień, biel
MI0, MI1 = 11, 12        # lustro

TILE = 16  # płytka posadzki (px)


def rect(img, x0, y0, w, h, c):
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            img.put(x, y, c)


def line(img, x0, y0, x1, y1, c):
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    for i in range(n + 1):
        img.put(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), c)


# ---------------- posadzka ----------------
def tile_floor(img, p, r, w, h, size=TILE):
    """Płytki z fugą: co druga w drugim odcieniu (szachownica łazienki), jasny róg, drobne zacieki."""
    F = p.floor
    for ty in range(0, h, size):
        for tx in range(0, w, size):
            odd = ((tx // size) + (ty // size)) % 2
            base = p.floor_alt if odd else F[2]
            for y in range(size):
                for x in range(size):
                    if x == 0 or y == 0:
                        c = F[1]
                    elif size >= TILE and (x == 1 or y == 1):
                        c = base if odd else F[3]
                    else:
                        c = base
                    img.put(tx + x, ty + y, c)
            if size >= TILE:
                img.put(tx + 2, ty + 2, F[4])
                img.put(tx + 3, ty + 2, F[4])
                img.put(tx + 2, ty + 3, F[4])
                for _ in range(r.randint(1, 3)):
                    img.put(tx + r.randint(3, size - 3), ty + r.randint(3, size - 3), F[1] if r.random() < .5 else F[3])
    return img


def crack_line(img, p, r, x, y, n, dx, dy):
    for _ in range(n):
        if img.get(x, y):
            img.put(x, y, p.floor[0])
        x += dx if r.random() < .7 else 0
        y += dy if r.random() < .5 else 0
        if r.random() < .2:
            x += r.choice((-1, 1))


def floor_tile(kind):
    def gen(p, r):
        T = K.T
        img = K.Img(T, T)
        tile_floor(img, p, r, T, T)
        if kind == 'b':  # pęknięta płytka
            crack_line(img, p, r, 3 + 16 * r.randint(0, 1), 2, 16, 1, 1)
        elif kind == 'c':  # rdzawy zaciek przy fudze
            cx, cy = r.randint(8, 24), r.randint(8, 24)
            for y in range(T):
                for x in range(T):
                    if math.hypot(x - cx, (y - cy) * 1.4) < 3 + r.uniform(-1.5, 1):
                        img.put(x, y, p.stain[1] if (x + y) % 3 else p.stain[0])
        elif kind == 'worn':  # brud w fugach
            for y in range(T):
                for x in range(T):
                    if img.get(x, y) == p.floor[1] and r.random() < .35:
                        img.put(x, y, p.floor[0])
        elif kind == 'loose':  # odklejona płytka: ciemna szczelina dookoła
            ox, oy = 16 * r.randint(0, 1), 16 * r.randint(0, 1)
            for i in range(1, 16):
                img.put(ox + i, oy + 1, p.floor[0])
                img.put(ox + 1, oy + i, p.floor[0])
        return img
    return gen


def macro_drain(p, r):
    """Kratka ściekowa w środku 2×2: chromowany krąg, ciemne szczeliny, rdzawy ślad."""
    T, J = K.T, p.junk
    img = K.Img(2 * T, 2 * T)
    tile_floor(img, p, r, 2 * T, 2 * T)
    cx = cy = T
    for y in range(2 * T):
        for x in range(2 * T):
            d = math.hypot(x + .5 - cx, y + .5 - cy)
            if d < 13 and d >= 10 and r.random() < .5:
                img.put(x, y, p.stain[0])
            if d < 10:
                img.put(x, y, J[CH2] if (d > 8 and y < cy) else J[CH0] if d > 8 else J[CH1])
            if d < 7 and (y - cy) % 4 in (0, 1):
                img.put(x, y, p.floor[0])
    for x, y in ((cx - 5, cy), (cx + 4, cy)):
        img.put(x, y, J[CH2])
    return img


def macro_broken(p, r):
    """Wyrwane płytki: widać wylewkę, obok leżą dwa okruchy."""
    T = K.T
    img = K.Img(2 * T, 2 * T)
    tile_floor(img, p, r, 2 * T, 2 * T)
    gone = [(1, 1), (2, 1), (1, 2)]
    for tx, ty in gone:
        for y in range(TILE):
            for x in range(TILE):
                c = p.dirt[3] if r.random() < .8 else p.dirt[2]
                img.put(tx * TILE + x, ty * TILE + y, p.dirt[1] if (y < 2 or x < 2) else c)
    for ox, oy in ((40, 36), (20, 46)):
        rect(img, ox, oy, 8, 6, p.floor[3])
        rect(img, ox, oy + 6, 8, 1, p.floor[0])
        line(img, ox, oy, ox + 3, oy + 2, p.floor[1])
    return img


def mosaic(variant):
    """Korytarz: drobna mozaika 8×8 z rzadkimi niebieskimi oczkami."""
    def gen(p, r):
        T, J = K.T, p.junk
        img = K.Img(T, T)
        for ty in range(0, T, 8):
            for tx in range(0, T, 8):
                c = p.floor[2] if r.random() < .75 else p.floor_alt
                if variant == 1 and tx == 8 and ty == 16:
                    c = J[ST1]
                rect(img, tx, ty, 8, 8, p.floor[1])
                rect(img, tx + 1, ty + 1, 7, 7, c)
                img.put(tx + 1, ty + 1, p.floor[3])
        return img
    return gen


# ---------------- mury ----------------
def concrete(img, p, r, base, seams=True):
    T = K.T
    for y in range(T):
        for x in range(T):
            img.put(x, y, base)
    wt = p.wall_top
    for _ in range(26):
        img.put(r.randrange(T), r.randrange(T), wt[1] if r.random() < .6 else wt[3])
    if seams:
        for x in range(T):
            img.put(x, 15, wt[1])
        sx = r.choice((8, 16, 24))
        for y in range(0, 15):
            img.put(sx, y, wt[1])


def tiled_face(img, p, r, fy, bottom):
    """Lico: jasny kant, niebieski pasek i rząd białych kafelków."""
    T, J, W = K.T, p.junk, p.wall_face
    rect(img, 0, fy, T, 1, W[2])
    rect(img, 0, fy + 1, T, 2, J[ST1])
    rect(img, 0, fy + 2, T, 1, J[ST0])
    rect(img, 0, fy + 3, T, bottom - fy - 3, W[1])
    rect(img, 0, fy + 3, T, 1, W[0])
    for x in range(0, T, 8):
        rect(img, x + 3, fy + 3, 1, bottom - fy - 3, W[0])
        img.put(x + 4, fy + 4, W[2])
        img.put(x + 5, fy + 4, W[2])


def wall_tile(mask, dmg=None, diag=0):
    def gen(p, r):
        T, FACE, O, CLR = K.T, K.FACE, p.outline, K.CLR
        wt = p.wall_top
        img = K.Img(T, T)
        concrete(img, p, r, wt[2])
        S, N, E, Wo = not mask & 4, not mask & 1, not mask & 2, not mask & 8
        fy = T - FACE
        if S:
            rect(img, 0, fy - 2, T, 1, wt[4])
            rect(img, 0, fy - 1, T, 1, wt[5])
            tiled_face(img, p, r, fy, T - 1)
            for x in range(T):
                img.put(x, T - 1, O)
        if N:
            for x in range(T):
                img.put(x, 0, O)
                img.put(x, 1, wt[5] if x % 9 == 3 else wt[4])
        if Wo:
            for y in range(T):
                img.put(0, y, O)
                if y > 0:
                    img.put(1, y, p.wall_face[1] if (S and y >= fy) else wt[3])
        if E:
            for y in range(T):
                img.put(T - 1, y, O)
                img.put(T - 2, y, p.wall_face[0] if (S and y >= fy) else wt[1])
        if N and Wo: img.put(0, 0, CLR); img.put(1, 1, O)
        if N and E: img.put(T - 1, 0, CLR); img.put(T - 2, 1, O)
        if S and Wo: img.put(0, T - 1, CLR); img.put(1, T - 2, O)
        if S and E: img.put(T - 1, T - 1, CLR); img.put(T - 2, T - 2, O)
        if diag & 2:
            for y in range(fy - 1, T): img.put(T - 1, y, O); img.put(T - 2, y, wt[1])
        if diag & 4:
            for y in range(fy - 1, T): img.put(0, y, O); img.put(1, y, wt[3])
        if diag & 1: img.put(T - 1, 0, O)
        if diag & 8: img.put(0, 0, O)
        y0, y1 = (3 if N else 1), (fy - 2 if S else T - 1)
        x0, x1 = (3 if Wo else 1), (T - 3 if E else T - 1)
        inside = lambda x, y: x0 <= x < x1 and y0 <= y < y1
        if dmg == 'crack':
            x, y = x0 + 3, y0 + 1
            for _ in range(24):
                if inside(x, y):
                    img.put(x, y, wt[0])
                x += r.choice((0, 1, 1)); y += r.choice((0, 1))
        elif dmg == 'chunk':  # ubytek betonu z prętami
            cx, cy = (x0 + x1) // 2 + r.randint(-4, 4), (y0 + y1) // 2
            for y in range(T):
                for x in range(T):
                    if inside(x, y) and math.hypot(x - cx, y - cy) < 4.5 + r.uniform(-1, 1):
                        img.put(x, y, wt[0] if (x - y) % 5 else p.stain[0])
        elif dmg == 'ash':  # grzyb po latach pod wodą
            cx, cy = r.randint(x0, x1), r.randint(y0, max(y0, y1 - 1))
            for y in range(T):
                for x in range(T):
                    if inside(x, y) and math.hypot(x - cx, y - cy) < 6 + r.uniform(-3, 1) and r.random() < .7:
                        img.put(x, y, p.junk[MO1] if r.random() < .4 else p.junk[MO0])
        return img
    return gen


def wall_band(band):
    def gen(p, r):
        T = K.T
        img = K.Img(T, T)
        base = p.wall_fade[1] if band == 'fade' else p.deep[1]
        rect(img, 0, 0, T, T, base)
        low = p.wall_fade[0] if band == 'fade' else p.deep[0]
        rect(img, 0, 15, T, 1, low)
        rect(img, r.choice((8, 16, 24)), 0, 1, 15, low)
        rect(img, r.choice((4, 12, 20)), 16, 1, 16, low)
        return img
    return gen


def face(kind):
    """Detale na licu: podajnik ręczników, kratka wentylacyjna, lusterko, odpadnięte kafelki."""
    def gen(p, r):
        T, FACE, O, J = K.T, K.FACE, p.outline, p.junk
        img, fy = K.Img(T, T), T - FACE
        if kind == 'face_banner':  # podajnik ręczników z wystającym papierem
            rect(img, 11, fy - 6, 10, 9, J[CH1])
            rect(img, 11, fy - 6, 10, 2, J[CH2])
            rect(img, 13, fy - 2, 6, 1, J[CH0])
            rect(img, 13, fy + 1, 6, 4, J[PA1])
            rect(img, 13, fy + 5, 3, 1, J[PA0])
        elif kind == 'face_grate':  # kratka wentylacyjna z rdzą
            rect(img, 9, fy - 5, 14, 8, J[CH0])
            for y in range(fy - 4, fy + 2, 2):
                rect(img, 10, y, 12, 1, p.deep[0])
            for x in (10, 21):
                img.put(x, fy + 3, J[RU0]); img.put(x, fy + 4, J[RU1])
        elif kind == 'face_alcove':  # lusterko z ukośnym pęknięciem
            rect(img, 10, fy - 7, 12, 11, J[CH2])
            rect(img, 11, fy - 6, 10, 9, J[MI0])
            line(img, 12, fy - 1, 16, fy - 5, J[MI1])
            line(img, 13, fy - 1, 17, fy - 5, J[MI1])
            line(img, 15, fy + 2, 20, fy - 4, p.wall_face[2])
        else:  # odpadnięte kafelki: widać zaprawę
            for y in range(fy + 1, T - 1):
                for x in range(9 + r.randint(0, 2), 22 - r.randint(0, 2)):
                    img.put(x, y, p.dirt[2] if (x + y) % 4 else p.dirt[3])
            rect(img, 12, T - 2, 5, 1, p.wall_face[2])
        K.outline(img, O)
        return img
    return gen


def replacement(name):
    if name.startswith('floor_slab') or name.startswith('floor_mixed') or name == 'floor_worn':
        kind = {'floor_slab16_b': 'b', 'floor_slab16_c': 'c', 'floor_worn': 'worn', 'floor_mixed_h': 'loose',
                'floor_mixed_v': 'worn'}.get(name, 'a')
        return floor_tile(kind)
    if name == 'floor_macro_a_2x2':
        return macro_drain
    if name == 'floor_macro_b_2x2':
        return macro_broken
    if name.startswith('floor_cobble_'):
        return mosaic(1 if name.endswith('_c') else 0)
    if name.startswith('wall_fade_') or name.startswith('wall_deep_'):
        return wall_band(name.split('_')[1])
    if name.startswith('wall_'):
        parts = name.split('_')
        mask = int(parts[1])
        rest = parts[2] if len(parts) > 2 else None
        if rest and rest.startswith('d') and rest[1:].isdigit():
            return wall_tile(15, diag=int(rest[1:]))
        return wall_tile(mask, rest if rest in ('crack', 'chunk', 'ash') else None)
    if name in ('face_banner', 'face_grate', 'face_alcove', 'face_brick'):
        return face(name)
    return None


def apply(entries, Entry, kit):
    """Podmienia rysowanie posadzki, murów i detali lic; reszta (kraty, cienie, nakładki) zostaje z ruin."""
    global K
    K = kit
    out = []
    for e in entries:
        gen = replacement(e.name)
        out.append(dataclasses.replace(e, gen=gen) if gen else e)
    return out
