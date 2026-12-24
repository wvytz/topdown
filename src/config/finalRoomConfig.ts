import type { PropDef } from '@/config/biomePropsConfig';

/**
 * Sale końcowe podziemnych biomów (krok 235, pomysł właściciela: „z tego pomieszczenia zrobić końcowe na każdy biom tego
 * typu”). To arena z wyjściem (wyrwa, drabina): w zatopionych toaletach — wielka toaleta z biurem klozetowej za cienkim
 * regipsem, w Komnatach Pułapek — gabinet złola jak z Indiany Jonesa. Rozstawienie liczy `systems/FinalRoom.ts`.
 */

const piece = (frame: string, w: number, tallPx: number, extra: Partial<PropDef> = {}): PropDef => ({ frame, w, h: 1, tallPx, spot: 'north', max: 1, ...extra });

const WARM = 0xffd27a;
const COLD = 0x9ffff0;

export const TOILET_HALL = {
  /** Biuro klozetowej w kafelkach (bez ścianek). */
  office: { w: 4, h: 3 },
  /** Rzędy pod północnym i południowym murem: po kolei, ile się zmieści, od lewej. */
  north: [
    piece('stalls', 3, 62),
    piece('sinks', 3, 58),
    piece('urinals', 3, 44),
    piece('stalls', 3, 62),
    piece('sinks', 3, 58),
    piece('sink', 1, 48),
    piece('wc', 1, 38, { effect: 'clam', glow: { color: WARM, radius: 34, alpha: 0.55, dy: -18 } }),
    piece('toilet', 1, 30, { effect: 'bubbles' }),
  ] as readonly PropDef[],
  /** Krótsze luki w rzędzie: pojedyncze sztuki. */
  fillers: [piece('toilet', 1, 30, { effect: 'bubbles' }), piece('sink', 1, 48), piece('bin', 1, 24)] as readonly PropDef[],
  inOffice: {
    shelf: piece('tp_shelf', 1, 48),
    tea: piece('tea_table', 1, 40),
    desk: piece('desk', 2, 46, { glow: { color: COLD, radius: 40, alpha: 0.4, dy: -34 } }),
    lamp: piece('floorlamp', 1, 56, { glow: { color: WARM, radius: 74, alpha: 0.5, dy: -46 } }),
    chair: piece('chair', 1, 30, { flat: true }),
    knitting: piece('knitting', 1, 18, { flat: true }),
  },
  /** Stolik z drobnymi przed wejściem do biura. */
  tip: piece('tip_table', 1, 42),
  /** Kabiny bokiem pod bocznym murem (3 kafle wzdłuż muru). */
  sideStalls: piece('stalls_side', 1, 102, { h: 3, spot: 'wall' }),
  /** Pojedyncze sztuki pod bocznymi murami. */
  sides: { west: piece('sink', 1, 48), east: piece('toilet', 1, 30, { effect: 'bubbles' }) },
  /** Parę rzeczy na posadzce hali. */
  floorBits: [piece('wetfloor', 1, 26, { flat: true }), piece('mopbucket', 1, 34), piece('duck', 1, 15, { effect: 'bob' }), piece('duck', 1, 15, { effect: 'bob' }), piece('plant', 1, 40)] as readonly PropDef[],
  /** Na licach północnego muru nad niskimi rzeczami. */
  faces: ['sign_wc', 'dryer', 'clock', 'poster', 'pipes'] as readonly string[],
} as const;

export const STUDY = {
  desk: piece('oak_desk', 3, 72, { glow: { color: 0x9affc0, radius: 70, alpha: 0.4, dy: -40 } }),
  carpet: piece('red_carpet', 3, 62, { flat: true }),
  brazier: piece('brazier', 1, 40, { frames: 4, fps: 9, glow: { color: 0xffa040, radius: 92, alpha: 0.5, dy: -20 } }),
  armor: piece('armor', 1, 60),
  bookcase: piece('bookcase', 2, 60),
  /** Artefakty na piedestałach, po kolei po obu stronach biurka (ten ze środka sali pomijany). */
  relics: [
    piece('relic_idol', 1, 56, { glow: { color: WARM, radius: 34, alpha: 0.45, dy: -44 } }),
    piece('relic_skull', 1, 56, { glow: { color: COLD, radius: 36, alpha: 0.5, dy: -44 } }),
    piece('relic_mask', 1, 56),
    piece('relic_vase', 1, 56),
    piece('relic_tablet', 1, 56),
    piece('relic_idol', 1, 56),
  ] as readonly PropDef[],
  /** Portret gospodarza i mapa świata na licach. */
  faces: { portrait: { frame: 'portrait', w: 1 }, map: { frame: 'worldmap', w: 2 } },
} as const;

