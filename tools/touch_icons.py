"""
Ikony przycisków telefonu (krok 228): 24x24 w pikselach, jedna na akcję i broń bohatera, w stylu guzików automatu z lat 80.
Kolejność w arkuszu musi się zgadzać z TOUCH_ICONS w src/config/touchConfig.ts.

Użycie (z katalogu głównego repozytorium):
  python tools/touch_icons.py                       # arkusz do public/assets/ui/touch_icons.png
  python tools/touch_icons.py --preview tools/out   # dodatkowo podgląd 8x

Obrys 1 px #1b1a22 dokładamy automatycznie, więc rysunek mieści się w polach 1..22.
"""
import argparse
import math
import os

import tower_ruins_tiles as trt
from loot_icons24 import Cv, blade
from tower_ruins_tiles import OUT, Img, hx, outline

CELL = 24
ORDER = ['sword', 'orb', 'bow', 'bow-auto', 'bolt', 'rift', 'salvo', 'dash', 'rage', 'nova', 'totem', 'hand']

COLORS = {
    # stal, drewno, złoto, kość
    's': '#7d8496', 'S': '#c3cada', 'T': '#f4f7ff',
    'w': '#5a3a24', 'W': '#96623a', 'u': '#c89058',
    'g': '#8a6220', 'G': '#e0ac34', 'Y': '#fff0a0',
    'j': '#b8b09a', 'K': '#e8e0c8', 'k': '#fffdf0',
    # fiolet Czarodziejki (SORCERY_COLORS)
    'd': '#4a1f8c', 'm': '#8a4fe0', 'l': '#c79bff', 'c': '#f6eaff',
    # turkus pocisku (SHOT_COLOR), ogień, zieleń piór
    'q': '#1f8a7a', 'Q': '#5ee0c8', 'z': '#d8fff6',
    'r': '#c8301c', 'f': '#ff7a1c', 'F': '#ffc22c', 'h': '#fff4b0',
    'e': '#3aa050', 'E': '#8ce070',
    'o': '#1b1a22',
}


def sword():
    return blade()


def orb():
    """Kula energii z dwiema mniejszymi na orbicie (LPM Czarodziejki: trzy kule)."""
    cv = Cv()
    cv.ellipse(11, 13, 7.6, 7.6, 'd').ellipse(10.6, 12.6, 6.4, 6.4, 'm')
    cv.ellipse(9.4, 11.2, 4.0, 4.0, 'l').ellipse(8.6, 10.2, 2.0, 2.0, 'c')
    cv.ellipse(19.5, 5.5, 3.0, 3.0, 'm').ellipse(18.9, 4.9, 1.5, 1.5, 'c')
    cv.ellipse(19.5, 19.5, 2.5, 2.5, 'm').ellipse(19.0, 19.0, 1.1, 1.1, 'c')
    return cv.rows()


def _bow(cv):
    """Napięty łuk ze strzałą po przekątnej (w prawo-góra)."""
    # ramiona łuku: łuk okręgu wypukły w prawy górny róg
    for y in range(24):
        for x in range(24):
            dx, dy = x + .5 - 5, y + .5 - 19
            dist = math.hypot(dx, dy)
            if 12.4 <= dist <= 15.6 and dx >= -0.5 and dy <= 0.5:
                cv.put(x, y, 'u' if dist > 14.6 else 'W' if dist > 13.4 else 'w')
    cv.line(5, 4, 1, 4, 'W').line(5, 5, 2, 5, 'w').line(19, 19, 19, 22, 'W').line(18, 19, 18, 21, 'w')
    # cięciwa naciągnięta do nasady strzały
    cv.line(2, 4, 6, 18, 'K').line(6, 18, 19, 22, 'K')
    # strzała
    cv.line(6, 18, 18, 6, 'S').line(7, 18, 18, 7, 's')
    cv.poly([(22.6, 1.4), (21.4, 9.0), (15.0, 2.6)], 'S')
    cv.line(17, 4, 21, 2, 'T')
    for i in (0, 2):
        cv.line(4 + i, 17 - i, 4 + i, 19 - i, 'E').line(5 + i, 20 - i, 7 + i, 20 - i, 'e')


def bow():
    cv = Cv()
    _bow(cv)
    return cv.rows()


