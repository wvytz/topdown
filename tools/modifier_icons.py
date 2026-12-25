"""
Ikony modyfikatorów pięter (krok 251): 16x16, jedna na modyfikator. Pokazuje je karta na wejściu na piętro
i mały znaczek pod przedmiotami. Kolejność w arkuszu = `FLOOR_MODIFIER_ICONS` w src/config/floorModifierConfig.ts.

Użycie (z katalogu głównego repozytorium):
  python tools/modifier_icons.py                      # arkusz do public/assets/ui/floor_modifiers.png
  python tools/modifier_icons.py --preview tools/out  # dodatkowo podgląd 8x

Obrys 1 px #1b1a22 dokładamy automatycznie, więc rysunek mieści się w polach 1..14.
"""
import argparse
import os

import tower_ruins_tiles as trt
from tower_ruins_tiles import OUT, Img, hx, outline

CELL = 16
ORDER = ['fever', 'tough-skin', 'gold-vein', 'darkness', 'exhaustion', 'shrine-grace']

COLORS = {
    'r': '#c8301c', 'f': '#ff7a1c', 'F': '#ffc22c', 'h': '#fff4b0',
    's': '#646c79', 'S': '#a9b2c4', 'T': '#f4f7ff',
    'g': '#8a6220', 'G': '#e0ac34', 'Y': '#fff0a0',
    'd': '#4a1f8c', 'm': '#8a4fe0', 'l': '#c79bff', 'c': '#f6eaff',
    'w': '#5a3a24', 'W': '#96623a', 'u': '#c89058',
    'e': '#1f7a48', 'E': '#3ddc84', 'z': '#c8ffe0',
}

ICONS = {
    # Gorączka: płomień.
    'fever': [
        '................',
        '.......r........',
        '.......rr.......',
        '......rfr.......',
        '.....rffr.r.....',
        '...r.rfFfrr.....',
        '...rrrfFffr.r...',
        '...rffFFffrrr...',
        '..rffFFhFfffr...',
        '..rfFFhhFFffr...',
        '..rfFhhhhFFfr...',
        '..rfFhhhhhFfr...',
        '...rfFhhhFfr....',
        '....rffFffr.....',
        '.....rrrrr......',
        '................',
    ],
    # Twarda skóra: tarcza.
    'tough-skin': [
        '................',
        '..ssssssssssss..',
        '..sTTTTTSSSSSs..',
        '..sTSSSSssssSs..',
        '..sTSSSTSsssSs..',
        '..sTSTTTTTssSs..',
        '..sTSSSTSsssSs..',
        '..sTSSSTSsssSs..',
        '..sTSSSSssssSs..',
        '...sSSSSssssS...',
        '...sSSSSsssSs...',
        '....sSSSssSs....',
        '.....sSSsSs.....',
        '......sSSs......',
        '.......ss.......',
        '................',
    ],
    # Złota żyła: samorodek z błyskiem.
    'gold-vein': [
        '................',
        '...........Y....',
        '..........YYY...',
        '......GGG..Y....',
        '.....GYYGG......',
        '....GYYGGGg.....',
        '....GYGGGGgg....',
        '...GGGGGGGGgg...',
        '..GYGGGgGGGGg...',
        '..GYYGGggGYGgg..',
        '.GYYGGGGgYYGGg..',
        '.GYGGGGGGYGGGg..',
        '.GGGGGggGGGGgg..',
        '..gggggggggggg..',
        '................',
        '................',
    ],
    # Mrok: zamknięte w ciemności oko.
    'darkness': [
        '................',
        '.....dddddd.....',
        '...ddmmmmmmdd...',
        '..dmm......mmd..',
        '.dm..........md.',
        '.....mmmmmm.....',
        '...mmllllllmm...',
        '..mlllcddclllm..',
        '.mllllddddllllm.',
        '..mlllcddclllm..',
        '...mmllllllmm...',
        '.....mmmmmm.....',
        '................',
        '................',
        '................',
        '................',
    ],
    # Wyczerpanie: klepsydra.
    'exhaustion': [
        '................',
        '..uWWWWWWWWWWw..',
        '...STTTTTTTTS...',
        '...SGGGGGGGGS...',
        '....SGGGGGGS....',
        '.....SGGGGS.....',
        '......SGGS......',
        '.......GS.......',
        '......S.GS......',
        '.....S..G.S.....',
        '....S...G..S....',
        '...S...GGG..S...',
        '...S.GGGGGG.S...',
        '..uWWWWWWWWWWw..',
        '................',
        '................',
    ],
    # Kapliczka łaski: ołtarz z zielonym płomieniem (jak w kapliczce).
    'shrine-grace': [
        '................',
        '.......E........',
        '.......EE.......',
        '......EzE.......',
        '.....EEzzE......',
        '.....EzzzEE.....',
        '......EzzE......',
        '.......EE.......',
        '...SSSSSSSSSS...',
        '....sSSSSSSs....',
        '.....sSSSSs.....',
        '.....sSSSSs.....',
        '....SSSSSSSS....',
        '...ssssssssss...',
        '................',
        '................',
    ],
}


def render(name):
    img = Img(CELL, CELL)
    rows = ICONS[name]
    assert len(rows) == CELL and all(len(row) == CELL for row in rows), name
    for y, row in enumerate(rows):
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
    sheet.pil().save(os.path.join(out, 'floor_modifiers.png'))
    print('public/assets/ui/floor_modifiers.png', sheet.w, 'x', sheet.h)
    if args.preview:
        from PIL import Image
        os.makedirs(args.preview, exist_ok=True)
        big = Image.new('RGBA', (sheet.w, sheet.h), (40, 40, 54, 255))
        big.alpha_composite(sheet.pil())
        big.resize((big.width * 8, big.height * 8), Image.NEAREST).save(os.path.join(args.preview, 'floor_modifiers_8x.png'))


if __name__ == '__main__':
    main()
