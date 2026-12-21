"""
Ikony przedmiotów 24x24 (krok 219): 12 przedmiotów i 7 relikwii bossów, narysowane z kształtów (wielokąty, elipsy, linie)
i automatycznie cieniowane (światło z lewej góry), z ręcznie dodanymi detalami. Wersja do HUD, kart nagrody i pauzy;
małe ikony 16x16 (tools/loot_icons.py) zostają dla przedmiotów leżących na ziemi.

Litery = role kolorów (rampa przedmiotu D B L H dokłada loot_sprites.py):
  . przezroczyste   D B L H  rampa koloru przedmiotu (cień, baza, światło, blask)
  s S T  stal   g G Y  złoto   w W u  drewno   j K k  kość/szkło   f F  ogień   o  atrament (ciemny detal)
  r R  rubin   e E  zieleń   p P  fiolet   c C  lód
"""
import math

N = 24

# Reguły cieniowania: litera bazowa → (światło, cień, blask na rogu światła)
BEVELS = {
    'B': ('L', 'D', 'H'),
    'S': ('T', 's', 'T'),
    'G': ('Y', 'g', 'Y'),
    'W': ('u', 'w', 'u'),
    'K': ('k', 'j', 'k'),
    'F': ('Y', 'f', 'Y'),
}


class Cv:
    def __init__(self):
        self.c = [['.'] * N for _ in range(N)]

    def put(self, x, y, ch):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < N and 0 <= y < N:
            self.c[y][x] = ch
        return self

    def get(self, x, y):
        return self.c[y][x] if 0 <= x < N and 0 <= y < N else '.'

    def fill(self, test, ch, only=None):
        for y in range(N):
            for x in range(N):
                if test(x + .5, y + .5) and (only is None or self.c[y][x] in only):
                    self.c[y][x] = ch
        return self

    def rect(self, x0, y0, x1, y1, ch):
        return self.fill(lambda x, y: x0 <= x <= x1 + 1 and y0 <= y <= y1 + 1, ch)

    def ellipse(self, cx, cy, rx, ry, ch, only=None):
        return self.fill(lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, ch, only)

    def poly(self, pts, ch, only=None):
        def inside(x, y):
            n, ok = len(pts), False
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                    ok = not ok
                j = i
            return ok
        return self.fill(inside, ch, only)

    def line(self, x0, y0, x1, y1, ch):
        x0, y0, x1, y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        err = dx + dy
        while True:
            self.put(x0, y0, ch)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy
        return self

    def quad(self, a, b, wa, wb, ch, only=None):
        """Pas wzdłuż osi a→b o półszerokościach wa (przy a) i wb (przy b)."""
        ax, ay = a
        bx, by = b
        length = math.hypot(bx - ax, by - ay)
        ux, uy = (bx - ax) / length, (by - ay) / length
        nx, ny = -uy, ux
        pts = [(ax + nx * wa, ay + ny * wa), (bx + nx * wb, by + ny * wb), (bx - nx * wb, by - ny * wb), (ax - nx * wa, ay - ny * wa)]
        return self.poly(pts, ch, only)

    def bevel(self, letters='BSGWKF', depth=1):
        """Światło z lewej góry: piksel bazowy z pustym sąsiadem u góry/z lewej dostaje światło, z dołu/z prawej — cień."""
        src = [row[:] for row in self.c]

        def empty(x, y):
            return not (0 <= x < N and 0 <= y < N) or src[y][x] == '.'
        for y in range(N):
            for x in range(N):
                ch = src[y][x]
                if ch not in letters or ch not in BEVELS:
                    continue
                light, dark, hi = BEVELS[ch]
                up = empty(x, y - 1) or empty(x - 1, y)
                down = empty(x, y + 1) or empty(x + 1, y)
                if up and not down:
                    self.c[y][x] = hi if (empty(x, y - 1) and empty(x - 1, y)) else light
                elif down and not up:
                    self.c[y][x] = dark
                elif up and down:
                    self.c[y][x] = light
        return self

    def edge(self, test_ch, edge_ch):
        """Obrys wewnętrzny: piksele `test_ch` sąsiadujące z pustym lub z innym kolorem dostają `edge_ch`."""
        src = [row[:] for row in self.c]
        for y in range(N):
            for x in range(N):
                if src[y][x] != test_ch:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if not (0 <= xx < N and 0 <= yy < N) or src[yy][xx] == '.':
                        self.c[y][x] = edge_ch
                        break
        return self

    def rows(self):
        return [''.join(r) for r in self.c]


def mirror_x(cv):
    for y in range(N):
        cv.c[y] = cv.c[y][::-1]
    return cv


# ---------------------------------------------------------------- przedmioty bazowe
def blade():
    """Miecz po przekątnej, rysowany wierszami (stałe 45°): oś x = 23 - y, dzięki temu schodki są równe."""
    cv = Cv()

    def cx(y):
        return 23 - y
    # klinga: 5 pikseli szerokości, grot zwężony
    for y in range(1, 17):
        half = {1: 0, 2: 1}.get(y, 2)
        for x in range(cx(y) - half, cx(y) + half + 1):
            d = x - cx(y)
            cv.put(x, y, 'T' if d <= -1 else 'S' if d <= 1 else 's')
    for y in range(3, 16):  # żłobek wzdłuż klingi
        cv.put(cx(y), y, 'T' if y < 6 else 's')
    cv.put(cx(1), 1, 'T')
    # jelec: poprzeczka prostopadła do klingi, końce skośnie ścięte
    for y in range(12, 21):
        edge = y in (12, 20)
        for x in range(y - 10 + (1 if edge else 0), y - 7 - (1 if edge else 0) + 1):
            cv.put(x, y, 'G')
    cv.bevel('G')
    cv.put(7, 16, 'Y').put(6, 15, 'Y')
    # rękojeść owinięta rzemieniem
    for y in range(17, 22):
        for x in range(cx(y) - 1, cx(y) + 2):
            cv.put(x, y, 'W' if (x - cx(y)) < 1 else 'w')
    for y in (18, 20):
        for x in range(cx(y) - 1, cx(y) + 2):
            cv.put(x, y, 'w')
    cv.put(cx(17) - 1, 17, 'u').put(cx(19) - 1, 19, 'u')
    # głowica: zaokrąglona złota kulka na końcu rękojeści
    for y, xs in ((21, (0, 3)), (22, (0, 3)), (23, (1, 2))):
        for x in range(xs[0], xs[1] + 1):
            cv.put(x, y, 'G')
    cv.put(0, 21, '.').put(3, 21, '.') if False else None
    cv.bevel('G')
    return cv.rows()


