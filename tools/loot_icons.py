"""
Ikony przedmiotów 16x16 (krok 217): 12 przedmiotów i 7 relikwii bossów. Ciało ikony zajmuje całe 16x16, a generator
loot_sprites.py dokłada obrys i obwódkę rzadkości (komórka atlasu 20x20).

Litery = role kolorów (rampa przedmiotu dokłada generator):
  . przezroczyste   D B L H  rampa koloru przedmiotu (cień, baza, światło, blask)
  s S T  stal   g G Y  złoto   w W u  drewno   j K k  kość/szkło   f F  ogień   o  atrament (ciemny detal)
  r R  rubin (czerwień)   e E  zieleń szlamu/trucizny
Ikony symetryczne rysujemy siatką ASCII, ukośne (miecz, strzała, miotła…) linią na płótnie `Canvas`.
"""
import math

N = 16


class Canvas:
    """Płótno 16x16 znaków: punkty, linie (Bresenham), prostokąty i elipsy do szkicowania ikon."""

    def __init__(self, rows=None):
        self.c = [list(r) for r in rows] if rows else [['.'] * N for _ in range(N)]

    def put(self, x, y, ch):
        if 0 <= x < N and 0 <= y < N:
            self.c[y][x] = ch
        return self

    def get(self, x, y):
        return self.c[y][x] if 0 <= x < N and 0 <= y < N else '.'

    def line(self, x0, y0, x1, y1, ch):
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

    def rect(self, x0, y0, x1, y1, ch):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.put(x, y, ch)
        return self

    def ellipse(self, cx, cy, rx, ry, ch):
        for y in range(N):
            for x in range(N):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1:
                    self.put(x, y, ch)
        return self

    def rows(self):
        return [''.join(r) for r in self.c]


def diag_band(cv, p0, p1, chars):
    """Pasmo wzdłuż ukośnej osi p0→p1: kilka równoległych linii (przesunięcie w x) = tony od światła do cienia."""
    for i, ch in enumerate(chars):
        cv.line(p0[0] + i, p0[1], p1[0] + i, p1[1], ch)


def blade():
    cv = Canvas()
    diag_band(cv, (1, 12), (11, 2), 'HLBD')  # ostrze od jelca do czubka
    cv.line(12, 2, 14, 0, 'H').line(13, 2, 15, 0, 'L')
    cv.put(15, 1, 'B').put(14, 1, 'B').put(15, 0, 'H')
    cv.line(2, 11, 9, 4, 'T')  # rysa środkowa (stal jaśniejsza)
    for x, y in ((3, 6), (4, 7), (5, 8), (6, 9), (7, 10)):  # jelec skośny (prostopadły do ostrza)
        cv.put(x, y, 'G')
    cv.line(2, 6, 8, 12, 'G').line(3, 6, 9, 12, 'g')
    cv.put(2, 6, 'Y').put(9, 12, 'g').put(8, 12, 'G')
    cv.line(4, 11, 1, 14, 'W').line(5, 11, 2, 14, 'w')  # rękojeść
    cv.put(0, 15, 'G').put(1, 15, 'G').put(0, 14, 'g')  # głowica
    return cv.rows()


def electric_arrow():
    return [
        '.......TT.......',
        '......TSST......',
        '.....TSTSST.....',
        '....TSSTSSsT....',
        '.......BL.......',
        '...HL..BL..LH...',
        '..HL...BL...LH..',
        '..HHH..BL..HHH..',
        '....HL.BL.LH....',
        '.....H.BL.H.....',
        '.......BL.......',
        '.......BL.......',
        '.....LHBLHL.....',
        '....LBBBLBBL....',
        '...LBB.BL.BBL...',
        '..LB...DD...BL..',
    ]


