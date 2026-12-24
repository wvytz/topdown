"""
Generator wystroju dwóch biomów spod prób (kroki 232 i 234, `#wystroj-biomow`): zatopionych toalet i Komnat Pułapek.

Użycie (z katalogu głównego repozytorium):
  python tools/biome_props.py                       # atlasy do public/assets/sprites/biomes/
  python tools/biome_props.py --preview tools/out   # dodatkowo arkusz podglądu 3x na posadzkach obu biomów

Każdy biom ma jeden atlas (jedna tekstura = tania paczka rysowania, ważne na telefonie).

Zatopione toalety biurowca (krok 234, uwaga właściciela: podwodny biom leży w starej wieży) — kabiny, umywalki
z lustrami, pisuary, sedesy (jeden z unoszącą się deską i złotą kaczką), biurko z monitorem, kserokopiarka, wózek
sprzątaczki, automat z napojami, dystrybutor wody, szafa na akta, krzesło, roślina, kosz, tabliczka o mokrej
podłodze, rury, suszarka, zegar i plakat; żywe: ławice ryb i żaby. Barwy są jaśniejsze niż na lądzie: scena mnoży
je przez turkus (UNDERWATER_VISUAL.tint).

Komnaty Pułapek — piaskowa krypta: szkielet olbrzymiego węża, kamienna dłoń z kulą, sarkofagi, posągi szakala i kota,
obeliski z runami, misy z ogniem, urny i dzbany kanopskie, obozowisko pechowego poszukiwacza, czaszki, suche krzaki,
dywany, malowidła i chorągwie na murach, korzenie, skarabeusze, węże oraz posągi i kolumny przykrywające filary
(filary już mają kolizję, więc rozgrywka się nie zmienia).

Zasady (STYLEGUIDE §3–6): obrys 1 px #1b1a22, rampy z przesunięciem odcienia, pasmowe cieniowanie ze światłem
z lewej-góry, bez czystej bieli i czerni; jedyna półprzezroczystość to cień kontaktowy (alfa 0,4).
"""
import argparse
import json
import math
import os
import random

from PIL import Image

import tower_ruins_tiles as trt
from tower_ruins_tiles import CLR, OUT, Img, ok, oks, outline

OUT_DIR = os.path.join(trt.ROOT, 'public', 'assets', 'sprites', 'biomes')
SHADOW = (0x1b, 0x1a, 0x22, 102)


# ---------------- narzędzia rysowania ----------------

def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def band(ramp, t):
    """t w 0..1 -> ton rampy (pasmowo)."""
    return ramp[int(clamp(t, 0, 0.999) * len(ramp))]


def lit(ramp, nx, ny, bias=0.0):
    """Światło z lewej-góry: nx, ny w -1..1 (normalna w płaszczyźnie)."""
    return band(ramp, -(nx * 0.6 + ny * 0.8) * 0.5 + 0.5 + bias)


def rect(img, x, y, w, h, c):
    for yy in range(int(y), int(y + h)):
        for xx in range(int(x), int(x + w)):
            img.put(xx, yy, c)


def ell(img, cx, cy, rx, ry, fn):
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            nx, ny = (x + .5 - cx) / rx, (y + .5 - cy) / ry
            if nx * nx + ny * ny <= 1:
                img.put(x, y, fn(nx, ny) if callable(fn) else fn)


def ball(img, cx, cy, rx, ry, ramp, bias=0.0):
    ell(img, cx, cy, rx, ry, lambda nx, ny: lit(ramp, nx, ny, bias))