def heart():
    cv = Cv()
    cv.ellipse(7.2, 8.2, 5.3, 5.2, 'B').ellipse(16.8, 8.2, 5.3, 5.2, 'B')
    cv.poly([(1.9, 10.2), (22.1, 10.2), (12, 22.8)], 'B')
    cv.rect(2, 9, 21, 11, 'B')
    cv.bevel('B')
    # duży odblask w lewym płacie, mały w prawym (symetryczny kształt, światło z lewej)
    cv.ellipse(6.4, 6.6, 2.2, 1.6, 'H')
    cv.put(4.6, 9, 'H').put(4.6, 10, 'L')
    cv.put(15.6, 5.4, 'L').put(16.6, 5.0, 'L').put(17.6, 5.4, 'L')
    # dolny cień
    cv.line(8, 16, 12, 22, 'D').line(16, 16, 12, 21, 'D').line(10, 18, 12, 21, 'D')
    return cv.rows()


def boots():
    cv = Cv()
    # cholewka
    cv.poly([(5, 3), (14.5, 3), (14.5, 12.5), (20, 13.5), (23, 16.5), (23, 19), (4, 19), (4, 14)], 'B')
    # cholewka — fałd skóry (jaśniejsza przednia część i ciemny tył)
    cv.rect(5, 4, 6, 13, 'D')
    # mankiet futrzany + złota lamówka
    cv.rect(4, 2, 15, 5, 'K')
    cv.rect(4, 5, 15, 5, 'j')
    for x in range(5, 15, 2):
        cv.put(x, 2, 'k').put(x + 1, 3, 'k')
    # nosek (osłonka)
    cv.poly([(16, 14), (22.5, 15.5), (23, 19), (15, 19)], 'D')
    cv.ellipse(19.5, 16.5, 3.4, 2.2, 'B')
    cv.bevel('B')
    cv.put(18, 15, 'H').put(19, 14.5, 'H').put(17, 15.5, 'L')
    # sznurówki: skośne krzyże
    for i, y in enumerate(range(6, 14, 2)):
        cv.line(10, y, 13, y + 1, 'T').line(13, y, 10, y + 1, 'T')
    cv.line(11.5, 6, 11.5, 14, 'o')
    # klamra
    cv.rect(5, 9, 9, 11, 'G').rect(6, 10, 8, 10, 'o').bevel('G')
    # podeszwa i obcas
    cv.rect(3, 19, 23, 21, 'W')
    cv.rect(3, 18, 8, 21, 'W')
    cv.rect(3, 21, 23, 21, 'w')
    for x in range(5, 22, 3):
        cv.put(x, 20, 'w')
    cv.rect(3, 22, 23, 22, 'o')
    cv.bevel('W')
    return cv.rows()


def gloves():
    cv = Cv()
    # dłoń zaciśnięta w pięść (widok z przodu): cztery palce na górze + kciuk
    cv.ellipse(12, 11, 9, 7.2, 'B')
    cv.rect(4, 9, 20, 15, 'B')
    # kostki
    for cx in (6.5, 10.2, 13.8, 17.5):
        cv.ellipse(cx, 6.5, 2.2, 2.1, 'B')
    cv.bevel('B')
    # szpary między palcami
    for x in (8.4, 12, 15.6):
        cv.line(x, 8, x, 13, 'D')
    cv.line(4, 14, 20, 14, 'D')  # linia zgięcia palców
    cv.ellipse(7.5, 16.5, 3.2, 2.4, 'B')  # kciuk
    cv.bevel('B')
    cv.line(5, 15, 10, 15, 'D')
    for cx in (6.5, 10.2, 13.8, 17.5):
        cv.put(cx - 1, 5, 'H').put(cx - 1, 6, 'L')
    # mankiet z płytą stalową, nity i złota lamówka
    cv.rect(5, 18, 19, 22, 'S')
    cv.rect(4, 17, 20, 18, 'G')
    cv.bevel('SG')
    for x in (7, 11.5, 16):
        cv.put(x, 20, 'T').put(x + 1, 21, 's')
    cv.rect(5, 22, 19, 22, 's')
    return cv.rows()


def hourglass():
    cv = Cv()
    # ramy
    cv.rect(3, 1, 20, 3, 'W').rect(3, 20, 20, 22, 'W')
    cv.rect(4, 3, 5, 20, 'W').rect(18, 3, 19, 20, 'W')
    # szkło (wnętrze)
    glass = [(7, 4), (17, 4), (17, 6), (13.2, 11), (13.2, 13), (17, 18), (17, 20), (7, 20), (7, 18), (10.8, 13), (10.8, 11), (7, 6)]
    cv.poly(glass, 'o')
    # piasek w górnej bańce, strumień, kopiec na dole
    cv.poly([(8, 8.5), (16, 8.5), (13.2, 11), (10.8, 11)], 'B')
    cv.rect(11.5, 11, 12.4, 16, 'L')
    cv.poly([(8, 20), (16, 20), (15.4, 18.6), (13, 15.6), (11, 15.6), (8.6, 18.6)], 'B')
    cv.bevel('BW')
    # krawędź szkła
    cv.edge('o', 'j')
    cv.line(8, 5, 8, 6, 'k').line(9, 6, 10.5, 9, 'k').line(8, 19, 8, 18, 'k')
    cv.put(9, 9, 'H').put(10, 9, 'H')
    # ozdobne wykończenia ram
    cv.rect(3, 1, 20, 1, 'u').rect(3, 22, 20, 22, 'w').rect(3, 3, 20, 3, 'w').rect(3, 20, 20, 20, 'u')
    return cv.rows()