def headsman_axe():
    """Pogrzebacz Palacza (id `headsman-axe` bez zmian): żelazny pręt z rozżarzonym hakiem."""
    cv = Canvas()
    diag_band(cv, (3, 13), (13, 3), 'TSs')
    cv.line(2, 13, 13, 2, 'o')
    cv.line(14, 1, 15, 0, 'u').line(15, 1, 15, 1, 'u').line(14, 2, 15, 1, 'w')  # drewniany uchwyt
    cv.line(13, 2, 15, 0, 'u').line(12, 2, 14, 0, 'w').line(13, 3, 15, 1, 'W')
    # zakrzywiony, rozżarzony hak
    for x, y, ch in ((1, 14, 'F'), (0, 13, 'f'), (0, 12, 'F'), (1, 11, 'f'), (2, 10, 'F'), (0, 14, 'f'), (2, 14, 'F'), (1, 15, 'f'),
                     (2, 15, 'F'), (3, 15, 'f'), (3, 14, 'B'), (1, 12, 'B'), (1, 13, 'B'), (0, 11, 'F'), (2, 11, 'F')):
        cv.put(x, y, ch)
    for x, y in ((2, 9), (0, 10), (4, 12), (1, 9)):
        cv.put(x, y, 'F')
    cv.put(2, 12, 'H').put(1, 13, 'H').put(4, 14, 'F').put(5, 15, 'f')
    return cv.rows()


def wet_mop():
    return [
        '.......uW.......',
        '.......uW.......',
        '.......uW.......',
        '.......uW.......',
        '.......uW.......',
        '.......uW.......',
        '....sSSSSSSs....',
        '....STTTTTSS....',
        '...HLBLBLBLBD...',
        '..HLBLBBLBLBBD..',
        '..LBLBBLBBLBBD..',
        '..LBBLBBLBBLBD..',
        '..LBBLBBLBBLBD..',
        '..BLBBDBBLBBDD..',
        '..B.BB.BB.BD.D..',
        '..L..H.....B....',
    ]


def baron_pipe():
    return [
        '................',
        '..........HH....',
        '.........HLH....',
        '.......H.LH.....',
        '........LH..H...',
        '..........HL....',
        '.........TTTTT..',
        '.........LfFFD..',
        '.........LBBBD..',
        'o........LBBBD..',
        'oL.......LBBBD..',
        '.LBL.....LBBBD..',
        '..DBLLLLLBBBBD..',
        '....DDBBBBBBDD..',
        '.........DDDD...',
        '................',
    ]


def storm_dash():
    return [
        '................',
        '.....BBBB.......',
        '....BLLBBB.BBB..',
        '..BBBLHBBBBLLBB.',
        '.BLLBBBBBBBBBBBD',
        '.BLHBBBBBBBBBBBD',
        '.BBBBBBBBBBBBBDD',
        '..DDBBBBBBBBDDD.',
        '....DDDDDDDDD...',
        '.......YYY......',
        'BBB...YYY.......',
        '.LBBB.YYYYY.....',
        'BBB......YY.....',
        '..LBB...YY......',
        '.BB....Y........',
        '................',
    ]


def frost_shard():
    return [
        '.......HL.......',
        '......HLBD......',
        '......LBBD......',
        '.....HLBBBD.....',
        '.....HLBHBD.....',
        '....HLBBLBBD....',
        '....LBBBLBBD....',
        '...HLBBBBLBBD...',
        '...LBBHBBLBBD...',
        '..HLBBLHBBLBBD..',
        '..LBBBLBBBLBBD..',
        '..LBBBBBBBBBDD..',
        '...DBBBBBBBDD...',
        '....DBBBBBDD....',
        '.....DBBBDD.....',
        '......DDD.......',
    ]


def heart():
    return [
        '................',
        '...BBBB..BBBB...',
        '..BLLLBB.BBBBBD.',
        '.BLHHLBBBBBBBBD.',
        '.BLHLBBBBBBBBBD.',
        '.BLLBBBBBBBBBBD.',
        '.BBBBBBBBBBBBDD.',
        '..BBBBBBBBBBDD..',
        '..BBBBBBBBBBDD..',
        '...BBBBBBBBDD...',
        '....BBBBBBDD....',
        '.....BBBBDD.....',
        '......BBDD......',
        '.......DD.......',
        '................',
        '................',
    ]


def boots():
    return [
        '................',
        '...gYYYYYYYg....',
        '...LHBBBBBBD....',
        '...LBBBBBBBD....',
        '...LBBGGBBBD....',
        '...LBBYGBBBD....',
        '...LBBBBBBBD....',
        '...LBBBBBBBDD...',
        '...LBBBBBBBBBD..',
        '..LBBBBBBBBBBBD.',
        '..LBBBBBBBBBBBD.',
        '..BBBBBBBBBBBDD.',
        '..DDDDDDDDDDDD..',
        '.wWWWWWWWWWWWWw.',
        '.uuuuuuuuuuuuuu.',
        '................',
    ]


