"""
Podgląd propozycji „poziomy przedmiotów +1 +2” (grudzień 2026): formy ikon 24x24 dla +6 (druga przemiana) i +9 (trzecia).
To tylko szkice do oceny — nie trafiają do atlasu gry. Formy +1, +2 i +3 to istniejące tiery z loot_icons24.py.

Uruchomienie:  python3 tools/item_levels_preview.py <katalog_wyjściowy>
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

import loot_icons24 as li
import loot_sprites as ls
from loot_icons24 import Cv, N, _from_rows, _spark, tier_icon
from tower_ruins_tiles import BONE, GOLD, OUT, Img, hx, outline

CELL = 32  # ciało 24 + obrys, obwódka i poświata


def canvas(item_id, tier):
    return _from_rows(tier_icon(item_id, tier))


def shrink(rows, size, dx, dy, cv):
    """Wkleja ikonę przeskalowaną (najbliższy sąsiad) do `size` px w punkt (dx, dy), tylko w puste piksele i na wierzch."""
    for y in range(size):
        for x in range(size):
            ch = rows[int((y + .5) * N / size)][int((x + .5) * N / size)]
            if ch != '.':
                cv.put(dx + x, dy + y, ch)


def ghost(rows, dx, dy, ch, cv):
    """Sylwetka-duch za przedmiotem (jednokolorowa, tylko w puste piksele)."""
    for y in range(N):
        for x in range(N):
            if rows[y][x] != '.' and cv.get(x + dx, y + dy) == '.':
                cv.put(x + dx, y + dy, ch)


def mirrored(rows):
    return [r[::-1] for r in rows]


def under(cv, rows):
    """Dokłada `rows` pod spód (tylko w puste piksele), z ciemnym rozdzieleniem przy krawędzi wierzchu."""
    top = [r[:] for r in cv.c]
    for y in range(N):
        for x in range(N):
            if top[y][x] == '.' and rows[y][x] != '.':
                near = any(0 <= x + a < N and 0 <= y + b < N and top[y + b][x + a] != '.' for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))
                cv.c[y][x] = 'z' if near else rows[y][x]


def wing(cv, x, y, side, size=1.0, ch='k', shade='j'):
    """Pióropusz skrzydła wyrastający z punktu (x, y) w stronę `side` (-1 lewo, 1 prawo)."""
    s = size
    pts = [(x, y), (x + side * 3 * s, y - 6 * s), (x + side * 7 * s, y - 7 * s), (x + side * 6 * s, y - 4 * s),
           (x + side * 6.5 * s, y - 2 * s), (x + side * 4.5 * s, y - 1 * s), (x + side * 4.5 * s, y + 1 * s), (x, y + 3 * s)]
    cv.poly(pts, ch, only='.')
    for k in (0, 2, 4):
        cv.line(x + side * 1, y + k * .5, x + side * (6 - k * .6) * s, y - (6 - k * 1.8) * s, shade)


# ---------------------------------------------------------------- +6 i +9
def blade(t):
    if t == 4:  # Bliźniacza fala: dwa skrzyżowane miecze
        cv = canvas('blade', 2)
        under(cv, mirrored(tier_icon('blade', 2)))
        cv.ellipse(12, 12, 2.6, 2.6, 'G').ellipse(12, 12, 1.4, 1.4, 'C')
        return cv
    # Ostrze świtu: szeroki dwuręczny miecz pionowo, runy i skrzydlaty jelec
    cv = Cv()
    cv.poly([(12, -.5), (15.5, 3.5), (15.5, 15), (8.5, 15), (8.5, 3.5)], 'T')
    cv.poly([(12, -.5), (15.5, 3.5), (15.5, 15), (12, 15)], 'S')
    cv.rect(11, 3, 12, 14, 'H')
    for y in (4, 7, 10, 13):
        cv.put(11, y, 'C').put(12, y + 1, 'c')
    cv.rect(6, 15, 17, 17, 'G').bevel('G')
    wing(cv, 6, 16, -1, .95, 'Y', 'G')
    wing(cv, 17, 16, 1, .95, 'Y', 'G')
    cv.rect(10, 18, 13, 21, 'W').rect(10, 19, 13, 19, 'w')
    cv.ellipse(12, 22.2, 2.2, 1.8, 'G').put(11, 21, 'Y')
    cv.ellipse(12, 16, 1.7, 1.5, 'R').put(11, 15, 'H')
    for x, y in ((5, 3), (18, 2), (4, 8), (19, 7)):
        _spark(cv, x, y, 'H')
    return cv


def heart(t):
    if t == 4:  # Dzwon serca: zbrojne serce ze skrzydłami
        cv = Cv()
        shrink(tier_icon('heart', 2), 15, 4, 6, cv)
        wing(cv, 6, 14, -1, 1.05)
        wing(cv, 17, 14, 1, 1.05)
        for x in range(8, 16):
            cv.put(x, 1, 'Y')
        cv.put(7, 2, 'G').put(16, 2, 'G')
        return cv
    # Serce feniksa: płonące serce w koronie
    cv = Cv()
    for (ang, ln) in ((0, 13), (-32, 12.5), (32, 12.5), (-64, 12), (64, 12), (-100, 10.5), (100, 10.5)):
        a = math.radians(ang)
        ex, ey = 12 + math.sin(a) * ln, 13 - math.cos(a) * ln
        nx, ny = math.cos(a) * 3, math.sin(a) * 3
        cv.poly([(12 + nx, 13 + ny), (ex, ey), (12 - nx, 13 - ny)], 'F')
    shrink(tier_icon('heart', 1), 19, 3, 5, cv)
    _trim_gold(cv)
    cv.rect(8, 4, 15, 6, 'G').put(8, 3, 'Y').put(8, 2, 'Y').put(11, 3, 'Y').put(11, 2, 'Y').put(12, 3, 'Y').put(12, 2, 'Y')
    cv.put(15, 3, 'Y').put(15, 2, 'Y').put(11, 1, 'H').put(12, 1, 'H').put(11, 5, 'R').put(12, 5, 'R')
    cv.rect(11, 10, 12, 17, 'H').rect(9, 12, 14, 13, 'H')
    return cv


def _trim_gold(cv):
    src = [r[:] for r in cv.c]
    for y in range(N):
        for x in range(N):
            if src[y][x] in 'BLDH' and any(0 <= x + a < N and 0 <= y + b < N and src[y + b][x + a] in 'F.' for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                cv.c[y][x] = 'Y'


def boots(t):
    if t == 4:  # Trzęsienie: para butów na pękającej ziemi
        cv = Cv()
        shrink(tier_icon('boots', 2), 16, 8, 0, cv)
        shrink(tier_icon('boots', 2), 17, 0, 3, cv)
        cv.rect(0, 20, 23, 21, 'W').rect(0, 20, 23, 20, 'u')
        for x0, y0, x1, y1 in ((5, 20, 2, 23), (9, 20, 10, 23), (15, 20, 13, 23), (18, 20, 22, 23)):
            cv.line(x0, y0, x1, y1, 'o')
        for x, y in ((1, 18), (22, 17), (21, 19), (2, 16)):
            cv.put(x, y, 'u').put(x, y - 1, 'W')
        return cv
    # Kroki giganta: wielki skrzydlaty but z piorunami spod podeszwy
    cv = canvas('boots', 3)
    wing(cv, 5, 11, -1, .9, 'H', 'C')
    for x, y in ((3, 22), (12, 22), (21, 22)):
        cv.poly([(x + 1, y - 1), (x - 1.5, y + 1), (x, y + 1), (x - 1, y + 2.5), (x + 2.5, y + .2), (x + 1, y + .2)], 'Y')
    _spark(cv, 20, 3, 'H', 2)
    return cv


def gloves(t):
    if t == 4:  # Grad ciosów: dwie pięści
        cv = Cv()
        shrink(tier_icon('gloves', 2), 17, 0, 0, cv)
        front = Cv()
        shrink(tier_icon('gloves', 3), 17, 7, 7, front)
        top = [r[:] for r in front.c]
        for y in range(N):
            for x in range(N):
                if top[y][x] != '.':
                    cv.c[y][x] = top[y][x]
                elif any(0 <= x + a < N and 0 <= y + b < N and top[y + b][x + a] != '.' for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    cv.c[y][x] = 'z'
        _spark(cv, 3, 20, 'H', 2)
        _spark(cv, 21, 2, 'H', 2)
        return cv
    # Tysiąc pięści: wielka pięść na tle gwiazdy uderzenia i trzy mniejsze wokół
    cv = Cv()
    star(cv, 12, 12, 12, 6, 10, math.radians(9), 'F', 'f')
    for x, y in ((0, 0), (14, 0), (0, 14)):
        mini = Cv()
        shrink(tier_icon('gloves', 2), 10, x, y, mini)
        _stack(cv, mini)
    big = Cv()
    shrink(tier_icon('gloves', 3), 18, 5, 5, big)
    _stack(cv, big)
    return cv


def _stack(cv, front):
    """Nakłada `front` na `cv` z ciemnym konturem rozdzielającym."""
    top = [r[:] for r in front.c]
    for y in range(N):
        for x in range(N):
            if top[y][x] != '.':
                cv.c[y][x] = top[y][x]
            elif cv.c[y][x] != '.' and any(0 <= x + a < N and 0 <= y + b < N and top[y + b][x + a] != '.' for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                cv.c[y][x] = 'z'


def ring(cv, cx, cy, r, ch, only='.', gap=None):
    for k in range(120):
        a = math.tau * k / 120
        if gap and gap(a):
            continue
        x, y = cx + math.cos(a) * r - .5, cy + math.sin(a) * r - .5
        if cv.get(int(round(x)), int(round(y))) in only:
            cv.put(x, y, ch)


def hourglass(t):
    if t == 4:  # Zatrzymanie: klepsydra w tarczy zegara
        cv = Cv()
        shrink(tier_icon('hourglass', 2), 16, 4, 4, cv)
        ring(cv, 12, 12, 11.6, 'G')
        ring(cv, 12, 12, 10.6, 'g')
        for k in range(12):
            a = math.tau * k / 12
            cv.put(11.5 + math.cos(a) * 9.4, 11.5 + math.sin(a) * 9.4, 'Y' if k % 3 == 0 else 'k')
        cv.line(12, 0, 12, 2, 'Y').line(21, 12, 23, 12, 'Y')
        return cv
    # Paradoks: klepsydra z dwiema orbitami i echem
    cv = canvas('hourglass', 3)
    cv = Cv()
    shrink(tier_icon('hourglass', 3), 18, 3, 3, cv)
    for sign, ch in ((1, 'Y'), (-1, 'C')):
        for k in range(90):
            a = math.tau * k / 90
            x = 11.5 + math.cos(a) * 11.5 * math.cos(math.radians(30)) - math.sin(a) * 4 * math.sin(math.radians(30 * sign))
            y = 11.5 + math.cos(a) * 11.5 * math.sin(math.radians(30 * sign)) + math.sin(a) * 4 * math.cos(math.radians(30))
            if math.sin(a) > -.1 or cv.get(int(round(x)), int(round(y))) == '.':
                cv.put(x, y, ch)
                if math.sin(a) > .5:
                    cv.put(x, y + 1, 'G' if ch == 'Y' else 'c')
    for x, y in ((1, 3), (22, 20)):
        cv.ellipse(x + .5, y + .5, 1.6, 1.6, 'P').put(x, y, 'H')
    return cv


def star(cv, cx, cy, ro, ri, points, rot, light='T', dark='s'):
    def pts(a0, a1, r0, r1):
        return (cx + math.cos(a0) * r0, cy + math.sin(a0) * r0), (cx + math.cos(a1) * r1, cy + math.sin(a1) * r1)
    step = math.tau / points
    for k in range(points):
        a = rot + step * k
        tip, l = pts(a, a - step / 2, ro, ri)
        _, r = pts(a, a + step / 2, ro, ri)
        cv.poly([(cx, cy), l, tip], light)
        cv.poly([(cx, cy), tip, r], dark)


def shuriken(t):
    if t == 4:  # Rozszczepienie: gwiazda dzieli się na trzy
        cv = Cv()
        star(cv, 8.5, 15.5, 9, 3.4, 4, math.radians(10))
        cv.ellipse(8.5, 15.5, 2.4, 2.4, 'G').ellipse(8.5, 15.5, 1.1, 1.1, 'o')
        for cx, cy in ((17.5, 5.5), (19.5, 17.5)):
            star(cv, cx, cy, 5.2, 1.9, 4, math.radians(35))
            cv.ellipse(cx, cy, 1.4, 1.4, 'G')
        for x0, y0, x1, y1 in ((10, 6, 13, 5), (8, 4, 12, 2), (16, 11, 18, 10), (13, 22, 16, 21)):
            cv.line(x0, y0, x1, y1, 'C')
        return cv
    # Gwiazda powrotu: ośmioramienna, z płonącym torem
    cv = Cv()
    star(cv, 12, 12, 9.6, 4.6, 4, math.radians(45), 'S', 's')
    star(cv, 12, 12, 12, 4.2, 4, 0, 'k', 'T')
    cv.ellipse(12, 12, 4.2, 4.2, 'G').bevel('G')
    cv.ellipse(12, 12, 2.4, 2.4, 'R').ellipse(12, 12, 1.0, 1.0, 'H')
    ring(cv, 12, 12, 11.4, 'F', gap=lambda a: (a % (math.pi / 2)) > 1.1)
    ring(cv, 12, 12, 10.2, 'Y', gap=lambda a: (a % (math.pi / 2)) > .7)
    return cv


def bolt(cv, x, y, s=1.0, ch='Y'):
    cv.poly([(x + 1 * s, y), (x - 3 * s, y + 5 * s), (x - 1 * s, y + 5 * s), (x - 3 * s, y + 10 * s),
             (x + 3 * s, y + 4 * s), (x + 1 * s, y + 4 * s), (x + 4 * s, y)], ch)


def orb(cv, cx, cy, r):
    cv.ellipse(cx, cy, r + 1.2, r + 1.2, 'B', only='.').ellipse(cx, cy, r, r, 'L').ellipse(cx - .4, cy - .4, r * .55, r * .55, 'H')


def electric(t):
    if t == 4:  # Dwie iskry: strzała między dwiema kulami
        cv = canvas('electric-arrow', 1)
        cv.fill(lambda x, y: x + y < 19 or x + y > 30, '.', only='BLH')
        for cx, cy in ((5.5, 6), (18.5, 18)):
            cv.ellipse(cx, cy, 4.6, 4.6, 'o').ellipse(cx, cy, 3.4, 3.4, 'B').ellipse(cx, cy, 2.2, 2.2, 'H')
            for dx, dy in ((-5, 0), (5, 0), (0, -5), (0, 5)):
                cv.put(cx - .5 + dx, cy - .5 + dy, 'Y')
        for p in ((8, 8, 10, 7, 'H'), (10, 7, 11, 10, 'H'), (16, 16, 13, 17, 'H'), (13, 17, 14, 14, 'H')):
            cv.line(*p)
        return cv
    # Serce burzy: wielka kula z czterema piorunami
    cv = Cv()
    orb(cv, 12, 12, 6.2)
    ring(cv, 12, 12, 9.4, 'C', gap=lambda a: (a % (math.pi / 2)) < .5)
    bolt(cv, 16.5, 0, .75)
    bolt(cv, 4.5, 13.5, .95)
    for x0, y0, x1, y1, x2, y2 in ((8, 8, 3, 7, 4, 2), (16, 16, 21, 17, 20, 22)):
        cv.line(x0, y0, x1, y1, 'Y').line(x1, y1, x2, y2, 'H')
    cv.line(9, 11, 12, 13, 'o').line(12, 13, 11, 14, 'o').line(11, 14, 15, 13, 'o')
    for x, y in ((2, 11), (22, 11), (12, 1), (11, 22)):
        _spark(cv, x, y, 'H')
    return cv


def tongue(cv, x, y, h, w, sway, ch='F'):
    cv.poly([(x - w, y), (x - w * .8 + sway * .5, y - h * .55), (x + sway, y - h), (x + w * .7 + sway * .4, y - h * .5), (x + w, y)], ch)


def fire(t):
    if t == 4:  # Płonący ślad: rękawica nad kałużą ognia
        cv = Cv()
        shrink(tier_icon('fire-fist', 3), 19, 2, 0, cv)
        for x, h in ((2, 5), (6, 7), (11, 5), (16, 8), (21, 6)):
            tongue(cv, x, 22, h, 2.6, 1.0, 'F')
            tongue(cv, x, 22, h * .55, 1.4, .6, 'Y')
        cv.ellipse(12, 22, 11.8, 1.9, 'f')
        cv.line(4, 22, 20, 22, 'Y')
        return cv
    # Wulkan: biały żar w rękawicy, rogi ognia i odłamki
    cv = Cv()
    for x, h, w, s in ((12, 17, 6, 0), (5, 14, 3.6, -3.5), (19, 14, 3.6, 3.5)):
        tongue(cv, x, 17, h, w, s, 'f')
        tongue(cv, x, 17, h * .78, w * .7, s * .8, 'F')
        tongue(cv, x, 17, h * .48, w * .45, s * .5, 'Y')
    base = tier_icon('fire-fist', 1)
    glove = [''.join(c if (c in 'Rrkz' or c in 'Kj') else '.' for c in r) for r in base]
    for y in range(N):
        for x in range(N):
            if glove[y][x] != '.':
                cv.c[y][x] = {'R': 'R', 'r': 'r', 'k': 'H'}.get(glove[y][x], glove[y][x])
    cv.ellipse(12.2, 14.4, 2.0, 1.8, 'Y').ellipse(12.2, 14.4, 1.0, .9, 'k')
    for x, y in ((1, 3), (22, 2), (2, 19), (22, 18), (12, 0)):
        cv.put(x, y, 'Y').put(x, y + 1, 'F')
    return cv


def arrow_up(cv, x0, y0, x1, y1, fletch='R'):
    cv.line(x0, y0, x1, y1, 'W')
    a = math.atan2(y1 - y0, x1 - x0)
    for d in (2.6, -2.6):
        cv.line(x1, y1, x1 + math.cos(a + d) * 2.6, y1 + math.sin(a + d) * 2.6, 'T')
    cv.put(x0 - 1, y0, fletch).put(x0 + 1, y0, fletch).put(x0, y0 - 1, fletch)


def quiver(t):
    if t == 4:  # Niewyczerpany: wachlarz siedmiu strzał
        cv = Cv()
        for k in range(-3, 4):
            a = math.radians(-90 + k * 21)
            arrow_up(cv, 12 + k * .8, 14, 12 + math.cos(a) * 12.4, 13.5 + math.sin(a) * 12.4, 'K')
        cv.poly([(6.5, 11.5), (17.5, 11.5), (16.5, 23.5), (7.5, 23.5)], 'B').bevel('B')
        cv.rect(6, 13, 17, 14, 'G').rect(7, 20, 16, 21, 'G').bevel('G')
        cv.ellipse(12, 17.5, 2.2, 2.2, 'G').ellipse(12, 17.5, 1.1, 1.1, 'C')
        return cv
    # Deszcz strzał: złoty kołczan, a wokół spadają świetliste strzały
    cv = canvas('quiver', 3)
    cv.c = [['Y' if c == 'B' else 'G' if c == 'D' else 'H' if c == 'L' else c for c in r] for r in cv.c]
    for x, y in ((2, 9), (22, 11), (3, 20), (21, 21), (1, 15)):
        cv.line(x, y - 6, x, y, 'C').put(x, y + 1, 'H').put(x - 1, y, 'c').put(x + 1, y, 'c').put(x - 1, y - 6, 'c').put(x + 1, y - 6, 'c')
    return cv


def shield(cv, x, y, w, h):
    cv.poly([(x, y), (x + w, y), (x + w, y + h * .55), (x + w / 2, y + h), (x, y + h * .55)], 'G')
    cv.poly([(x + 1.2, y + 1.2), (x + w - 1.2, y + 1.2), (x + w - 1.2, y + h * .52), (x + w / 2, y + h - 1.6), (x + 1.2, y + h * .52)], 'R')
    cv.poly([(x + 1.2, y + 1.2), (x + w / 2, y + 1.2), (x + w / 2, y + h - 1.6), (x + 1.2, y + h * .52)], 'r')


def fang_shape(cv, x, y, h, w, bend):
    cv.poly([(x - w, y), (x + w, y), (x + w * .55 + bend * .4, y + h * .55), (x + bend, y + h), (x - w * .45 + bend * .25, y + h * .5)], 'K')
    cv.line(x - w * .4, y + 1, x + bend * .7 - .5, y + h - 2, 'k')


def fang(t):
    if t == 4:  # Wielka tarcza: dwa kły strzegą tarczy
        cv = Cv()
        shield(cv, 5, 6, 14, 17)
        fang_shape(cv, 4, 1, 15, 2.6, 3.0)
        fang_shape(cv, 20, 1, 15, 2.6, -3.0)
        cv.rect(1, 0, 8, 2, 'G').rect(16, 0, 23, 2, 'G')
        cv.line(12, 9, 12, 19, 'H').line(9, 12, 15, 12, 'H')
        return cv
    # Nocny łowca: kły w skrzydłach nietoperza
    cv = Cv()
    for side in (-1, 1):
        cx = 12 + side * 3
        pts = [(cx, 8), (cx + side * 4, 2), (cx + side * 9, 3), (cx + side * 9, 13), (cx + side * 7, 10),
               (cx + side * 5.5, 14), (cx + side * 3.5, 11), (cx + side * 1.5, 15), (cx, 13)]
        cv.poly(pts, 'p')
        cv.line(cx, 9, cx + side * 8, 3, 'P').line(cx, 10, cx + side * 6, 10, 'P')
    cv.ellipse(12, 9, 5.4, 5, 'B').bevel('B')
    cv.ellipse(10, 8, 1.2, 1.0, 'Y').ellipse(14, 8, 1.2, 1.0, 'Y')
    cv.rect(9, 11, 14, 12, 'z')
    fang_shape(cv, 8.6, 12, 10, 1.9, 1.4)
    fang_shape(cv, 15.4, 12, 10, 1.9, -1.4)
    cv.ellipse(12, 3.4, 1.6, 1.6, 'R').put(11, 2, 'H')
    return cv


def cloud(cv, parts, ch='B'):
    for cx, cy, rx, ry in parts:
        cv.ellipse(cx, cy, rx, ry, ch)


def storm(t):
    if t == 4:  # Grom: kowadło burzy z gwiazdkami ogłuszenia
        cv = Cv()
        cloud(cv, ((6, 8, 5.6, 4.2), (12, 5.6, 6.6, 5.2), (18, 8, 5.6, 4.2), (12, 9, 11.6, 3.6)))
        cv.bevel('B')
        cv.fill(lambda x, y: y > 10, 'D', only='B')
        cv.ellipse(9, 4.6, 2.4, 1.5, 'H')
        bolt(cv, 11.5, 10, 1.35)
        bolt(cv, 3.6, 12.5, .8)
        bolt(cv, 19.4, 12.5, .8)
        cv.edge('Y', 'G')
        cv.line(12.5, 12, 10, 17, 'H')
        for x, y in ((1, 2), (22, 2), (21, 21)):
            _spark(cv, x, y, 'Y')
        return cv
    # Oko cyklonu: wir z okiem, który przyciąga
    cv = Cv()
    for y, half, off, ch in ((1, 11.5, 0, 'L'), (4, 10.5, 1, 'B'), (7, 9.5, -1, 'L'), (10, 7.5, 1, 'B'),
                             (13, 6, -.5, 'L'), (16, 4.5, 1.2, 'B'), (19, 3, -.6, 'L'), (21.6, 1.8, .8, 'B')):
        cv.ellipse(12 + off, y + 1, half, 1.7, ch)
    cv.bevel('B')
    cv.ellipse(12, 7, 4.4, 3.0, 'z').ellipse(12, 7, 3.2, 2.0, 'Y').ellipse(12, 7, 1.0, 1.9, 'o').put(10, 6, 'k')
    bolt(cv, 19, 12, .9)
    bolt(cv, 3, 11, .8)
    return cv


def crystal(cv, x, y, w, h):
    cv.poly([(x, y - h), (x + w, y - h * .35), (x + w * .8, y + h * .6), (x, y + h), (x - w * .8, y + h * .6), (x - w, y - h * .35)], 'B')
    cv.poly([(x, y - h), (x, y + h), (x - w * .8, y + h * .6), (x - w, y - h * .35)], 'L')
    cv.line(x, y - h + 1, x, y + h * .5, 'H')


def frost(t):
    if t == 4:  # Kruchy lód: płatek z odłamków
        cv = Cv()
        for k in range(6):
            a = math.radians(60 * k - 90)
            ex, ey = 12 + math.cos(a) * 11.4, 12 + math.sin(a) * 11.4
            cv.quad((12, 12), (ex, ey), 1.3, .5, 'B')
            mx, my = 12 + math.cos(a) * 7.4, 12 + math.sin(a) * 7.4
            for d in (.8, -.8):
                cv.line(mx - .5, my - .5, mx - .5 + math.cos(a + d) * 3.4, my - .5 + math.sin(a + d) * 3.4, 'L')
        cv.ellipse(12, 12, 4.4, 4.4, 'L').ellipse(12, 12, 2.6, 2.6, 'C').put(11, 11, 'H')
        cv.edge('B', 'C')
        return cv
    # Serce zimy: korona z lodowych kryształów na granatowej obręczy
    cv = Cv()
    for x, y, w, h in ((2.6, 13, 2.2, 6), (21.4, 13, 2.2, 6), (7, 10, 2.6, 8), (17, 10, 2.6, 8), (12, 9, 3.4, 9.4)):
        one = Cv()
        crystal(one, x, y, w, h)
        one.edge('B', 'c').edge('L', 'C')
        _stack(cv, one)
    band = Cv()
    band.rect(1, 17, 22, 21, 'S').rect(1, 17, 22, 17, 'T').rect(1, 21, 22, 21, 's')
    for x in (4, 19):
        band.ellipse(x + .5, 19.5, 1.4, 1.4, 'c').put(x, 19, 'C')
    band.poly([(12, 16), (15.5, 19.5), (12, 23.5), (8.5, 19.5)], 'B').poly([(12, 16), (12, 23.5), (8.5, 19.5)], 'L')
    band.put(11, 18, 'H').put(11, 19, 'H')
    _stack(cv, band)
    return cv


FORMS = {
    'blade': blade, 'heart': heart, 'boots': boots, 'gloves': gloves, 'hourglass': hourglass, 'shuriken': shuriken,
    'electric-arrow': electric, 'fire-fist': fire, 'quiver': quiver, 'vampire-fang': fang, 'storm-dash': storm,
    'frost-shard': frost,
}

# Nazwy: (przedmiot, +3 jak dziś, +6, +9)
NAMES = {
    'blade': ('Ostrze', 'Fala ostrza', 'Bliźniacza fala', 'Ostrze świtu'),
    'heart': ('Serce', 'Napompowane serce', 'Dzwon serca', 'Serce feniksa'),
    'boots': ('Buty', 'Rozdeptanie', 'Trzęsienie', 'Kroki giganta'),
    'gloves': ('Rękawice', 'Rozpęd', 'Grad ciosów', 'Tysiąc pięści'),
    'hourglass': ('Klepsydra', 'Pętla czasu', 'Zatrzymanie', 'Paradoks'),
    'shuriken': ('Szuriken', 'Rykoszet', 'Rozszczepienie', 'Gwiazda powrotu'),
    'electric-arrow': ('Elektryczna strzała', 'Iskrownik', 'Dwie iskry', 'Serce burzy'),
    'fire-fist': ('Ognista pięść', 'Pożoga', 'Płonący ślad', 'Wulkan'),
    'quiver': ('Kołczan', 'Kołczan bez dna', 'Wachlarz', 'Deszcz strzał'),
    'vampire-fang': ('Wampirzy kieł', 'Krwawa tarcza', 'Twierdza', 'Nocny łowca'),
    'storm-dash': ('Burzowy pęd', 'Ślad burzy', 'Grom', 'Oko cyklonu'),
    'frost-shard': ('Lodowy odłamek', 'Zamrożenie', 'Kruchy lód', 'Serce zimy'),
}

# Obwódka rośnie z poziomem jak w MU: +3 błękit (dzisiejsza przemiana), +6 złoto, +9 fiolet; od +6 poświata.
RIMS = {3: ('#9fe8ff', None), 4: ('#ffd860', '#ffb020'), 5: ('#e8a0ff', '#a040e0')}


def icon(item_id, tier):
    """Ikona 32x32 poziomu: tier 1–3 = +1, +2, +3 (istniejące), 4 = +6, 5 = +9."""
    color, kind = ls.ITEMS[item_id]
    ramp = ls.ramp_from(color)
    if tier >= 3:
        ramp = {'D': ramp['B'], 'B': ramp['L'], 'L': ramp['H'], 'H': BONE[2]}
    rows = tier_icon(item_id, tier) if tier <= 3 else FORMS[item_id](tier).rows()
    body = ls.from_ascii(rows, {**ls.SHARED, **ls.BIG_COLORS, **ramp}, size=24)
    img = Img(CELL, CELL)
    img.blit(body, 4, 4)
    outline(img, OUT)
    if tier >= 3:
        rim, halo = RIMS[tier]
        outline(img, hx(rim))
        if halo:
            r, g, b, _ = hx(halo)
            outline(img, (r, g, b, 150))
            if tier == 5:
                outline(img, (r, g, b, 70))
            for cx, cy in ((CELL - 3, 2), (2, CELL - 3)) + (((2, 2),) if tier == 5 else ()):
                ls._sparkle(img, cx, cy, hx(rim))
        else:
            for cx, cy in ((CELL - 4, 3), (3, CELL - 4)):
                ls._sparkle(img, cx, cy, hx(ls.EVOLVED_SPARK))
    elif kind == 'effect':
        outline(img, GOLD[2])
    return img


def font(size, bold=False):
    name = 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
    return ImageFont.truetype(f'/usr/share/fonts/truetype/dejavu/{name}', size)


def sheet(ids, path, title, scale=5):
    tile = CELL * scale
    col_w, row_h, left, top = tile + 16, tile + 52, 20, 120
    w = left * 2 + col_w * 5 - 16
    im = Image.new('RGB', (w, top + row_h * len(ids) + 8), (30, 28, 34))
    d = ImageDraw.Draw(im)
    d.text((left, 14), title, font=font(30, True), fill=(241, 226, 169))
    heads = (('+1', (200, 200, 210)), ('+2', (200, 200, 210)), ('+3 (dzisiejsza przemiana)', (159, 232, 255)),
             ('+6 NOWE', (255, 216, 96)), ('+9 NOWE', (232, 160, 255)))
    for i, (text, color) in enumerate(heads):
        d.text((left + i * col_w + tile / 2, 76), text if i != 2 else '+3', font=font(30, True), fill=color, anchor='mm')
    d.text((left + 2 * col_w + tile / 2, 104), 'jak dziś', font=font(16), fill=(150, 190, 205), anchor='mm')
    for r, item_id in enumerate(ids):
        y = top + r * row_h
        base, e1, e2, e3 = NAMES[item_id]
        d.text((left, y + 2), base.upper(), font=font(20, True), fill=(241, 226, 169))
        for i, tier in enumerate((1, 2, 3, 4, 5)):
            x = left + i * col_w
            d.rectangle([x, y + 30, x + tile - 1, y + 30 + tile - 1], fill=(22, 20, 27), outline=(70, 66, 80))
            ic = icon(item_id, tier).pil().resize((tile, tile), Image.NEAREST)
            im.paste(ic, (x, y + 30), ic)
        for i, name, color in ((2, e1, (159, 232, 255)), (3, e2, (255, 216, 96)), (4, e3, (232, 160, 255))):
            d.text((left + i * col_w + tile, y + 2 + 4), name, font=font(16), fill=color, anchor='ra')
    im.save(path)
    print(path, im.size)


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    ids = list(FORMS)
    sheet(ids[:6], os.path.join(out, 'formy-1-bazowe.png'), 'Poziomy przedmiotów: bazowe (szkice)')
    sheet(ids[6:], os.path.join(out, 'formy-2-efekty.png'), 'Poziomy przedmiotów: z efektem (szkice)')
