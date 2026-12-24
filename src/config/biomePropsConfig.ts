/**
 * Wystrój zatopionych toalet (dawniej cysterny) i Komnat Pułapek (kroki 232 i 234, `#wystroj-biomow`): co stoi, gdzie i jak często.
 * Klatki z atlasów `tools/biome_props.py`; rozmieszczenie liczy `systems/BiomeProps.ts`, rysuje
 * `effects/BiomePropsView.ts`. Wszystko czysto wizualne: bez kolizji i bez wpływu na rozgrywkę.
 */

/** Gdzie może stanąć rzecz. */
export type PropSpot =
  /** Przy północnym murze (wysokie rzeczy „opierają się” o lico). */
  | 'north'
  /** Przy dowolnym murze sali. */
  | 'wall'
  /** W narożniku sali. */
  | 'corner'
  /** W głębi sali, z wolnym kaflem dookoła. */
  | 'open';

export interface PropGlow {
  readonly color: number;
  /** Promień poświaty (px). */
  readonly radius: number;
  readonly alpha: number;
  /** Przesunięcie środka poświaty względem stóp rzeczy (px). */
  readonly dy: number;
}

export interface PropDef {
  /** Klatka w atlasie; przy animacji — `frame_0..n`. */
  readonly frame: string;
  /** Ślad na posadzce w kaflach. */
  readonly w: number;
  readonly h: number;
  /** Wysokość rysunku (px) — z niej wynika, ile muru musi być nad rzeczą przy północnej ścianie. */
  readonly tallPx: number;
  readonly spot: PropSpot;
  /** Płasko na posadzce (pod cieniami murów); inaczej stoi i przykrywa lico muru. */
  readonly flat?: boolean;
  /** Liczba klatek animacji i tempo. */
  readonly frames?: number;
  readonly fps?: number;
  readonly glow?: PropGlow;
  /** Dodatkowe zachowanie: muszla otwiera się, gdy ktoś podpłynie; z hełmu lecą bąble; kaczka się kołysze. */
  readonly effect?: 'clam' | 'bubbles' | 'bob' | 'sway';
  /** Ile razy najwyżej na całym poziomie. */
  readonly max: number;
  /** Waga losowania (dla wyposażenia sal). */
  readonly weight?: number;
}

export interface CritterConfig {
  /** Ile grup na poziom i ile sztuk w grupie. */
  readonly groups: number;
  readonly perGroup: { readonly min: number; readonly max: number };
}

export interface BiomePropsConfig {
  /** Sól strumienia RNG wystroju (osobna, żeby nie ruszać układu poziomu). */
  readonly seedSalt: number;
  /** Duże „znaleziska”: po jednym na salę o polu co najmniej `landmarkMinArea`, bez powtórek, dopóki się da. */
  readonly landmarks: readonly PropDef[];
  readonly landmarkMinArea: number;
  /** Wyposażenie sal: tyle rzeczy na `tilesPerFurniture` kafli sali. */
  readonly furniture: readonly PropDef[];
  readonly tilesPerFurniture: number;
  readonly maxPerRoom: number;
  /** Rzeczy na całym poziomie, zawsze (o ile jest miejsce). */
  readonly specials: readonly PropDef[];
  /** Drobiazgi: szansa na kafel posadzki. */
  readonly clutter: readonly { readonly frame: string; readonly chance: number }[];
  /** Na licach północnych murów: szansa na kafel lica, szerokość w kaflach. */
  readonly faces: readonly { readonly frame: string; readonly w: number; readonly chance: number }[];
  /** Duże rzeczy nie stoją bliżej drogi do wyjścia niż tyle kafli (0 — mogą). */
  readonly routeClearTiles: number;
  /** Rozjaśnienie rzeczy nad turkusową nakładką (druga, addytywna kopia rysunku); 0 — bez. */
  readonly highlight: number;
}

const GLOW_WARM = 0xffd27a;
const GLOW_COLD = 0x9ffff0;