/**
 * Artefakt na środku gabinetu (prośba właściciela 24.12: „na środku pomieszczenia będzie trzeba przejść po zapadniach,
 * by podnieść losowy artefakt Indiego”). Piedestał stoi na wyspie 1×1 w pierścieniu zapadni (5×5, w ciasnej sali 3×3);
 * wzięcie artefaktu uruchamia zawalanie pola pierścieniami od środka. Nagroda to losowy przedmiot z puli.
 */
export const ARTIFACT_FIELD = {
  sizes: [5, 3] as readonly number[],
  trapdoors: { depthTiles: { min: 1, max: 1 }, warnMs: 420, openMs: 2200, fallDamage: 12 },
  /** Opóźnienie zapadania się kolejnego pierścienia po wzięciu (ms). */
  collapseRingMs: 500,
  /** Bohater bliżej środka wyspy niż tyle px — artefakt jest jego. */
  takeRadiusPx: 17,
  /** Gdy bohater nie ma już na żaden przedmiot miejsca. */
  fallbackGold: 150,
  seedSalt: 0x1dd1,
} as const;

/** Karty eksponatów (prośba właściciela 24.12: „informacje o każdym z nich po naciśnięciu E”), klucz — klatka atlasu. */
export const EXHIBITS = {
  radiusPx: 46,
  wrapPx: 210,
  prompt: '[E] Obejrzyj',
  close: '[E] Zamknij',
  colors: { bg: 0x1c120c, border: 0xc89a3c, title: '#ffd36a', text: '#f2e6c8', hint: '#b89a72' },
  info: {
    relic_idol: { title: 'Złoty bożek', text: 'Waży tyle co worek piasku. Poprzedni śmiałek próbował go tak właśnie podmienić. Nie wyszło.' },
    relic_skull: { title: 'Kryształowa czaszka', text: 'Wyszlifowana z jednego kryształu. Świeci w ciemności i podobno szepcze, co czeka piętro wyżej.' },
    relic_mask: { title: 'Nefrytowa maska', text: 'Maska władcy, który kazał postawić wieżę. Zdjęto ją z niego dopiero po trzeciej próbie.' },
    relic_vase: { title: 'Waza z hieroglifami', text: 'Waza pogrzebowa. Hieroglify mówią: „Kto otworzy, ten sprząta”.' },
    relic_tablet: { title: 'Tablica wieży', text: 'Plan wieży wyryty w kamieniu. Odłamano górny róg — ten, gdzie było napisane, co jest na szczycie.' },
    armor: { title: 'Zbroja strażnika', text: 'Zbroja „z epoki”. Pod naramiennikiem metka: wypożyczalnia rekwizytów, zwrot do piątku.' },
    portrait: { title: 'Portret gospodarza', text: 'Kolekcjoner wszystkiego, co nie jego. Uciekł na wyższe piętra i zostawił tylko portret z monoklem.' },
    worldmap: { title: 'Mapa wypraw', text: 'Świat sprzed upadku. Czerwona nitka odwiedza pół globu i kończy się w wieży. Stąd już nie wraca.' },
  } as Readonly<Record<string, { readonly title: string; readonly text: string }>>,
} as const;

/** Ścianka działowa z regipsu: grubość (px), wysokość widocznego lica i szerokość drzwi (kafle). */
export const DRYWALL = {
  thicknessPx: 8,
  facePx: 24,
  // Olejna lamperia na dole lica — po niej widać, że to ścianka biura, a nie blat.
  panelPx: 10,
  panel: 0x6f7a3c,
  panelRim: 0x3c4020,
  doorTiles: 1,
  // Kremowy regips — ciepły, żeby odcinał się od turkusu wody.
  cap: 0xfff1d0,
  face: 0xf0d3a0,
  shade: 0x7a4a2c,
  seam: 0xb08a58,
  outline: 0x1b1a22,
  frame: 0x8a5a34,
  calendar: { paper: 0xf4f0e2, header: 0xd84a3a },
} as const;