def bow_auto():
    """Łuk z włączonym ostrzałem: to samo plus zielone koło ze strzałką (pętla) w rogu."""
    cv = Cv()
    _bow(cv)
    cv.ellipse(17.5, 17.5, 6.4, 6.4, 'o')
    for y in range(24):
        for x in range(24):
            d = math.hypot(x + .5 - 17.5, y + .5 - 17.5)
            if 2.4 <= d <= 4.6 and not (x > 17 and y < 17):
                cv.put(x, y, 'E')
    cv.poly([(17, 10.6), (22, 14), (17, 17.4)], 'E')
    return cv.rows()


def bolt():
    """Pocisk naprowadzany barbarzyńcy: turkusowy grot z trzema smugami."""
    cv = Cv()
    cv.quad((2, 14), (12, 9), 0.4, 1.4, 'q').quad((4, 21), (13, 14), 0.6, 2.0, 'Q').quad((10, 22), (15, 17), 0.4, 1.4, 'q')
    cv.ellipse(15.2, 8.8, 6.8, 6.8, 'q').ellipse(15.6, 8.4, 5.4, 5.4, 'Q')
    cv.ellipse(16.4, 7.6, 3.0, 3.0, 'z')
    return cv.rows()


def rift():
    """Wyrwa: promień rozszerzający się od różdżki (dół-lewo) w prawo-górę."""
    cv = Cv()
    cv.quad((3, 21), (18, 6), 0.8, 7.2, 'd').quad((3, 21), (18, 6), 0.6, 4.8, 'm')
    cv.quad((3, 21), (18, 6), 0.4, 2.6, 'l').quad((3, 21), (18, 6), 0.3, 1.0, 'c')
    cv.ellipse(18.2, 5.8, 4.4, 4.4, 'l').ellipse(18.2, 5.8, 2.6, 2.6, 'c')
    for x, y in ((4, 10), (7, 6), (21, 17), (16, 21)):
        cv.put(x, y, 'l').put(x + 1, y, 'c')
    return cv.rows()


def _arrow(cv, angle):
    """Strzała z dołu ekranu pod kątem `angle` (stopnie od pionu)."""
    a = math.radians(angle)
    ux, uy = math.sin(a), -math.cos(a)
    base = (11.5, 22.5)

    def at(d, side=0.0):
        return (base[0] + ux * d - uy * side, base[1] + uy * d + ux * side)
    cv.line(*(v - .5 for v in at(3)), *(v - .5 for v in at(16)), 'u')
    cv.poly([at(21), at(14.5, 2.9), at(15.5), at(14.5, -2.9)], 'S')
    cv.poly([at(6), at(1.5, 2.4), at(3), at(1.5, -2.4)], 'E')


def salvo():
    cv = Cv()
    for angle in (-32, 32, 0):
        _arrow(cv, angle)
    cv.put(11, 2, 'T')
    return cv.rows()


def dash():
    """Zryw: dwa szewrony w prawo i smugi za nimi."""
    cv = Cv()
    for ox in (6, 13):
        cv.poly([(ox, 3), (ox + 4.6, 3), (ox + 10.4, 12), (ox + 4.6, 21), (ox, 21), (ox + 5.4, 12)], 'T')
        cv.poly([(ox + 5.4, 12), (ox + 10.4, 12), (ox + 4.6, 21), (ox, 21)], 'S', only='T')
    for x0, y in ((1, 7), (2, 12), (1, 17)):
        cv.rect(x0, y, x0 + 4, y, 'S')
    return cv.rows()


def rage():
    """Szał: płomień z gorącym rdzeniem i oczami."""
    cv = Cv()
    cv.ellipse(12, 15, 8.6, 7.6, 'r')
    cv.poly([(3.6, 14), (5, 5), (9, 10), (12.5, 1), (15.5, 9), (20, 4.5), (20.6, 15)], 'r')
    cv.ellipse(12, 16.2, 6.4, 5.8, 'f').poly([(6, 15), (8, 10), (10.5, 13), (13, 6), (16, 13), (18, 10), (18.4, 16)], 'f')
    cv.ellipse(12, 17.6, 4.6, 4.0, 'F').poly([(8, 17), (12.4, 10.5), (16, 17)], 'F')
    cv.ellipse(12, 19, 2.6, 2.4, 'h')
    cv.line(8, 14, 10, 15, 'o').line(9, 14, 10, 14, 'o').line(14, 15, 16, 14, 'o').line(14, 14, 15, 14, 'o')
    return cv.rows()


