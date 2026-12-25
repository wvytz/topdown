"""
Generator galarety (krok 246): wróg, w którego można wejść — śpi płasko na posadzce, wypiętrza się i bije.
Widok z góry pod lekkim kątem; światło z lewej-przodu jest stałe (kadry rysowane osobno dla 8 kierunków,
bez obrotu), a kierunek widać po ślepiach, wypadzie i kroplach.

Użycie (z katalogu głównego repozytorium):
  python tools/jelly_sprites.py                       # arkusze do public/assets/sprites/
  python tools/jelly_sprites.py --preview tools/out   # dodatkowo podglądy 2x na posadzce ruin

jelly-<kolor>.png (768x384, komórka 48x48, 8 kierunków): 0–3 śpi (kałuża z bąblami), 4–7 pełznie,
8–11 wypiętrza się, 12–15 bije (zamach w tył, wypad, plaśnięcie).
"""
import argparse
import math
import os
import sys

from PIL import Image

import tower_ruins_tiles as trt
from tower_ruins_tiles import Img, ok, outline
from spider_sprites import OUT, band_shade, ellipse
from lair_enemies import validate

OUT_DIR = os.path.join(trt.ROOT, 'public', 'assets', 'sprites')
CELL = 48
MARGIN = 8
C = CELL / 2
FRAMES = 16

# (odcień, nasycenie) w OKLCH — każdy biom ma swój kolor (config/biomeConfig.ts).
COLORS = {
    'green': (142, .150),
    'pale': (300, .030),
    'pink': (355, .160),
    'violet': (300, .150),
    'ember': (50, .170),
    'amber': (95, .140),
    'blue': (258, .160),
    'red': (22, .180),
}


def ramp(hue, chroma):
    """Ciemny brzeg, cień, baza, światło, połysk — półprzezroczystość udaje jaśniejsze wnętrze."""
    return (
        ok(.36, chroma * .65, hue),
        ok(.50, chroma * .85, hue),
        ok(.63, chroma, hue),
        ok(.76, chroma * .80, hue),
        ok(.93, chroma * .28, hue),
    )


def facing(row):
    a = row * math.pi / 4
    return math.sin(a), -math.cos(a)


def blob(img, cx, cy, rx, ry, color):
    ellipse(img, cx, cy, rx, ry, lambda nx, ny: color)


def bubbles(img, cx, cy, rx, ry, c, phase):
    """Bąble uwięzione w galarecie — krążą powoli wewnątrz."""
    for k, (r, size) in enumerate(((.45, 2), (.62, 1), (.30, 1))):
        a = phase * math.pi / 2 * .5 + k * 2.3 + .7
        x = int(cx + math.cos(a) * rx * r)
        y = int(cy + math.sin(a) * ry * r)
        img.put(x, y, c[4])
        if size > 1:
            img.put(x + 1, y, c[3])
            img.put(x, y + 1, c[3])
            img.put(x + 1, y + 1, c[1])


def eyes(img, cx, cy, fx, fy, c, wide=False):
    """Dwa ciemne ślepia przesunięte w stronę celu; plecami (na północ) ich nie widać."""
    if fy < -.85:
        return
    ex, ey = cx + fx * 4.5, cy + fy * 2.5 - 1
    px, py = -fy, fx  # prostopadle do kierunku
    for side in (-1, 1):
        x = int(math.floor(ex + px * side * 3.2))
        y = int(math.floor(ey + py * side * 1.6))
        for dy in range(3 if wide else 2):
            img.put(x, y + dy, OUT)
            img.put(x + 1, y + dy, OUT)
        img.put(x, y, c[4])


def puddle(img, c, phase, swell=0.0):
    """Śpiąca galareta: płaska, nieregularna kałuża z grubszym środkiem."""
    wob = (0, .6, 0, -.6)[phase % 4] + swell
    cy = C + 3
    for dx, dy, r in ((-10, 1, 3.2), (9, 3, 3.6), (-4, 7, 3.0), (6, -5, 2.6), (-7, -4, 2.8)):
        blob(img, C + dx, cy + dy, r + wob * .3, (r + wob * .3) * .75, c[1])
    blob(img, C, cy, 13 + wob, 8.5 - wob * .4, c[1])
    blob(img, C - .5, cy - 1, 11 + wob, 6.8 - wob * .4, c[2])
    blob(img, C - 2, cy - 2, 6.5 + wob * .5, 3.6, c[3])
    blob(img, C + 2, cy + 1, 3.6, 2.2, c[1])
    for x in range(int(C - 7), int(C - 3)):
        img.put(x, int(cy - 4), c[4])
    img.put(int(C - 8), int(cy - 3), c[4])
    bubbles(img, C, cy, 11, 6, c, phase)