# ---------------------------------------------------------------- przedmioty z efektem
def shuriken():
    cv = Cv()
    cx = cy = 11.5

    def star(x, y):
        dx, dy = x - cx, y - cy
        r = math.hypot(dx, dy)
        ang = math.atan2(dy, dx)
        t = (ang - math.radians(45)) % (math.pi / 2) / (math.pi / 2)
        edge = 4.6 + (11.4 - 4.6) * (1 - abs(2 * t - 1)) ** 1.15
        return r <= edge
    cv.fill(star, 'S')
    # każde ramię dwubarwne: jasna i ciemna połowa
    for y in range(N):
        for x in range(N):
            if cv.c[y][x] != 'S':
                continue
            dx, dy = x + .5 - cx, y + .5 - cy
            ang = (math.atan2(dy, dx) - math.radians(45)) % (math.pi / 2) / (math.pi / 2)
            cv.c[y][x] = 'T' if ang < .5 else 's'
    # ciemniejsza linia środkowa ramienia
    for k in range(4):
        a = math.radians(90 * k)
        for r in range(5, 11):
            cv.put(cx - .5 + math.cos(a) * r, cy - .5 + math.sin(a) * r, 'S')
    cv.ellipse(cx, cy, 3.6, 3.6, 'G').bevel('G')
    cv.ellipse(cx, cy, 1.8, 1.8, 'o')
    return cv.rows()



def electric_arrow():
    """Strzała po przekątnej (oś x = 23 - y): grot, żółty promień, lotki i błyskawica obok."""
    cv = Cv()

    def cx(y):
        return 23 - y
    # grot: stalowy, z zadziorami
    for y, half in {1: 0, 2: 1, 3: 2, 4: 3, 5: 3, 6: 1}.items():
        for x in range(cx(y) - half, cx(y) + half + 1):
            d = x - cx(y)
            cv.put(x, y, 'T' if d < 0 else 'S' if d == 0 else 's')
    cv.put(cx(2), 2, 'T')
    # promień: dwa piksele szerokości
    for y in range(7, 19):
        cv.put(cx(y), y, 'u').put(cx(y) + 1, y, 'W')
    # lotki
    for y in range(17, 23):
        h = (y - 16) // 2 + 1
        for x in range(cx(y) - h, cx(y) + 2 + h):
            d = x - cx(y)
            cv.put(x, y, 'H' if d <= -h else 'L' if d < 1 else 'B' if d < 2 else 'D')
    for y in range(17, 22):
        cv.put(cx(y), y, 'D').put(cx(y) + 1, y, 'D') if False else None
    # błyskawica obok promienia
    cv.poly([(20.6, 8.6), (14.2, 16.6), (18, 16.6), (13.4, 23), (23, 13.2), (18.8, 13.2), (22.8, 8.6)], 'B')
    cv.bevel('B')
    cv.line(20, 10, 16.5, 15, 'H')
    # iskry i kreski energii w lewym górnym rogu
    cv.line(2, 5, 6, 4, 'H').line(1, 9, 5, 8, 'L').line(5, 1, 8, 1, 'L')
    cv.put(8, 5, 'H').put(3, 12, 'H')
    return cv.rows()


def fire_fist(tier=1):
    """Klasyczna skórzana rękawica bokserska (krok 220, szkic właściciela) otoczona ząbkowanym płomieniem, który
    rośnie z tierem: jasny zewnętrzny, pomarańczowy środkowy i czerwony wewnętrzny pas; z każdym tierem więcej i wyższych języków."""
    cv = Cv()
    gx, gy = 12.0, 14.2
    t = min(max(tier, 1), 3)
    # języki płomienia: (kąt od pionu w stopniach, długość, półszerokość w stopniach, skręt czubka w stopniach)
    tongues = {
        1: [(0, 10.6, 0, 4), (-38, 9.6, 0, -5), (38, 9.8, 0, 5), (-76, 8.6, 0, -3), (76, 8.6, 0, 3)],
        2: [(0, 12.4, 0, 5), (-24, 11.2, 0, -6), (26, 11.4, 0, 6), (-50, 10.6, 0, -5), (52, 10.4, 0, 5), (-78, 9.6, 0, -3), (80, 9.4, 0, 3)],
        3: [(0, 13.2, 0, 5), (-16, 12.4, 0, -6), (17, 12.6, 0, 6), (-34, 12.0, 0, -5), (35, 12.0, 0, 5), (-53, 11.4, 0, -5),
            (54, 11.2, 0, 5), (-74, 10.4, 0, -4), (75, 10.2, 0, 4), (-95, 9.4, 0, -2), (96, 9.2, 0, 2)],
    }[t]

    def pt(angle, rad, side=0.0):
        a = math.radians(angle)
        return gx + math.sin(a) * rad + math.cos(a) * side, gy - math.cos(a) * rad + math.sin(a) * side
    for ang, length, half, bend in tongues:
        w = {1: 2.1, 2: 1.9, 3: 1.5}[t]  # półszerokość u nasady w pikselach
        for cut, wf, ch in ((0.0, 1.0, 'F'), (2.4, .6, 'B'), (4.8, .3, 'D')):
            ln = length - cut
            sway = bend * .25
            cv.poly([pt(ang, 4.5, -w * wf), pt(ang, 4.5 + (ln - 4.5) * .55, -w * wf * .85 + sway), pt(ang, ln, sway * 2.4),
                     pt(ang, 4.5 + (ln - 4.5) * .55, w * wf * .85 + sway), pt(ang, 4.5, w * wf)], ch)
        if t >= 3:  # jasny czubek
            tip = pt(ang, length - 1.0, bend * .25 * 2.4)
            cv.put(tip[0] - .2, tip[1] + .2, 'H')
    # ciemny kontur rękawicy odcina ją od płomieni
    for dr in (1.0,):
        cv.ellipse(12.2, 14.2, 5.4 + dr, 5.2 + dr, 'z').ellipse(7.0, 16.0, 2.3 + dr, 3.0 + dr, 'z').rect(8.5 - dr, 18 - dr, 15.5 + dr, 22 + dr, 'z')
    # rękawica: zaokrąglony kułak, kciuk po lewej, mankiet ze sznurowaniem
    cv.ellipse(12.2, 14.2, 5.4, 5.2, 'R')
    cv.ellipse(7.0, 16.0, 2.3, 3.0, 'R')
    cv.rect(8.5, 18, 15.5, 19, 'R')
    cv.fill(lambda x, y: (x - 12.2) * .6 + (y - 14.2) * .8 > 3.4 and ((x - 12.2) / 5.4) ** 2 + ((y - 14.2) / 5.2) ** 2 <= 1, 'r', only='R')
    cv.line(8.5, 13.5, 9.5, 17, 'r')  # szew kciuka
    for x in (10.5, 12.8, 15):
        cv.line(x, 10, x, 11.4, 'r')
    cv.line(9.5, 12.2, 16, 12.2, 'r')
    cv.ellipse(10.0, 10.8, 1.8, 1.2, 'k')
    cv.put(9, 10.4, 'W') if False else None
    # mankiet: kremowy, ze sznurówką
    cv.rect(8.5, 19, 15.5, 22, 'K')
    cv.rect(8.5, 22, 15.5, 22, 'j')
    cv.rect(8.5, 19, 15.5, 19, 'r')
    for x in (10, 12, 14):
        cv.put(x, 20, 'z').put(x + 1, 21, 'z')
    return cv.rows()


