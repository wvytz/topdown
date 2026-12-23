import Phaser from 'phaser';

/**
 * Pikselowe sprite'y mobków Komnat Pułapek (krok 226), rysowane z map znaków w kodzie, zwrócone „w górę” (północ) —
 * scena obraca je ku kierunkowi ruchu. 1 piksel mapy = 1 piksel gry; obrys (o) w najciemniejszym tonie, bez krwi.
 */

const PALETTE: Readonly<Record<string, string>> = {
  o: '#24160e', // obrys
  b: '#b07a3a', // pancerz skorpiona
  B: '#dba452', // pancerz jasny
  d: '#6a3f1d', // pancerz cień
  e: '#ff4630', // czerwony blask zapowiedzi
  t: '#ffd27a', // żądło
  w: '#e8dcc0', // kość
  W: '#fff4d8', // kość jasna
  g: '#9a8c72', // kość cień
  k: '#3a2c20', // oczodoły
};

type Frame = readonly string[];

const SCORPION_A: Frame = [
  '...cc......cc...',
  '..cBBc....cBBc..',
  '..cBbBc..cBbBc..',
  '...cBBc..cBBc...',
  '....ccbbbbcc....',
  '.l...bBBBBb...l.',
  '..l.bBBeeBBb.l..',
  '.l..bBBBBBBb..l.',
  '..l..bBBBBb..l..',
  '.l...bdBBdb...l.',
  '......bbbb......',
  '.......dd.......',
  '.......db.......',
  '........bd......',
  '........db......',
  '.......bd.......',
  '.......dt.......',
  '................',
];

const SCORPION_B: Frame = [
  '...cc......cc...',
  '..cBBc....cBBc..',
  '..cBbBc..cBbBc..',
  '...cBBc..cBBc...',
  '....ccbbbbcc....',
  '..l..bBBBBb..l..',
  '.l..bBBeeBBb..l.',
  '..l.bBBBBBBb.l..',
  '.l...bBBBBb...l.',
  '..l..bdBBdb..l..',
  '......bbbb......',
  '.......dd.......',
  '.......bd.......',
  '......db........',
  '......bd........',
  '.......db.......',
  '.......td.......',
  '................',
];

/** Zapowiedź skoku: ogon wzniesiony nad pancerzem, żądło żarzy się na czerwono, szczypce rozwarte. */
const SCORPION_T: Frame = [
  '.cc........cc...',
  'cBBc......cBBc..',
  'cBbBc....cBbBc..',
  '.cBBc.tt.cBBc...',
  '..cc..ete.cc....',
  '.l...bdBdb....l.',
  '..l.bBBdBBb.l...',
  '.l..bBBdBBBb..l.',
  '..l..bBBdBb..l..',
  '.l...bdBBdb...l.',
  '......bbbb......',
  '.......dd.......',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const SENTINEL_A: Frame = [
  '....wWWw....',
  '...wWWWWw...',
  '...wkWWkw...',
  '...wWWWWw...',
  '....wggw....',
  '..wwwWWwww.W',
  '.w.wgWWgw.WW',
  '.w.wWggWw.Ww',
  '.w..wWWw..Ww',
  '.w..wggw..Ww',
  '....wWWw..w.',
  '...wgwwgw...',
  '..wg.ww.gw..',
  '..w..ww..w..',
  '.....ww.....',
  '....w..w....',
];

const SENTINEL_B: Frame = [
  '....wWWw....',
  '...wWWWWw...',
  '...wkWWkw...',
  '...wWWWWw...',
  '....wggw....',
  '..wwwWWwww.W',
  '.w.wgWWgw.WW',
  '.w.wWggWw.Ww',
  '.w..wWWw..Ww',
  '.w..wggw..Ww',
  '....wWWw..w.',
  '...wgwwgw...',
  '...wg.wgw...',
  '..wg...wg...',
  '..w.....w...',
  '.w.......w..',
];

/** Zamach: kość wzniesiona do tyłu nad głowę (czerwony błysk), korpus pochylony. */
const SENTINEL_T: Frame = [
  '.........eW.',
  '....wWWw..eW',
  '...wWWWWw.We',
  '...wkWWkw.Ww',
  '...wWWWWw.Ww',
  '....wggw..Ww',
  '..wwwWWwwwWw',
  '.w.wgWWgw.w.',
  '.w.wWggWw...',
  '.w..wWWw....',
  '.w..wggw....',
  '....wWWw....',
  '...wgwwgw...',
  '..wg.ww.gw..',
  '..w..ww..w..',
  '.....ww.....',
];

/** Cios: kość uderza przed siebie (w górę mapy), ramię wyciągnięte. */
const SENTINEL_S: Frame = [
  '....W.......',
  '....W.WWw...',
  '....W.WWWw..',
  '....Ww.wkWw.',
  '....Ww.wWWw.',
  '.....wwwggw.',
  '..wwwwWWwww.',
  '.w.wgWWgw...',
  '.w.wWggWw...',
  '.w..wWWw....',
  '.w..wggw....',
  '....wWWw....',
  '...wgwwgw...',
  '..wg.ww.gw..',
  '..w..ww..w..',
  '.....ww.....',
];

const SHEETS: Readonly<Record<string, Frame>> = {
  'tv-scorpion-a': SCORPION_A,
  'tv-scorpion-b': SCORPION_B,
  'tv-scorpion-t': SCORPION_T,
  'tv-sentinel-a': SENTINEL_A,
  'tv-sentinel-b': SENTINEL_B,
  'tv-sentinel-t': SENTINEL_T,
  'tv-sentinel-s': SENTINEL_S,
};

/** Klatki: nazwy tekstur do `image.setTexture`. */
export const CREATURE_FRAMES = {
  scorpion: { walk: ['tv-scorpion-a', 'tv-scorpion-b'], windup: 'tv-scorpion-t' },
  sentinel: { walk: ['tv-sentinel-a', 'tv-sentinel-b'], windup: 'tv-sentinel-t', strike: 'tv-sentinel-s' },
} as const;

/** Wypieka tekstury z map znaków (z obrysem 1 px dookoła). Wywołanie wielokrotne jest bezpieczne. */
export function ensureCreatureTextures(scene: Phaser.Scene): void {
  for (const [key, rows] of Object.entries(SHEETS)) {
    if (scene.textures.exists(key)) continue;
    const w = Math.max(...rows.map((r) => r.length)) + 2;
    const h = rows.length + 2;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) continue;
    const ctx = tex.getContext();
    const solid = (x: number, y: number): boolean => {
      const ch = rows[y]?.[x];
      return ch !== undefined && ch !== '.';
    };
    // Obrys: każdy pusty piksel sąsiadujący z wypełnionym.
    ctx.fillStyle = PALETTE.o!;
    for (let y = -1; y <= rows.length; y++) for (let x = -1; x <= w - 2; x++) {
      if (solid(x, y)) continue;
      if (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1)) ctx.fillRect(x + 1, y + 1, 1, 1);
    }
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        // `c` to szczypce: ten sam odcień co pancerz jasny.
        ctx.fillStyle = PALETTE[ch === 'c' ? 'd' : ch === 'l' ? 'd' : ch] ?? PALETTE.b!;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      });
    });
    tex.refresh();
  }
}