def dome(img, c, cx, cy, rx, ry, phase):
    """Wypiętrzone ciało: szeroka stopka przy posadzce i kopuła z pasmowym cieniem, jądrem i połyskiem."""
    blob(img, cx, cy + ry * .62, rx + 2.5, ry * .45, c[1])
    ellipse(img, cx, cy, rx, ry, band_shade(c, light=(-.45, -.55)))
    # jądro — ciemniejsza plama w głębi
    blob(img, cx + 1.5, cy + 2, rx * .34, ry * .28, c[1])
    blob(img, cx + 2, cy + 2.5, rx * .17, ry * .15, c[0])
    bubbles(img, cx, cy + 1, rx * .9, ry * .8, c, phase)
    # połysk
    hx, hy = int(cx - rx * .52), int(cy - ry * .55)
    for dx, dy in ((0, 1), (0, 0), (1, -1), (2, -1), (3, -1)):
        img.put(hx + dx, hy + dy, c[4])


def jelly_frame(c, col, row):
    img = Img(CELL, CELL)
    fx, fy = facing(row)
    if col < 4:
        puddle(img, c, col)
    elif col < 8:
        i = col - 4
        s = (0, 1.3, 0, -1.3)[i]
        cx, cy = C + fx * (0, .8, 1.2, .4)[i], C + 1 + fy * (0, .8, 1.2, .4)[i]
        dome(img, c, cx, cy, 11 + s, 10 - s * .8, i)
        eyes(img, cx, cy, fx, fy, c)
    elif col < 12:
        t = (col - 8 + 1) / 4
        if t <= .25:
            puddle(img, c, 1, swell=1.0)
        else:
            cy = C + 3 - 2 * t
            dome(img, c, C, cy, 13 - 2 * t, 6 + 4.5 * t, col)
            if t >= .75:
                eyes(img, C, cy, fx, fy, c, wide=True)
    else:
        i = col - 12
        if i < 2:
            # zamach: cofa się i rośnie w górę
            back = (2, 3.5)[i]
            cx, cy = C - fx * back, C - fy * back * .7 - i
            dome(img, c, cx, cy, 10 - i * .5, 11 + i, i)
            eyes(img, cx, cy, fx, fy, c, wide=True)
        elif i == 2:
            # wypad: ciało rozciąga się do celu, przed nim „pięść” z galarety
            cx, cy = C + fx * 2, C + 1 + fy * 2
            for k in (.35, .65):
                blob(img, cx + fx * 8 * k, cy + fy * 7 * k, 6.5, 5.5, c[2])
            dome(img, c, cx, cy, 10, 9, 2)
            tx, ty = cx + fx * 7.5, cy + fy * 7
            ellipse(img, tx, ty, 5, 4.6, band_shade(c))
            eyes(img, cx, cy, fx, fy, c, wide=True)
        else:
            # plaśnięcie: spłaszczona, krople przed pyskiem
            cx, cy = C + fx * 1.2, C + 1 + fy * 2
            dome(img, c, cx, cy, 11.5, 7.5, 3)
            for spread, dist in ((-.7, 11.5), (0, 12.5), (.7, 11.5)):
                dx = fx * math.cos(spread) - fy * math.sin(spread)
                dy = fx * math.sin(spread) + fy * math.cos(spread)
                blob(img, C + dx * dist, C + dy * dist, 1.6, 1.4, c[3])
            eyes(img, cx, cy, fx, fy, c)
    # śpiąca kałuża ma obrys w swojej barwie (leży na posadzce), żywa — zwykły ciemny
    outline(img, c[0] if col < 4 or col == 8 else OUT)
    return img


def build():
    out = {}
    for name, (hue, chroma) in COLORS.items():
        c = ramp(hue, chroma)
        sheet = Img(CELL * FRAMES, CELL * 8)
        frames = []
        for col in range(FRAMES):
            for row in range(8):
                img = jelly_frame(c, col, row)
                sheet.blit(img, col * CELL, row * CELL)
                frames.append((f'r{row}c{col}', img))
        out[f'jelly-{name}.png'] = (sheet, frames, CELL, MARGIN)
    return out


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description='Generator galarety')
    ap.add_argument('--out', default=OUT_DIR)
    ap.add_argument('--preview', default=None, help='katalog na podglądy 2x')
    a = ap.parse_args()
    sheets = build()
    errors = validate(sheets)
    if errors:
        for e in errors[:30]:
            print('BŁĄD:', e)
        return 1
    os.makedirs(a.out, exist_ok=True)
    for fname, (sheet, frames, _, _) in sheets.items():
        sheet.pil().save(os.path.join(a.out, fname))
        print(f'zapisano {fname} {sheet.w}x{sheet.h}: {len(frames)} klatek')
        if a.preview:
            os.makedirs(a.preview, exist_ok=True)
            im = sheet.pil()
            bg = Image.new('RGBA', im.size, trt.PALETTES['piaskowiec'].floor[2])
            bg.alpha_composite(im)
            bg.resize((im.width * 2, im.height * 2), Image.NEAREST).save(os.path.join(a.preview, fname.replace('.png', '_preview.png')))
    return 0


if __name__ == '__main__':
    sys.exit(main())