def quiver():
    cv = Cv()
    # strzały wystające z kołczana, pióra na końcach
    for x0, x1, y1 in ((8.5, 6.5, 2.5), (12, 12, 1.5), (15.5, 17.5, 2.5)):
        cv.line(x0, 10, x1, y1 + 3, 'W').line(x0 + 1, 10, x1 + 1, y1 + 3, 'w')
        cv.poly([(x1 - 1.2, y1 + 4), (x1 - 1.4, y1 + 0.5), (x1 + 0.5, y1 - 1.2), (x1 + 2.4, y1 + 0.5), (x1 + 2.2, y1 + 4)], 'K')
        cv.line(x1 + .5, y1 - 1, x1 + .5, y1 + 4, 'R')
    # korpus skórzany, nieco zwężony
    cv.poly([(5.5, 9.5), (18.5, 9.5), (17.5, 22.5), (6.5, 22.5)], 'B')
    cv.ellipse(12, 9.8, 6.6, 1.7, 'D')
    cv.bevel('B')
    cv.ellipse(12, 9.8, 5.2, 1.0, 'o')
    # złote obręcze
    cv.rect(5, 12, 18, 13, 'G').rect(6, 19, 17, 20, 'G').bevel('G')
    # pas przez korpus z klamrą
    cv.quad((4, 11), (19, 21), 1.0, 1.0, 'W').bevel('W')
    cv.rect(10.5, 14.5, 13.5, 17.5, 'G').rect(11.5, 15.5, 12.5, 16.5, 'o')
    for x, y in ((7, 15.5), (8, 18), (15, 14.5), (16, 17.5), (9.5, 21), (14, 21)):
        cv.put(x, y, 'L')
    cv.rect(6, 22, 17, 22, 'D')
    return cv.rows()



def vampire_fang():
    cv = Cv()

    def shape(yy):
        t = (yy - 1) / 22
        c = 14.5 - 6.5 * t ** 1.6  # wygięcie ku lewej
        w = 5.6 * (1 - t) ** .9 + .45
        if yy < 5:
            w *= math.sqrt(max(0.05, (yy - .3) / 4.7))  # zaokrąglona nasada
        return c, w
    for yy in range(1, 24):
        c, w = shape(yy)
        for x in range(N):
            if abs((x + .5) - c) <= w:
                cv.put(x, yy, 'K')
    cv.bevel('K')
    for yy in range(4, 21):
        c, w = shape(yy)
        cv.put(c - w * .5, yy, 'k')
        cv.put(c + w * .55, yy, 'j')
    cv.edge('K', 'j')
    # korzeń: gładki ciemniejszy pas u nasady
    for yy in range(1, 5):
        c, w = shape(yy)
        for x in range(N):
            if abs((x + .5) - c) <= w and cv.get(x, yy) not in '.':
                cv.put(x, yy, 'j' if yy < 3 else 'K')
    # krew spływa po kle i kapie z czubka
    c, w = shape(20)
    cv.line(c + .5, 13, c, 19, 'B')
    cv.poly([(c - 1.2, 19.8), (c + 1.0, 19.8), (c + 1.4, 21.8), (c, 23.8), (c - 1.5, 21.8)], 'B')
    cv.bevel('B')
    cv.put(c - .6, 21, 'H')
    return cv.rows()



def storm_dash():
    cv = Cv()
    # chmura
    for cx, cy, rx, ry in ((7, 10, 5.5, 4.6), (12.5, 7.5, 6.2, 5.2), (18, 10, 5.2, 4.4), (12, 11, 9.5, 3.6)):
        cv.ellipse(cx, cy, rx, ry, 'B')
    cv.bevel('B')
    cv.fill(lambda x, y: y > 12.2, 'D', only='B')
    cv.ellipse(9, 6.5, 2.4, 1.6, 'H').put(7, 9, 'L')
    # błyskawica
    cv.poly([(13, 11), (8, 18.5), (11.4, 18.5), (8.5, 24), (16.5, 15.6), (13, 15.6), (16.2, 11)], 'Y')
    cv.edge('Y', 'G')
    cv.line(12.5, 12, 9.5, 17.5, 'H')
    # smugi wiatru i krople
    cv.line(1, 15, 6, 15, 'L').line(0, 18, 5, 18, 'B').line(2, 21, 6, 21, 'L')
    cv.line(19, 16, 20.5, 19, 'H').line(21.5, 14.5, 22.5, 17, 'L').line(18.5, 20, 19.8, 22.6, 'L')
    return cv.rows()


def frost_shard():
    cv = Cv()
    # duży odłamek i dwa małe
    cv.poly([(12, 0.5), (17.5, 7), (16.5, 17), (12, 23.5), (7.5, 17), (6.5, 7)], 'B')
    cv.poly([(12, 0.5), (12, 23.5), (7.5, 17), (6.5, 7)], 'L')
    cv.poly([(12, 0.5), (17.5, 7), (16.5, 17), (12, 23.5)], 'B')
    cv.poly([(12, 8), (16.5, 17), (12, 23.5), (7.5, 17)], 'D')
    cv.poly([(2, 23), (1, 14.5), (5, 10), (7, 16), (7.5, 23)], 'B')
    cv.poly([(1, 14.5), (5, 10), (4.4, 17), (2, 23)], 'L')
    cv.poly([(22, 23), (22.5, 15.5), (18.6, 11.5), (16.6, 17.5), (16.5, 23)], 'B')
    cv.poly([(22.5, 15.5), (18.6, 11.5), (19.5, 18), (22, 23)], 'D')
    cv.edge('B', 'C').edge('L', 'C').edge('D', 'C')
    cv.line(12, 3, 12, 19, 'H')
    cv.put(9.5, 8, 'H').put(9.5, 9, 'H').put(10.5, 10, 'H')
    cv.put(3, 13.5, 'H').put(2.5, 15, 'H')
    cv.put(19.5, 13.8, 'H').put(19, 15, 'H')
    return cv.rows()