export const UNDERWATER_PROPS: BiomePropsConfig = {
  seedSalt: 0x2b91,
  landmarkMinArea: 30,
  // Pod wodą się pływa: rzecz na drodze do wyrwy niczego nie udaje (nie ma kolizji).
  routeClearTiles: 0,
  // Zatopione toalety biurowca (krok 234, uwaga właściciela): kabiny to wizytówka — pod północnym murem.
  landmarks: [
    { frame: 'stalls', w: 3, h: 1, tallPx: 62, spot: 'north', max: 3 },
    { frame: 'sinks', w: 3, h: 1, tallPx: 58, spot: 'north', max: 2 },
    { frame: 'urinals', w: 3, h: 1, tallPx: 44, spot: 'north', max: 1 },
    { frame: 'desk', w: 2, h: 1, tallPx: 46, spot: 'open', max: 2, glow: { color: GLOW_COLD, radius: 40, alpha: 0.4, dy: -34 } },
    { frame: 'copier', w: 2, h: 1, tallPx: 44, spot: 'wall', max: 1, glow: { color: GLOW_COLD, radius: 44, alpha: 0.45, dy: -28 } },
    { frame: 'cart', w: 2, h: 1, tallPx: 48, spot: 'wall', max: 1 },
  ],
  furniture: [
    { frame: 'toilet', w: 1, h: 1, tallPx: 30, spot: 'north', max: 6, weight: 1.8, effect: 'bubbles' },
    { frame: 'wc', w: 1, h: 1, tallPx: 38, spot: 'north', max: 3, weight: 1.6, effect: 'clam', glow: { color: GLOW_WARM, radius: 34, alpha: 0.55, dy: -18 } },
    { frame: 'sink', w: 1, h: 1, tallPx: 48, spot: 'north', max: 4, weight: 1.4 },
    { frame: 'vending', w: 1, h: 1, tallPx: 50, spot: 'north', max: 1, weight: 1.2, glow: { color: GLOW_COLD, radius: 62, alpha: 0.45, dy: -26 } },
    { frame: 'cooler', w: 1, h: 1, tallPx: 46, spot: 'wall', max: 2, weight: 1.2, effect: 'bubbles' },
    { frame: 'floorlamp', w: 1, h: 1, tallPx: 56, spot: 'wall', max: 3, weight: 1.2, glow: { color: GLOW_WARM, radius: 74, alpha: 0.5, dy: -46 } },
    { frame: 'tv', w: 2, h: 1, tallPx: 36, spot: 'north', max: 1, weight: 0.8, glow: { color: GLOW_COLD, radius: 44, alpha: 0.4, dy: -26 } },
    { frame: 'cabinet', w: 1, h: 1, tallPx: 40, spot: 'wall', max: 4, weight: 1.2 },
    { frame: 'mopbucket', w: 1, h: 1, tallPx: 34, spot: 'wall', max: 3, weight: 1 },
    { frame: 'plant', w: 1, h: 1, tallPx: 40, spot: 'corner', max: 4, weight: 1 },
    { frame: 'bin', w: 1, h: 1, tallPx: 24, spot: 'wall', max: 5, weight: 1.2 },
    { frame: 'chair', w: 1, h: 1, tallPx: 30, spot: 'open', flat: true, max: 4, weight: 1 },
    { frame: 'wetfloor', w: 1, h: 1, tallPx: 26, spot: 'open', flat: true, max: 3, weight: 1 },
  ],
  tilesPerFurniture: 11,
  maxPerRoom: 7,
  specials: [{ frame: 'duck', w: 1, h: 1, tallPx: 15, spot: 'open', max: 4, effect: 'bob' }],
  clutter: [
    { frame: 'roll', chance: 0.012 },
    { frame: 'sheets', chance: 0.016 },
    { frame: 'mug', chance: 0.004 },
    { frame: 'keyboard', chance: 0.004 },
  ],
  faces: [
    { frame: 'pipes', w: 1, chance: 0.08 },
    { frame: 'dryer', w: 1, chance: 0.04 },
    { frame: 'sign_wc', w: 1, chance: 0.05 },
    { frame: 'clock', w: 1, chance: 0.025 },
    { frame: 'poster', w: 1, chance: 0.04 },
  ],
  highlight: 0.3,
};