def poly(img, pts, fn):
    ys = [p[1] for p in pts]
    for y in range(int(math.floor(min(ys))), int(math.ceil(max(ys))) + 1):
        cy = y + .5
        xs = []
        for i in range(len(pts)):
            (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
            if (y0 <= cy < y1) or (y1 <= cy < y0):
                xs.append(x0 + (cy - y0) * (x1 - x0) / (y1 - y0))
        xs.sort()
        for a, b in zip(xs[0::2], xs[1::2]):
            for x in range(int(math.floor(a)), int(math.ceil(b))):
                if a <= x + .5 <= b:
                    img.put(x, y, fn(x, y) if callable(fn) else fn)


def line(img, x0, y0, x1, y1, c, w=1):
    n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
    for i in range(n + 1):
        t = i / n
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        if w <= 1:
            img.put(int(round(x)), int(round(y)), c)
        else:
            rect(img, int(round(x - w / 2)), int(round(y - w / 2)), w, w, c)


def curve(pts, steps=40):
    """Krzywa Béziera (de Casteljau) → lista punktów."""
    out = []
    for i in range(steps + 1):
        t = i / steps
        p = list(pts)
        while len(p) > 1:
            p = [((1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1]) for a, b in zip(p, p[1:])]
        out.append(p[0])
    return out


def tube(img, pts, w0, w1, ramp, bias=0.0):
    """Wstęga o grubości od w0 do w1 wzdłuż punktów, cieniowana jak walec."""
    n = len(pts)
    for i, (x, y) in enumerate(pts):
        r = (w0 + (w1 - w0) * i / max(1, n - 1)) / 2
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 1
        ox, oy = -dy / d, dx / d
        for py in range(int(y - r) - 1, int(y + r) + 2):
            for px in range(int(x - r) - 1, int(x + r) + 2):
                vx, vy = px + .5 - x, py + .5 - y
                if vx * vx + vy * vy <= r * r:
                    s = (vx * ox + vy * oy) / max(.5, r)
                    img.put(px, py, lit(ramp, s * ox, s * oy, bias))


def speckle(img, color, count, rng, only=None):
    """Plamki na już narysowanych pikselach (mech, rdza, pąkle)."""
    pix = [(x, y) for y in range(img.h) for x in range(img.w) if img.p[y][x][3] == 255 and (only is None or img.p[y][x] in only)]
    for _ in range(min(count, len(pix))):
        x, y = pix[rng.randrange(len(pix))]
        img.put(x, y, color)


def patch(img, cx, cy, rx, ry, ramp, rng, density=0.75):
    """Nieregularna łata (mech, glony) — tylko na istniejących pikselach."""
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            nx, ny = (x + .5 - cx) / rx, (y + .5 - cy) / ry
            c = img.get(x, y)
            if c and c[3] == 255 and c != OUT and nx * nx + ny * ny <= 1 and rng.random() < density:
                img.put(x, y, lit(ramp, nx, ny))


def shadow(img, cx, cy, rx, ry):
    for y in range(img.h):
        for x in range(img.w):
            nx, ny = (x + .5 - cx) / rx, (y + .5 - cy) / ry
            if nx * nx + ny * ny <= 1 and img.p[y][x][3] == 0:
                img.put(x, y, SHADOW)


def done(img, shade=None, out=True):
    if out:
        outline(img, OUT)
    if shade:
        shadow(img, *shade)
    return img


def flipx(img):
    o = Img(img.w, img.h)
    for y in range(img.h):
        o.p[y] = list(reversed(img.p[y]))
    return o


# ---------------- palety ----------------

# Cysterna (przed turkusową nakładką — jaśniej i cieplej niż w grze).
STONE = oks((.42, .030, 200), (.54, .035, 190), (.66, .040, 170), (.77, .040, 140), (.86, .035, 110))
SILT = oks((.44, .050, 80), (.55, .060, 85), (.66, .060, 90), (.76, .055, 92))
MOSS = oks((.45, .100, 150), (.60, .140, 140), (.74, .160, 130), (.86, .140, 120))
WOOD = oks((.34, .060, 45), (.46, .080, 55), (.58, .090, 62), (.70, .085, 70))
RUST = oks((.40, .100, 30), (.52, .130, 40), (.64, .130, 55), (.74, .100, 70))
PAINT = oks((.46, .080, 250), (.58, .100, 235), (.70, .095, 220), (.82, .060, 210))
RED = oks((.45, .150, 25), (.58, .180, 28), (.70, .170, 35), (.82, .110, 45))
BRASS = oks((.45, .080, 75), (.60, .110, 85), (.74, .125, 90), (.87, .100, 95))
VERDI = oks((.48, .070, 170), (.62, .090, 172), (.75, .085, 175), (.87, .055, 180))
IRON = oks((.34, .025, 250), (.46, .025, 245), (.60, .022, 240), (.73, .018, 235))
IVORY = oks((.62, .040, 90), (.76, .045, 92), (.87, .040, 95), (.94, .025, 98))
PIANO = oks((.20, .030, 20), (.28, .045, 25), (.38, .060, 35), (.50, .065, 45))
PINK = oks((.55, .140, 5), (.68, .150, 0), (.80, .120, 355), (.90, .060, 350))
PURPLE = oks((.48, .140, 300), (.62, .150, 305), (.76, .120, 310), (.88, .070, 315))
ORANGE = oks((.55, .150, 45), (.70, .170, 58), (.82, .150, 75), (.92, .090, 90))
DUCK = oks((.66, .140, 80), (.80, .170, 92), (.90, .170, 100), (.95, .110, 103))
GLOW = oks((.70, .120, 180), (.82, .140, 170), (.92, .120, 160), (.97, .060, 150))
BULB = oks((.72, .130, 75), (.86, .150, 90), (.94, .120, 100), (.97, .060, 105))

# Krypta.
SAND = oks((.46, .075, 60), (.58, .090, 68), (.70, .095, 75), (.80, .085, 82))
LIME = oks((.40, .040, 65), (.52, .050, 70), (.64, .055, 76), (.75, .055, 82), (.85, .045, 88))
TERRA = oks((.34, .090, 35), (.44, .110, 40), (.55, .120, 45), (.66, .100, 55))
GOLD = oks((.45, .080, 70), (.60, .120, 80), (.74, .135, 90), (.87, .110, 98))
LAPIS = oks((.28, .110, 262), (.40, .130, 258), (.52, .140, 250), (.66, .100, 240))
JADE = oks((.36, .070, 170), (.48, .100, 172), (.62, .100, 175), (.76, .070, 180))
CRIMSON = oks((.28, .110, 20), (.38, .140, 24), (.50, .160, 28), (.62, .130, 35))
BONE = oks((.56, .035, 80), (.70, .042, 85), (.82, .038, 90), (.90, .028, 95))
BASALT = oks((.22, .020, 60), (.30, .025, 62), (.40, .025, 65), (.50, .022, 68))
DRY = oks((.30, .050, 55), (.42, .060, 65), (.55, .070, 75), (.66, .065, 85))
CLOTH = oks((.34, .040, 90), (.46, .050, 95), (.58, .050, 100), (.70, .040, 105))
FIRE = oks((.55, .170, 35), (.70, .180, 55), (.83, .160, 80), (.93, .100, 95))
EYE = ok(.92, .130, 180)

UW = {}
TV = {}


def frame(sheet, name, w, h):
    def deco(fn):
        sheet[name] = (w, h, fn)
        return fn
    return deco


def make(sheet, name):
    w, h, fn = sheet[name]
    img = Img(w, h)
    res = fn(img)
    return res if res is not None else img


# ================= Zatopione toalety biurowca (podwodny poziom, kroki 232 i 234) =================

PORC = oks((.60, .020, 235), (.74, .016, 225), (.86, .010, 215), (.95, .006, 205))
DOOR = oks((.42, .085, 30), (.53, .110, 32), (.63, .115, 38), (.74, .085, 48))
WATERBLUE = oks((.45, .090, 235), (.58, .100, 228), (.72, .085, 220), (.87, .045, 210))
YELLOW = oks((.60, .120, 80), (.76, .160, 90), (.87, .170, 98), (.94, .110, 102))
PAPER = oks((.66, .018, 85), (.80, .016, 90), (.90, .012, 92), (.95, .008, 95))


def box3(img, x, y, w, h, ramp, top=2):
    """Bryła 3/4: jasny blat, front, ciemniejszy prawy bok."""
    rect(img, x, y, w, top, ramp[3])
    rect(img, x, y + top, w, h - top, ramp[2])
    rect(img, x + w - max(2, w // 7), y + top, max(2, w // 7), h - top, ramp[1])


def porcelain_bowl(img, cx, cy, rx, water=True):
    """Muszla klozetowa z przodu: deska, woda i noga."""
    poly(img, [(cx - rx + 2, cy + 2), (cx + rx - 2, cy + 2), (cx + 4, cy + 11), (cx - 4, cy + 11)],
         lambda x, y: PORC[2] if x < cx + 1 else PORC[1])
    rect(img, cx - 5, cy + 10, 10, 3, PORC[1])
    rect(img, cx - 5, cy + 10, 6, 1, PORC[2])
    ell(img, cx, cy + 1, rx, 4.5, lambda nx, ny: PORC[3] if ny < .2 else PORC[2])
    if water:
        ell(img, cx, cy + 1, rx - 3, 2.6, lambda nx, ny: WATERBLUE[0] if ny < -.2 else WATERBLUE[1])
        img.put(int(cx - 2), int(cy + 1), WATERBLUE[3])


def cistern_tank(img, x, y, w, h):
    box3(img, x, y, w, h, PORC, 2)
    rect(img, x - 1, y, w + 2, 2, PORC[3])
    rect(img, x + w // 2 - 2, y + 1, 4, 1, IRON[2])


@frame(UW, 'stalls', 96, 64)
def uw_stalls(img):
    """Trzy kabiny pod murem: zamknięta (zajęte!), otwarta z sedesem i z urwanymi drzwiami."""
    rng = random.Random(261)
    # Tył kabin i przegrody.
    rect(img, 2, 8, 92, 46, ok(.30, .030, 230))
    rect(img, 2, 8, 92, 2, ok(.40, .030, 225))
    for x in (2, 32, 62, 92):
        rect(img, x, 4, 3, 56, DOOR[1])
        rect(img, x, 4, 1, 56, DOOR[3])
        rect(img, x, 60, 3, 2, IRON[1])
    rect(img, 2, 4, 93, 3, IRON[2])
    rect(img, 2, 4, 93, 1, IRON[3])
    # Kabina 1: drzwi zamknięte, czerwona zasuwka „zajęte”.
    box3(img, 6, 10, 25, 42, DOOR, 2)
    rect(img, 9, 15, 19, 14, DOOR[1])
    rect(img, 10, 16, 17, 12, DOOR[2])
    rect(img, 26, 34, 3, 3, RED[2])
    img.put(26, 34, RED[3])
    rect(img, 8, 52, 21, 1, DOOR[0])
    # Kabina 2: otwarta, w środku sedes z rezerwuarem i rolka.
    cistern_tank(img, 40, 18, 17, 13)
    porcelain_bowl(img, 48.5, 38, 10)
    ell(img, 58, 34, 3, 3, PAPER[2]); ell(img, 58, 34, 1, 1, IRON[1])
    rect(img, 56, 36, 2, 8, PAPER[3])
    poly(img, [(35, 10), (39, 13), (39, 54), (35, 52)], lambda x, y: DOOR[1])
    # Kabina 3: drzwi wiszą krzywo na jednym zawiasie.
    cistern_tank(img, 70, 22, 16, 11)
    porcelain_bowl(img, 78, 40, 9, water=False)
    poly(img, [(66, 14), (82, 10), (90, 46), (74, 52)], lambda x, y: DOOR[2] if x + y // 3 < 92 else DOOR[1])
    line(img, 66, 14, 74, 52, DOOR[3])
    line(img, 70, 22, 80, 20, DOOR[0]); line(img, 75, 42, 85, 39, DOOR[0])
    # Bazgroły, grzyb, rdza.
    for x in range(12, 24, 2):
        img.put(x, 40 + (x % 4 == 0), IRON[0])
    patch(img, 32, 10, 6, 6, MOSS, rng, .7)
    patch(img, 8, 48, 8, 4, RUST, rng, .55)
    patch(img, 93, 52, 4, 8, MOSS, rng, .7)
    speckle(img, DOOR[0], 16, rng, only={DOOR[2]})
    outline(img, OUT)
    shadow(img, 48, 59, 47, 4)
    return img


@frame(UW, 'sinks', 96, 60)
def uw_sinks(img):
    """Blat z trzema umywalkami i lustrami: jedno całe, jedno pęknięte, jedno wybite."""
    rng = random.Random(262)
    for i, x in enumerate((6, 37, 68)):
        rect(img, x, 2, 22, 26, IRON[2])
        rect(img, x, 2, 22, 1, IRON[3])
        rect(img, x + 2, 4, 18, 22, ok(.60, .050, 220))
        line(img, x + 4, 20, x + 13, 6, ok(.82, .030, 210), 2)
        line(img, x + 10, 24, x + 16, 14, ok(.74, .040, 212))
        if i == 1:
            for tx, ty in ((x + 2, 6), (x + 19, 10), (x + 6, 25), (x + 18, 25)):
                line(img, x + 12, 15, tx, ty, IRON[0])
        if i == 2:
            poly(img, [(x + 5, 8), (x + 15, 6), (x + 19, 18), (x + 12, 24), (x + 4, 17)], ok(.22, .030, 240))
            poly(img, [(x + 6, 27), (x + 10, 27), (x + 8, 31)], ok(.80, .030, 210))
    # Blat i umywalki.
    box3(img, 2, 32, 92, 9, PORC, 4)
    for x in (17, 48, 79):
        ell(img, x, 34, 10, 3, lambda nx, ny: PORC[0] if ny < 0 else PORC[1])
        ell(img, x, 34.5, 7, 1.8, WATERBLUE[1])
        rect(img, x - 1, 27, 2, 5, IRON[3]); rect(img, x - 1, 27, 6, 2, IRON[3])
        # Syfon i rura.
        rect(img, x - 1, 41, 3, 12, IRON[2]); rect(img, x - 1, 41, 1, 12, IRON[3])
        rect(img, x - 3, 47, 7, 3, IRON[1])
    for x in (4, 30, 62, 90):
        rect(img, x, 41, 3, 14, PORC[1])
    # Dozownik mydła i rolka ręczników.
    rect(img, 31, 25, 4, 7, PINK[1]); rect(img, 31, 24, 3, 1, IRON[3])
    rect(img, 62, 27, 5, 5, PAPER[2])
    patch(img, 88, 8, 6, 8, MOSS, rng, .65)
    patch(img, 20, 45, 6, 8, RUST, rng, .6)
    speckle(img, PORC[0], 12, rng, only={PORC[2]})
    outline(img, OUT)
    shadow(img, 48, 55, 46, 4)
    return img


@frame(UW, 'urinals', 96, 46)
def uw_urinals(img):
    """Trzy pisuary z przegródkami; nad jednym wciąż mruga zielona dioda."""
    rng = random.Random(263)
    for i, x in enumerate((8, 38, 68)):
        cx = x + 10
        rect(img, cx - 2, 1, 4, 8, IRON[2]); rect(img, cx - 2, 1, 1, 8, IRON[3])
        poly(img, [(cx - 8, 9), (cx + 8, 9), (cx + 9, 26), (cx + 4, 36), (cx - 4, 36), (cx - 9, 26)],
             lambda x, y: PORC[3] if x < cx - 4 else PORC[2] if x < cx + 4 else PORC[1])
        ell(img, cx, 21, 5.5, 10, lambda nx, ny: PORC[0] if ny < -.2 else PORC[1])
        ell(img, cx, 29, 3, 2, WATERBLUE[1])
        rect(img, cx - 1, 36, 2, 7, IRON[1])
        img.put(cx + 1, 4, GLOW[3] if i == 1 else IRON[0])
    for x in (2, 32, 62, 92):
        box3(img, x, 8, 3, 30, DOOR, 2)
    patch(img, 80, 30, 6, 6, MOSS, rng, .6)
    patch(img, 20, 34, 4, 6, RUST, rng, .55)
    outline(img, OUT)
    shadow(img, 48, 42, 45, 4)
    return img


@frame(UW, 'desk', 68, 48)
def uw_desk(img):
    """Biurko z monitorem kineskopowym (wciąż świeci), klawiaturą, kubkiem i papierami."""
    rng = random.Random(264)
    box3(img, 4, 22, 60, 9, WOOD, 5)
    for x in (6, 56):
        rect(img, x, 31, 5, 13, WOOD[1]); rect(img, x, 31, 2, 13, WOOD[2])
    rect(img, 44, 31, 12, 10, WOOD[1])
    for y in (33, 37):
        rect(img, 45, y, 10, 1, WOOD[0]); rect(img, 49, y + 1, 2, 1, BRASS[2])
    # Monitor.
    box3(img, 18, 4, 24, 18, PORC, 3)
    rect(img, 21, 9, 16, 10, ok(.30, .040, 220))
    rect(img, 22, 10, 14, 8, GLOW[0])
    for y in (11, 13, 15):
        rect(img, 23, y, rng.randrange(5, 11), 1, GLOW[2])
    img.put(23 + 9, 16, GLOW[3])
    rect(img, 27, 22, 8, 2, PORC[1])
    # Klawiatura i mysz.
    rect(img, 18, 24, 24, 4, PORC[1])
    for x in range(19, 41, 2):
        img.put(x, 25, PORC[3]); img.put(x, 26, PORC[3])
    ell(img, 46, 26, 2, 1.5, PORC[2])
    # Kubek i teczki.
    rect(img, 9, 18, 6, 6, RED[2]); rect(img, 9, 18, 6, 1, RED[3]); rect(img, 15, 20, 2, 2, RED[1])
    for x, y, c in ((49, 19, PAPER[2]), (52, 16, PAPER[3]), (55, 20, YELLOW[1])):
        poly(img, [(x, y), (x + 8, y + 1), (x + 7, y + 5), (x - 1, y + 4)], c)
    patch(img, 8, 29, 6, 4, MOSS, rng, .6)
    speckle(img, WOOD[3], 10, rng, only={WOOD[2]})
    outline(img, OUT)
    shadow(img, 34, 43, 33, 4)
    return img


@frame(UW, 'copier', 60, 46)
def uw_copier(img):
    """Kserokopiarka z otwartą klapą; wokół pływają kartki, lampa skanera świeci."""
    rng = random.Random(265)
    poly(img, [(12, 2), (44, 4), (46, 14), (14, 14)], lambda x, y: PORC[1] if y < 6 else PORC[0])
    box3(img, 8, 14, 40, 26, PORC, 4)
    rect(img, 11, 15, 30, 2, GLOW[2])
    rect(img, 11, 20, 34, 1, PORC[0]); rect(img, 11, 29, 34, 1, PORC[0])
    rect(img, 36, 22, 9, 5, IRON[1]); img.put(38, 23, GLOW[3]); img.put(41, 23, RED[2]); img.put(43, 25, YELLOW[2])
    rect(img, 13, 31, 20, 2, IRON[1])
    poly(img, [(46, 24), (56, 21), (57, 25), (47, 28)], PAPER[2])
    for x, y, a in ((2, 30, 1), (49, 36, -1), (1, 39, -1), (51, 9, 1)):
        poly(img, [(x, y), (x + 7, y + 2 * a), (x + 6, y + 6 + a), (x - 1, y + 4)], PAPER[3] if a > 0 else PAPER[2])
        line(img, x + 1, y + 2, x + 5, y + 2 + a, IRON[2])
    patch(img, 12, 36, 6, 4, MOSS, rng, .6)
    patch(img, 46, 16, 4, 5, RUST, rng, .5)
    outline(img, OUT)
    shadow(img, 29, 41, 26, 4)
    return img


@frame(UW, 'cart', 60, 50)
def uw_cart(img):
    """Wózek sprzątaczki: mop, wiadro, płyny i worek na śmieci."""
    rng = random.Random(266)
    tube(img, curve([(46, 2), (42, 20), (40, 36)], 30), 2.4, 2.4, WOOD)
    ball(img, 47, 4, 4, 3, IVORY)
    for i in range(6):
        line(img, 46 + i - 2, 5, 43 + i * 2, 13 + (i % 2) * 2, IVORY[1])
    # Worek.
    ball(img, 11, 27, 10, 13, IRON, -.12)
    rect(img, 8, 12, 6, 4, IRON[1])
    # Wózek.
    box3(img, 18, 22, 32, 6, WATERBLUE, 2)
    box3(img, 18, 36, 32, 5, WATERBLUE, 2)
    for x in (18, 48):
        rect(img, x, 16, 2, 28, IRON[2])
    for x, ramp in ((21, PINK), (27, MOSS), (33, ORANGE)):
        rect(img, x, 15, 4, 7, ramp[1]); rect(img, x, 15, 1, 7, ramp[2]); rect(img, x + 1, 13, 2, 2, PORC[2])
    box3(img, 26, 29, 16, 8, YELLOW, 2)
    for x in (21, 45):
        ell(img, x, 45, 3, 3, IRON[0]); ell(img, x, 45, 1.2, 1.2, IRON[2])
    patch(img, 46, 40, 5, 4, RUST, rng, .6)
    patch(img, 8, 36, 6, 4, MOSS, rng, .55)
    outline(img, OUT)
    shadow(img, 30, 46, 28, 3)
    return img


def toilet(img, state):
    """Sedes z rezerwuarem; stan 0 — zamknięta deska, 1 — uchylona, 2 — otwarta, a w środku złota kaczka."""
    cistern_tank(img, 5, 3, 18, 13)
    porcelain_bowl(img, 14, 22, 11, water=state > 0)
    if state == 0:
        ell(img, 14, 23, 11, 4.5, lambda nx, ny: PORC[3] if ny < -.2 else PORC[2])
        ell(img, 14, 23, 7, 2.5, PORC[2])
        line(img, 8, 26, 20, 26, PORC[1])
    else:
        lift = 6 if state == 1 else 11
        ell(img, 14, 22 - lift, 10, 3 + lift / 3, lambda nx, ny: PORC[2] if nx * nx + ny * ny > .45 else PORC[1])
        if state == 2:
            ball(img, 14, 22, 4, 3, YELLOW, .1)
            ball(img, 17, 19, 2.4, 2.4, YELLOW, .15)
            img.put(18, 18, IRON[0]); rect(img, 19, 19, 2, 1, ORANGE[1])
    patch(img, 8, 14, 3, 3, RUST, random.Random(267), .5)
    patch(img, 22, 33, 4, 3, MOSS, random.Random(268), .6)
    return done(img, (15, 36, 12, 3))


for _s in range(3):
    def _fn(img, state=_s):
        toilet(img, state)
    UW[f'wc_{_s}'] = (28, 40, _fn)


@frame(UW, 'toilet', 28, 40)
def uw_toilet(img):
    """Otwarty sedes, który wciąż bulgocze."""
    cistern_tank(img, 5, 3, 18, 14)
    porcelain_bowl(img, 14, 23, 11)
    ell(img, 14, 17, 10, 3.5, lambda nx, ny: PORC[2] if nx * nx + ny * ny > .4 else PORC[1])
    rect(img, 22, 6, 3, 1, IRON[3])
    patch(img, 6, 6, 4, 6, MOSS, random.Random(269), .55)
    done(img, (15, 36, 12, 3))


@frame(UW, 'sink', 30, 50)
def uw_sink(img):
    """Pojedyncza umywalka z lusterkiem i kapiącym kranem."""
    rect(img, 5, 1, 20, 22, IRON[2]); rect(img, 5, 1, 20, 1, IRON[3])
    rect(img, 7, 3, 16, 18, ok(.60, .050, 220))
    line(img, 9, 17, 17, 5, ok(.82, .030, 210), 2)
    rect(img, 14, 23, 2, 6, IRON[3]); rect(img, 14, 23, 6, 2, IRON[3])
    img.put(19, 27, WATERBLUE[3])
    poly(img, [(2, 29), (28, 29), (25, 37), (18, 40), (12, 40), (5, 37)], lambda x, y: PORC[2] if x < 18 else PORC[1])
    ell(img, 15, 29.5, 13, 3, lambda nx, ny: PORC[3] if abs(ny) > .4 else PORC[1])
    ell(img, 15, 30, 8, 1.5, WATERBLUE[1])
    rect(img, 12, 40, 6, 6, PORC[1]); rect(img, 12, 40, 2, 6, PORC[2])
    patch(img, 8, 36, 4, 4, RUST, random.Random(270), .5)
    done(img, (15, 46, 10, 3))


@frame(UW, 'cooler', 22, 48)
def uw_cooler(img):
    """Dystrybutor wody z baniakiem — pod wodą zupełnie niepotrzebny, ale wciąż bulgocze."""
    ell(img, 11, 10, 8, 9, lambda nx, ny: WATERBLUE[3] if nx < -.4 else WATERBLUE[2] if nx < .35 else WATERBLUE[1])
    for y in (6, 11, 15):
        rect(img, 4, y, 14, 1, WATERBLUE[1])
    rect(img, 8, 18, 6, 3, WATERBLUE[0])
    box3(img, 3, 21, 16, 23, PORC, 3)
    rect(img, 6, 26, 10, 7, PORC[0])
    rect(img, 7, 26, 2, 3, RED[2]); rect(img, 12, 26, 2, 3, WATERBLUE[1])
    rect(img, 7, 32, 8, 1, IRON[2])
    patch(img, 17, 40, 4, 6, MOSS, random.Random(271), .6)
    done(img, (11, 45, 10, 3))


@frame(UW, 'cabinet', 28, 42)
def uw_cabinet(img):
    """Szafa na akta z wysuniętą szufladą pełną teczek."""
    rng = random.Random(272)
    box3(img, 3, 6, 20, 32, IRON, 3)
    for y in (10, 19, 28):
        rect(img, 5, y, 15, 8, IRON[2]); rect(img, 5, y, 15, 1, IRON[3]); rect(img, 10, y + 3, 5, 1, IRON[0])
    box3(img, 2, 21, 24, 9, IRON, 2)
    for i, ramp in enumerate((YELLOW, PAPER, PINK, PAPER, YELLOW)):
        rect(img, 4 + i * 4, 16 + (i % 2), 3, 6, ramp[2])
        rect(img, 4 + i * 4, 16 + (i % 2), 3, 1, ramp[3])
    patch(img, 6, 34, 5, 5, RUST, rng, .65)
    patch(img, 20, 8, 4, 4, MOSS, rng, .5)
    done(img, (14, 39, 13, 3))


@frame(UW, 'chair', 30, 32)
def uw_chair(img):
    """Obrotowe krzesło biurowe."""
    rect(img, 8, 2, 14, 13, DOOR[1]); rect(img, 9, 3, 12, 11, DOOR[2]); rect(img, 9, 3, 12, 2, DOOR[3])
    rect(img, 14, 15, 2, 5, IRON[1])
    ell(img, 15, 19, 10, 4, lambda nx, ny: DOOR[2] if ny < 0 else DOOR[1])
    rect(img, 14, 22, 3, 5, IRON[2])
    for dx in (-9, -4, 5, 10):
        line(img, 15, 26, 15 + dx, 29, IRON[2])
        rect(img, 14 + dx, 29, 2, 2, IRON[0])
    patch(img, 11, 10, 3, 4, MOSS, random.Random(273), .5)
    done(img, (15, 29, 12, 3))


@frame(UW, 'plant', 28, 42)
def uw_plant(img):
    """Biurowa roślina w donicy — jako jedyna świetnie się tu czuje."""
    rng = random.Random(274)
    for i in range(9):
        tx, ty = rng.uniform(3, 25), rng.uniform(3, 18)
        tube(img, curve([(14, 30), (14 + (tx - 14) * .3, 18), (tx, ty)], 14), 2, 1.4, MOSS, -.1)
        ell(img, tx, ty, 3.6, 2.4, lambda nx, ny: MOSS[3] if ny < -.2 else MOSS[2] if nx < .4 else MOSS[1])
    poly(img, [(6, 29), (22, 29), (19, 39), (9, 39)], lambda x, y: RUST[2] if x < 16 else RUST[1])
    rect(img, 5, 28, 18, 3, RUST[3])
    done(img, (15, 39, 11, 3))


@frame(UW, 'bin', 22, 26)
def uw_bin(img):
    """Kosz pełen mokrych papierów."""
    poly(img, [(3, 8), (19, 8), (17, 23), (5, 23)], lambda x, y: IRON[2] if x < 12 else IRON[1])
    for x in range(6, 17, 3):
        line(img, x, 10, x, 21, IRON[0])
    ell(img, 11, 8, 9, 3, IRON[3]); ell(img, 11, 8, 7, 2, IRON[0])
    for cx, cy in ((8, 7), (13, 5), (16, 8), (11, 8)):
        ball(img, cx, cy, 3, 2.6, PAPER, .05)
    ball(img, 3, 21, 2.6, 2.2, PAPER)
    done(img, (12, 23, 9, 2))


@frame(UW, 'wetfloor', 22, 28)
def uw_wetfloor(img):
    """Żółta tabliczka „uwaga, mokra podłoga” — spóźniona o kilkadziesiąt lat."""
    poly(img, [(6, 2), (16, 2), (20, 25), (2, 25)], lambda x, y: YELLOW[2] if x < 12 else YELLOW[1])
    rect(img, 8, 4, 6, 2, IRON[0])
    img.put(12, 9, IRON[0]); img.put(13, 9, IRON[0]); img.put(12, 10, IRON[0]); img.put(13, 10, IRON[0])
    line(img, 12, 11, 9, 16, IRON[0], 2)
    line(img, 10, 13, 15, 12, IRON[0]); line(img, 10, 13, 6, 12, IRON[0])
    line(img, 9, 16, 14, 17, IRON[0]); line(img, 9, 16, 6, 20, IRON[0])
    line(img, 5, 22, 17, 22, IRON[0])
    rect(img, 2, 25, 3, 2, YELLOW[0]); rect(img, 17, 25, 3, 2, YELLOW[0])
    done(img, (12, 25, 10, 3))


@frame(UW, 'mopbucket', 28, 38)
def uw_mopbucket(img):
    """Wiadro z wyżymaczką i mopem."""
    tube(img, curve([(22, 2), (17, 14), (13, 24)], 24), 2.4, 2.4, WOOD)
    poly(img, [(3, 18), (23, 18), (21, 33), (5, 33)], lambda x, y: YELLOW[2] if x < 9 else YELLOW[1] if x < 18 else YELLOW[0])
    ell(img, 13, 18, 10, 3.5, YELLOW[3]); ell(img, 13, 18, 8, 2.4, WATERBLUE[0])
    for i in range(7):
        line(img, 12, 17, 6 + i * 2, 20 + (i % 3), IVORY[1])
    box3(img, 15, 12, 9, 7, IRON, 2)
    for x in (7, 19):
        ell(img, x, 34, 2, 2, IRON[0])
    patch(img, 6, 30, 4, 4, RUST, random.Random(275), .6)
    done(img, (14, 34, 12, 3))


@frame(UW, 'floorlamp', 22, 58)
def uw_floorlamp(img):
    """Lampa biurowa na wysokiej nodze — abażur wciąż świeci."""
    rect(img, 10, 14, 2, 39, IRON[2]); rect(img, 10, 14, 1, 39, IRON[3])
    ell(img, 11, 53, 7, 2.6, lambda nx, ny: IRON[2] if ny < 0 else IRON[1])
    poly(img, [(6, 3), (16, 3), (20, 15), (2, 15)], lambda x, y: BULB[2] if x < 12 else BULB[1])
    rect(img, 3, 15, 17, 2, BULB[3])
    rect(img, 6, 3, 11, 1, BULB[3])
    patch(img, 14, 9, 5, 5, MOSS, random.Random(276), .4)
    done(img, (12, 54, 8, 2))


@frame(UW, 'roll', 20, 14)
def uw_roll(img):
    """Rozwinięta rolka papieru toaletowego."""
    tube(img, curve([(8, 9), (13, 13), (15, 8), (19, 11)], 24), 3, 3, PAPER, .05)
    ell(img, 6, 7, 5, 5, lambda nx, ny: PAPER[3] if ny < .1 else PAPER[2])
    ell(img, 6, 7, 2, 2, IRON[1])
    done(img)


@frame(UW, 'sheets', 22, 16)
def uw_sheets(img):
    """Kilka namokłych kartek z biura."""
    for pts, c in (([(2, 6), (11, 3), (13, 11), (4, 13)], PAPER[2]), ([(9, 4), (19, 6), (17, 14), (8, 12)], PAPER[3])):
        poly(img, pts, c)
    for y, x0 in ((7, 10), (9, 11), (11, 10)):
        line(img, x0, y, x0 + 6, y + 1, IRON[2])
    done(img)


@frame(UW, 'mug', 14, 13)
def uw_mug(img):
    """Kubek „najlepszy pracownik” — przewrócony."""
    ball(img, 6, 6, 4.5, 4.5, PORC)
    ell(img, 3.5, 6, 2, 4, IRON[1])
    rect(img, 8, 5, 2, 3, RED[2])
    ell(img, 11, 7, 2, 3, PORC[1]); ell(img, 11, 7, .8, 1.6, CLR)
    done(img, (8, 10, 5, 2))


@frame(UW, 'keyboard', 24, 12)
def uw_keyboard(img):
    """Klawiatura z kilkoma brakującymi klawiszami."""
    rng = random.Random(277)
    rect(img, 2, 2, 20, 8, PORC[1]); rect(img, 2, 2, 20, 1, PORC[2])
    for y in (4, 6, 8):
        for x in range(3, 20, 3):
            if rng.random() > .2:
                rect(img, x, y, 2, 1, PORC[3])
    line(img, 20, 2, 23, 0, IRON[1])
    done(img)


@frame(UW, 'pipes', 26, 40)
def uw_pipes(img):
    """Rury na licu muru z zaworem i zaciekiem."""
    for x, ramp in ((6, IRON), (16, RUST)):
        rect(img, x, 0, 4, 36, ramp[2]); rect(img, x, 0, 1, 36, ramp[3]); rect(img, x + 3, 0, 1, 36, ramp[0])
        for y in (8, 26):
            rect(img, x - 1, y, 6, 3, ramp[1])
    ell(img, 8, 18, 5, 5, lambda nx, ny: RED[2] if nx * nx + ny * ny > .4 else RED[0])
    img.put(8, 18, RED[3])
    rect(img, 17, 35, 2, 4, WATERBLUE[2])
    patch(img, 17, 18, 3, 8, MOSS, random.Random(278), .6)
    done(img)


@frame(UW, 'dryer', 20, 22)
def uw_dryer(img):
    """Suszarka do rąk."""
    box3(img, 3, 2, 14, 12, PORC, 3)
    rect(img, 6, 14, 8, 3, IRON[2]); rect(img, 7, 16, 6, 1, IRON[0])
    img.put(14, 7, GLOW[3]); rect(img, 6, 7, 6, 2, PORC[0])
    for x in (7, 10, 13):
        img.put(x, 19, WATERBLUE[3])
    done(img)


@frame(UW, 'sign_wc', 24, 18)
def uw_sign(img):
    """Tabliczka WC z dwiema sylwetkami."""
    rect(img, 1, 1, 22, 15, WATERBLUE[1]); rect(img, 1, 1, 22, 1, WATERBLUE[3])
    for cx, skirt in ((7, False), (16, True)):
        ell(img, cx, 4.5, 1.8, 1.8, PORC[3])
        if skirt:
            poly(img, [(cx - 1, 7), (cx + 1, 7), (cx + 3, 12), (cx - 3, 12)], PORC[3])
        else:
            rect(img, cx - 2, 7, 4, 5, PORC[3])
        rect(img, cx - 1, 12, 1, 3, PORC[3]); rect(img, cx + 1, 12, 1, 3, PORC[3])
    rect(img, 11, 3, 1, 11, PORC[2])
    done(img)


@frame(UW, 'clock', 18, 18)
def uw_clock(img):
    """Zegar biurowy, który stanął za pięć dwunasta."""
    ell(img, 9, 9, 8, 8, IRON[1]); ell(img, 9, 9, 6.5, 6.5, PORC[3])
    for a in range(0, 360, 30):
        img.put(int(9 + 5 * math.cos(math.radians(a))), int(9 + 5 * math.sin(math.radians(a))), IRON[2])
    line(img, 9, 9, 7, 5, IRON[0]); line(img, 9, 9, 8, 3, IRON[0])
    line(img, 10, 4, 13, 11, ok(.70, .030, 210))
    done(img)


@frame(UW, 'poster', 22, 22)
def uw_poster(img):
    """Plakat „myj ręce”: krany, dłonie i krople (napis za mały, by go czytać)."""
    rect(img, 1, 1, 20, 19, PAPER[2]); rect(img, 1, 1, 20, 4, RED[2])
    rect(img, 3, 2, 16, 1, PAPER[3])
    rect(img, 9, 6, 5, 2, IRON[2]); rect(img, 9, 8, 2, 2, IRON[2])
    for y in (11, 13):
        img.put(10, y, WATERBLUE[1])
    ball(img, 8, 16, 4, 2.5, ORANGE, .2); ball(img, 14, 16, 4, 2.5, ORANGE, .15)
    poly(img, [(15, 20), (21, 20), (21, 14)], CLR)
    poly(img, [(15, 20), (21, 14), (17, 16)], PAPER[1])
    done(img)


@frame(UW, 'vending', 32, 50)
def uw_vending(img):
    """Automat z napojami pod murem — wciąż podświetlony."""
    rng = random.Random(239)
    rect(img, 4, 2, 24, 8, RED[2])
    rect(img, 4, 2, 24, 2, RED[3])
    rect(img, 4, 10, 24, 34, RED[1])
    rect(img, 4, 10, 3, 34, RED[2])
    rect(img, 25, 10, 3, 34, RED[0])
    rect(img, 7, 4, 18, 4, BULB[2])
    for x in range(9, 23, 4):
        rect(img, x, 5, 2, 2, RED[0])
    rect(img, 7, 12, 15, 21, GLOW[1])
    rect(img, 7, 12, 15, 2, GLOW[3])
    for row in range(3):
        rect(img, 7, 17 + row * 7, 15, 1, IRON[1])
        for col, ramp in enumerate((ORANGE, PURPLE, MOSS, PINK)):
            if (row, col) in ((1, 2), (2, 0)):
                continue
            x = 8 + col * 4
            rect(img, x, 13 + row * 7, 2, 4, ramp[1])
            img.put(x, 13 + row * 7, ramp[3])
    rect(img, 23, 14, 3, 6, IRON[2])
    img.put(24, 15, BULB[3])
    rect(img, 8, 36, 16, 5, IRON[0])
    rect(img, 8, 36, 16, 1, IRON[2])
    rect(img, 5, 44, 4, 2, IRON[1]); rect(img, 23, 44, 4, 2, IRON[1])
    patch(img, 26, 40, 5, 8, MOSS, rng, .65)
    patch(img, 6, 4, 4, 4, MOSS, rng, .5)
    line(img, 9, 13, 14, 20, IVORY[3])
    outline(img, OUT)
    shadow(img, 17, 45, 15, 5)
    return img


@frame(UW, 'tv', 42, 36)
def uw_tv(img):
    """Dwa stare telewizory: dolny martwy z pękniętym ekranem, na górnym komunikat „do wieży” (strzałka w górę)."""
    rng = random.Random(241)
    for (x, y, w, h, screen, ramp) in ((4, 17, 30, 17, False, WOOD), (12, 2, 24, 15, True, IRON)):
        rect(img, x, y, w, 3, ramp[3])
        rect(img, x, y + 3, w, h - 3, ramp[2])
        rect(img, x + w - 6, y + 3, 6, h - 3, ramp[1])
        sx, sy, sw, sh = x + 2, y + 5, w - 10, h - 7
        rect(img, sx - 1, sy - 1, sw + 2, sh + 2, ramp[0])
        rect(img, sx, sy, sw, sh, GLOW[0] if screen else ok(.30, .030, 220))
        if screen:
            cx = sx + sw // 2
            for i in range(3):
                rect(img, cx - i, sy + 1 + i, 1 + i * 2, 1, GLOW[3])
            rect(img, cx, sy + 4, 1, sh - 5, GLOW[3])
            rect(img, sx, sy + sh - 1, sw, 1, GLOW[1])
        else:
            line(img, sx + 2, sy + 1, sx + 9, sy + 8, IVORY[1])
            line(img, sx + 6, sy + 4, sx + 12, sy + 3, IVORY[1])
        img.put(x + w - 3, y + 6, BRASS[2]); img.put(x + w - 3, y + 9, BRASS[2])
    line(img, 34, 30, 40, 33, IRON[0])
    line(img, 40, 33, 37, 34, IRON[0])
    patch(img, 8, 30, 6, 5, MOSS, rng, .65)
    outline(img, OUT)
    shadow(img, 21, 33, 20, 3)
    return img


@frame(UW, 'duck', 16, 15)
def uw_duck(img):
    """Gumowa kaczka — unosi się nad posadzką i nic sobie z tego nie robi."""
    ball(img, 7, 9, 6, 4, DUCK)
    ball(img, 10, 5, 3.5, 3.5, DUCK, .05)
    rect(img, 13, 5, 2, 2, ORANGE[1])
    img.put(11, 4, IRON[0])
    line(img, 1, 6, 3, 8, DUCK[2], 2)
    return done(img)


def fish(img, ramp, wag):
    """Rybka widziana z góry, głową w prawo."""
    ball(img, 9, 5, 5, 2.8, ramp)
    poly(img, [(5, 5), (1, 2 + wag), (2, 5 + wag), (1, 8 + wag)], ramp[1])
    poly(img, [(9, 3), (7, 1), (11, 3)], ramp[1])
    poly(img, [(9, 7), (7, 9), (11, 7)], ramp[1])
    img.put(12, 4, IRON[0])
    done(img)


for _k, _ramp in enumerate((ORANGE, GLOW, PINK)):
    for _f, _wag in enumerate((-1, 1)):
        def _fn(img, ramp=_ramp, wag=_wag):
            fish(img, ramp, wag)
        UW[f'fish{_k}_{_f}'] = (16, 11, _fn)


def frog(img, step):
    """Żaba z góry — w zalanych toaletach czuje się jak u siebie."""
    for side in (-1, 1):
        line(img, 11 + side * 3, 10, 11 + side * (8 + step), 13 + step, MOSS[1], 2)
        line(img, 11 + side * (8 + step), 13 + step, 11 + side * 6, 15, MOSS[1])
        line(img, 11 + side * 4, 6, 11 + side * 8, 4 - step, MOSS[1])
    ball(img, 11, 8, 5.5, 5, MOSS)
    for side in (-1, 1):
        ball(img, 11 + side * 3, 3, 2.2, 2.2, MOSS, .15)
        img.put(11 + side * 3, 3, IRON[0])
    done(img)


for _f in range(2):
    def _fn(img, step=_f):
        frog(img, step)
    UW[f'frog_{_f}'] = (23, 17, _fn)


# ----------------- biuro klozetowej za regipsem (krok 235) -----------------


@frame(UW, 'stalls_side', 48, 102)
def uw_stalls_side(img):
    """Rząd trzech kabin pod bocznym murem (przy lewym; przy prawym — odbicie): przegrody, sedesy bokiem, drzwi."""
    rng = random.Random(285)
    for i in range(3):
        y = 4 + i * 32
        # Sedes widziany z boku: rezerwuar przy murze, muszla ku drzwiom.
        rect(img, 4, y + 7, 9, 18, PORC[2]); rect(img, 4, y + 7, 9, 3, PORC[3]); rect(img, 6, y + 8, 4, 1, IRON[2])
        ell(img, 22, y + 17, 9, 7, lambda nx, ny: PORC[3] if ny < 0 else PORC[1])
        ell(img, 23, y + 17, 6, 4, lambda nx, ny: WATERBLUE[0] if ny < -.2 else WATERBLUE[1])
        rect(img, 13, y + 13, 3, 9, PORC[2])
        if i == 1:
            ell(img, 30, y + 8, 3, 3, PAPER[3]); img.put(30, y + 8, IRON[1])
    # Drzwi: zamknięte „zajęte”, uchylone i urwane na posadzce.
    for i, x in ((0, 36), (2, 36)):
        y = 4 + i * 32
        rect(img, x, y + 3, 5, 28, DOOR[2]); rect(img, x, y + 3, 2, 28, DOOR[3]); rect(img, x + 4, y + 3, 1, 28, DOOR[1])
        rect(img, x + 1, y + 16, 3, 3, RED[2] if i == 0 else BRASS[2])
    poly(img, [(36, 36), (47, 44), (45, 48), (34, 40)], lambda x, y: DOOR[2] if y < 43 else DOOR[1])
    # Przegrody (z góry: jasna krawędź i lico).
    for k in range(4):
        y = k * 32
        rect(img, 2, y, 39, 3, IRON[3])
        rect(img, 2, y + 3, 39, 5, DOOR[1]); rect(img, 2, y + 3, 39, 1, DOOR[3])
        rect(img, 38, y + 7, 3, 3, IRON[1])
    patch(img, 8, 32, 7, 5, MOSS, rng, .65)
    patch(img, 10, 92, 6, 4, RUST, rng, .55)
    outline(img, OUT)
    return img


@frame(UW, 'tip_table', 34, 42)
def uw_tip_table(img):
    """Stolik klozetowej przy wejściu do biura: talerzyk z drobnymi, wieża papieru i kartka „2 zł”."""
    rng = random.Random(281)
    box3(img, 2, 22, 30, 7, WOOD, 4)
    for x in (4, 27):
        rect(img, x, 29, 3, 11, WOOD[1]); rect(img, x, 29, 1, 11, WOOD[2])
    # Cerata w kratkę.
    for x in range(3, 31):
        for y in range(22, 26):
            if (x // 3 + y // 2) % 2 == 0:
                img.put(x, y, RED[2])
    # Talerzyk z monetami.
    ell(img, 10, 23, 7, 3, lambda nx, ny: PORC[3] if ny < 0 else PORC[1])
    for cx, cy, c in ((8, 22, BRASS[2]), (11, 23, BRASS[3]), (13, 22, IRON[3]), (10, 21, BRASS[2])):
        ell(img, cx, cy, 1.6, 1.2, c)
    # Trzy rolki jedna na drugiej.
    for k, y in enumerate((20, 14, 8)):
        rect(img, 21, y - 2, 9, 6, PAPER[2 if k % 2 else 3])
        ell(img, 25.5, y - 2, 4.5, 1.8, PAPER[3]); ell(img, 25.5, y - 2, 1.6, .8, IRON[1])
    # Kartka z ceną „2 ZŁ” (pismo 3×5).
    rect(img, 2, 7, 15, 9, PAPER[3]); rect(img, 2, 7, 15, 1, YELLOW[1])
    for ox, glyph in ((4, ('111', '001', '111', '100', '111')), (8, ('000', '000', '111', '010', '111')), (12, ('010', '011', '110', '010', '011'))):
        for gy, bits in enumerate(glyph):
            for gx, bit in enumerate(bits):
                if bit == '1':
                    img.put(ox + gx, 9 + gy, IRON[0])
    rect(img, 9, 17, 2, 5, WOOD[2])
    speckle(img, WOOD[3], 4, rng, only={WOOD[2]})
    outline(img, OUT)
    shadow(img, 17, 39, 16, 3)
    return img


@frame(UW, 'tea_table', 34, 40)
def uw_tea_table(img):
    """Szafka z czajnikiem, herbatą w szklance z koszyczkiem i tranzystorowym radiem."""
    box3(img, 3, 20, 28, 18, WOOD, 4)
    rect(img, 16, 24, 1, 14, WOOD[0])
    for x in (13, 19):
        rect(img, x, 29, 2, 3, BRASS[2])
    # Czajnik.
    ball(img, 10, 14, 6, 6, RED, .05)
    rect(img, 6, 19, 9, 2, IRON[1])
    rect(img, 8, 6, 5, 2, IRON[2]); line(img, 6, 12, 2, 9, RED[1], 2)
    # Szklanka w metalowym koszyczku.
    rect(img, 17, 13, 6, 8, ok(.60, .100, 50)); rect(img, 17, 12, 6, 1, PORC[3])
    rect(img, 17, 17, 6, 4, IRON[3]); rect(img, 23, 14, 2, 4, IRON[2])
    img.put(19, 9, PAPER[2]); img.put(20, 8, PAPER[2]); img.put(19, 7, PAPER[1])
    # Radio z anteną.
    box3(img, 24, 12, 9, 9, IRON, 2)
    ell(img, 27, 17, 2.2, 2.2, IRON[0]); rect(img, 30, 15, 2, 4, YELLOW[2])
    line(img, 31, 12, 33, 3, IRON[3])
    outline(img, OUT)
    shadow(img, 17, 37, 16, 3)
    return img


@frame(UW, 'tp_shelf', 32, 48)
def uw_tp_shelf(img):
    """Regał z zapasem papieru toaletowego i butlami płynu."""
    for x in (2, 28):
        rect(img, x, 2, 2, 42, IRON[2]); rect(img, x, 2, 1, 42, IRON[3])
    for y in (14, 28, 42):
        rect(img, 2, y, 28, 2, IRON[1]); rect(img, 2, y, 28, 1, IRON[3])
    for y in (10, 24):
        for x in (8, 16, 24):
            rect(img, x - 4, y - 2, 8, 6, PAPER[2])
            ell(img, x, y - 2, 4, 1.6, PAPER[3]); ell(img, x, y - 2, 1.4, .7, IRON[1])
    for x, c in ((5, WATERBLUE), (13, YELLOW), (21, PINK)):
        rect(img, x, 33, 7, 9, c[1]); rect(img, x, 33, 2, 9, c[2])
        rect(img, x + 2, 30, 3, 3, PORC[2])
        rect(img, x + 1, 36, 5, 3, PAPER[3])
    outline(img, OUT)
    shadow(img, 16, 45, 15, 3)
    return img


@frame(UW, 'knitting', 28, 18)
def uw_knitting(img):
    """Koszyk z włóczką i drutami — robótka klozetowej."""
    ball(img, 9, 7, 5, 5, PINK, .05)
    ball(img, 18, 8, 5, 4.5, PURPLE, .05)
    line(img, 6, 6, 12, 9, PINK[1]); line(img, 15, 7, 21, 9, PURPLE[1])
    line(img, 13, 2, 22, 12, IRON[3]); line(img, 22, 1, 12, 12, IRON[3])
    poly(img, [(2, 9), (26, 9), (22, 16), (6, 16)], lambda x, y: WOOD[2] if (x + y) % 4 < 2 else WOOD[1])
    rect(img, 2, 9, 25, 2, WOOD[3])
    outline(img, OUT)
    return img


# ================= Komnaty Pułapek =================

@frame(TV, 'serpent', 112, 72)
def tv_serpent(img):
    """Szkielet olbrzymiego węża zwinięty w piasku: kręgi, żebra i czaszka z kłami."""
    rng = random.Random(251)
    spine = curve([(8, 18), (26, 2), (56, 8), (50, 34)], 60) + curve([(50, 34), (44, 62), (84, 72), (90, 46)], 60)
    for i in range(3, len(spine) - 4, 7):
        (x, y), (nx_, ny_) = spine[i], spine[i + 3]
        dx, dy = nx_ - x, ny_ - y
        d = math.hypot(dx, dy) or 1
        ox, oy = -dy / d, dx / d
        L = 5 + 8 * math.sin(math.pi * i / len(spine))
        for side in (-1, 1):
            pts = curve([(x, y), (x + ox * side * L * .9, y + oy * side * L * .9), (x + ox * side * L - dx / d * 4, y + oy * side * L - dy / d * 4)], 16)
            tube(img, pts, 2.4, 1.2, BONE)
    for i in range(0, len(spine), 4):
        x, y = spine[i]
        r = 1.8 + 1.6 * min(1.0, i / 30)
        ball(img, x, y, r, r, BONE, .04)
    # Czaszka.
    poly(img, [(80, 36), (96, 26), (108, 30), (110, 40), (100, 50), (84, 48)], lambda x, y: BONE[2] if y < 36 else BONE[1])
    ball(img, 90, 38, 9, 10, BONE, .02)
    for ex, ey in ((94, 33), (96, 44)):
        ell(img, ex, ey, 3, 2.6, ok(.20, .040, 40))
        img.put(ex, ey, FIRE[1])
    for x, y, tx, ty in ((106, 33, 111, 25), (106, 41, 111, 50), (102, 46, 104, 54)):
        tube(img, curve([(x, y), ((x + tx) / 2 + 2, (y + ty) / 2), (tx, ty)], 12), 2.6, 1, BONE, .12)
    for x, y in ((86, 29), (84, 47)):
        tube(img, curve([(x, y), (x - 6, y + (-8 if y < 38 else 8)), (x - 14, y + (-7 if y < 38 else 7))], 14), 3.4, 1, BONE, -.06)
    speckle(img, BONE[0], 70, rng)
    outline(img, OUT)
    # Zaspy piasku częściowo przykrywają kości: postrzępione, bez obrysu, w tonach posadzki.
    for cx, cy, rx in ((22, 11, 12), (49, 50, 13), (83, 61, 15)):
        for k in range(7):
            ox = cx + rng.uniform(-rx * .7, rx * .7)
            oy = cy + rng.uniform(-2, 2)
            ell(img, ox, oy, rng.uniform(3, rx * .55), rng.uniform(1.6, 3.2),
                lambda nx, ny: SAND[2] if ny < -.25 else SAND[1])
        for _ in range(26):
            x, y = int(cx + rng.gauss(0, rx * .6)), int(cy + rng.gauss(0, 3))
            img.put(x, y, SAND[rng.choice((1, 2, 3))])
    return img


@frame(TV, 'hand', 56, 64)
def tv_hand(img):
    """Kolosalna kamienna dłoń wynurzona z piasku, trzyma kulę z zielonym żarem."""
    rng = random.Random(252)
    # Przedramię.
    poly(img, [(19, 58), (21, 38), (39, 38), (40, 58)], lambda x, y: LIME[3] if x < 26 else LIME[2] if x < 34 else LIME[1])
    rect(img, 18, 42, 24, 4, GOLD[2]); rect(img, 18, 42, 24, 1, GOLD[3])
    for x in range(21, 40, 4):
        img.put(x, 44, LAPIS[2])
    # Śródręcze i palce obejmujące kulę.
    ball(img, 29, 34, 13, 9, LIME, .02)
    for pts, w in (([(20, 34), (9, 26), (11, 14), (16, 9)], 6), ([(23, 31), (18, 20), (20, 10)], 5), ([(36, 31), (44, 22), (42, 10)], 5), ([(40, 35), (50, 30), (48, 18), (44, 14)], 6)):
        p = curve(pts, 30)
        tube(img, p, w + 1, w - 1.5, LIME)
    outline(img, OUT)
    orb = Img(img.w, img.h)
    ball(orb, 30, 18, 10, 10, JADE, .06)
    ball(orb, 30, 18, 5, 5, oks((.70, .12, 170), (.82, .14, 165), (.93, .10, 160)), .1)
    orb.put(26, 13, EYE); orb.put(27, 13, EYE); orb.put(26, 14, EYE)
    outline(orb, OUT)
    img.blit(orb, 0, 0)
    for x, y in ((24, 36), (33, 37), (30, 41), (27, 50), (26, 51), (35, 33)):
        img.put(x, y, LIME[0])
    speckle(img, LIME[1], 36, rng, only={LIME[2], LIME[3]})
    mound = Img(img.w, img.h)
    ell(mound, 29, 57, 23, 6, lambda nx, ny: SAND[3] if ny < -.35 else SAND[2] if ny < .35 else SAND[1])
    outline(mound, OUT)
    img.blit(mound, 0, 0)
    for _ in range(6):
        rect(img, rng.randrange(6, 48), rng.randrange(56, 61), 2, 2, LIME[2])
    shadow(img, 31, 59, 25, 5)
    return img


def sarcophagus(img, ajar):
    """Sarkofag leżący wzdłuż (góra = głowa): złoto i lazur, chusta w pasy, skrzyżowane ręce."""
    shell = curve([(5, 14), (5, 0), (29, 0), (29, 14)], 24) + [(27, 58), (21, 63), (13, 63), (7, 58)]
    poly(img, shell, lambda x, y: GOLD[2] if x < 17 else GOLD[1])
    for x, y in shell:
        img.put(int(x), int(y), GOLD[0])
    # Chusta: pasy lazuru.
    poly(img, curve([(8, 16), (7, 2), (27, 2), (26, 16)], 20) + [(29, 24), (5, 24)], lambda x, y: LAPIS[2] if (y // 2) % 2 else GOLD[3])
    ball(img, 17, 13, 6, 7, GOLD, .12)
    for ex in (14, 20):
        rect(img, ex - 1, 12, 3, 1, LAPIS[0])
    rect(img, 16, 17, 3, 1, GOLD[0])
    rect(img, 15, 21, 5, 5, LAPIS[1])
    # Kołnierz.
    for i, ramp in enumerate((JADE, CRIMSON, LAPIS)):
        for x, y in curve([(9 - i, 22 + i * 2), (17, 30 + i * 3), (25 + i, 22 + i * 2)], 30):
            rect(img, x, y, 2, 2, ramp[2])
    # Ręce skrzyżowane i berła.
    line(img, 9, 33, 24, 43, GOLD[3], 3)
    line(img, 25, 33, 10, 43, GOLD[3], 3)
    line(img, 9, 31, 9, 45, LAPIS[2], 2)
    line(img, 25, 31, 25, 45, CRIMSON[2], 2)
    # Pasy na nogach.
    for y in (47, 52, 57):
        for x in range(img.w):
            c = img.get(x, y)
            if c and c[3]:
                img.put(x, y, LAPIS[2] if y != 52 else JADE[2])
    rect(img, 16, 46, 3, 14, GOLD[0])
    if ajar:
        # Wieko uchylone: ciemna szczelina z prawej i dwa świecące punkty.
        poly(img, [(22, 4), (29, 12), (29, 44), (25, 56), (22, 40), (24, 22)], ok(.17, .040, 300))
        for y in (16, 17):
            img.put(26, y, EYE)
            img.put(28, y + 1, EYE)
        for y in range(30, 36):
            img.put(25 + (y % 2), y, BONE[1])
    done(img, (19, 62, 15, 4))


@frame(TV, 'sarcophagus_0', 34, 67)
def tv_sarc0(img):
    sarcophagus(img, False)


@frame(TV, 'sarcophagus_1', 34, 67)
def tv_sarc1(img):
    sarcophagus(img, True)


def jackal(img, ox, oy):
    """Siedzący strażnik o długich uszach (lewa-góra ciała w (ox, oy)), czarny bazalt ze złotem."""
    # Zad i tułów.
    ball(img, ox + 11, oy + 27, 10, 8, BASALT, .12)
    poly(img, [(ox + 6, oy + 14), (ox + 17, oy + 14), (ox + 19, oy + 30), (ox + 4, oy + 30)], lambda x, y: BASALT[3] if x < ox + 9 else BASALT[2] if x < ox + 15 else BASALT[1])
    # Łapy.
    for x in (ox + 5, ox + 13):
        rect(img, x, oy + 24, 4, 10, BASALT[2]); rect(img, x, oy + 24, 1, 10, BASALT[3])
        rect(img, x - 1, oy + 33, 6, 2, BASALT[3])
    # Głowa z pyskiem i uszy.
    ball(img, ox + 11, oy + 10, 7, 6, BASALT, .14)
    poly(img, [(ox + 8, oy + 11), (ox + 14, oy + 11), (ox + 12, oy + 19), (ox + 10, oy + 19)], BASALT[2])
    rect(img, ox + 10, oy + 18, 2, 2, BASALT[0])
    for side, x in ((-1, ox + 6), (1, ox + 16)):
        poly(img, [(x - 3, oy + 8), (x + side * 2, oy - 3), (x + 3, oy + 7)], BASALT[2])
        line(img, x + side, oy + 1, x, oy + 6, GOLD[1])
    for ex in (ox + 8, ox + 13):
        img.put(ex, oy + 9, FIRE[3])
    # Obroża.
    rect(img, ox + 6, oy + 18, 11, 3, GOLD[2]); rect(img, ox + 6, oy + 18, 11, 1, GOLD[3])
    img.put(ox + 11, oy + 21, LAPIS[2]); img.put(ox + 11, oy + 22, LAPIS[2])


def plinth(img, x, y, w, h, trim=GOLD):
    """Cokół: blat i front."""
    rect(img, x, y, w, 4, LIME[3])
    rect(img, x, y, w, 1, LIME[4])
    rect(img, x, y + 4, w, h - 4, LIME[1])
    rect(img, x, y + 4, 2, h - 4, LIME[2])
    rect(img, x + w - 2, y + 4, 2, h - 4, LIME[0])
    for i in range(x + 3, x + w - 3, 4):
        rect(img, i, y + 6, 2, 2, trim[2] if (i // 4) % 2 else trim[1])


@frame(TV, 'jackal', 32, 52)
def tv_jackal(img):
    jackal(img, 5, 6)
    outline(img, OUT)
    base = Img(32, 52)
    plinth(base, 3, 40, 26, 10)
    outline(base, OUT)
    base.blit(img, 0, 0)
    shadow(base, 17, 49, 15, 4)
    return base


@frame(TV, 'cat', 24, 36)
def tv_cat(img):
    """Posąg kota z jadeitu, z kolczykiem."""
    ball(img, 12, 24, 8, 7, JADE, .02)
    poly(img, [(8, 14), (16, 14), (18, 29), (6, 29)], lambda x, y: JADE[3] if x < 10 else JADE[2] if x < 14 else JADE[1])
    ball(img, 12, 10, 6, 5.5, JADE, .06)
    for x, side in ((8, -1), (16, 1)):
        poly(img, [(x - 3, 8), (x + side, 0), (x + 3, 7)], JADE[2])
    for ex in (10, 14):
        img.put(ex, 10, GOLD[3])
    img.put(12, 12, JADE[0])
    rect(img, 8, 15, 9, 2, GOLD[2])
    img.put(18, 11, GOLD[3]); img.put(18, 12, GOLD[2])
    tube(img, curve([(18, 28), (23, 26), (20, 20)], 16), 3, 2, JADE)
    for x in (8, 13):
        rect(img, x, 28, 3, 3, JADE[2])
    rect(img, 3, 31, 18, 3, LIME[2]); rect(img, 3, 31, 18, 1, LIME[3])
    done(img, (13, 34, 11, 2))


GLYPHS = (
    ('.#.', '###', '.#.', '.#.'),
    ('###', '#.#', '###', '...'),
    ('#..', '##.', '.##', '..#'),
    ('.#.', '#.#', '.#.', '###'),
    ('###', '.#.', '#.#', '#.#'),
    ('#.#', '.#.', '.#.', '###'),
)


def glyph(img, x, y, i, c):
    for dy, row in enumerate(GLYPHS[i % len(GLYPHS)]):
        for dx, ch in enumerate(row):
            if ch == '#':
                img.put(x + dx, y + dy, c)


@frame(TV, 'obelisk', 24, 62)
def tv_obelisk(img):
    poly(img, [(8, 9), (12, 1), (16, 9), (18, 52), (6, 52)], lambda x, y: LIME[3] if x < 11 else LIME[2] if x < 14 else LIME[1])
    poly(img, [(8, 9), (12, 1), (16, 9)], lambda x, y: GOLD[3] if x < 12 else GOLD[1])
    for i, y in enumerate((13, 20, 27, 34, 41)):
        glyph(img, 10, y, i, JADE[3])
    rect(img, 4, 52, 16, 6, LIME[1]); rect(img, 4, 52, 16, 2, LIME[3])
    done(img, (13, 58, 10, 3))


def flame(img, cx, base, f, size=1.0):
    """Płomień (bez obrysu): 4 klatki."""
    wob = (-1.2, 0.4, 1.2, -0.4)[f]
    for k, (ramp_i, w, h) in enumerate(((0, 8, 14), (1, 6, 11), (2, 4, 8), (3, 2, 4))):
        w, h = w * size, h * size
        tip = (cx + wob * (1.6 - k * .3), base - h - (1 if (f + k) % 2 else 0))
        pts = curve([(cx - w, base), (cx - w, base - h * .5), tip], 14) + curve([tip, (cx + w, base - h * .5), (cx + w, base)], 14)
        poly(img, pts, FIRE[ramp_i])
        ell(img, cx, base - 1, w, 2 * size, FIRE[ramp_i])


def brazier(img, f):
    """Mosiężna misa na trójnogu z ogniem."""
    for x0, x1 in ((7, 3), (16, 20), (11, 12)):
        line(img, x0 + 1, 26, x1 + 1, 37, IRON[1], 2)
    ell(img, 13, 24, 10, 5, lambda nx, ny: BRASS[1] if nx < .2 else BRASS[0])
    ell(img, 13, 22, 10, 3.5, lambda nx, ny: BRASS[3] if ny < -.2 else BRASS[2])
    ell(img, 13, 22, 7.5, 2.2, ok(.30, .10, 30))
    for x in (6, 13, 20):
        img.put(x, 25, JADE[3])
    outline(img, OUT)
    flame(img, 13, 22, f, 1.0)
    for k in range(3):
        img.put(13 + (-5, 4, 1)[k] + (f % 2), 5 - (f + k * 2) % 4 + k, FIRE[2])
    shadow(img, 14, 37, 11, 3)


for _f in range(4):
    def _fn(img, f=_f):
        brazier(img, f)
    TV[f'brazier_{_f}'] = (28, 40, _fn)


def jar(img, cx, base, head, ramp):
    ball(img, cx, base - 7, 5.5, 7, ramp, .02)
    rect(img, cx - 4, base - 2, 8, 2, ramp[1])
    rect(img, cx - 5, base - 14, 10, 2, GOLD[2])
    ball(img, cx, base - 17, 4, 3.5, head, .08)
    if head is BASALT:
        for s in (-1, 1):
            poly(img, [(cx + s * 2 - 1, base - 19), (cx + s * 4, base - 24), (cx + s * 4, base - 18)], head[2])
    elif head is GOLD:
        rect(img, cx - 4, base - 18, 8, 4, LAPIS[2])
        ball(img, cx, base - 17, 2.5, 2.5, GOLD, .1)
    elif head is JADE:
        rect(img, cx - 1, base - 16, 3, 4, JADE[1])
    else:
        rect(img, cx + 1, base - 17, 5, 2, ORANGE[1])
    img.put(cx - 2, base - 18, OUT); img.put(cx + 1, base - 18, OUT)
    glyph(img, cx - 1, base - 9, int(cx), ramp[0])


@frame(TV, 'jars', 52, 34)
def tv_jars(img):
    """Cztery urny z głowami strażników."""
    for k, head in enumerate((BASALT, GOLD, JADE, BONE)):
        part = Img(img.w, img.h)
        jar(part, 8 + k * 12, 30 - (k % 2), head, LIME[1:])
        outline(part, OUT)
        img.blit(part, 0, 0)
    shadow(img, 27, 31, 25, 3)


@frame(TV, 'urns', 38, 30)
def tv_urns(img):
    rng = random.Random(253)
    ball(img, 11, 17, 8, 9, TERRA, .03)
    rect(img, 7, 6, 8, 3, TERRA[3]); ell(img, 11, 6, 4, 2, TERRA[0])
    for x, y in curve([(3, 17), (11, 20), (19, 17)], 20):
        img.put(int(x), int(y), GOLD[2])
        img.put(int(x), int(y) + 2, LAPIS[2])
    outline(img, OUT)
    b = Img(img.w, img.h)
    poly(b, [(20, 19), (24, 13), (27, 18), (31, 14), (34, 22), (31, 27), (23, 27)], lambda x, y: TERRA[2] if x < 27 else TERRA[1])
    ell(b, 27, 19, 5, 3, TERRA[0])
    for pts in ([(33, 26), (37, 24), (36, 28)], [(17, 27), (21, 25), (21, 28)]):
        poly(b, pts, TERRA[2])
    for _ in range(12):
        b.put(rng.randrange(20, 34), rng.randrange(25, 29), SAND[3])
    outline(b, OUT)
    img.blit(b, 0, 0)
    shadow(img, 21, 27, 17, 3)


@frame(TV, 'camp', 52, 38)
def tv_camp(img):
    """Obozowisko pechowca: szkielet oparty o plecak, kapelusz, zgaszona… nie — wciąż płonąca latarnia."""
    # Plecak i zwinięty koc.
    ball(img, 14, 13, 9, 9, CLOTH, .02)
    rect(img, 8, 5, 12, 4, CRIMSON[2]); rect(img, 8, 5, 12, 1, CRIMSON[3])
    rect(img, 11, 12, 6, 5, DRY[1]); img.put(14, 13, GOLD[3])
    outline(img, OUT)
    s = Img(img.w, img.h)
    # Żebra, miednica, nogi i ręka.
    for i in range(4):
        tube(s, curve([(17, 20 + i * 3), (22, 17 + i * 3), (27, 20 + i * 3)], 12), 1.8, 1.8, BONE)
    line(s, 22, 18, 22, 31, BONE[2], 2)
    ball(s, 23, 32, 4, 2.5, BONE)
    tube(s, curve([(24, 32), (33, 28), (42, 34)], 20), 2.4, 2, BONE)
    tube(s, curve([(22, 34), (30, 36), (36, 36)], 16), 2.4, 2, BONE, -.08)
    tube(s, curve([(26, 20), (33, 18), (37, 22)], 16), 2, 1.6, BONE)
    ball(s, 22, 13, 5, 5, BONE, .06)
    s.put(20, 13, OUT); s.put(21, 13, OUT); s.put(24, 13, OUT); s.put(23, 13, OUT); s.put(22, 16, OUT)
    ell(s, 22, 9, 8, 2.6, DRY[1]); ball(s, 22, 7, 4.5, 3.4, DRY, .05)
    rect(s, 18, 8, 9, 1, CRIMSON[1])
    outline(s, OUT)
    img.blit(s, 0, 0)
    l = Img(img.w, img.h)
    rect(l, 39, 14, 8, 10, IRON[1]); rect(l, 40, 16, 6, 6, BULB[2]); rect(l, 42, 17, 2, 3, BULB[3])
    rect(l, 40, 12, 6, 2, IRON[2]); line(l, 41, 11, 44, 9, IRON[2]); line(l, 44, 9, 45, 11, IRON[2])
    rect(l, 38, 24, 10, 2, IRON[2])
    outline(l, OUT)
    img.blit(l, 0, 0)
    for x, y in ((6, 30), (9, 33), (47, 30)):
        ell(img, x, y, 3, 2, lambda nx, ny: GOLD[2] if ny < 0 else GOLD[0])
    shadow(img, 26, 35, 24, 4)


@frame(TV, 'bush', 28, 24)
def tv_bush(img):
    rng = random.Random(254)

    def branch(x, y, a, length, depth):
        ex, ey = x + math.cos(a) * length, y + math.sin(a) * length
        line(img, x, y, ex, ey, DRY[1 if depth < 2 else 2])
        if depth < 3:
            for d in (-.7, .6):
                branch(ex, ey, a + d + rng.uniform(-.3, .3), length * .72, depth + 1)
    for a in (-2.5, -1.9, -1.2, -.6):
        branch(14, 20, a, rng.uniform(5.5, 7.5), 0)
    ell(img, 14, 20, 5, 2.5, DRY[0])
    speckle(img, DRY[3], 14, rng)
    done(img, (16, 21, 11, 3))


@frame(TV, 'skulls', 28, 20)
def tv_skulls(img):
    for cx, cy in ((8, 11), (20, 12), (14, 7)):
        part = Img(img.w, img.h)
        ball(part, cx, cy, 5, 4.5, BONE, .05)
        rect(part, cx - 2, cy + 3, 5, 3, BONE[1])
        for dx in (-2, 1):
            rect(part, cx + dx, cy, 2, 2, OUT)
        part.put(cx, cy + 3, OUT)
        outline(part, OUT)
        img.blit(part, 0, 0)
    line(img, 2, 17, 12, 18, BONE[2], 2)
    shadow(img, 15, 17, 13, 3)


def carpet(img, field, border, accent):
    """Dywan: frędzle, dwie bordiury i romby pośrodku, wytarty."""
    rng = random.Random(255 + len(field))
    W, H = img.w, img.h
    for x in (1, 2, W - 3, W - 2):
        for y in range(4, H - 4, 2):
            img.put(x, y, CLOTH[3])
    rect(img, 3, 2, W - 6, H - 4, border[1])
    rect(img, 5, 4, W - 10, H - 8, GOLD[1])
    rect(img, 6, 5, W - 12, H - 10, border[2])
    rect(img, 10, 8, W - 20, H - 16, field[1])
    for x in range(8, W - 8, 6):
        for y in (6, H - 7):
            img.put(x, y, accent[3]); img.put(x + 1, y, accent[2])
    cx, cy = W // 2, H // 2
    for r, c in ((12, accent[2]), (8, field[0]), (5, GOLD[2]), (2, accent[3])):
        poly(img, [(cx - r * 1.5, cy), (cx, cy - r), (cx + r * 1.5, cy), (cx, cy + r)], c)
    for sx in (cx - 24, cx + 24):
        poly(img, [(sx - 5, cy), (sx, cy - 5), (sx + 5, cy), (sx, cy + 5)], GOLD[2])
        poly(img, [(sx - 2, cy), (sx, cy - 2), (sx + 2, cy), (sx, cy + 2)], field[0])
    for _ in range(90):
        x, y = rng.randrange(4, W - 4), rng.randrange(3, H - 3)
        img.put(x, y, SAND[rng.choice((1, 2))])
    # Nadgryziony róg.
    poly(img, [(W - 3, H - 2), (W - 13, H - 2), (W - 7, H - 6), (W - 3, H - 9)], CLR)
    outline(img, OUT)


@frame(TV, 'carpet_0', 76, 46)
def tv_carpet0(img):
    carpet(img, LAPIS, CRIMSON, JADE)


@frame(TV, 'carpet_1', 76, 46)
def tv_carpet1(img):
    carpet(img, CRIMSON, JADE, LAPIS)


def figure(img, x, y, skin, cloth, face):
    """Malowana postać z profilu (płasko, jak na ścianie grobowca)."""
    rect(img, x + 1, y, 3, 3, skin[2])
    rect(img, x + 1, y - 1, 3, 1, OUT)
    img.put(x + (4 if face > 0 else 0), y + 1, skin[2])
    rect(img, x, y + 3, 5, 4, skin[1])
    rect(img, x, y + 3, 5, 1, GOLD[2])
    rect(img, x, y + 7, 5, 3, cloth[2])
    rect(img, x + 1, y + 10, 1, 3, skin[1]); rect(img, x + 3, y + 10, 1, 3, skin[1])
    line(img, x + 2, y + 4, x + 2 + face * 5, y + 2, skin[2])


def mural(img, variant):
    W, H = img.w, img.h
    rect(img, 1, 1, W - 2, H - 2, LIME[3])
    rect(img, 1, 1, W - 2, 2, CRIMSON[2])
    rect(img, 1, H - 3, W - 2, 2, LAPIS[2])
    for x in range(2, W - 2, 4):
        img.put(x, 3, GOLD[2]); img.put(x + 1, 3, JADE[2]); img.put(x, H - 4, GOLD[2])
    if variant == 0:
        # Procesja niosąca dary.
        for k, cloth in enumerate((JADE, CRIMSON, LAPIS)):
            figure(img, 6 + k * 14, 8, TERRA, cloth, 1)
            rect(img, 14 + k * 14 - 2, 8, 3, 3, GOLD[2])
    elif variant == 1:
        # Słońce z promieniami i dwa węże.
        ball(img, W / 2, 11, 5, 5, GOLD, .1)
        for a in range(0, 360, 30):
            r = math.radians(a)
            line(img, W / 2 + math.cos(r) * 6, 11 + math.sin(r) * 6, W / 2 + math.cos(r) * 8, 11 + math.sin(r) * 7, ORANGE[1])
        for s in (-1, 1):
            tube(img, curve([(W / 2 + s * 11, 17), (W / 2 + s * 16, 5), (W / 2 + s * 19, 18), (W / 2 + s * 24, 7)], 30), 2.4, 1.6, JADE)
            img.put(int(W / 2 + s * 24), 6, CRIMSON[3])
    else:
        # Oko i skorpion — ostrzeżenie przed tym, co dalej.
        poly(img, curve([(5, 11), (13, 4), (21, 11)], 16) + curve([(21, 11), (13, 17), (5, 11)], 16), IVORY[3])
        ball(img, 13, 11, 3, 3, LAPIS)
        line(img, 5, 14, 3, 18, OUT); line(img, 16, 15, 19, 19, OUT)
        ball(img, 36, 13, 4, 3, BASALT, .1)
        for s in (-1, 1):
            line(img, 36 + s * 3, 12, 36 + s * 7, 8, BASALT[0], 2)
            for i in range(3):
                line(img, 36 + s * 3, 13 + i, 36 + s * 7, 14 + i * 2, BASALT[1])
        tube(img, curve([(36, 15), (46, 19), (45, 7), (40, 6)], 24), 2.4, 1.4, BASALT)
    # Odpadający tynk.
    rng = random.Random(260 + variant)
    for _ in range(4):
        ell(img, rng.randrange(3, W - 3), rng.randrange(3, H - 3), rng.uniform(1.5, 3), rng.uniform(1, 2.4), LIME[1])
    outline(img, OUT)


for _v in range(3):
    def _fn(img, v=_v):
        mural(img, v)
    TV[f'mural_{_v}'] = (52, 24, _fn)


def banner(img, ramp, emblem):
    rect(img, 1, 1, 18, 3, BRASS[2]); rect(img, 1, 1, 18, 1, BRASS[3])
    poly(img, [(3, 4), (17, 4), (17, 30), (14, 26), (12, 34), (9, 27), (6, 31), (3, 25)], lambda x, y: ramp[2] if x < 7 else ramp[1] if x < 13 else ramp[0])
    rect(img, 4, 6, 12, 1, GOLD[2])
    if emblem == 0:
        ball(img, 10, 15, 4, 4, GOLD, .05)
        ell(img, 10, 15, 1.5, 1.5, ramp[0])
    else:
        poly(img, [(10, 9), (14, 19), (6, 19)], GOLD[2])
        img.put(10, 15, ramp[0]); img.put(10, 16, ramp[0])
    outline(img, OUT)


@frame(TV, 'banner_0', 20, 36)
def tv_banner0(img):
    banner(img, CRIMSON, 0)


@frame(TV, 'banner_1', 20, 36)
def tv_banner1(img):
    banner(img, LAPIS, 1)


@frame(TV, 'roots', 30, 28)
def tv_roots(img):
    rng = random.Random(261)
    for x0 in (5, 11, 17, 24):
        length = rng.randrange(14, 26)
        pts = curve([(x0, 0), (x0 + rng.uniform(-5, 5), length * .4), (x0 + rng.uniform(-5, 5), length * .7), (x0 + rng.uniform(-6, 6), length)], 30)
        tube(img, pts, 2.8, 1, DRY)
        mx, my = pts[14]
        tube(img, curve([(mx, my), (mx + rng.choice((-6, 6)), my + 5)], 10), 1.4, 1, DRY)
    done(img)


@frame(TV, 'sandpile', 36, 18)
def tv_sandpile(img):
    rng = random.Random(262)
    ell(img, 18, 11, 16, 6, lambda nx, ny: SAND[1] if ny > .4 else SAND[2])
    ell(img, 17, 9, 9, 5, lambda nx, ny: SAND[3] if nx + ny < 0 else SAND[2])
    speckle(img, SAND[0], 14, rng)
    speckle(img, SAND[3], 14, rng)
    for x, y in ((3, 15), (31, 14), (27, 16), (9, 16)):
        rect(img, x, y, 2, 1, SAND[2])


def scarab(img, step):
    """Skarabeusz głową w prawo."""
    for s in (-1, 1):
        for i, x in enumerate((4, 7, 10)):
            off = 1 if (i + step) % 2 else -1
            line(img, x, 6 + s * 2, x + off, 6 + s * 5, BASALT[1])
    ball(img, 6, 6, 4.5, 3.6, JADE, .02)
    line(img, 2, 6, 8, 6, JADE[0])
    ball(img, 11, 6, 2.4, 2.6, BASALT, .15)
    img.put(5, 4, JADE[3]); img.put(6, 4, JADE[3])
    line(img, 12, 5, 14, 3, BASALT[2]); line(img, 12, 7, 14, 9, BASALT[2])
    done(img)


for _f in range(2):
    def _fn(img, step=_f):
        scarab(img, step)
    TV[f'scarab_{_f}'] = (16, 13, _fn)


def snake(img, f):
    """Wąż głową w prawo, 3 fazy wicia."""
    pts = [(3 + i * .75, 8 + math.sin(i * .28 + f * 2.09) * 3.2 * min(1, (36 - i) / 14 + .2)) for i in range(37)]
    tube(img, pts, 1.4, 3.6, DRY, .15)
    for i in range(4, 34, 6):
        x, y = pts[i]
        img.put(int(x), int(y), CRIMSON[2])
    hx_, hy = pts[-1]
    ball(img, hx_ + 1, hy, 2.8, 2.3, DRY, .2)
    img.put(int(hx_) + 2, int(hy) - 1, OUT)
    img.put(int(hx_) + 4, int(hy), CRIMSON[3])
    done(img)


for _f in range(3):
    def _fn(img, f=_f):
        snake(img, f)
    TV[f'snake_{_f}'] = (36, 16, _fn)


# Przykrycia filarów (krok 232): dolne 32×32 zakrywa kafel muru, górne 32 px wystaje nad niego.

def pillar_base(img):
    """Cokół na cały kafel: blat i front z ornamentem."""
    rect(img, 1, 33, 30, 30, LIME[1])
    rect(img, 1, 33, 30, 12, LIME[3])
    rect(img, 1, 33, 30, 1, LIME[4])
    rect(img, 1, 44, 30, 1, LIME[2])
    rect(img, 1, 45, 3, 18, LIME[2])
    rect(img, 28, 45, 3, 18, LIME[0])
    rect(img, 1, 57, 30, 2, LIME[2])
    for i in range(6, 27, 5):
        rect(img, i, 50, 2, 3, GOLD[2] if i % 2 else LAPIS[2])
    rect(img, 1, 61, 30, 2, LIME[0])


@frame(TV, 'pillar_jackal', 32, 64)
def tv_pillar_jackal(img):
    pillar_base(img)
    outline(img, OUT)
    f = Img(32, 64)
    jackal(f, 5, 8)
    outline(f, OUT)
    img.blit(f, 0, 0)


@frame(TV, 'pillar_obelisk', 32, 64)
def tv_pillar_obelisk(img):
    pillar_base(img)
    outline(img, OUT)
    o = Img(32, 64)
    poly(o, [(11, 10), (16, 1), (21, 10), (23, 42), (9, 42)], lambda x, y: LIME[4] if x < 14 else LIME[3] if x < 18 else LIME[1])
    poly(o, [(11, 10), (16, 1), (21, 10)], lambda x, y: GOLD[3] if x < 16 else GOLD[1])
    for i, y in enumerate((14, 21, 28, 35)):
        glyph(o, 15, y, i + 2, JADE[3])
    outline(o, OUT)
    img.blit(o, 0, 0)


@frame(TV, 'pillar_column', 32, 64)
def tv_pillar_column(img):
    """Złamana kolumna z kapitelem w kształcie papirusu."""
    pillar_base(img)
    outline(img, OUT)
    c = Img(32, 64)
    for y in range(12, 42):
        for x in range(8, 25):
            v = lit(LIME, (x + .5 - 16.5) / 8.5, 0, .04)
            if x % 4 == 0:
                v = LIME[max(0, LIME.index(v) - 1)]
            c.put(x, y, v)
    poly(c, [(8, 12), (10, 6), (13, 10), (17, 4), (20, 11), (25, 9), (24, 13)], LIME[3])
    for y, ramp in ((19, LAPIS), (22, GOLD), (36, CRIMSON)):
        rect(c, 8, y, 17, 2, ramp[2])
        rect(c, 20, y, 5, 2, ramp[1])
    outline(c, OUT)
    img.blit(c, 0, 0)
    for x, y in ((3, 37), (27, 40), (6, 41)):
        rect(img, x, y, 3, 2, LIME[2])


@frame(TV, 'pillar_urn', 32, 64)
def tv_pillar_urn(img):
    pillar_base(img)
    outline(img, OUT)
    u = Img(32, 64)
    ball(u, 16, 30, 12, 13, TERRA, .03)
    rect(u, 11, 13, 10, 6, TERRA[2]); rect(u, 9, 11, 14, 3, TERRA[3])
    ell(u, 16, 11, 5, 1.6, TERRA[0])
    for s in (-1, 1):
        tube(u, curve([(16 + s * 5, 15), (16 + s * 14, 16), (16 + s * 11, 26)], 18), 2.6, 2.6, TERRA)
    for y, ramp in ((27, GOLD), (33, LAPIS)):
        for x in range(32):
            if u.get(x, y) and u.get(x, y)[3]:
                u.put(x, y, ramp[2])
                u.put(x, y + 1, ramp[1])
    for i in range(3):
        glyph(u, 9 + i * 6, 29, i + 1, TERRA[0])
    outline(u, OUT)
    img.blit(u, 0, 0)


@frame(TV, 'stub_face', 32, 32)
def tv_stub(img):
    """Wystająca cegła jako kamienna maska strażnika (zakrywa kafel)."""
    rect(img, 1, 1, 30, 30, LIME[1])
    rect(img, 1, 1, 30, 3, LIME[3])
    rect(img, 1, 28, 30, 3, LIME[0])
    ball(img, 16, 16, 11, 12, LIME, .04)
    poly(img, [(4, 6), (10, 4), (9, 26), (4, 28)], lambda x, y: LAPIS[2] if (y // 3) % 2 else GOLD[2])
    poly(img, [(28, 6), (22, 4), (23, 26), (28, 28)], lambda x, y: LAPIS[1] if (y // 3) % 2 else GOLD[1])
    for ex in (12, 20):
        rect(img, ex - 2, 13, 5, 3, OUT)
        img.put(ex, 14, FIRE[2])
        rect(img, ex - 3, 11, 6, 1, LIME[4])
    rect(img, 15, 15, 2, 6, LIME[4])
    rect(img, 12, 23, 9, 2, OUT)
    for x in range(13, 21, 2):
        img.put(x, 23, BONE[2])
    outline(img, OUT)


# ================= atlasy =================

# ----------------- gabinet złola przy drabinie (krok 235) -----------------


@frame(TV, 'oak_desk', 104, 72)
def tv_oak_desk(img):
    """Wielkie dębowe biurko: fotel z czerwonej skóry, lampa bankierska, globus, mapa, czaszka i księga."""
    rng = random.Random(291)
    # Fotel za biurkiem.
    poly(img, [(38, 6), (44, 1), (60, 1), (66, 6), (66, 38), (38, 38)], lambda x, y: CRIMSON[2] if x < 46 else CRIMSON[1] if x < 60 else CRIMSON[0])
    for y in (10, 18, 26):
        for x in (44, 52, 60):
            img.put(x, y, GOLD[2])
    rect(img, 38, 4, 2, 34, WOOD[0]); rect(img, 64, 4, 2, 34, WOOD[0])
    for x in (37, 65):
        ball(img, x, 4, 2.5, 2.5, BRASS)
    # Blat i korpus z rzeźbionymi drzwiczkami.
    box3(img, 4, 34, 96, 32, WOOD, 10)
    rect(img, 2, 34, 100, 9, WOOD[2]); rect(img, 2, 34, 100, 2, WOOD[3]); rect(img, 2, 42, 100, 2, WOOD[0])
    for x in (8, 36, 68):
        w = 28 if x == 36 else 24
        rect(img, x, 47, w, 16, WOOD[1]); rect(img, x + 2, 49, w - 4, 12, WOOD[2])
        poly(img, [(x + w // 2, 50), (x + w // 2 + 6, 55), (x + w // 2, 60), (x + w // 2 - 6, 55)], WOOD[1])
        img.put(x + w // 2, 55, BRASS[3])
    for x in (6, 34, 66, 96):
        rect(img, x, 45, 2, 20, WOOD[0])
    rect(img, 4, 65, 96, 2, WOOD[0])
    # Zielona lampa bankierska.
    rect(img, 13, 22, 2, 14, BRASS[2]); ell(img, 14, 37, 6, 2, BRASS[1])
    poly(img, [(6, 18), (22, 18), (24, 25), (4, 25)], lambda x, y: JADE[3] if y < 20 else JADE[2])
    rect(img, 6, 25, 17, 2, BULB[2])
    # Mapa, kałamarz i pióro.
    poly(img, [(30, 36), (58, 34), (60, 41), (31, 43)], PAPER[1])
    line(img, 34, 40, 41, 37, CRIMSON[2]); line(img, 41, 37, 48, 40, CRIMSON[2]); line(img, 48, 40, 54, 36, CRIMSON[2])
    for x, y in ((52, 35), (53, 36), (54, 35), (53, 37)):
        img.put(x, y, IRON[0])
    rect(img, 62, 34, 5, 5, IRON[0]); line(img, 65, 34, 71, 24, IVORY[3], 1)
    # Czaszka na księdze.
    rect(img, 70, 37, 14, 4, CRIMSON[1]); rect(img, 70, 37, 14, 1, GOLD[2])
    ball(img, 77, 32, 5, 5, BONE, .1)
    rect(img, 75, 36, 5, 2, BONE[1]); rect(img, 74, 32, 2, 2, IRON[0]); rect(img, 78, 32, 2, 2, IRON[0])
    # Globus.
    ball(img, 91, 27, 8, 8, LAPIS, .05)
    for cx, cy, rx, ry in ((88, 24, 3, 2), (93, 29, 2.5, 3), (94, 22, 1.5, 1.5)):
        ell(img, cx, cy, rx, ry, SAND[2])
    line(img, 83, 33, 99, 21, BRASS[2]); rect(img, 90, 35, 3, 3, BRASS[1]); rect(img, 87, 38, 9, 2, BRASS[2])
    speckle(img, WOOD[3], 24, rng, only={WOOD[2]})
    outline(img, OUT)
    shadow(img, 52, 68, 51, 5)
    return img


def pedestal(img, relic):
    """Kamienny piedestał z aksamitem i artefaktem przeszłości pod spodem tabliczka."""
    rect(img, 6, 46, 20, 6, BASALT[2]); rect(img, 6, 46, 20, 1, BASALT[3])
    rect(img, 9, 30, 14, 16, LIME[2]); rect(img, 9, 30, 3, 16, LIME[3]); rect(img, 19, 30, 4, 16, LIME[1])
    rect(img, 6, 25, 20, 6, LIME[3]); rect(img, 6, 30, 20, 1, LIME[1])
    rect(img, 8, 23, 16, 3, CRIMSON[2])
    rect(img, 12, 36, 8, 5, BRASS[2]); rect(img, 13, 38, 6, 1, BRASS[0])
    relic(img)
    outline(img, OUT)
    shadow(img, 16, 51, 15, 3)
    return img


def relic_idol(img):
    ball(img, 16, 9, 5, 5, GOLD, .1)
    rect(img, 10, 13, 12, 10, GOLD[2]); rect(img, 10, 13, 3, 10, GOLD[3]); rect(img, 19, 13, 3, 10, GOLD[1])
    rect(img, 7, 15, 3, 3, GOLD[1]); rect(img, 22, 15, 3, 3, GOLD[1])
    for x in (14, 18):
        img.put(x, 9, IRON[0])
    rect(img, 14, 12, 5, 1, GOLD[0]); img.put(16, 17, CRIMSON[3]); rect(img, 12, 2, 9, 3, GOLD[2])


def relic_skull(img):
    ball(img, 16, 12, 8, 8, GLOW, -.1)
    rect(img, 12, 18, 9, 5, GLOW[1])
    for x in (13, 18):
        ell(img, x, 13, 2, 2.2, IRON[0])
    img.put(16, 16, IRON[1])
    for x in (13, 15, 17, 19):
        img.put(x, 21, IRON[1])
    rect(img, 11, 7, 3, 3, IVORY[3])


def relic_mask(img):
    poly(img, [(8, 3), (24, 3), (25, 12), (20, 21), (12, 21), (7, 12)], lambda x, y: JADE[3] if x < 12 else JADE[2] if x < 20 else JADE[1])
    for x in (4, 25):
        rect(img, x, 5, 3, 10, GOLD[2])
    rect(img, 8, 2, 17, 3, GOLD[2]); rect(img, 8, 2, 17, 1, GOLD[3])
    for x in (10, 18):
        rect(img, x, 9, 5, 2, IVORY[3]); img.put(x + 2, 9, IRON[0]); img.put(x + 2, 10, IRON[0])
    rect(img, 15, 11, 3, 4, JADE[0]); rect(img, 12, 17, 9, 2, CRIMSON[2])


def relic_vase(img):
    ell(img, 16, 15, 8, 8, lambda nx, ny: lit(TERRA, nx, ny, .05))
    rect(img, 13, 3, 7, 5, TERRA[2]); rect(img, 11, 2, 11, 2, TERRA[3])
    curve_l = curve([(11, 5), (5, 9), (9, 14)], 12)
    for x, y in curve_l:
        img.put(int(x), int(y), TERRA[1]); img.put(int(32 - x), int(y), TERRA[1])
    rect(img, 9, 13, 15, 2, BASALT[0])
    for x in range(10, 23, 3):
        img.put(x, 17, BASALT[0]); img.put(x + 1, 18, BASALT[0])
    line(img, 18, 8, 21, 16, BASALT[1])


def relic_tablet(img):
    poly(img, [(7, 6), (12, 1), (21, 1), (25, 6), (25, 23), (7, 23)], lambda x, y: SAND[3] if x < 11 else SAND[2] if x < 21 else SAND[1])
    rng = random.Random(292)
    for y in (6, 10, 14, 18):
        for x in range(10, 23, 3):
            img.put(x, y, SAND[0]); img.put(x + rng.randrange(2), y + 1, SAND[0])
    line(img, 20, 2, 16, 12, BASALT[1])


for _n, _r in (('idol', relic_idol), ('skull', relic_skull), ('mask', relic_mask), ('vase', relic_vase), ('tablet', relic_tablet)):
    def _ped(img, r=_r):
        return pedestal(img, r)
    TV[f'relic_{_n}'] = (32, 56, _ped)


@frame(TV, 'relic_empty', 32, 56)
def tv_relic_empty(img):
    """Piedestał po zabraniu artefaktu: sam aksamit z wgłębieniem."""
    def hollow(i):
        rect(i, 11, 23, 11, 1, CRIMSON[0])
    return pedestal(img, hollow)


@frame(TV, 'armor', 32, 60)
def tv_armor(img):
    """Zbroja na postumencie z halabardą — sztuczny strażnik, który tylko stoi."""
    rect(img, 4, 52, 22, 5, WOOD[1]); rect(img, 4, 52, 22, 1, WOOD[3])
    # Halabarda.
    rect(img, 27, 4, 2, 50, WOOD[2])
    poly(img, [(26, 6), (31, 9), (31, 17), (26, 15)], IRON[3])
    poly(img, [(28, 0), (30, 7), (26, 7)], IRON[3])
    # Nogi, tułów, naramienniki, hełm z pióropuszem.
    for x in (9, 17):
        rect(img, x, 38, 5, 15, IRON[2]); rect(img, x, 38, 2, 15, IRON[3]); rect(img, x, 45, 5, 2, IRON[1])
    poly(img, [(7, 20), (24, 20), (22, 38), (9, 38)], lambda x, y: IRON[3] if x < 12 else IRON[2] if x < 19 else IRON[1])
    rect(img, 9, 34, 13, 3, BRASS[2]); line(img, 15, 22, 15, 33, IRON[0])
    ball(img, 7, 22, 4.5, 4, IRON, .1); ball(img, 24, 22, 4.5, 4, IRON, -.05)
    rect(img, 4, 26, 3, 12, IRON[2]); rect(img, 24, 26, 4, 10, IRON[2])
    ball(img, 15.5, 12, 6.5, 7.5, IRON, .1)
    rect(img, 11, 12, 10, 2, IRON[0]); rect(img, 15, 14, 1, 5, IRON[0])
    poly(img, [(14, 4), (21, 1), (23, 7), (18, 6)], CRIMSON[2])
    ell(img, 15, 29, 2.4, 2.4, GOLD[2])
    outline(img, OUT)
    shadow(img, 16, 56, 15, 3)
    return img


@frame(TV, 'bookcase', 62, 60)
def tv_bookcase(img):
    """Regał pełen ksiąg, zwojów i jednego zakurzonego czerepu."""
    rng = random.Random(293)
    rect(img, 2, 2, 58, 54, WOOD[0])
    rect(img, 2, 2, 58, 4, WOOD[2]); rect(img, 2, 2, 58, 1, WOOD[3])
    for x in (2, 56):
        rect(img, x, 2, 4, 54, WOOD[1]); rect(img, x, 2, 1, 54, WOOD[2])
    for shelf in (21, 38, 54):
        x = 7
        while x < 55:
            w, h = rng.randrange(3, 6), rng.randrange(9, 14)
            if x + w > 55:
                break
            ramp = rng.choice((CRIMSON, LAPIS, JADE, WOOD, TERRA))
            rect(img, x, shelf - h, w, h, ramp[2]); rect(img, x, shelf - h, 1, h, ramp[3])
            rect(img, x, shelf - h + 2, w, 1, GOLD[2])
            x += w + (4 if rng.random() < .12 else 0)
        rect(img, 4, shelf, 54, 3, WOOD[2]); rect(img, 4, shelf, 54, 1, WOOD[3])
    # Czerep i zwój.
    ell(img, 46, 33, 5, 5, BONE[2]); rect(img, 43, 32, 2, 2, IRON[0]); rect(img, 47, 32, 2, 2, IRON[0])
    rect(img, 12, 33, 14, 5, PAPER[1]); ell(img, 12, 35.5, 2, 2.5, PAPER[3]); ell(img, 26, 35.5, 2, 2.5, PAPER[3])
    outline(img, OUT)
    shadow(img, 31, 56, 30, 4)
    return img


@frame(TV, 'worldmap', 62, 28)
def tv_worldmap(img):
    """Mapa świata z czerwoną nitką i szpilkami — złol planuje wyprawy."""
    rect(img, 1, 1, 60, 26, WOOD[1]); rect(img, 3, 3, 56, 22, PAPER[1])
    for pts in ([(6, 6), (18, 5), (20, 11), (14, 14), (16, 20), (11, 22), (9, 13), (5, 10)],
                [(29, 6), (38, 4), (52, 6), (55, 12), (44, 14), (40, 11), (32, 10)],
                [(30, 13), (38, 13), (40, 18), (35, 23), (32, 18)],
                [(47, 18), (54, 17), (55, 22), (49, 23)]):
        poly(img, pts, SAND[2])
    pins = ((12, 9), (34, 16), (50, 9), (52, 20))
    for (x0, y0), (x1, y1) in zip(pins, pins[1:]):
        line(img, x0, y0, x1, y1, CRIMSON[2])
    for x, y in pins:
        rect(img, x - 1, y - 1, 3, 3, CRIMSON[3])
    outline(img, OUT)
    return img


@frame(TV, 'portrait', 28, 32)
def tv_portrait(img):
    """Portret gospodarza w złotej ramie: kapelusz, monokl i wąsik."""
    rect(img, 1, 1, 26, 30, GOLD[1]); rect(img, 1, 1, 26, 2, GOLD[3]); rect(img, 4, 4, 20, 24, CRIMSON[0])
    poly(img, [(6, 27), (9, 20), (19, 20), (22, 27)], BASALT[1])
    poly(img, [(13, 20), (15, 20), (14, 25)], IVORY[3])
    ell(img, 14, 15, 5, 6, TERRA[3])
    rect(img, 7, 8, 14, 2, BASALT[0]); rect(img, 10, 4, 8, 5, BASALT[0]); rect(img, 10, 7, 8, 1, CRIMSON[2])
    rect(img, 11, 13, 2, 1, IRON[0]); ell(img, 17, 13.5, 2.2, 2.2, GOLD[3]); img.put(16, 13, IRON[0]); line(img, 19, 15, 20, 20, GOLD[2])
    line(img, 10, 18, 14, 17, BASALT[0]); line(img, 14, 17, 18, 18, BASALT[0])
    outline(img, OUT)
    return img


@frame(TV, 'red_carpet', 104, 62)
def tv_red_carpet(img):
    """Czerwony chodnik pod biurkiem."""
    carpet(img, CRIMSON, BASALT, GOLD)


def pack(sheet, width=512):
    names = sorted(sheet, key=lambda n: (-sheet[n][1], n))
    images = {n: make(sheet, n).pil() for n in names}
    x = y = row = 0
    places = {}
    for n in names:
        im = images[n]
        if x + im.width + 1 > width:
            x, y, row = 0, y + row + 1, 0
        places[n] = (x, y)
        x += im.width + 1
        row = max(row, im.height)
    height = y + row
    atlas = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    frames = {}
    for n in sorted(sheet):
        px, py = places[n]
        im = images[n]
        atlas.paste(im, (px, py))
        box = {'x': px, 'y': py, 'w': im.width, 'h': im.height}
        size = {'w': im.width, 'h': im.height}
        frames[n] = {'frame': box, 'rotated': False, 'trimmed': False, 'spriteSourceSize': {'x': 0, 'y': 0, **size}, 'sourceSize': size}
    return atlas, frames, images


def export(sheet, key):
    atlas, frames, images = pack(sheet)
    os.makedirs(OUT_DIR, exist_ok=True)
    atlas.save(os.path.join(OUT_DIR, f'{key}.png'))
    meta = {'app': 'tools/biome_props.py', 'version': '1', 'image': f'{key}.png', 'format': 'RGBA8888', 'size': {'w': atlas.width, 'h': atlas.height}, 'scale': '1'}
    with open(os.path.join(OUT_DIR, f'{key}.json'), 'w', newline='\n') as f:
        json.dump({'frames': frames, 'meta': meta}, f, indent=1)
        f.write('\n')
    return images


def preview(images, bg, tint, path, scale=3):
    width = 640
    x = y = row = 4
    spots = []
    for n, im in images.items():
        if x + im.width + 6 > width:
            x, y, row = 4, y + row + 6, 0
        spots.append((im, x, y))
        x += im.width + 6
        row = max(row, im.height)
    sheet = Image.new('RGBA', (width, y + row + 6), bg)
    for im, px, py in spots:
        sheet.alpha_composite(im, (px, py))
    if tint:
        r, g, b, a = sheet.split()
        r, g, b = (ch.point(lambda v, k=k: v * k // 255) for ch, k in zip((r, g, b), tint))
        sheet = Image.merge('RGBA', (r, g, b, a))
    sheet.resize((sheet.width * scale, sheet.height * scale), Image.NEAREST).save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview')
    args = ap.parse_args()
    uw = export(UW, 'uw-props')
    tv = export(TV, 'vault-props')
    if args.preview:
        os.makedirs(args.preview, exist_ok=True)
        preview(uw, (0x8c, 0x8a, 0x80, 255), None, os.path.join(args.preview, 'uw-props.png'))
        preview(uw, (0x8c, 0x8a, 0x80, 255), (0x56, 0xa4, 0xb6), os.path.join(args.preview, 'uw-props-tint.png'))
        preview(tv, (0x8a, 0x6a, 0x38, 255), None, os.path.join(args.preview, 'vault-props.png'))


if __name__ == '__main__':
    main()