# ---------------------------------------------------------------- relikwie bossów
def slime_crown():
    cv = Cv()
    # korona: pięć zębów
    cv.poly([(2, 15), (2, 3), (6.5, 9), (9, 2), (12, 8.5), (15, 2), (17.5, 9), (22, 3), (22, 15)], 'G')
    cv.rect(2, 12, 22, 16, 'G')
    cv.bevel('G')
    for x, y in ((2, 3), (9, 2), (15, 2), (22, 3), (12, 8)):
        cv.put(x - .5, y, 'Y')
    # opaska z klejnotami
    cv.rect(2, 14, 22, 15, 'g')
    cv.rect(2, 13, 22, 13, 'Y')
    for cx, ch in ((6, 'R'), (12, 'E'), (18, 'R')):
        cv.ellipse(cx, 11.0, 1.7, 1.7, ch)
        cv.put(cx - 1, 10, 'Y')
    # szlam kapiący pod koroną
    cv.rect(2, 16, 22, 17, 'B')
    for x0, ln in ((3, 4), (6, 6), (9, 3), (12, 5), (15, 7), (18, 4), (20, 6)):
        cv.rect(x0, 17, x0 + 1.5, 17 + ln, 'B')
        cv.ellipse(x0 + 1.5, 17 + ln + .6, 1.6, 1.6, 'B')
    cv.fill(lambda x, y: y > 17, 'B', only='.') if False else None
    cv.bevel('B')
    cv.put(4, 19, 'H').put(10.5, 19, 'H').put(16.5, 20, 'H')
    return cv.rows()


def spider_silk():
    cv = Cv()
    # kokon
    cv.ellipse(12, 13, 6.4, 8.4, 'B')
    cv.bevel('B')
    # oplot: skrzyżowane pasma
    for k in range(-3, 4):
        cv.line(5.5, 13 + k * 3, 18.5, 9 + k * 3 + 0, 'L') if False else None
    for yy in range(6, 21, 3):
        cv.line(6, yy + 2, 18, yy - 1, 'H')
        cv.line(6, yy - 1, 18, yy + 2, 'D')
    cv.edge('B', 'D')
    # niciane końcówki i pajęczyna
    cv.line(12, 0, 12, 5, 'L').line(11, 1, 11, 4, 'H')
    cv.line(12, 21, 12, 23, 'L')
    cv.line(0, 2, 6, 7, 'H').line(0, 7, 6, 9, 'L').line(23, 3, 18, 8, 'H').line(23, 9, 18, 11, 'L')
    # pajączek
    cv.ellipse(19, 18.5, 2.0, 1.5, 'o').ellipse(17, 18.5, 1.2, 1.2, 'o')
    for dx, dy in ((-2, -2), (-3, 0), (-2, 2), (3, -2), (4, 0), (3, 2)):
        cv.line(18, 18.5, 18 + dx, 18.5 + dy, 'o')
    cv.put(16.6, 18, 'R')
    return cv.rows()


def devourer_tooth():
    cv = Cv()
    # trzonowiec z czterema guzkami i dwoma korzeniami
    cv.poly([(3, 6), (6, 2), (9, 5), (12, 2.5), (15, 5), (18, 2), (21, 6), (20, 12), (19, 17), (16.5, 23), (14, 16), (12, 14.5), (10, 16), (7.5, 23), (5, 17), (4, 12)], 'K')
    cv.bevel('K')
    cv.edge('K', 'j')
    # zielona ropa w szczelinach i kapiąca
    cv.line(12, 5, 12, 13, 'E').line(8.5, 7, 9, 12, 'e').line(15.5, 7, 15, 12, 'e')
    cv.line(7, 5, 17, 5.5, 'e')
    cv.ellipse(12, 13, 1.5, 1.5, 'E')
    cv.poly([(6.5, 20), (8.7, 20), (8.2, 22.5), (7.4, 23.5), (6.6, 22.5)], 'E')
    cv.poly([(15.6, 20.5), (17.4, 20.5), (17, 23), (16.5, 23.8)], 'E')
    cv.put(5, 8, 'k').put(6, 7, 'k')
    cv.line(9, 19, 8.5, 22, 'j').line(15, 19, 15.5, 22, 'j')
    return cv.rows()


def headsman_axe():
    """Pogrzebacz Palacza (id `headsman-axe` bez zmian): żelazny pręt z rozżarzonym hakiem."""
    cv = Cv()
    cv.quad((7, 17), (19.5, 4.5), 1.6, 1.6, 'S')
    cv.bevel('S')
    cv.quad((18, 6), (21.4, 2.6), 2.1, 2.1, 'W')
    cv.bevel('W')
    for x, y in ((18.6, 6.4), (20.2, 4.6)):
        cv.put(x, y, 'w').put(x + .8, y - 1, 'w')
    cv.ellipse(22.3, 1.7, 1.6, 1.6, 'G').ellipse(22.3, 1.7, .7, .7, 'o')
    # rozżarzony, zagięty hak
    cv.poly([(5.8, 16.5), (8.5, 19.5), (8, 22.5), (4.5, 23.5), (1.0, 21), (0.8, 16.5), (3.5, 14.0), (5.2, 16.6), (3.4, 17.8), (3.8, 19.6), (5.2, 20.4), (5.8, 19)], 'F')
    cv.poly([(6, 16.8), (8.2, 19.4), (7.2, 20.6), (5.6, 18.2)], 'f')
    cv.bevel('F')
    cv.put(2.2, 17, 'Y').put(2.4, 19.4, 'Y').put(4.8, 22, 'Y').put(6.6, 20.8, 'Y')
    # żar rozchodzi się po trzonie
    cv.put(9, 15.5, 'F').put(10.4, 14.2, 'f').put(8.2, 13, 'Y').put(12, 17.5, 'f').put(1, 12.5, 'Y').put(4, 10.5, 'f')
    return cv.rows()