def gloves():
    return [
        '................',
        '..HLBHLBHLBHLB..',
        '..LBBLBBLBBLBBD.',
        '.HLBBLBBLBBLBBD.',
        '.LBBBLBBLBBLBBD.',
        'HLBBBBBBBBBBBBD.',
        'LBBBBBBBBBBBBBD.',
        'LBBBBBBBBBBBBDD.',
        '.BBBBBBBBBBBBDD.',
        '..DBBBBBBBBBDD..',
        '...DBBBBBBBDD...',
        '...sSSSSSSSSs...',
        '...STTTTSSSSS...',
        '...SSSSSSSSSs...',
        '...ssssssssss...',
        '................',
    ]


def hourglass():
    return [
        '................',
        '.wWWWWWWWWWWWWw.',
        '.uwwwwwwwwwwwwu.',
        '..jooooooooooj..',
        '..jooooooooooj..',
        '..jooLooooooBj..',
        '...jLBBBBBBBj...',
        '....jLBBBBBj....',
        '.....jLBBBj.....',
        '......jBBj......',
        '......jBBj......',
        '.....jooBoj.....',
        '....jooLBBBj....',
        '...jLLBBBBBBj...',
        '.wWWWWWWWWWWWWw.',
        '.uuuuuuuuuuuuuu.',
    ]


def quiver():
    return [
        '..jK...jK...jK..',
        '..KK...KK...KK..',
        '...W....W....W..',
        '...W....W....W..',
        '..GGGGGGGGGGGG..',
        '..LBBBBBBBBBBD..',
        '..LBBBBBBBBBBD..',
        '..LWBBBBBBBBBD..',
        '..LBWWBBBBBBBD..',
        '..LBBBWWBBBBBD..',
        '..LBBBBWWGGBBD..',
        '...LBBBBWGYGBD..',
        '...LBBBBBWWWBD..',
        '...LBBBBBBBWWD..',
        '....DBBBBBBBD...',
        '.....DDDDDDD....',
    ]


def vampire_fang():
    return [
        '................',
        '...jjjjjjjjjj...',
        '...jkKKKKKKKKj..',
        '....jkKKKKKKKj..',
        '....jkKKKKKKk...',
        '.....jkKKKKKj...',
        '.....jkKKKKk....',
        '......jkKKKj....',
        '......jkKKk.....',
        '.......jKKj.....',
        '.......jKk...B..',
        '........Kk..BLB.',
        '........k...BHB.',
        '.............BDB',
        '..............D.',
        '................',
    ]


def slime_crown():
    return [
        '................',
        '..Y....Y....Y...',
        '..GY..YGY..YG...',
        '..GGY.YGG.YGG...',
        '..GGGYGGGYGGG...',
        '..GYGGGGGGGGG...',
        '..gGGGGGGGGGg...',
        '..gGRGGGEGGGg...',
        '..gggggggggggg..',
        '..BLHBBLBBBBLB..',
        '..BBBBBBBBBBBD..',
        '..BLBBDBBLBBDB..',
        '...B.BDD.BBD.B..',
        '...B..D...BD.D..',
        '...D......D.....',
        '................',
    ]


def devourer_tooth():
    return [
        '................',
        '..jKKKKKKKKKKj..',
        '.jKkkkkkkkkkkKj.',
        '.KkkkBkkkkEkkkK.',
        '.KkkBEkkkkEEkkK.',
        '.KkkkEEkkkkEkkK.',
        '.jKkkkkkkkkkkKj.',
        '..KkkkkBBkkkkK..',
        '..jKkkkEEkkkKj..',
        '..jKKkkkEkkKKj..',
        '...KkkK..KkkK...',
        '...KkkK..KkkK...',
        '...jKkj..jKkj...',
        '....Kk....kK....',
        '....E......E....',
        '................',
    ]


def spider_silk():
    """Kokon jedwabiu: elipsa z krzyżującym się oplotem, nitka u góry i kropla jedwabiu u dołu."""
    cv = Canvas()
    cx, cy, rx, ry = 7.5, 8.2, 5.6, 6.4
    for y in range(N):
        for x in range(N):
            dx, dy = (x - cx) / rx, (y - cy) / ry
            if dx * dx + dy * dy <= 1:
                light = -(dx + dy) / 1.414
                if (x + y) % 5 == 0:
                    ch = 'H' if light > 0 else 'L'
                elif (x - y) % 5 == 0:
                    ch = 'D'
                else:
                    ch = 'L' if light > .35 else 'B' if light > -.45 else 'D'
                cv.put(x, y, ch)
    cv.line(7, 0, 7, 2, 'H').line(8, 0, 8, 1, 'L')
    cv.line(7, 14, 7, 15, 'L').put(8, 15, 'B')
    return cv.rows()