def nova():
    """Supernowa: ośmioramienna gwiazda wybuchu."""
    cv = Cv()

    def star(long, short, inner, ch):
        pts = []
        for i in range(16):
            a = math.pi * i / 8
            r = inner if i % 2 else (long if i % 4 == 0 else short)
            pts.append((12 + math.sin(a) * r, 12 - math.cos(a) * r))
        cv.poly(pts, ch)
    star(11.6, 8.8, 4.2, 'm')
    star(9.6, 6.6, 3.8, 'l')
    cv.ellipse(12, 12, 3.8, 3.8, 'c').ellipse(12, 12, 1.8, 1.8, 'k')
    return cv.rows()


def totem():
    """Totem-wabik: słup z twarzą, skrzydłami i piórem."""
    cv = Cv()
    cv.rect(8, 5, 15, 21, 'W').rect(8, 5, 9, 21, 'u').rect(14, 5, 15, 21, 'w')
    cv.poly([(8, 9), (1, 6), (2, 10), (4, 9.5), (4.5, 13), (8, 13)], 'e')
    cv.poly([(16, 9), (23, 6), (22, 10), (20, 9.5), (19.5, 13), (16, 13)], 'e')
    cv.line(2, 7, 7, 10, 'E').line(21, 7, 16, 10, 'E')
    cv.rect(9, 7, 10, 8, 'o').rect(13, 7, 14, 8, 'o').put(9, 7, 'Y').put(13, 7, 'Y')
    cv.poly([(10, 10), (14, 10), (12, 13.4)], 'G')
    cv.rect(8, 14, 15, 14, 'o').rect(10, 16, 13, 18, 'o').rect(10, 16, 13, 16, 'K')
    cv.rect(6, 22, 17, 22, 'w')
    cv.poly([(10, 5), (12, 0.8), (14, 5)], 'r')
    return cv.rows()


def hand():
    """Wskazująca dłoń (16x16 w środku pola) — przycisk „użyj” (na PC klawisz E)."""
    cv = Cv()
    cv.rect(9, 4, 11, 13, 'K')            # palec wskazujący
    cv.rect(12, 9, 13, 13, 'K').rect(15, 10, 16, 13, 'K')
    cv.rect(9, 12, 17, 17, 'K')
    cv.poly([(5, 12), (7, 11), (10, 15), (10, 18)], 'K')
    cv.rect(10, 18, 16, 19, 'j')
    cv.line(12, 10, 12, 13, 'j').line(15, 11, 15, 13, 'j')
    cv.put(9, 5, 'k').put(9, 6, 'k').put(9, 7, 'k')
    return cv.rows()


ICONS = {'sword': sword, 'orb': orb, 'bow': bow, 'bow-auto': bow_auto, 'bolt': bolt, 'rift': rift, 'salvo': salvo,
         'dash': dash, 'rage': rage, 'nova': nova, 'totem': totem, 'hand': hand}


def render(name):
    img = Img(CELL, CELL)
    for y, row in enumerate(ICONS[name]()):
        for x, ch in enumerate(row):
            if ch != '.':
                img.put(x, y, hx(COLORS[ch]))
    outline(img, OUT)
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview')
    args = ap.parse_args()
    sheet = Img(CELL * len(ORDER), CELL)
    for i, name in enumerate(ORDER):
        sheet.blit(render(name), i * CELL, 0)
    out = os.path.join(trt.ROOT, 'public', 'assets', 'ui')
    os.makedirs(out, exist_ok=True)
    sheet.pil().save(os.path.join(out, 'touch_icons.png'))
    print('public/assets/ui/touch_icons.png', sheet.w, 'x', sheet.h)
    if args.preview:
        from PIL import Image
        os.makedirs(args.preview, exist_ok=True)
        cols = 6
        rows = (len(ORDER) + cols - 1) // cols
        big = Image.new('RGBA', (cols * CELL, rows * CELL), (70, 70, 84, 255))
        for i, name in enumerate(ORDER):
            icon = render(name).pil()
            big.alpha_composite(icon, ((i % cols) * CELL, (i // cols) * CELL))
        big.resize((big.width * 8, big.height * 8), Image.NEAREST).save(os.path.join(args.preview, 'touch_icons_8x.png'))


if __name__ == '__main__':
    main()