def baron_pipe():
    cv = Cv()
    # cybuch (drewniany) z rozżarzonym tytoniem
    cv.poly([(11.5, 9), (21.5, 9), (22, 11), (20.5, 17.5), (18.5, 20), (14.5, 20), (12.5, 17.5), (11, 11)], 'W')
    cv.ellipse(16.5, 9.2, 5.8, 1.7, 'S')
    cv.ellipse(16.5, 9.5, 4.5, 1.1, 'F')
    cv.bevel('WS')
    cv.put(14, 9, 'Y').put(16.5, 9.6, 'Y').put(18.5, 9, 'Y')
    # złota opaska
    cv.rect(11.5, 12.5, 21.5, 13.5, 'G').bevel('G')
    # wygięty cybuch w lewo, z czarnym ustnikiem
    cv.poly([(12.5, 15), (6, 17.5), (3.2, 20), (1.8, 23), (3.8, 23.4), (5.5, 21.2), (8, 19.8), (13.2, 18.2)], 'B')
    cv.bevel('B')
    cv.rect(1.4, 21.5, 3.9, 23.5, 'o')
    cv.rect(7.4, 17.7, 8.2, 19.2, 'G')
    # dym: wijące się kłęby
    for x, y, r in ((16.5, 6.0, 1.6), (18.5, 4.0, 1.9), (16.0, 2.2, 1.7), (19.0, 0.8, 1.4)):
        cv.ellipse(x, y, r, r, 'L')
    cv.edge('L', 'S')
    cv.put(15.4, 5.4, 'H').put(17.8, 3.2, 'H').put(15.2, 1.6, 'H')
    return cv.rows()



def wet_mop():
    cv = Cv()
    cv.quad((11.5, 12), (12.5, 0.5), 1.2, 1.2, 'W').bevel('W')
    cv.put(11.4, 3, 'u').put(11.4, 6, 'u').put(11.4, 9, 'u')
    cv.rect(7, 11, 17, 13, 'S').bevel('S')
    cv.rect(8, 12, 16, 12, 'T')
    strands = (3.8, 6.6, 9.4, 12.2, 15.0, 17.8, 20.6)
    for i, bx in enumerate(strands):
        top = 8.8 + i * 1.0
        ln = 21 + (1.5 if i % 2 else 0) - (1 if i in (0, 6) else 0)
        ch = 'B' if i % 2 == 0 else 'L'
        cv.quad((top, 13.2), (bx, ln), .85, .75, ch)
        cv.ellipse(bx, ln, .9, .9, 'D' if i % 2 == 0 else 'B')
    cv.ellipse(2.0, 22.3, .8, 1.2, 'L').ellipse(22.3, 22.0, .8, 1.2, 'L')
    cv.ellipse(12.5, 23.4, 6, .8, 'L')
    cv.put(10, 15, 'H').put(15, 15, 'H')
    return cv.rows()



def stork_feather():
    cv = Cv()
    # lotka: od dolnego lewego rogu do górnego prawego
    ax, ay, bx, by = 2.5, 21.5, 21, 3
    cv.quad((ax, ay), (6, 18), .7, .7, 'S')  # stosina
    # broda: dwie powierzchnie po obu stronach rdzenia
    L = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / L, (by - ay) / L
    nx, ny = -uy, ux

    def vane(x, y, side):
        px, py = x - ax, y - ay
        t = (px * ux + py * uy) / L
        d = px * nx + py * ny
        if t < .24 or t > 1.0:
            return False
        u = (t - .24) / .76
        w = 5.4 * math.sin(math.pi * min(1, u * 1.05)) ** .65
        return (d > .5 and d <= w and side > 0) or (d < -.5 and -d <= w * .9 and side < 0)
    cv.fill(lambda x, y: vane(x, y, 1), 'L')
    cv.fill(lambda x, y: vane(x, y, -1), 'B')
    # fakturowanie brody: delikatne ukośne kreski
    for t in (.35, .45, .55, .65, .75, .85):
        px, py = ax + ux * L * t, ay + uy * L * t
        cv.line(px + nx * 1.2, py + ny * 1.2, px + nx * 4.0 + ux * 1.5, py + ny * 4.0 + uy * 1.5, 'H')
        cv.line(px - nx * 1.2, py - ny * 1.2, px - nx * 3.5 + ux * 1.5, py - ny * 3.5 + uy * 1.5, 'D')
    # rdzeń
    cv.quad((6, 18), (bx, by), .55, .45, 'j')
    cv.edge('L', 'D') if False else None
    # czarny koniec lotki
    cv.fill(lambda x, y: ((x - ax) * ux + (y - ay) * uy) / L > .84 and cv.get(int(x), int(y)) in 'LBH', 'o')
    return cv.rows()


ICONS_24 = {
    'blade': blade(),
    'heart': heart(),
    'boots': boots(),
    'gloves': gloves(),
    'hourglass': hourglass(),
    'shuriken': shuriken(),
    'electric-arrow': electric_arrow(),
    'fire-fist': fire_fist(),
    'quiver': quiver(),
    'vampire-fang': vampire_fang(),
    'storm-dash': storm_dash(),
    'frost-shard': frost_shard(),
    'slime-crown': slime_crown(),
    'spider-silk': spider_silk(),
    'devourer-tooth': devourer_tooth(),
    'headsman-axe': headsman_axe(),
    'baron-pipe': baron_pipe(),
    'wet-mop': wet_mop(),
    'stork-feather': stork_feather(),
}

for _name, _rows in ICONS_24.items():
    assert len(_rows) == N and all(len(r) == N for r in _rows), _name


# ---------------------------------------------------------------- tiery (krok 220)
# Forma przedmiotu rośnie z liczbą kopii: tier 1 = kopia 1, tier 2 = kopia 2 (dodatkowe detale), tier 3 = przemiana
# (kopia 3; największa forma, a loot_sprites.py dokłada jeszcze jaśniejszą rampę, błękitną obwódkę i iskry).
# Relikwie są pojedyncze, więc mają tylko tier 1. Każda funkcja dorysowuje detale na gotowej ikonie bazowej.
def _from_rows(rows):
    cv = Cv()
    cv.c = [list(r) for r in rows]
    return cv


def _spark(cv, x, y, ch='Y', arm=1):
    cv.put(x, y, ch)
    for k in range(1, arm + 1):
        for dx, dy in ((k, 0), (-k, 0), (0, k), (0, -k)):
            if cv.get(int(x + dx), int(y + dy)) == '.':
                cv.put(x + dx, y + dy, ch)


def _trim(cv, ch, test):
    """Obwódka wewnętrzna: piksele nie-puste przy pustym sąsiedzie (góra/dół/lewo/prawo) dostają `ch`, jeśli test(x, y)."""
    src = [row[:] for row in cv.c]
    for y in range(N):
        for x in range(N):
            if src[y][x] == '.' or not test(x, y):
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + dx, y + dy
                if not (0 <= xx < N and 0 <= yy < N) or src[yy][xx] == '.':
                    cv.c[y][x] = ch
                    break