export const VAULT_PROPS: BiomePropsConfig = {
  seedSalt: 0x2b92,
  landmarkMinArea: 30,
  routeClearTiles: 0,
  landmarks: [
    { frame: 'serpent', w: 3, h: 2, tallPx: 72, spot: 'open', flat: true, max: 1 },
    { frame: 'hand', w: 2, h: 1, tallPx: 64, spot: 'north', max: 1, glow: { color: 0x6affc8, radius: 70, alpha: 0.45, dy: -44 } },
    { frame: 'sarcophagus_0', w: 1, h: 1, tallPx: 67, spot: 'north', max: 2 },
    { frame: 'sarcophagus_1', w: 1, h: 1, tallPx: 67, spot: 'north', max: 1, glow: { color: 0x9ffff0, radius: 30, alpha: 0.45, dy: -44 } },
    { frame: 'camp', w: 2, h: 1, tallPx: 38, spot: 'wall', max: 1, glow: { color: GLOW_WARM, radius: 80, alpha: 0.55, dy: -18 } },
  ],
  furniture: [
    { frame: 'brazier', w: 1, h: 1, tallPx: 40, spot: 'wall', frames: 4, fps: 9, max: 14, weight: 2.4, glow: { color: 0xffa040, radius: 92, alpha: 0.5, dy: -20 } },
    { frame: 'jackal', w: 1, h: 1, tallPx: 52, spot: 'north', max: 4, weight: 1.6 },
    { frame: 'cat', w: 1, h: 1, tallPx: 36, spot: 'north', max: 3, weight: 1 },
    { frame: 'obelisk', w: 1, h: 1, tallPx: 62, spot: 'north', max: 3, weight: 1.2, glow: { color: 0x6affd0, radius: 30, alpha: 0.35, dy: -36 } },
    { frame: 'jars', w: 2, h: 1, tallPx: 34, spot: 'north', max: 3, weight: 1.3 },
    { frame: 'urns', w: 1, h: 1, tallPx: 30, spot: 'wall', max: 8, weight: 2 },
    { frame: 'skulls', w: 1, h: 1, tallPx: 20, spot: 'corner', max: 5, weight: 1.2 },
    { frame: 'bush', w: 1, h: 1, tallPx: 24, spot: 'wall', max: 6, weight: 1.2 },
  ],
  tilesPerFurniture: 15,
  maxPerRoom: 6,
  specials: [
    { frame: 'carpet_0', w: 3, h: 2, tallPx: 46, spot: 'open', flat: true, max: 2 },
    { frame: 'carpet_1', w: 3, h: 2, tallPx: 46, spot: 'open', flat: true, max: 2 },
  ],
  clutter: [{ frame: 'skulls', chance: 0.003 }],
  faces: [
    { frame: 'mural_0', w: 2, chance: 0.1 },
    { frame: 'mural_1', w: 2, chance: 0.08 },
    { frame: 'mural_2', w: 2, chance: 0.08 },
    { frame: 'banner_0', w: 1, chance: 0.06 },
    { frame: 'banner_1', w: 1, chance: 0.05 },
    { frame: 'roots', w: 1, chance: 0.07 },
    { frame: 'sandfall', w: 1, chance: 0.06 },
  ],
  highlight: 0,
};

/** Przykrycia filarów Komnat (kafle muru, które już mają kolizję): rysunek 32×64, dolne 32 px na kaflu. */
export const VAULT_PILLARS = ['pillar_jackal', 'pillar_obelisk', 'pillar_column', 'pillar_urn'] as const;
export const VAULT_STUB = 'stub_face';
/** Gdy bohater stoi za posągiem na filarze, górna część blednie do tej alfy. */
export const PILLAR_FADE_ALPHA = 0.4;

/** Żywe drobiazgi (tylko wygląd): uciekają przed bohaterami. */
export const BIOME_CRITTERS = {
  /** Ławice ryb w zalanych toaletach. */
  fish: {
    groups: 9,
    perGroup: { min: 4, max: 8 },
    colors: 3,
    /** Krążenie ławicy wokół domu (px, rad/s) i rozrzut ryb w ławicy. */
    orbitPx: 34,
    orbitSpeed: 0.55,
    spreadPx: 20,
    cruisePx: 30,
    fleeRadius: 74,
    fleePx: 190,
    /** Jak szybko ryba wraca do spokojnego pływania (1/s). */
    calm: 1.8,
  },
  /** Żaby w zalanych toaletach. */
  frogs: { groups: 8, perGroup: { min: 1, max: 2 }, scuttle: { fleeRadius: 52, dashFleeRadius: 90, runSpeed: 70, runMs: 700, spread: 0.9, wallMarginPx: 8, hidesAtWall: false } },
  /** Skarabeusze w krypcie. */
  scarabs: { groups: 9, perGroup: { min: 3, max: 6 }, scuttle: { fleeRadius: 58, dashFleeRadius: 100, runSpeed: 95, runMs: 800, spread: 1.2, wallMarginPx: 6, hidesAtWall: false } },
  /** Węże: uciekają w szczelinę pod murem. */
  snakes: { groups: 4, perGroup: { min: 1, max: 1 }, scuttle: { fleeRadius: 74, dashFleeRadius: 110, runSpeed: 84, runMs: 1400, spread: 0.6, wallMarginPx: 14, hidesAtWall: true } },
} as const;

/** Klimat sal: światło z góry i strużki piasku. */
export const BIOME_ATMOSPHERE = {
  godRays: { count: 14, alpha: 0.15, pulse: 0.06, color: 0xbff4ff },
  sunShafts: { count: 7, alpha: 0.16, pulse: 0.04, color: 0xffe6a8 },
  sandFalls: { count: 10, grains: 9, speedPx: 70, dropPx: 40 },
} as const;
