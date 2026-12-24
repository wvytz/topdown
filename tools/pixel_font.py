"""
Krój interfejsu z lat 80 (krok 228): przerabia font z zewnątrz (licencja OFL) na siatkę pikseli
gry i zapisuje `src/core/pixelFontData.ts`. Gra nie ładuje pliku fontu — litery są danymi.

Kroje (paczki npm `@fontsource/<nazwa>`, pliki `.woff` latin i latin-ext):
  automat  — Press Start 2P (salony gier, 1980s)   — wybrany do gry
  terminal — VT323 (terminal DEC VT320)
  synth    — Audiowide (synthwave)

Użycie:
  mkdir -p /tmp/font && cd /tmp/font && npm pack @fontsource/press-start-2p && tar xzf *.tgz
  python3 tools/pixel_font.py automat /tmp/font/package/files

Wersalik ma zawsze 7 wierszy (0–6), jak dotąd, więc układ ekranów się nie zmienia. Polskich liter
z akcentem nie bierzemy z fontu (ściskają literę) — `core/pixelFont.ts` dokłada akcent nad pełną literą.
"""

import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

RENDER = 800
CHARS = (
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzŁł0123456789"
    ".,:;!?-−–—_·•/\\|()[]%+×=<>'\"„”“…#*&@$^~°"
)

# cap/row/col: wysokość wersalika, piksel w pionie i w poziomie w jednostkach fontu; próg pokrycia 0–255.
FONTS = {
    "automat": {"package": "press-start-2p", "cap": 875, "base": 125, "row": 125, "col": 125, "threshold": 128},
    "terminal": {"package": "vt323", "cap": 560, "base": 0, "row": 80, "col": 64, "threshold": 105},
    "synth": {"package": "audiowide", "cap": 1434, "base": 0, "row": 1434 / 7, "col": 1434 / 7, "threshold": 115},
}

ROWS_ABOVE, ROWS_BELOW, COLUMNS = 3, 3, 14


def load(folder: Path, package: str):
    files = {}
    for subset in ("latin", "latin-ext"):
        path = folder / f"{package}-{subset}-400-normal.woff"
        meta = TTFont(path)
        files[subset] = (ImageFont.truetype(str(path), RENDER), set(meta.getBestCmap()), meta["head"].unitsPerEm)
    return files


def glyph(files, spec, char):
    """Piksele znaku: (x, y), gdzie wiersz 0 to góra wersalika; None, gdy fontu nie ma znaku."""
    found = next((entry for entry in files.values() if ord(char) in entry[1]), None)
    if found is None:
        return None
    font, _, upm = found
    scale = RENDER / upm
    cell_w, cell_h = spec["col"] * scale, spec["row"] * scale
    margin = 2 * cell_w
    height = int((ROWS_ABOVE + 7 + ROWS_BELOW) * cell_h) + 1
    image = Image.new("L", (int(COLUMNS * cell_w) + RENDER, height), 0)
    # Linia bazowa = dół wersalika (wiersz 7 siatki), skorygowany o `base` (PS2P trzyma wersaliki nad linią).
    baseline = (ROWS_ABOVE + 7) * cell_h + spec["base"] * scale
    ImageDraw.Draw(image).text((margin, baseline), char, font=font, fill=255, anchor="ls")
    pixels = []
    for row in range(ROWS_ABOVE + 7 + ROWS_BELOW):
        for column in range(COLUMNS + 2):
            box = (round(column * cell_w), round(row * cell_h), round((column + 1) * cell_w), round((row + 1) * cell_h))
            if image.crop(box).resize((1, 1), Image.BOX).getpixel((0, 0)) >= spec["threshold"]:
                pixels.append((column, row - ROWS_ABOVE))
    if not pixels:
        return None
    left = min(x for x, _ in pixels)
    return [(x - left, y) for x, y in pixels]


def pattern(pixels, width):
    top = min(y for _, y in pixels)
    bottom = max(y for _, y in pixels)
    lit = set(pixels)
    return top, ["".join("#" if (x, y) in lit else "." for x in range(width)) for y in range(top, bottom + 1)]


def main() -> None:
    if len(sys.argv) != 3 or sys.argv[1] not in FONTS:
        sys.exit(f"Użycie: pixel_font.py <{'|'.join(FONTS)}> <katalog z .woff>")
    name, folder = sys.argv[1], Path(sys.argv[2])
    spec = FONTS[name]
    files = load(folder, spec["package"])

    glyphs = {char: px for char in CHARS if (px := glyph(files, spec, char))}
    # Cyfry jednej szerokości, żeby liczby w HUD-zie nie skakały.
    digit_width = max(max(x for x, _ in glyphs[d]) + 1 for d in "0123456789")

    lines = [
        "// PLIK GENEROWANY: python3 tools/pixel_font.py — nie edytować ręcznie.",
        f"// Krój „{name}” z fontu {spec['package']} (SIL OFL 1.1, licencja: public/licenses/).",
        "",
        "/** Wzory znaków kroju: wiersz początkowy (0 = góra wersalika) i wiersze pikseli („#” = piksel). */",
        "export const FONT_DATA: Readonly<Record<string, { readonly top: number; readonly rows: readonly string[] }>> = {",
    ]
    for char, pixels in glyphs.items():
        width = max(x for x, _ in pixels) + 1
        if char in "0123456789":
            shift = (digit_width - width + 1) // 2
            pixels, width = [(x + shift, y) for x, y in pixels], digit_width
        top, rows = pattern(pixels, width)
        body = ", ".join(f"'{row}'" for row in rows)
        lines.append(f"  {json.dumps(char, ensure_ascii=False)}: {{ top: {top}, rows: [{body}] }},")
    lines.append("};")
    target = Path(__file__).resolve().parent.parent / "src" / "core" / "pixelFontData.ts"
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{target}: {len(glyphs)} znaków, cyfry szerokości {digit_width}")


if __name__ == "__main__":
    main()