def up_blade(cv, tier):
    cx = lambda y: 23 - y
    if tier == 2:
        for y in range(3, 14):  # złota inkrustacja wzdłuż klingi
            cv.put(cx(y), y, 'Y' if y % 2 else 'G')
        cv.put(7, 16, 'R').put(6, 16, 'R').put(7, 17, 'r').put(6, 15, 'H')  # rubin na jelcu
        cv.put(2, 11, 'G').put(12, 21, 'G').put(3, 10, 'Y').put(13, 22, 'g')  # dłuższe końce jelca
    else:
        for y in range(2, 15):  # jasna, świecąca krawędź klingi
            cv.put(cx(y) - 2, y, 'H')
        # skrzydła jelca: dwa pióropusze
        cv.poly([(3.6, 12.2), (1.2, 11.6), (0.8, 7.6), (3.0, 9.2), (4.2, 10.4)], 'k')
        cv.poly([(11.4, 19.8), (12.4, 22.8), (16.4, 23.2), (14.6, 20.4), (12.2, 18.8)], 'k')
        cv.line(3.5, 11.2, 1.2, 8.8, 'K').line(12.6, 20.2, 15.4, 22.4, 'K')
        cv.put(8, 17, 'H').put(7, 16, 'H')
        _spark(cv, 17, 11, 'H')


def up_heart(cv, tier):
    if tier == 2:
        # złota zbroja: obręcz po całym obrysie i krzyż pośrodku
        _trim(cv, 'G', lambda x, y: True)
        for x, y in ((8, 4), (16, 4), (4, 6), (20, 6)):
            cv.put(x, y, 'Y')
        cv.rect(11, 6, 12, 15, 'G').rect(8, 9, 15, 10, 'G')
        cv.put(11, 6, 'Y').put(8, 9, 'Y').put(11, 9, 'Y').put(11, 7, 'Y')
        cv.rect(11, 15, 12, 15, 'g').rect(8, 10, 15, 10, 'g').put(15, 9, 'g')
    else:
        up_heart(cv, 2)
        # aureola nad sercem i promienie świętości
        for x in range(9, 15):
            cv.put(x, 0, 'Y')
        cv.put(8, 1, 'Y').put(15, 1, 'Y').put(7, 1, 'G').put(16, 1, 'G')
        cv.rect(11, 7, 12, 14, 'H').rect(8, 9, 15, 10, 'H')
        cv.put(11, 15, 'Y').put(12, 15, 'Y')


def up_boots(cv, tier):
    if tier == 2:
        cv.rect(4, 5, 15, 5, 'G')  # złota lamówka mankietu
        cv.ellipse(19.5, 16.5, 3.4, 2.2, 'S').bevel('S')  # stalowa osłonka noska
        for x in (6, 11, 16, 21):  # ćwieki w podeszwie
            cv.put(x, 20, 'T')
    else:
        up_boots(cv, 2)
        # skrzydełko przy kostce
        cv.poly([(4.5, 12.6), (4.5, 5.2), (1.0, 3.8), (0.6, 8.8), (2.2, 11.8)], 'k')
        cv.line(4, 8.6, 1.2, 6.6, 'K').line(4, 10.8, 1.6, 9.6, 'K')
        # kolce w podeszwie (Rozdeptanie)
        for x in (5, 9, 13, 17, 21):
            cv.put(x, 22, 'S').put(x, 23, 'T')
        cv.rect(3, 22, 23, 22, 'S') if False else None


def up_gloves(cv, tier):
    if tier == 2:
        for cx in (6, 9.7, 13.3, 17):  # złote nity na kostkach
            cv.rect(cx - 1, 5, cx, 6, 'G').put(cx - 1, 5, 'Y')
        cv.rect(4, 16, 20, 16, 'G') if False else None
    else:
        up_gloves(cv, 2)
        for cx in (6, 10, 14, 17):  # kolce na kostkach
            cv.put(cx - 1, 3, 'T').put(cx, 3, 'S').put(cx + 1, 3, 's').put(cx, 2, 'T').put(cx - 1, 4, 'S').put(cx + 1, 4, 's')
        # smugi rozpędu
        for x, y in ((21, 7), (22, 7), (23, 7), (22, 10), (23, 10), (21, 13), (22, 13)):
            cv.put(x, y, 'H' if x > 21 else 'L')
        _spark(cv, 1, 3, 'H')


def up_hourglass(cv, tier):
    if tier == 2:
        cv.rect(3, 1, 20, 1, 'Y').rect(3, 22, 20, 22, 'Y')
        for y in (7, 12, 17):
            cv.put(4, y, 'Y').put(5, y, 'G').put(18, y, 'Y').put(19, y, 'G')
        cv.rect(10, 0, 13, 0, 'g').rect(10, 23, 13, 23, 'g')
    else:
        up_hourglass(cv, 2)
        # rozżarzony piasek i znaki pętli czasu
        for y in range(N):
            for x in range(6, 18):
                if cv.c[y][x] == 'B':
                    cv.c[y][x] = 'L'
                elif cv.c[y][x] == 'L':
                    cv.c[y][x] = 'H'
        cv.rect(10, 0, 13, 0, 'Y').rect(10, 23, 13, 23, 'Y')
        cv.put(11, 0, 'H').put(11, 23, 'H')


def up_shuriken(cv, tier):
    cx = cy = 11.5
    if tier == 2:
        cv.ellipse(cx, cy, 5.2, 5.2, 'S').ellipse(cx, cy, 3.6, 3.6, 'G').bevel('SG')
        cv.ellipse(cx, cy, 1.8, 1.8, 'o')
        for k in range(4):
            a = math.radians(90 * k + 45)
            cv.put(cx - .5 + math.cos(a) * 4.4, cy - .5 + math.sin(a) * 4.4, 'T')
    else:
        up_shuriken(cv, 2)
        # dodatkowe ostrza po przekątnych
        for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            cv.poly([(cx + sx * 4.4, cy + sy * 1.6), (cx + sx * 8.6, cy + sy * 8.6), (cx + sx * 1.6, cy + sy * 4.4)], 'S', only='.')
            cv.put(cx - .5 + sx * 6.4, cy - .5 + sy * 6.4, 'T' if sx * sy > 0 else 's')