def stork_feather():
    """Lotka bociana: ukośna, pełna broda z czarnym końcem; oś od (2,14) do (14,1)."""
    cv = Canvas()
    x0, y0, x1, y1 = 1.5, 14.5, 14.0, 1.5
    ax, ay = x1 - x0, y1 - y0
    length = math.hypot(ax, ay)
    ux, uy = ax / length, ay / length
    nx, ny = -uy, ux  # prostopadła (w lewo-górę dodatnia)
    for y in range(N):
        for x in range(N):
            px, py = x - x0, y - y0
            t = (px * ux + py * uy) / length
            d = px * nx + py * ny
            if t < 0 or t > 1:
                continue
            if t < .3:
                if abs(d) < .8:
                    cv.put(x, y, 'S' if d > 0 else 's')  # stosina (piórko żelazem — czytelność)
                continue
            u = (t - .3) / .7
            width = 3.4 * (math.sin(math.pi * min(1, u * 1.08)) ** .6)
            if abs(d) <= .6:
                cv.put(x, y, 'j')  # rdzeń
            elif abs(d) <= width:
                ch = ('H' if d > 1.6 else 'L') if d > 0 else ('B' if d > -1.8 else 'D')
                if t > .86:
                    ch = 'o'  # czarny koniec lotki
                cv.put(x, y, ch)
    cv.put(15, 0, 'o')
    return cv.rows()


ICONS_16 = {
    'blade': blade(),
    'heart': heart(),
    'boots': boots(),
    'gloves': gloves(),
    'hourglass': hourglass(),
    'electric-arrow': electric_arrow(),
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


# ---- ikony liczone wzorem (symetria obrotowa) ----
def _star(points, inner, hole):
    """Gwiazda o `points` ramionach (szuriken): kolor wg kąta względem źródła światła (lewy górny róg)."""
    cv = Canvas()
    c = (N - 1) / 2
    for y in range(N):
        for x in range(N):
            dx, dy = x - c, y - c
            r = math.hypot(dx, dy)
            a = math.atan2(dy, dx)
            # promień gwiazdy zależny od kąta: ostre ramiona co 2π/points
            t = (a % (2 * math.pi / points)) / (2 * math.pi / points)
            edge = inner + (7.9 - inner) * (1 - abs(2 * t - 1)) ** 1.15
            if r <= edge:
                light = -(dx + dy) / max(r, 0.01) / 1.414
                ch = 'H' if light > .72 else 'L' if light > .25 else 'B' if light > -.45 else 'D'
                cv.put(x, y, ch)
    cv.ellipse(c, c, hole, hole, 'o')
    cv.ellipse(c, c, hole - 1.2, hole - 1.2, '.')
    return cv


def shuriken():
    cv = _star(4, 2.0, 1.9)
    cv.put(7, 1, 'H').put(8, 0, 'H').put(1, 7, 'H').put(0, 8, 'H')
    return cv.rows()


def fire_fist():
    cv = Canvas([
        '..F...F..F......',
        '..fF.FfF.fF.F...',
        '.FfFFfFFfFfFfF..',
        '.fFHfFfHFfFfFF..',
        '..fFfFffFFfFf...',
        '..HLBHLBHLBHLB..',
        '..LBBLBBLBBLBBD.',
        '.HLBBLBBLBBLBBD.',
        '.LBBBBBBBBBBBBD.',
        'HLBBBBBBBBBBBBD.',
        'LBBBBBBBBBBBBDD.',
        '.BBBBBBBBBBBBDD.',
        '..DBBBBBBBBDD...',
        '...DBBBBBBDD....',
        '....DDDDDDD.....',
        '................',
    ])
    return cv.rows()


def validate_icons():
    for name, rows in ICONS_16.items():
        assert len(rows) == N, f'{name}: {len(rows)} wierszy'
        for r in rows:
            assert len(r) == N, f'{name}: zła długość {r!r}'


ICONS_16['shuriken'] = shuriken()
ICONS_16['fire-fist'] = fire_fist()
validate_icons()