def up_arrow(cv, tier):
    cx = lambda y: 23 - y
    if tier == 2:
        # drugi piorun z lewej strony promienia (zamiast kresek) i jaśniejszy grot
        cv.fill(lambda x, y: x < 10 and y < 14, '.')
        cv.poly([(7.4, 2.4), (2.6, 8.4), (5.6, 8.4), (2.2, 13.4), (10, 6.6), (6.8, 6.6), (10, 2.4)], 'B')
        cv.bevel('B')
        cv.line(7, 3.6, 4.6, 7, 'H')
        for y in range(2, 6):
            cv.put(cx(y) - 1, y, 'H')
    else:
        up_arrow(cv, 2)
        # kula błyskawic za grotem (Iskrownik)
        cv.ellipse(18.0, 6.0, 5.4, 5.4, 'L', only='.')
        cv.ellipse(18.0, 6.0, 3.4, 3.4, 'H', only='L')
        # grot na wierzchu
        for y, half in {1: 0, 2: 1, 3: 2, 4: 3, 5: 3, 6: 1}.items():
            for x in range(cx(y) - half, cx(y) + half + 1):
                d = x - cx(y)
                cv.put(x, y, 'T' if d < 0 else 'S' if d == 0 else 's')
        _spark(cv, 2, 20, 'H')


def up_fist(cv, tier):
    cv.c = [list(r) for r in fire_fist(tier)]


def up_quiver(cv, tier):
    if tier == 2:
        for x0, x1, y1 in ((5.5, 3.5, 5.5), (18.5, 20.5, 5.5)):
            cv.line(x0, 10, x1 + .5, y1 + 3, 'W').line(x0 + 1, 10, x1 + 1.5, y1 + 3, 'w')
            cv.poly([(x1 - 1.0, y1 + 3.6), (x1 - 1.0, y1 + 0.5), (x1 + 0.8, y1 - 1.0), (x1 + 2.2, y1 + 0.5), (x1 + 2.0, y1 + 3.6)], 'K')
            cv.line(x1 + .8, y1 - .6, x1 + .8, y1 + 3, 'R')
        cv.rect(5, 12, 18, 12, 'Y')
    else:
        up_quiver(cv, 2)
        # złoty blask lotek i obręczy, snop wystaje z góry
        for y in range(0, 8):
            for x in range(N):
                if cv.c[y][x] == 'R':
                    cv.c[y][x] = 'Y'
        cv.rect(5, 19, 18, 19, 'Y')
        for x, y in ((10, 0), (14, 0), (2, 3), (22, 3), (12, 3)):
            cv.put(x, y, 'H')
        _spark(cv, 12, 1, 'H') if False else None
        cv.put(11, 15, 'H').put(12, 16, 'o') if False else None


def up_fang(cv, tier):
    if tier == 2:
        # złota oprawa nasady (tylko tam, gdzie jest kieł) i rubin
        cv.fill(lambda x, y: y < 3.2, 'G', only='KkjB')
        cv.fill(lambda x, y: 3.2 <= y < 4.2, 'g', only='KkjB')
        cv.put(11, 1, 'Y').put(12, 1, 'Y')
        cv.ellipse(14.5, 2.4, 1.3, 1.1, 'R').put(14, 2, 'H')
    else:
        up_fang(cv, 2)
        # krwawa tarcza w prawym dolnym rogu
        cv.poly([(15, 13), (23, 13), (23, 18.5), (19, 23.4), (15, 18.5)], 'R')
        cv.poly([(15, 13), (19, 13), (19, 23.4), (15, 18.5)], 'r')
        cv.rect(15, 13, 23, 13, 'G')
        cv.line(19, 14, 19, 21, 'H').line(16, 16, 22, 16, 'H')
        cv.put(16, 14, 'H')
        _spark(cv, 3, 3, 'R', 1)


def up_storm(cv, tier):
    if tier == 2:
        # drugi, mniejszy piorun po prawej zamiast kresek deszczu
        cv.fill(lambda x, y: x > 17.5 and y > 13, '.')
        cv.poly([(21.6, 14), (18.2, 19), (20.4, 19), (18.6, 23), (23, 17.6), (21, 17.6), (23, 14)], 'Y')
        cv.edge('Y', 'G')
        cv.put(21, 15, 'H')
    else:
        up_storm(cv, 2)
        # trzeci piorun z lewej i jasna chmura
        cv.fill(lambda x, y: x < 7 and y > 13, '.')
        cv.poly([(5.6, 14), (2.2, 19), (4.2, 19), (2.4, 23), (6.8, 17.6), (4.8, 17.6), (6.8, 14)], 'Y')
        cv.edge('Y', 'G')
        cv.put(5, 15, 'H')
        for y in range(0, 14):
            for x in range(N):
                if cv.c[y][x] == 'B':
                    cv.c[y][x] = 'L'
                elif cv.c[y][x] == 'D':
                    cv.c[y][x] = 'B'
        _spark(cv, 22, 4, 'H')
        _spark(cv, 1, 6, 'H')


def up_frost(cv, tier):
    if tier == 2:
        for x, y in ((2, 5), (21, 7)):  # drobne pływające kryształki
            cv.poly([(x, y - 2.8), (x + 1.8, y), (x, y + 2.8), (x - 1.8, y)], 'c')
            cv.put(x - .5, y - 1, 'C')
    else:
        up_frost(cv, 2)
        for x, y in ((6, 3), (18, 3)):
            cv.poly([(x, y - 2.0), (x + 1.4, y), (x, y + 2.0), (x - 1.4, y)], 'c')
            cv.put(x - .5, y - .5, 'C')


UP_TIERS = {
    'blade': up_blade, 'heart': up_heart, 'boots': up_boots, 'gloves': up_gloves, 'hourglass': up_hourglass,
    'shuriken': up_shuriken, 'electric-arrow': up_arrow, 'fire-fist': up_fist, 'quiver': up_quiver,
    'vampire-fang': up_fang, 'storm-dash': up_storm, 'frost-shard': up_frost,
}


def tier_icon(item_id, tier):
    """Wiersze ikony 24x24 dla tieru 1–3 (przedmioty bez wariantów, np. relikwie, zawsze dają tier 1)."""
    rows = ICONS_24[item_id]
    if tier <= 1 or item_id not in UP_TIERS:
        return rows
    cv = _from_rows(rows)
    UP_TIERS[item_id](cv, min(tier, 3))
    return cv.rows()
