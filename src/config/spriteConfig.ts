import { RENDER_DEPTH } from '@/config/renderLayers';
import { BossAttackKind, BossId } from '@/core/bossTypes';
import type { CombatDecalKind } from '@/config/dressingConfig';
import { EnemyVariant } from '@/core/combatTypes';
import { HeroId } from '@/core/heroTypes';
import type { ItemIconTier, ItemId } from '@/core/lootTypes';
import { ItemKind } from '@/core/lootTypes';

/** Animacja w arkuszu: kolumny (klatki) w obrębie wiersza kierunku. */
export interface SpriteAnimationDef {
  readonly frames: readonly number[];
  readonly loop: boolean;
  /** Własne tempo animacji; brak = `fps` arkusza. */
  readonly fps?: number;
}

/**
 * Arkusz sprite'ów z paczki „Long-handed arcade slasher” (handoff/sprites.json).
 * Komórka 48×48, pivot w środku. Arkusze kierunkowe: 8 wierszy (N, NE, E, SE, S, SW, W, NW).
 */
export interface SpriteSheetDef {
  readonly key: string;
  /** Ścieżka względem strony (pliki w public/assets/sprites). */
  readonly url: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  /**
   * 8 = wiersze to kierunki; 1 = arkusz bez kierunków (np. pocisk); 2–3 = wiersze to warianty
   * (kokony Pożeracza, efekty krwi i soku) — wariant wybiera się jak kierunek w `animationKey`.
   */
  readonly directions: 1 | 2 | 3 | 8;
  readonly fps: number;
  readonly animations: Readonly<Record<string, SpriteAnimationDef>>;
}

export const SPRITE_FPS = 6;

/**
 * Arkusz Gniazdownika albo stworka (krok 122): 48×48, 8 kierunków; 0–3 pełzanie, 4–7 wylęg (`birth`, wyplucie po
 * kolumnie 7) albo ugryzienie (`bite`).
 */
function broodSheet(name: string, action: 'birth' | 'bite') {
  return {
    key: `sheet-${name}`,
    url: `assets/sprites/${name}_crawl-${action}.png`,
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      crawl: { frames: [0, 1, 2, 3], loop: true },
      [action]: { frames: [4, 5, 6, 7], loop: false },
    },
  } as const satisfies SpriteSheetDef;
}

/** Arkusz galarety (krok 246, tools/jelly_sprites.py): 48×48, 8 kierunków; 0–3 śpi, 4–7 pełznie, 8–11 wypiętrza się, 12–15 bije. */
function jellySheet(color: string) {
  return {
    key: `sheet-jelly-${color}`,
    url: `assets/sprites/jelly-${color}.png`,
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 768,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      sleep: { frames: [0, 1, 2, 3], loop: true, fps: 4 },
      crawl: { frames: [4, 5, 6, 7], loop: true },
      rise: { frames: [8, 9, 10, 11], loop: false },
      slam: { frames: [12, 13, 14, 15], loop: false },
    },
  } as const satisfies SpriteSheetDef;
}

/** Arkusz Czyhacza (krok 123, tools/lurker_sprites.py): 48×48, 8 kierunków; 0–3 chód, 4–7 cięcie (uderzenie w 6). */
function lurkerSheet(name: string) {
  return {
    key: `sheet-${name}`,
    url: `assets/sprites/${name}_walk-slash.png`,
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      slash: { frames: [4, 5, 6, 7], loop: false },
    },
  } as const satisfies SpriteSheetDef;
}

/** Arkusz sprzątaczki (kroki 125–126): obie mają wspólny model i układ klatek. */
function cleanerSheet(variant: 'blonde' | 'dark') {
  return {
    key: `sheet-cleaner-${variant}`,
    url: `assets/sprites/cleaner-${variant}_walk-polish-spill-bucket-broom-tangle-shout.png`,
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 3584,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      polish: { frames: [4, 5, 6, 7], loop: true },
      spill: { frames: [8, 9, 10, 11], loop: false },
      bucket: { frames: [12, 13, 14, 15], loop: false },
      broom: { frames: [16, 17, 18, 19], loop: false },
      tangle: { frames: [20, 21, 22, 23], loop: false },
      shout: { frames: [24, 25, 26, 27], loop: false },
    },
  } as const satisfies SpriteSheetDef;
}

function cleanerDeathSheet(variant: 'blonde' | 'dark') {
  return {
    key: `sheet-cleaner-${variant}-death`,
    url: `assets/sprites/cleaner-${variant}_death.png`,
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 1024,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: { die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  } as const satisfies SpriteSheetDef;
}

export const SPRITE_SHEETS = {
  // Generator tools/barbarian_sword.py (krok 21): chód z mieczem (0–3) i cios od prawej do lewej (4–7).
  barbarian: {
    key: 'sheet-blond-barbarian',
    url: 'assets/sprites/blond-barbarian_walk-attack.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      // Czas ciosu = attackCooldownMs (4 × 80 ms przy 320 ms) — wyjątek od 6 kl./s, logika walki nadrzędna.
      attack: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Krok U5a (postacie 2.0, tools/hero_v2_sprites.py): chód (0–3) i cios (4–7) jak wyżej, z akcentem barwy klasy,
  // oraz nowe stany: bezruch (8–10), trafienie (11–12), dash (13–14), śmierć (15–20, ostatnia klatka zostaje).
  barbarianV2: {
    key: 'sheet-blond-barbarian-v2',
    url: 'assets/sprites/blond-barbarian_v2.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 1008,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      // Oddech: barki rozchodzą się i miecz unosi o piksel (1 s na cykl).
      idle: { frames: [8, 8, 9, 10, 10, 9], loop: true },
      attack: { frames: [4, 5, 6, 7], loop: false },
      hurt: { frames: [11, 12], loop: false },
      dash: { frames: [13, 14], loop: false },
      die: { frames: [15, 16, 17, 18, 19, 20], loop: false },
    },
  },
  // Krok U5b (tools/hero_v2_sprites.py): Czarodziejka 2.0 — kolumny 0–7 jak w `sorceress`, nowe stany jak u barbarzyńcy.
  sorceressV2: {
    key: 'sheet-sorceress-v2',
    url: 'assets/sprites/sorceress_v2.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 1008,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      // Bezruch: włosy falują, kryształ ładuje się i rozjaśnia (1 s na cykl).
      idle: { frames: [8, 8, 9, 10, 10, 9], loop: true },
      cast: { frames: [4, 5, 6, 7], loop: false },
      channel: { frames: [5, 6], loop: true },
      hurt: { frames: [11, 12], loop: false },
      // Dash Czarodziejki to teleport (postać znika), klatki 13–14 zostają w arkuszu na przyszłość.
      dash: { frames: [13, 14], loop: false },
      die: { frames: [15, 16, 17, 18, 19, 20], loop: false },
    },
  },
  // Krok U5b: łucznik 2.0 — kolumny 0–7 jak w `archer`, nowe stany jak u barbarzyńcy.
  archerV2: {
    key: 'sheet-archer-v2',
    url: 'assets/sprites/archer_v2.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 1008,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      // Bezruch: peleryna faluje, łuk opada o piksel.
      idle: { frames: [8, 8, 9, 10, 10, 9], loop: true },
      nock: { frames: [4], loop: false },
      half: { frames: [5], loop: false },
      full: { frames: [6], loop: false },
      release: { frames: [7, 0], loop: false },
      hurt: { frames: [11, 12], loop: false },
      dash: { frames: [13, 14], loop: false },
      die: { frames: [15, 16, 17, 18, 19, 20], loop: false },
    },
  },
  // Krok U5c (tools/totem_sprites.py): totem łucznika — wyrastanie (0–2) i pętla z pulsującymi oczami (3–6).
  totem: {
    key: 'sheet-totem',
    url: 'assets/sprites/totem.png',
    frameWidth: 20,
    frameHeight: 36,
    sheetWidth: 140,
    sheetHeight: 36,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      rise: { frames: [0, 1, 2], loop: false },
      idle: { frames: [3, 4, 5, 6], loop: true },
    },
  },
  trashcanMan: {
    key: 'sheet-trashcan-man',
    url: 'assets/sprites/trashcan-man_walk.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
    },
  },
  demonMage: {
    key: 'sheet-demon-mage',
    url: 'assets/sprites/demon-mage_float-cast.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      float: { frames: [0, 1, 2, 3], loop: true },
      // Czas rzutu dopasowujemy do zamachu ataku (windupMs) — logika walki pozostaje nadrzędna.
      cast: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Czarodziejka, druga bohaterka (tools/sorceress_sprites.py): chód (0–3) i rzut zaklęcia (4–7),
  // kula wylatuje w kolumnie 7, 17 px przed pivotem. Na razie tylko grafika, bez logiki bohaterki.
  sorceress: {
    key: 'sheet-sorceress',
    url: 'assets/sprites/sorceress_walk-cast.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      cast: { frames: [4, 5, 6, 7], loop: false },
      // Promień (PPM, krok 37): kostur wysunięty, kryształ pulsuje między jasnym a rozbłyskiem.
      channel: { frames: [5, 6], loop: true },
    },
  },
  // Łucznik, trzeci bohater (krok 82, tools/archer_sprites.py): chód (0–3) i łuk (4–7):
  // nałożenie strzały, pół naciągnięcia, pełne naciągnięcie, zwolnienie cięciwy.
  archer: {
    key: 'sheet-archer',
    url: 'assets/sprites/archer_walk-draw.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      // Etapy naciągania (krok 82); od kroku 97 ostrzał ciągły ich nie używa — zostają w arkuszu. Każdy to jedna klatka.
      nock: { frames: [4], loop: false },
      half: { frames: [5], loop: false },
      full: { frames: [6], loop: false },
      // Zwolnienie cięciwy trwa przez przerwę łuku (cooldownMs).
      release: { frames: [7, 0], loop: false },
    },
  },
  // Strzała łucznika (ten sam generator): wiersz = kierunek lotu (0 = N … 7 = NW), jedna klatka.
  archerArrow: {
    key: 'sheet-archer-arrow',
    url: 'assets/sprites/archer_arrow.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 32,
    sheetHeight: 128,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      // Kolumna 1: mocna strzała (dawniej z pełnego naciągnięcia) (jaśniejszy grot i lotki).
      fly: { frames: [0], loop: false },
      flyFull: { frames: [1], loop: false },
    },
  },
  // Kula energii Czarodziejki (ten sam generator): okrągła, bez obrotu.
  sorceressOrb: {
    key: 'sheet-sorceress-orb',
    url: 'assets/sprites/sorceress_orb.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  demonOrb: {
    key: 'sheet-demon-mage-orb',
    url: 'assets/sprites/demon-mage_orb.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 10,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  // Sprzątaczki (kroki 125–126, tools/cleaner_sprites.py): 128×128, 8 kierunków; 0–3 chód, 4–7 polerowanie, 8–11 chlust
  // z wiadra, 12–15 wiadro na sznurze, 16–19 cios miotłą, 20–23 plątanie, 24–27 krzyk. Śmierć: 8 klatek (poślizg, upadek).
  cleanerBlonde: cleanerSheet('blonde'),
  cleanerBlondeDeath: cleanerDeathSheet('blonde'),
  cleanerDark: cleanerSheet('dark'),
  cleanerDarkDeath: cleanerDeathSheet('dark'),
  // Brudna Wiedźma (krok 137, tools/witch_sprites.py): 128×128, 8 kierunków; 0–3 chód, 4–7 czar, 8–11 wir sukni,
  // 12–15 lot na bocianach, 16–19 chichot. Śmierć: 8 klatek (suknia opada, ptaki odlatują, zostaje kwiat).
  dirtyWitch: {
    key: 'sheet-dirty-witch',
    url: 'assets/sprites/dirty-witch_walk-cast-whirl-fly-laugh.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 2560,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      cast: { frames: [4, 5, 6, 7], loop: false },
      whirl: { frames: [8, 9, 10, 11], loop: false },
      fly: { frames: [12, 13, 14, 15], loop: true },
      laugh: { frames: [16, 17, 18, 19], loop: false },
    },
  },
  dirtyWitchDeath: {
    key: 'sheet-dirty-witch-death',
    url: 'assets/sprites/dirty-witch_death.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 1024,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: { die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  // Żuk z roju wiedźmy (krok 137): jak pajączek — 0–3 bieg, 4–7 zapłon (pokrywy się rozchylają i świecą).
  beetle: {
    key: 'sheet-beetle',
    url: 'assets/sprites/beetle_walk-prime.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      run: { frames: [0, 1, 2, 3], loop: true },
      prime: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Efekty wiedźmy (krok 137): bocian w locie (obracany w kierunku lotu), pikujący ptak, kwiat-oko (0–5 rośnie,
  // 6–7 oko się rozgląda), pyłek, liść, nasiono, wybuch żuka.
  stork: {
    key: 'sheet-stork',
    url: 'assets/sprites/stork.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 48,
    directions: 1,
    fps: 10,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  diveBird: {
    key: 'sheet-dive-bird',
    url: 'assets/sprites/dive-bird.png',
    frameWidth: 24,
    frameHeight: 24,
    sheetWidth: 96,
    sheetHeight: 24,
    directions: 1,
    fps: 12,
    animations: { dive: { frames: [0, 1, 2, 3], loop: false } },
  },
  flowerEye: {
    key: 'sheet-flower-eye',
    url: 'assets/sprites/flower-eye.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 48,
    directions: 1,
    fps: 8,
    animations: { grow: { frames: [0, 1, 2, 3, 4, 5], loop: false }, shimmer: { frames: [6, 7], loop: true } },
  },
  witchPollen: {
    key: 'sheet-witch-pollen',
    url: 'assets/sprites/witch-pollen.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 10,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  witchLeaf: {
    key: 'sheet-witch-leaf',
    url: 'assets/sprites/witch-leaf.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 12,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  witchSeed: {
    key: 'sheet-witch-seed',
    url: 'assets/sprites/witch-seed.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 12,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  // Ogień (krok 144, tools/fire_sprites.py): kula wybuchu w dwóch rozmiarach i płomień na podłodze.
  fireBurst32: {
    key: 'sheet-fire-burst-32',
    url: 'assets/sprites/fire-burst-32.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 256,
    sheetHeight: 32,
    directions: 1,
    fps: 18,
    animations: { burst: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  fireBurst64: {
    key: 'sheet-fire-burst-64',
    url: 'assets/sprites/fire-burst-64.png',
    frameWidth: 64,
    frameHeight: 64,
    sheetWidth: 512,
    sheetHeight: 64,
    directions: 1,
    fps: 16,
    animations: { burst: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  fireFlame: {
    key: 'sheet-fire-flame',
    url: 'assets/sprites/fire-flame.png',
    frameWidth: 16,
    frameHeight: 24,
    sheetWidth: 128,
    sheetHeight: 24,
    directions: 1,
    fps: 10,
    animations: {
      ignite: { frames: [0, 1], loop: false },
      burn: { frames: [2, 3, 4, 5], loop: true },
      die: { frames: [6, 7], loop: false },
    },
  },
  // Duży płomień szerokiej plamy albo strefy (krok 177): trzy języki na wspólnym łożu żaru, te same animacje.
  fireFlameBig: {
    key: 'sheet-fire-flame-big',
    url: 'assets/sprites/fire-flame-big.png',
    frameWidth: 32,
    frameHeight: 40,
    sheetWidth: 256,
    sheetHeight: 40,
    directions: 1,
    fps: 10,
    animations: {
      ignite: { frames: [0, 1], loop: false },
      burn: { frames: [2, 3, 4, 5], loop: true },
      die: { frames: [6, 7], loop: false },
    },
  },
  // Szlam Króla Szlamu (krok 153, tools/sludge_sprites.py): flegma, rozbryzg, kałuże o stałych promieniach, bąbel.
  sludgePhlegm: {
    key: 'sheet-sludge-phlegm',
    url: 'assets/sprites/sludge-phlegm.png',
    frameWidth: 24,
    frameHeight: 24,
    sheetWidth: 96,
    sheetHeight: 24,
    directions: 1,
    fps: 10,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  sludgeSplash32: {
    key: 'sheet-sludge-splash-32',
    url: 'assets/sprites/sludge-splash-32.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 256,
    sheetHeight: 32,
    directions: 1,
    fps: 16,
    animations: { burst: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  sludgeSplash64: {
    key: 'sheet-sludge-splash-64',
    url: 'assets/sprites/sludge-splash-64.png',
    frameWidth: 64,
    frameHeight: 64,
    sheetWidth: 512,
    sheetHeight: 64,
    directions: 1,
    fps: 16,
    animations: { burst: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  sludgeSplash96: {
    key: 'sheet-sludge-splash-96',
    url: 'assets/sprites/sludge-splash-96.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 96,
    directions: 1,
    fps: 16,
    animations: { burst: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  sludgeSplash112: {
    key: 'sheet-sludge-splash-112',
    url: 'assets/sprites/sludge-splash-112.png',
    frameWidth: 112,
    frameHeight: 112,
    sheetWidth: 896,
    sheetHeight: 112,
    directions: 1,
    fps: 16,
    animations: { burst: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false } },
  },
  sludgePuddle14: {
    key: 'sheet-sludge-puddle-14',
    url: 'assets/sprites/sludge-puddle-14.png',
    frameWidth: 36,
    frameHeight: 36,
    sheetWidth: 396,
    sheetHeight: 36,
    directions: 1,
    fps: 4,
    animations: { grow: { frames: [0, 1, 2, 3, 4, 5], loop: false }, shimmer: { frames: [6, 7, 8], loop: true }, wither: { frames: [9, 10], loop: false } },
  },
  sludgePuddle30: {
    key: 'sheet-sludge-puddle-30',
    url: 'assets/sprites/sludge-puddle-30.png',
    frameWidth: 68,
    frameHeight: 68,
    sheetWidth: 748,
    sheetHeight: 68,
    directions: 1,
    fps: 4,
    animations: { grow: { frames: [0, 1, 2, 3, 4, 5], loop: false }, shimmer: { frames: [6, 7, 8], loop: true }, wither: { frames: [9, 10], loop: false } },
  },
  sludgePuddle44: {
    key: 'sheet-sludge-puddle-44',
    url: 'assets/sprites/sludge-puddle-44.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 1056,
    sheetHeight: 96,
    directions: 1,
    fps: 4,
    animations: { grow: { frames: [0, 1, 2, 3, 4, 5], loop: false }, shimmer: { frames: [6, 7, 8], loop: true }, wither: { frames: [9, 10], loop: false } },
  },
  sludgePuddle56: {
    key: 'sheet-sludge-puddle-56',
    url: 'assets/sprites/sludge-puddle-56.png',
    frameWidth: 120,
    frameHeight: 120,
    sheetWidth: 1320,
    sheetHeight: 120,
    directions: 1,
    fps: 4,
    animations: { grow: { frames: [0, 1, 2, 3, 4, 5], loop: false }, shimmer: { frames: [6, 7, 8], loop: true }, wither: { frames: [9, 10], loop: false } },
  },
  // Żywe otoczenie (krok 156, tools/ambient_sprites.py): kępy grzybów (3 warianty w wierszach), lampa, ćma — Grzybnia.
  groveGlowcap: {
    key: 'sheet-grove-glowcap',
    url: 'assets/sprites/grove-glowcap.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 320,
    sheetHeight: 96,
    directions: 3,
    fps: 6,
    animations: {
      pulse: { frames: [0, 1, 2, 3, 4, 5], loop: true },
      flinch: { frames: [6, 7], loop: false },
      dim: { frames: [8, 9], loop: true, fps: 3 },
      wake: { frames: [7, 6], loop: false, fps: 4 },
    },
  },
  groveLamp: {
    key: 'sheet-grove-lamp',
    url: 'assets/sprites/grove-lamp.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 320,
    sheetHeight: 32,
    directions: 1,
    fps: 6,
    animations: {
      pulse: { frames: [0, 1, 2, 3, 4, 5], loop: true },
      flinch: { frames: [6, 7], loop: false },
      dim: { frames: [8, 9], loop: true, fps: 3 },
      wake: { frames: [7, 6], loop: false, fps: 4 },
    },
  },
  groveMoth: {
    key: 'sheet-grove-moth',
    url: 'assets/sprites/grove-moth.png',
    frameWidth: 8,
    frameHeight: 8,
    sheetWidth: 32,
    sheetHeight: 8,
    directions: 1,
    fps: 14,
    animations: { flap: { frames: [0, 1, 2, 3], loop: true } },
  },
  // Żywe otoczenie Cmentarzyska (krok 156): znicze (1–3 w wierszach), błędny ognik, kruk.
  graveCandle: {
    key: 'sheet-grave-candle',
    url: 'assets/sprites/grave-candle.png',
    frameWidth: 24,
    frameHeight: 24,
    sheetWidth: 240,
    sheetHeight: 72,
    directions: 3,
    fps: 6,
    animations: {
      flicker: { frames: [0, 1, 2, 3], loop: true },
      gust: { frames: [4, 5, 4, 5], loop: false, fps: 10 },
      out: { frames: [6], loop: false },
      snuff: { frames: [6, 7, 8, 9, 6], loop: false, fps: 5 },
    },
  },
  graveWisp: {
    key: 'sheet-grave-wisp',
    url: 'assets/sprites/grave-wisp.png',
    frameWidth: 12,
    frameHeight: 16,
    sheetWidth: 72,
    sheetHeight: 16,
    directions: 1,
    fps: 8,
    animations: { flicker: { frames: [0, 1, 2, 3, 4, 5], loop: true } },
  },
  graveRaven: {
    key: 'sheet-grave-raven',
    url: 'assets/sprites/grave-raven.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 128,
    sheetHeight: 16,
    directions: 1,
    fps: 6,
    animations: {
      idle: { frames: [0, 0, 0, 0, 1, 0, 0], loop: true, fps: 4 },
      peck: { frames: [2, 3, 2, 3, 2], loop: false, fps: 9 },
      fly: { frames: [4, 5, 6, 7], loop: true, fps: 12 },
    },
  },
  // Żywe otoczenie Piekła i mieszkania gracza (krok 157, tools/ambient_upper_sprites.py).
  hellVent: {
    key: 'sheet-hell-vent',
    url: 'assets/sprites/hell-vent.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 320,
    sheetHeight: 96,
    directions: 3,
    fps: 6,
    animations: {
      pulse: { frames: [0, 1, 2, 3, 4, 5], loop: true },
      flinch: { frames: [6, 7], loop: false, fps: 7 },
      dim: { frames: [8, 9], loop: true, fps: 2 },
      wake: { frames: [9, 0], loop: false, fps: 3 },
    },
  },
  hellBeetle: {
    key: 'sheet-hell-beetle',
    url: 'assets/sprites/hell-beetle.png',
    frameWidth: 12,
    frameHeight: 12,
    sheetWidth: 72,
    sheetHeight: 12,
    directions: 1,
    fps: 3,
    animations: { idle: { frames: [0, 1], loop: true }, run: { frames: [2, 3, 4, 5], loop: true, fps: 16 } },
  },
  denScreen: {
    key: 'sheet-den-screen',
    url: 'assets/sprites/den-screen.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 320,
    sheetHeight: 96,
    directions: 3,
    fps: 6,
    animations: {
      // Gra (0–2) w pętli, co kilka sekund przerywana komunikatem z wieżą i strzałką w górę (3–5).
      pulse: { frames: [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 3, 4, 3, 4, 5, 4, 3, 4], loop: true, fps: 4 },
      flinch: { frames: [6, 7, 6, 7], loop: false, fps: 12 },
      dim: { frames: [8, 9], loop: true, fps: 1 },
      wake: { frames: [6, 7], loop: false, fps: 6 },
      out: { frames: [9], loop: false },
    },
  },
  denRoach: {
    key: 'sheet-den-roach',
    url: 'assets/sprites/den-roach.png',
    frameWidth: 8,
    frameHeight: 8,
    sheetWidth: 32,
    sheetHeight: 8,
    directions: 1,
    fps: 3,
    animations: { idle: { frames: [0, 1], loop: true }, run: { frames: [2, 3], loop: true, fps: 18 } },
  },
  denCan: {
    key: 'sheet-den-can',
    url: 'assets/sprites/den-can.png',
    frameWidth: 8,
    frameHeight: 8,
    sheetWidth: 32,
    sheetHeight: 8,
    directions: 1,
    fps: 1,
    animations: { still: { frames: [0], loop: false } },
  },
  sludgeBubble: {
    key: 'sheet-sludge-bubble',
    url: 'assets/sprites/sludge-bubble.png',
    frameWidth: 12,
    frameHeight: 12,
    sheetWidth: 72,
    sheetHeight: 12,
    directions: 1,
    fps: 12,
    animations: { pop: { frames: [0, 1, 2, 3, 4, 5], loop: false } },
  },
  beetleBurst: {
    key: 'sheet-beetle_burst',
    url: 'assets/sprites/beetle_burst.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 48,
    directions: 1,
    fps: 12,
    animations: { burst: { frames: [0, 1, 2, 3], loop: false } },
  },
  // Plątanie brunetki (krok 126): czarne włosie oplata stopy — 0–3 wyrasta, 4–5 trzyma (pętla), 6–7 pęka.
  broomTangle: {
    key: 'sheet-broom-tangle',
    url: 'assets/sprites/broom-tangle.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 48,
    directions: 1,
    fps: 10,
    animations: {
      grow: { frames: [0, 1, 2, 3], loop: false },
      hold: { frames: [4, 5], loop: true, fps: 4 },
      break: { frames: [6, 7], loop: false },
    },
  },
  // Kałuża mydlin (krok 125): 0–5 rośnie (promień = strefa poślizgu), 6–7 połysk w pętli.
  soapPuddle: {
    key: 'sheet-soap-puddle',
    url: 'assets/sprites/soap-puddle.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 96,
    directions: 1,
    fps: 3,
    animations: {
      grow: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      shimmer: { frames: [6, 7], loop: true },
    },
  },
  waterSplash: {
    key: 'sheet-water-splash',
    url: 'assets/sprites/water-splash.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 128,
    sheetHeight: 32,
    directions: 1,
    fps: 12,
    animations: { splash: { frames: [0, 1, 2, 3], loop: false } },
  },
  // Wiadro w locie: 0–3 niebieskie (blondynka), 4–7 czerwone (brunetka), obrót co 90°.
  plasticBucket: {
    key: 'sheet-plastic-bucket',
    url: 'assets/sprites/plastic-bucket.png',
    frameWidth: 24,
    frameHeight: 24,
    sheetWidth: 192,
    sheetHeight: 24,
    directions: 1,
    fps: 16,
    animations: {
      blue: { frames: [0, 1, 2, 3], loop: true },
      red: { frames: [4, 5, 6, 7], loop: true },
    },
  },
  // Winda w północnym murze areny (krok 125): 0 zamknięta, 1–4 drzwi się rozsuwają, 5 otwarta.
  serviceElevator: {
    key: 'sheet-service-elevator',
    url: 'assets/sprites/service-elevator.png',
    frameWidth: 64,
    frameHeight: 64,
    sheetWidth: 384,
    sheetHeight: 64,
    directions: 1,
    fps: 10,
    animations: {
      closed: { frames: [0], loop: false },
      open: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      close: { frames: [5, 4, 3, 2, 1, 0], loop: false },
    },
  },
  // Błysk polerowanej posadzki Lustrzanej komnaty (krok 124, `tools/cleaner_sprites.py`): 4 klatki, bez kierunków.
  polishSparkle: {
    key: 'sheet-polish-sparkle',
    url: 'assets/sprites/polish-sparkle.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 8,
    animations: {
      twinkle: { frames: [0, 1, 2, 3, 2, 1, 0], loop: false },
    },
  },
  // Boss „Sludge King” (bez sprites.json — układ odczytany z obrazu): komórka 96×96, wiersze = 8 kierunków
  // jak wyżej; kolumny 0–3 ruch (kołysanie), 4–7 plucie (w kolumnie 7 wylatuje kula).
  sludgeKing: {
    key: 'sheet-sludge-king',
    url: 'assets/sprites/sludge-king_move-spit.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      move: { frames: [0, 1, 2, 3], loop: true },
      // Czas plucia dopasowujemy do telegrafu ataku — kula wylatuje w chwili wystrzału.
      spit: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  sludgeGlob: {
    key: 'sheet-sludge-king-glob',
    url: 'assets/sprites/sludge-king_glob.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 10,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  // Pajęcze leże (krok 23b, tools/lair_enemies.py): pająk jaskiniowy (Rusher) i nietoperz (Kiter) z falą.
  caveSpider: {
    key: 'sheet-cave-spider',
    url: 'assets/sprites/cave-spider_walk.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
    },
  },
  bat: {
    key: 'sheet-bat',
    url: 'assets/sprites/bat_fly-screech.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
      // Skrzek dopasowany do zamachu (windupMs) — fala wylatuje po ostatniej klatce.
      screech: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Fala: 8 kierunków lotu (wiersze, bez obrotu o dowolny kąt), 4 klatki migotania.
  batWave: {
    key: 'sheet-bat-wave',
    url: 'assets/sprites/bat_wave.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 128,
    sheetHeight: 256,
    directions: 8,
    fps: 10,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  // Wrogowie Grzybni (krok 28b, tools/grove_enemies.py): zarażony pająk (chód), grzybiec (pełzanie + plucie)
  // i jego kula zarodników.
  infectedSpider: {
    key: 'sheet-infected-spider',
    url: 'assets/sprites/infected-spider_walk.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
    },
  },
  fungoid: {
    key: 'sheet-fungoid',
    url: 'assets/sprites/fungoid_walk-spit.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      crawl: { frames: [0, 1, 2, 3], loop: true },
      // Plucie dopasowane do zamachu (windupMs) — kula wylatuje po ostatniej klatce.
      spit: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Wrogowie Cmentarzyska (krok 32b, tools/grave_enemies.py): zarażony (chód + zamach pazurami),
  // siewca (chód + plucie; kula to kula zarodników grzybca).
  zombie: {
    key: 'sheet-zombie',
    url: 'assets/sprites/zombie_walk-claw.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      // Zamach dopasowany do windupMs — cios (skrzyżowane dłonie) w ostatniej klatce.
      claw: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  sower: {
    key: 'sheet-sower',
    url: 'assets/sprites/sower_walk-spit.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      spit: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Baron Dymu (krok 83, tools/smoker_sprites.py): 128×128, 8 kierunków; 0–3 chód, 4–7 smuga dymu (wdech, uniesienie
  // fajki, wydmuch, trzymanie), 8–11 uderzenie brzuchem, 12–15 rzut puszką, 16–19 łyk z puszki (ryk wściekłości).
  smokeBaron: {
    key: 'sheet-smoke-baron',
    url: 'assets/sprites/smoke-baron_walk-puff-slam-throw-drink.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 2560,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      puff: { frames: [4, 5, 6, 7], loop: false },
      slam: { frames: [8, 9, 10, 11], loop: false },
      throw: { frames: [12, 13, 14, 15], loop: false },
      drink: { frames: [16, 17, 18, 19], loop: false },
    },
  },
  // Dog Barona: 80×80, 8 kierunków; 0–3 bieg, 4–7 skok z kłapnięciem (przysiad, wybicie, kłapnięcie, lądowanie).
  blackDog: {
    key: 'sheet-black-dog',
    url: 'assets/sprites/black-dog_run-lunge.png',
    frameWidth: 80,
    frameHeight: 80,
    sheetWidth: 640,
    sheetHeight: 640,
    directions: 8,
    fps: 8,
    animations: {
      run: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      lunge: { frames: [4, 5, 6, 7], loop: false, fps: 6 },
    },
  },
  // Popielniczka palarni (krok 84, tools/smoker_sprites.py): 32×32, jak purchawka — 0–1 spoczynek, 2–3 telegraf, 4–7 wybuch.
  ashtray: {
    key: 'sheet-ashtray',
    url: 'assets/sprites/ashtray.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 256,
    sheetHeight: 32,
    directions: 1,
    fps: 3,
    animations: {
      idle: { frames: [0, 1], loop: true },
      fuse: { frames: [2, 3], loop: true, fps: 14 },
      burst: { frames: [4, 5, 6, 7], loop: false, fps: 12 },
    },
  },
  // Chmura dymu z popielniczki: rozrost (tempo liczy gra z czasu rozrostu) i kłębienie; promienie klatek jak poisonCloud.
  smokeCloud: {
    key: 'sheet-smoke-cloud',
    url: 'assets/sprites/smoke-cloud.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 96,
    directions: 1,
    fps: 3,
    animations: {
      grow: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      swirl: { frames: [6, 7], loop: true },
    },
  },
  // Dziura w murze (krok 84): nakładka na kafel muru; 0 ledwo widoczna rysa, 1–2 pęknięcia, 3 wygryziona dziura.
  wallHole: {
    key: 'sheet-wall-hole',
    url: 'assets/sprites/wall-hole.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 128,
    sheetHeight: 32,
    directions: 1,
    fps: 3,
    animations: { crack: { frames: [0, 1, 2], loop: false }, hole: { frames: [3], loop: false } },
  },
  // Obłok smugi dymu (4 klatki rosnącego kłębu; skalę i przezroczystość ustawia gra) i puszka w locie.
  smokePuff: {
    key: 'sheet-smoke-puff',
    url: 'assets/sprites/smoke-puff.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 128,
    sheetHeight: 32,
    directions: 1,
    fps: 8,
    animations: { grow: { frames: [0, 1, 2, 3], loop: false } },
  },
  energyCan: {
    key: 'sheet-energy-can',
    url: 'assets/sprites/energy-can.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 12,
    animations: { spin: { frames: [0, 1, 2, 3], loop: true } },
  },
  // Śmierć Barona (krok 85, tools/smoker_sprites.py): 128×128, 8 kierunków; 0 ryk agonii, 1–3 ciało osiada i rozlewa się,
  // 4–6 tonie w brązowej plamie, 7 sama plama (zostaje na podłodze).
  smokeBaronDeath: {
    key: 'sheet-smoke-baron-death',
    url: 'assets/sprites/smoke-baron_death.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 1024,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false, fps: 6 },
    },
  },
  // Strażnik Bram (krok 41e, tools/gatekeeper_sprites.py): 96×96, 8 kierunków; 0–3 chód, 4–7 wirowanie
  // łańcuchem, 8–11 uderzenie tarczą (tempo z telegrafu ataku).
  gateWarden: {
    key: 'sheet-gate-warden',
    url: 'assets/sprites/gate-warden_walk-spin-bash.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 1152,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      spin: { frames: [4, 5, 6, 7], loop: false },
      bash: { frames: [8, 9, 10, 11], loop: false },
    },
  },
  // Kat Otchłani (krok 41f, tools/gatekeeper_sprites.py): 96×96, 8 kierunków; 0–3 chód, 4–7 wirowanie,
  // 8–11 uderzenie tarczą, 12–15 rzut hakiem, 16–19 oddech palenisk.
  abyssExecutioner: {
    key: 'sheet-abyss-executioner',
    url: 'assets/sprites/abyss-executioner_walk-spin-bash-hook-kindle.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 1920,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      spin: { frames: [4, 5, 6, 7], loop: false },
      bash: { frames: [8, 9, 10, 11], loop: false },
      hook: { frames: [12, 13, 14, 15], loop: false },
      kindle: { frames: [16, 17, 18, 19], loop: false },
    },
  },
  // Palacz (krok 182, tools/stoker_sprites.py): 96×96, 8 kierunków; 0–3 chód, 4–7 zamach szuflą, 8–11 rzut żarem,
  // 12–15 ruszt (uderzenie w posadzkę), 16–19 buchnięcie pieca na plecach.
  stoker: {
    key: 'sheet-stoker',
    url: 'assets/sprites/stoker_walk-swing-throw-stomp-belch.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 1920,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      swing: { frames: [4, 5, 6, 7], loop: false },
      throw: { frames: [8, 9, 10, 11], loop: false },
      stomp: { frames: [12, 13, 14, 15], loop: false },
      belch: { frames: [16, 17, 18, 19], loop: false },
    },
  },
  // Ruszt w posadzce areny Palacza: 0 tlenie, 1–2 ostrzeżenie (tempo z telegrafu), 3–5 płomienie.
  stokerGrate: {
    key: 'sheet-stoker-grate',
    url: 'assets/sprites/stoker-grate.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 192,
    sheetHeight: 32,
    directions: 1,
    fps: 10,
    animations: {
      idle: { frames: [0], loop: false },
      warn: { frames: [1, 2], loop: false },
      burn: { frames: [3, 4, 5, 4, 3, 4, 5], loop: false },
    },
  },
  // Bryła żaru z szufli Palacza (w locie).
  stokerCoal: {
    key: 'sheet-stoker-coal',
    url: 'assets/sprites/stoker-coal.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 12,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  // Paszcza wielkiego pieca w północnym murze areny Palacza (96×64, migotanie).
  stokerFurnace: {
    key: 'sheet-stoker-furnace',
    url: 'assets/sprites/stoker-furnace.png',
    frameWidth: 96,
    frameHeight: 64,
    sheetWidth: 384,
    sheetHeight: 64,
    directions: 1,
    fps: 6,
    animations: { idle: { frames: [0, 1, 2, 3], loop: true } },
  },
  // Rekwizyty kotłowni Palacza (krok 182a): 0–1 stoły do krojenia, 2 sterta węgla, 3 łańcuch z kajdanami (lico muru).
  stokerProps: {
    key: 'sheet-stoker-props',
    url: 'assets/sprites/stoker-props.png',
    frameWidth: 64,
    frameHeight: 48,
    sheetWidth: 256,
    sheetHeight: 48,
    directions: 1,
    fps: 1,
    animations: { still: { frames: [0], loop: false } },
  },
  // Wrogowie Piekła (krok 41d, tools/infernal_enemies.py): 48×48, 8 kierunków.
  // Ogar: 0–3 bieg, 4 przysiad (zamach), 5–6 lot w skoku, 7 lądowanie / postój po chybieniu.
  hellhound: {
    key: 'sheet-hellhound',
    url: 'assets/sprites/hellhound_run-pounce.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      run: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      crouch: { frames: [4], loop: false },
      leap: { frames: [5, 6], loop: true, fps: 12 },
      land: { frames: [7], loop: false },
    },
  },
  // Zaduch (krok 183, tools/great_ghost_sprites.py): 0–3 unoszenie (kable falują), 4–7 chwyt kablami.
  greatGhost: {
    key: 'sheet-great-ghost',
    url: 'assets/sprites/great-ghost_float-grasp.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      float: { frames: [0, 1, 2, 3], loop: true },
      grasp: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Upiór zasadzek (krok 49, tools/ghost_sprites.py): 0–3 unoszenie, 4–7 chwyt.
  ghost: {
    key: 'sheet-ghost',
    url: 'assets/sprites/ghost_float-grasp.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      float: { frames: [0, 1, 2, 3], loop: true },
      grasp: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Gniazdownicy i ich stworki (kroki 122–122a, tools/brood_sprites.py).
  jellyGreen: jellySheet('green'),
  jellyPale: jellySheet('pale'),
  jellyPink: jellySheet('pink'),
  jellyViolet: jellySheet('violet'),
  jellyEmber: jellySheet('ember'),
  jellyAmber: jellySheet('amber'),
  jellyBlue: jellySheet('blue'),
  jellyRed: jellySheet('red'),
  broodSac: broodSheet('brood-sac', 'birth'),
  grub: broodSheet('grub', 'bite'),
  silkMother: broodSheet('silk-mother', 'birth'),
  hatchling: broodSheet('hatchling', 'bite'),
  puffcap: broodSheet('puffcap', 'birth'),
  sporeling: broodSheet('sporeling', 'bite'),
  necromancer: broodSheet('necromancer', 'birth'),
  crawlingHand: broodSheet('crawling-hand', 'bite'),
  impMother: broodSheet('imp-mother', 'birth'),
  imp: broodSheet('imp', 'bite'),
  hookah: broodSheet('hookah', 'birth'),
  smokeWisp: broodSheet('smoke-wisp', 'bite'),
  // Czyhacze biomów (krok 123) i ich kryjówki: po 3 klatki na biom — spokój, znak, rozbita (klatki ustawiane ręcznie).
  stoneLurker: lurkerSheet('stone-lurker'),
  silkLurker: lurkerSheet('silk-lurker'),
  moundLurker: lurkerSheet('mound-lurker'),
  coffinLurker: lurkerSheet('coffin-lurker'),
  cinderLurker: lurkerSheet('cinder-lurker'),
  barrelLurker: lurkerSheet('barrel-lurker'),
  // Krok U8g (tools/brood_sprites.py, tools/lurker_sprites.py): gniazda, stworki i Czyhacze Lustrzanej komnaty i Ogrodu.
  foamBucket: broodSheet('foam-bucket', 'birth'),
  bubble: broodSheet('bubble', 'bite'),
  toad: broodSheet('toad', 'birth'),
  froglet: broodSheet('froglet', 'bite'),
  glassLurker: lurkerSheet('glass-lurker'),
  thornLurker: lurkerSheet('thorn-lurker'),
  // Wrogowie Lustrzanej komnaty i Ogrodu (krok U8g, tools/upper_enemies.py), komórka 48, 8 kierunków.
  // Polerka: 0–3 jazda, 4 przysiad (telegraf ślizgu), 5–6 ślizg, 7 hamowanie.
  polisher: {
    key: 'sheet-polisher',
    url: 'assets/sprites/polisher_run-skid.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      run: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      crouch: { frames: [4], loop: false },
      skid: { frames: [5, 6], loop: true, fps: 12 },
      land: { frames: [7], loop: false },
    },
  },
  // Spryskiwacz: 0–3 chód, 4–7 psiknięcie (kropla wylatuje po kolumnie 7).
  sprayer: {
    key: 'sheet-sprayer',
    url: 'assets/sprites/sprayer_walk-spray.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      spray: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Strach na wróble: 0–3 chód, 4–7 zamach sierpem (uderzenie w 6).
  scarecrow: {
    key: 'sheet-scarecrow',
    url: 'assets/sprites/scarecrow_walk-swing.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      swing: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Sowa: 0–3 lot, 4–7 rzut piórami.
  owl: {
    key: 'sheet-owl',
    url: 'assets/sprites/owl_fly-throw.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
      throw: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  chlorineDrop: {
    key: 'sheet-chlorine-drop',
    url: 'assets/sprites/chlorine-drop.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 8,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  owlFeather: {
    key: 'sheet-owl-feather',
    url: 'assets/sprites/owl-feather.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 128,
    directions: 8,
    fps: 10,
    animations: { fly: { frames: [0, 1, 2, 3], loop: true } },
  },
  lurkerHideouts: {
    key: 'sheet-lurker-hideouts',
    url: 'assets/sprites/lurker-hideouts.png',
    frameWidth: 32,
    frameHeight: 48,
    sheetWidth: 768,
    sheetHeight: 48,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {},
  },
  // Kultysta: 0–3 chód, 4–7 rzut (bomba wylatuje po kolumnie 7).
  cultist: {
    key: 'sheet-cultist',
    url: 'assets/sprites/cultist_walk-throw.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      idle: { frames: [0], loop: false },
      throw: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Bomba smolna kultysty: bez obrotu, iskra lontu migocze.
  tarBomb: {
    key: 'sheet-tar-bomb',
    url: 'assets/sprites/tar-bomb.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 10,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  sporeBall: {
    key: 'sheet-spore-ball',
    url: 'assets/sprites/spore-ball.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 8,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  // Boss „Matka Pająków” (krok 20b, tools/spider_sprites.py): komórka 96×96, 8 kierunków;
  // kolumny 0–3 chód, 4–7 złożenie pajączka (wylęga się 30 px za pivotem w kolumnie 7).
  spiderQueen: {
    key: 'sheet-spider-queen',
    url: 'assets/sprites/spider-queen_move-birth-lash.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 1152,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      // Czas złożenia dopasowujemy do wylęgu z planu ataku — pajączek pojawia się na ostatniej klatce.
      birth: { frames: [4, 5, 6, 7], loop: false },
      // Krok 27: smagnięcie przednimi nogami — zamach, uniesienie, cios; ostatnia klatka w chwili uderzenia.
      lash: { frames: [8, 9, 10, 11], loop: false },
    },
  },
  // Śmierć Matki Pająków (krok 24, tools/spider_sprites.py): 96×96, 8 kierunków (zostaje kierunek z chwili
  // śmierci); 0 wzdrygnięcie, 1–3 podkulanie nóg, 4 pęknięte jaja, 5–7 rozpad w posokę. Potem plama `splat`.
  spiderQueenDeath: {
    key: 'sheet-spider-queen-death',
    url: 'assets/sprites/spider-queen_death.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      // 8 klatek w 8 kl./s = 1 s, bez pętli.
      die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false, fps: 8 },
    },
  },
  // Krok U6: błysk pazurów smagnięcia Matki Pająków (tools/spider_sprites.py): 64×64, 8 kierunków; 0 wejście,
  // 1 pełne cięcie, 2 gaśnięcie, 3 krople jadu. Komórka leży przed królową, przód = kierunek ciosu.
  spiderQueenLashFx: {
    key: 'sheet-spider-queen-lash-fx',
    url: 'assets/sprites/spider-queen_lash-fx.png',
    frameWidth: 64,
    frameHeight: 64,
    sheetWidth: 256,
    sheetHeight: 512,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      slash: { frames: [0, 1, 2, 3], loop: false, fps: 10 },
    },
  },
  // Krok U6: śmierć Grzybowego Pożeracza (tools/devourer_sprites.py): 96×96, 8 kierunków; 0 konwulsja i ryk,
  // 1 kula puchnie, 2 pęka — ciała odpadają, 3–5 osiada w kałuży, 6 ostatni wydech zarodników, 7 sterta (zostaje).
  fungalDevourerDeath: {
    key: 'sheet-fungal-devourer-death',
    url: 'assets/sprites/fungal-devourer_death.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false, fps: 7 },
    },
  },
  // Krok U6: śmierć Palacza (tools/stoker_sprites.py): 96×96, 8 kierunków; 0 cios, 1 szufla wypada, 2 kolana,
  // drzwiczki na posadzce, 3 ostatnie buchnięcie pieca, 4 upadek, 5–6 żar stygnie, 7 zwłoki (zostają).
  stokerDeath: {
    key: 'sheet-stoker-death',
    url: 'assets/sprites/stoker_death.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false, fps: 7 },
    },
  },
  // Śmierć Króla Pająków (krok 40, tools/king_sprites.py): 128×128, 8 kierunków; 0 wzdrygnięcie z rozbłyskiem
  // bulw, 1–3 podkulanie łap i opadanie kos, 4 pęknięte bulwy (zarodniki), 5–7 rozpad w kałużę soku. Potem `splat`.
  spiderKingDeath: {
    key: 'sheet-spider-king-death',
    url: 'assets/sprites/spider-king_death.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 1024,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false, fps: 8 },
    },
  },
  // Śmierć Strażnika (krok 40, tools/sludge_death.py): 96×96, 8 kierunków; 0 ryk agonii, 1–3 ciało osiada,
  // 4–6 tonie w kałuży szlamu, 7 sama kałuża. Potem `slime`.
  sludgeKingDeath: {
    key: 'sheet-sludge-king-death',
    url: 'assets/sprites/sludge-king_death.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      die: { frames: [0, 1, 2, 3, 4, 5, 6, 7], loop: false, fps: 8 },
    },
  },
  // Sieć rzucona przez Matkę Pająków (krok 25, tools/lair_enemies.py): 128×128; 0–5 rozrost (promienie
  // klatek = startRadius → maxRadius z bossConfig.web), 6–7 błysk kropli przy pełnym rozmiarze.
  bossWeb: {
    key: 'sheet-boss-web',
    url: 'assets/sprites/boss-web.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 1024,
    sheetHeight: 128,
    directions: 1,
    fps: 3,
    animations: {
      // Tempo rozrostu ustawia gra tak, by trwał spreadMs (6 klatek).
      grow: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      shimmer: { frames: [6, 7], loop: true },
    },
  },
  // Grzybowy Pożeracz (krok 39, tools/devourer_sprites.py, wygląd z paczki właściciela): 96×96, 8 kierunków;
  // 0–3 szuranie, 4–7 pożarcie (kłapnięcie w 6), 8–11 karmienie kokonem (leczenie w 11), 12–15 zamach łapami.
  // Krok 184: kula zlepiona z ciał z kończynami i paszczą; 24–27 chwyt kończynami.
  fungalDevourer: {
    key: 'sheet-fungal-devourer',
    url: 'assets/sprites/fungal-devourer.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 2688,
    sheetHeight: 768,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      // Kąsanie: dłuższy telegraf (czaszka pęka), kłapnięcie na ostatniej klatce — w chwili trafienia.
      bite: { frames: [4, 4, 5, 6], loop: false },
      // Zew spiżarni: rozdarta głowa ryczy, sok jaśnieje.
      roar: { frames: [4, 5, 5, 5], loop: false },
      // Uczta: strzępki do kokonu, chwyt, głowa w kokonie, przełknięcie (leczenie) na końcu.
      feed: { frames: [8, 9, 10, 11], loop: false },
      // Zamach łapami (cios Cleave): uderzenie na ostatniej klatce.
      smash: { frames: [12, 13, 14, 15], loop: false },
      // Wyrzut zarodników (krok 111): odchylenie, nabrzmienie, strąk w paszczy, chmura zarodników przy wyrzucie.
      spit: { frames: [16, 17, 18, 19], loop: false },
      // Skok (krok 111): przysiad, głęboki przysiad, wybicie; lot trzyma ostatnią klatkę do lądowania.
      leap: { frames: [20, 21, 22, 23], loop: false },
      // Chwyt kończynami (krok 184): zamach, wyrzut rąk, chwyt, wciągnięcie do paszczy.
      grab: { frames: [24, 25, 26, 27], loop: false },
    },
  },
  // Ręka chwytu Pożeracza w locie (krok 184): 24×24, dłoń na północ; 0–1 otwarta, 2–3 zaciśnięta.
  devourerHand: {
    key: 'sheet-devourer-hand',
    url: 'assets/sprites/devourer-hand.png',
    frameWidth: 24,
    frameHeight: 24,
    sheetWidth: 96,
    sheetHeight: 24,
    directions: 1,
    fps: 10,
    animations: {
      reach: { frames: [0, 1], loop: true },
      grip: { frames: [2, 3], loop: true },
    },
  },
  // Płat grzybów ze śladu Pożeracza (krok 111, tools/devourer_sprites.py): 48×48; 0–5 rozrost (promień 6→18 px
  // = bossConfig.FUNGAL_DEVOURER.trail.patch), 6–7 puls soku, 8–9 więdnięcie przed zniknięciem.
  mushroomTrail: {
    key: 'sheet-mushroom-trail',
    url: 'assets/sprites/mushroom-trail.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 480,
    sheetHeight: 48,
    directions: 1,
    fps: 3,
    animations: {
      grow: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      shimmer: { frames: [6, 7], loop: true },
      wither: { frames: [8, 9], loop: false },
    },
  },
  // Strąk zarodników Pożeracza w locie (krok 111): 24×24, puls.
  sporePod: {
    key: 'sheet-spore-pod',
    url: 'assets/sprites/spore-pod.png',
    frameWidth: 24,
    frameHeight: 24,
    sheetWidth: 96,
    sheetHeight: 24,
    directions: 1,
    fps: 10,
    animations: {
      fly: { frames: [0, 1, 2, 3], loop: true },
    },
  },
  // Kokon spiżarni (krok 39, tools/devourer_sprites.py): 48×48, wiersze = 3 warianty (twarz, dłoń, skulone ciało).
  devourerCocoon: {
    key: 'sheet-devourer-cocoon',
    url: 'assets/sprites/devourer-cocoon.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 672,
    sheetHeight: 144,
    directions: 3,
    fps: 3,
    animations: {
      idle: { frames: [0, 1, 2, 3], loop: true },
      // Zjedzony przez Pożeracza; ostatnia klatka (ogryziona łupina) zostaje na podłodze.
      eaten: { frames: [4, 5, 6, 7], loop: false, fps: 8 },
      shake: { frames: [8, 9], loop: true, fps: 14 },
      // Rozdarty od środka — wychodzi zarażony; pusty oplot zostaje.
      tear: { frames: [10, 11, 12, 13], loop: false, fps: 10 },
    },
  },
  // Efekty Pożeracza (krok 39): wiersz 0 krew (trafienie gracza), wiersz 1 sok (leczenie bossa).
  fungalFx: {
    key: 'sheet-fungal-fx',
    url: 'assets/sprites/fungal-fx.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 96,
    directions: 2,
    fps: 10,
    animations: {
      burst: { frames: [0, 1, 2, 3], loop: false },
    },
  },
  // Naklejki sali tronowej (krok 39): kałuża krwi, rozbryzg, ślad wleczenia, grzybnia, kałuża soku, krata.
  throneDecals: {
    key: 'sheet-throne-decals',
    url: 'assets/sprites/throne-decals.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 288,
    sheetHeight: 48,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {},
  },
  // Król Pająków (krok 29, tools/king_sprites.py): 128×128, 8 kierunków; 0–3 chód na dwóch grubych łapach,
  // 4–7 atak (zamach, sztylety lewe, prawe, uderzenie kosami — ostatnia klatka w chwili uderzenia).
  spiderKing: {
    key: 'sheet-spider-king',
    url: 'assets/sprites/spider-king_walk-stab.png',
    frameWidth: 128,
    frameHeight: 128,
    sheetWidth: 1024,
    sheetHeight: 1024,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      walk: { frames: [0, 1, 2, 3], loop: true },
      stab: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  // Płat trującej grzybni Króla (krok 29, tools/grove_enemies.py): 96×96; 0–5 rozrost (promienie 14→40 px
  // = bossConfig.SPIDER_KING.bloom), 6–7 pulsowanie bulw.
  myceliumPatch: {
    key: 'sheet-mycelium-patch',
    url: 'assets/sprites/mycelium-patch.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 96,
    directions: 1,
    fps: 3,
    animations: {
      grow: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      shimmer: { frames: [6, 7], loop: true },
    },
  },
  webBall: {
    key: 'sheet-web-ball',
    url: 'assets/sprites/web-ball.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 64,
    sheetHeight: 16,
    directions: 1,
    fps: 12,
    animations: { spin: { frames: [0, 1, 2, 3], loop: true } },
  },
  // Pajączek-kamikaze: 48×48, 8 kierunków; 0–3 bieg, 4–7 zapłon (telegraf wybuchu, bez pętli).
  spiderling: {
    key: 'sheet-spiderling',
    url: 'assets/sprites/spiderling_walk-prime.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 384,
    sheetHeight: 384,
    directions: 8,
    fps: SPRITE_FPS,
    animations: {
      run: { frames: [0, 1, 2, 3], loop: true },
      prime: { frames: [4, 5, 6, 7], loop: false },
    },
  },
  spiderlingBurst: {
    key: 'sheet-spiderling-burst',
    url: 'assets/sprites/spiderling_burst.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 192,
    sheetHeight: 48,
    directions: 1,
    // Wybuch szybszy niż chód: 4 klatki w ok. 330 ms.
    fps: 12,
    animations: {
      burst: { frames: [0, 1, 2, 3], loop: false },
    },
  },
  // Kokon leża (krok 23d, tools/lair_enemies.py): 32×32, bez kierunków.
  cocoon: {
    key: 'sheet-cocoon',
    url: 'assets/sprites/cocoon.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 256,
    sheetHeight: 32,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      idle: { frames: [0, 1], loop: true },
      // Telegraf (300 ms) i rozdarcie szybciej niż spoczynek, żeby zmieściły się w czasie gry.
      fuse: { frames: [2, 3], loop: true, fps: 14 },
      burst: { frames: [4, 5, 6, 7], loop: false, fps: 12 },
    },
  },
  // Kokon skarbu ukrytej komnaty: od kroku U4f własny model 2x (prośba właściciela, tools/spider_vault_sprites.py) —
  // jajo z jedwabiu w złotych taśmach, tętniący złoty szew, złoto widoczne przez rozdarcie oplotu.
  treasureCocoon: {
    key: 'sheet-treasure-cocoon',
    url: 'assets/sprites/vault/vault-cocoon.png',
    frameWidth: 64,
    frameHeight: 64,
    sheetWidth: 512,
    sheetHeight: 64,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      // Błysk wędruje po oplocie wolniej niż puls zwykłego kokonu.
      idle: { frames: [0, 1, 2, 3], loop: true, fps: 3 },
      burst: { frames: [4, 5, 6, 7], loop: false, fps: 12 },
    },
  },
  // Purchawka Grzybni (krok 28c, tools/grove_enemies.py): 32×32, bez kierunków.
  puffball: {
    key: 'sheet-puffball',
    url: 'assets/sprites/puffball.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 256,
    sheetHeight: 32,
    directions: 1,
    fps: 3,
    animations: {
      idle: { frames: [0, 1], loop: true },
      // Telegraf (500 ms): szybkie drżenie; pęknięcie w ok. 330 ms, ostatnia klatka (skórka) zostaje.
      fuse: { frames: [2, 3], loop: true, fps: 14 },
      burst: { frames: [4, 5, 6, 7], loop: false, fps: 12 },
    },
  },
  // Pułapki ruin (krok 48, tools/ruins_props.py): 32×32 (kafel), bez kierunków.
  ruinsTraps: {
    key: 'sheet-ruins-traps',
    url: 'assets/sprites/ruins-traps.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 288,
    sheetHeight: 32,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      spikeDown: { frames: [0], loop: false },
      // Ostrzeżenie: płyta drży (szybko).
      spikeWarn: { frames: [1, 2], loop: true, fps: 14 },
      spikeUp: { frames: [3, 4], loop: false, fps: 16 },
      plate: { frames: [5], loop: false },
      platePressed: { frames: [6], loop: false },
      shooter: { frames: [7], loop: false },
      shooterArmed: { frames: [8], loop: false },
    },
  },
  // Urny i skrzynie ruin (krok 48): 0–2 całe, 3–5 szczątki (trwały ślad).
  ruinsBreakables: {
    key: 'sheet-ruins-breakables',
    url: 'assets/sprites/ruins-breakables.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 192,
    sheetHeight: 32,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      urn0: { frames: [0], loop: false },
      urn1: { frames: [1], loop: false },
      crate: { frames: [2], loop: false },
      urn0Broken: { frames: [3], loop: false },
      urn1Broken: { frames: [4], loop: false },
      crateBroken: { frames: [5], loop: false },
    },
  },
  // Strzałka pułapki (krok 48): grot w prawo, obracana o 90°.
  dart: {
    key: 'sheet-dart',
    url: 'assets/sprites/dart.png',
    frameWidth: 16,
    frameHeight: 16,
    sheetWidth: 16,
    sheetHeight: 16,
    directions: 1,
    fps: SPRITE_FPS,
    animations: { fly: { frames: [0], loop: false } },
  },
  // Palenisko Piekła (krok 41b, tools/brazier_sprites.py): 48×48, bez kierunków; 0–3 tlenie, 4–7 ostrzeżenie
  // (tempo z czasu ostrzeżenia), 8–11 buchnięcie (tempo z czasu buchnięcia).
  brazier: {
    key: 'sheet-brazier',
    url: 'assets/sprites/brazier.png',
    frameWidth: 48,
    frameHeight: 48,
    sheetWidth: 576,
    sheetHeight: 48,
    directions: 1,
    fps: SPRITE_FPS,
    animations: {
      idle: { frames: [0, 1, 2, 3], loop: true },
      warn: { frames: [4, 5, 6, 7], loop: false },
      burst: { frames: [8, 9, 10, 11], loop: true },
    },
  },
  // Trująca chmura purchawki (krok 28c): rozrost (tempo liczy gra z czasu rozrostu) i kłębienie.
  poisonCloud: {
    key: 'sheet-poison-cloud',
    url: 'assets/sprites/poison-cloud.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 768,
    sheetHeight: 96,
    directions: 1,
    fps: 3,
    animations: {
      grow: { frames: [0, 1, 2, 3, 4, 5], loop: false },
      swirl: { frames: [6, 7], loop: true },
    },
  },
  // Wyrzut zarodników przy pęknięciu purchawki (krok 173, tools/poison_sprites.py): błysk i pierścień kropel do r 30.
  sporeBurst: {
    key: 'sheet-spore-burst',
    url: 'assets/sprites/spore-burst.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 480,
    sheetHeight: 96,
    directions: 1,
    fps: 13,
    animations: { burst: { frames: [0, 1, 2, 3, 4], loop: false } },
  },
  // Skażona posadzka pod chmurą purchawki (krok 173): dokładny zasięg trucizny (r 30), gra rysuje ją półprzezroczyście.
  poisonStain: {
    key: 'sheet-poison-stain',
    url: 'assets/sprites/poison-stain.png',
    frameWidth: 96,
    frameHeight: 96,
    sheetWidth: 96,
    sheetHeight: 96,
    directions: 1,
    fps: 1,
    animations: { still: { frames: [0], loop: false } },
  },
  // Lepkie pajęczyny leża (krok 23e, tools/lair_enemies.py): 1×1 i 2×2 kafle; błysk wędruje po kroplach kleju.
  stickyWebSmall: {
    key: 'sheet-sticky-web-small',
    url: 'assets/sprites/sticky-web_small.png',
    frameWidth: 32,
    frameHeight: 32,
    sheetWidth: 128,
    sheetHeight: 32,
    directions: 1,
    fps: 3,
    animations: { shimmer: { frames: [0, 1, 2, 3], loop: true } },
  },
  stickyWebLarge: {
    key: 'sheet-sticky-web-large',
    url: 'assets/sprites/sticky-web_large.png',
    frameWidth: 64,
    frameHeight: 64,
    sheetWidth: 256,
    sheetHeight: 64,
    directions: 1,
    fps: 3,
    animations: { shimmer: { frames: [0, 1, 2, 3], loop: true } },
  },
} as const satisfies Readonly<Record<string, SpriteSheetDef>>;

export type SpriteSheetId = keyof typeof SPRITE_SHEETS;

/** Jak wygląda każdy archetyp wroga: arkusz oraz animacja ruchu i (opcjonalnie) ataku. */
export interface EnemyVisual {
  readonly sheet: SpriteSheetId;
  /** Animacja w ruchu (dla maga: unoszenie, także w miejscu). */
  readonly move: string;
  /** Animacja w miejscu; brak = `move` gra zawsze. */
  readonly idle?: string;
  /** Animacja zamachu ataku (dopasowana czasem do windupMs). */
  readonly attack?: string;
  /** Ogar (krok 41d): lot w skoku i lądowanie (także postój po chybionym skoku). */
  readonly leap?: string;
  readonly land?: string;
  /**
   * Cień pod postacią chodzącą, rysowany przez silnik (STYLEGUIDE §6). Brak = postać ma własny
   * cień w sprite'cie (lewitujący mag) albo podstawę z kałuży (boss). Wymiary i przesunięcie w px.
   */
  readonly groundShadow?: { readonly width: number; readonly height: number; readonly offsetX: number; readonly offsetY: number };
  /** Rysowany nad warstwą mroku — świeci w ciemności (upiór, krok 49). */
  readonly aboveDarkness?: boolean;
}

/** Cień pod postaciami 32 px (bohater, Rusher): lekko w dół, jak światło z północy. */
const WALKER_SHADOW = { width: 22, height: 12, offsetX: 1, offsetY: 4 } as const;

function nestVisual(sheet: SpriteSheetId): EnemyVisual {
  return { sheet, move: 'crawl', attack: 'birth', groundShadow: { width: 24, height: 10, offsetX: 0, offsetY: 5 } };
}

function lurkerVisual(sheet: SpriteSheetId): EnemyVisual {
  return { sheet, move: 'walk', attack: 'slash', leap: 'slash', groundShadow: WALKER_SHADOW };
}

function broodlingVisual(sheet: SpriteSheetId): EnemyVisual {
  return { sheet, move: 'crawl', attack: 'bite', groundShadow: { width: 12, height: 6, offsetX: 0, offsetY: 3 } };
}

function jellyVisual(sheet: SpriteSheetId): EnemyVisual {
  return { sheet, move: 'crawl', attack: 'slam' };
}

/** Galareta (krok 246): wypiętrzenie, głębia śpiącej (na posadzce) i tej z bohaterem w środku (nad nim, prześwituje). */
export const JELLY_VISUAL = {
  sleep: 'sleep',
  rise: 'rise',
  dormantDepth: RENDER_DEPTH.floorHazard + 0.05,
  engulfDepth: RENDER_DEPTH.player + 0.2,
  engulfAlpha: 0.6,
} as const;

/** Wygląd każdego wariantu wroga (krok 23b: warianty biomów). */
export const ENEMY_VISUALS: Readonly<Record<EnemyVariant, EnemyVisual>> = {
  [EnemyVariant.TrashcanMan]: { sheet: 'trashcanMan', move: 'walk', idle: 'idle', groundShadow: WALKER_SHADOW },
  [EnemyVariant.DemonMage]: { sheet: 'demonMage', move: 'float', attack: 'cast' },
  [EnemyVariant.CaveSpider]: { sheet: 'caveSpider', move: 'walk', idle: 'idle', groundShadow: WALKER_SHADOW },
  // Nietoperz lata: cień od silnika mniejszy i dalej pod nim.
  [EnemyVariant.Bat]: { sheet: 'bat', move: 'fly', attack: 'screech', groundShadow: { width: 14, height: 6, offsetX: 0, offsetY: 12 } },
  [EnemyVariant.InfectedSpider]: { sheet: 'infectedSpider', move: 'walk', idle: 'idle', groundShadow: WALKER_SHADOW },
  // Grzybiec pełznie przy ziemi: szeroki, płaski cień pod kapeluszem.
  [EnemyVariant.Fungoid]: { sheet: 'fungoid', move: 'crawl', attack: 'spit', groundShadow: { width: 20, height: 8, offsetX: 0, offsetY: 3 } },
  [EnemyVariant.Zombie]: { sheet: 'zombie', move: 'walk', idle: 'idle', attack: 'claw', groundShadow: WALKER_SHADOW },
  [EnemyVariant.Sower]: { sheet: 'sower', move: 'walk', attack: 'spit', groundShadow: WALKER_SHADOW },
  // Wielki dog (krok 84): bieg, zamach to klatki skoku z kłapnięciem; cień większy niż u Rushera.
  [EnemyVariant.BlackDog]: {
    sheet: 'blackDog',
    move: 'run',
    idle: 'idle',
    attack: 'lunge',
    groundShadow: { width: 26, height: 10, offsetX: 0, offsetY: 8 },
  },
  [EnemyVariant.Hellhound]: {
    sheet: 'hellhound',
    move: 'run',
    idle: 'idle',
    attack: 'crouch',
    leap: 'leap',
    land: 'land',
    groundShadow: WALKER_SHADOW,
  },
  [EnemyVariant.Cultist]: { sheet: 'cultist', move: 'walk', idle: 'idle', attack: 'throw', groundShadow: WALKER_SHADOW },
  // Upiór unosi się nad posadzką — bez cienia (krok 49).
  [EnemyVariant.Ghost]: { sheet: 'ghost', move: 'float', attack: 'grasp', aboveDarkness: true },
  [EnemyVariant.GreatGhost]: { sheet: 'greatGhost', move: 'float', attack: 'grasp', aboveDarkness: true },
  // Gniazdownicy i stworki (kroki 122–122a) pełzną przy ziemi: płaskie cienie.
  // Galarety (krok 246): płaska kałuża bez cienia od silnika (ma ciemniejszy brzeg).
  [EnemyVariant.GreenJelly]: jellyVisual('jellyGreen'),
  [EnemyVariant.PaleJelly]: jellyVisual('jellyPale'),
  [EnemyVariant.PinkJelly]: jellyVisual('jellyPink'),
  [EnemyVariant.VioletJelly]: jellyVisual('jellyViolet'),
  [EnemyVariant.EmberJelly]: jellyVisual('jellyEmber'),
  [EnemyVariant.AmberJelly]: jellyVisual('jellyAmber'),
  [EnemyVariant.BlueJelly]: jellyVisual('jellyBlue'),
  [EnemyVariant.RedJelly]: jellyVisual('jellyRed'),
  [EnemyVariant.BroodSac]: nestVisual('broodSac'),
  [EnemyVariant.Grub]: broodlingVisual('grub'),
  [EnemyVariant.SilkMother]: nestVisual('silkMother'),
  [EnemyVariant.Hatchling]: broodlingVisual('hatchling'),
  [EnemyVariant.Puffcap]: nestVisual('puffcap'),
  [EnemyVariant.Sporeling]: broodlingVisual('sporeling'),
  [EnemyVariant.Necromancer]: nestVisual('necromancer'),
  [EnemyVariant.CrawlingHand]: broodlingVisual('crawlingHand'),
  [EnemyVariant.ImpMother]: nestVisual('impMother'),
  [EnemyVariant.Imp]: broodlingVisual('imp'),
  [EnemyVariant.Hookah]: nestVisual('hookah'),
  [EnemyVariant.SmokeWisp]: broodlingVisual('smokeWisp'),
  // Czyhacze (krok 123): skok z kryjówki gra animację cięcia.
  [EnemyVariant.StoneLurker]: lurkerVisual('stoneLurker'),
  [EnemyVariant.SilkLurker]: lurkerVisual('silkLurker'),
  [EnemyVariant.MoundLurker]: lurkerVisual('moundLurker'),
  [EnemyVariant.CoffinLurker]: lurkerVisual('coffinLurker'),
  [EnemyVariant.CinderLurker]: lurkerVisual('cinderLurker'),
  [EnemyVariant.BarrelLurker]: lurkerVisual('barrelLurker'),
  // Krok U8g: Lustrzana komnata i Bociani Ogród.
  [EnemyVariant.Polisher]: {
    sheet: 'polisher',
    move: 'run',
    idle: 'idle',
    attack: 'crouch',
    leap: 'skid',
    land: 'land',
    groundShadow: { width: 24, height: 10, offsetX: 0, offsetY: 6 },
  },
  [EnemyVariant.Sprayer]: { sheet: 'sprayer', move: 'walk', idle: 'idle', attack: 'spray', groundShadow: WALKER_SHADOW },
  [EnemyVariant.FoamBucket]: nestVisual('foamBucket'),
  [EnemyVariant.Bubble]: broodlingVisual('bubble'),
  [EnemyVariant.GlassLurker]: lurkerVisual('glassLurker'),
  [EnemyVariant.Scarecrow]: { sheet: 'scarecrow', move: 'walk', idle: 'idle', attack: 'swing', groundShadow: WALKER_SHADOW },
  // Sowa lata jak nietoperz: cień mniejszy i dalej pod nią.
  [EnemyVariant.Owl]: { sheet: 'owl', move: 'fly', attack: 'throw', groundShadow: { width: 14, height: 6, offsetX: 0, offsetY: 12 } },
  [EnemyVariant.Toad]: nestVisual('toad'),
  [EnemyVariant.Froglet]: broodlingVisual('froglet'),
  [EnemyVariant.ThornLurker]: lurkerVisual('thornLurker'),
};

/**
 * Kryjówka Czyhacza (krok 123): grupa 3 klatek arkusza `lurkerHideouts` dla wariantu, drganie przy znaku i ostrzeżeniu (px),
 * czerwony błysk przy ostrzeżeniu. Dół klatki stoi na dole kafla pod murem.
 */
export const LURKER_HIDEOUT_VISUAL = {
  sheet: 'lurkerHideouts',
  rows: {
    [EnemyVariant.StoneLurker]: 0,
    [EnemyVariant.SilkLurker]: 1,
    [EnemyVariant.MoundLurker]: 2,
    [EnemyVariant.CoffinLurker]: 3,
    [EnemyVariant.CinderLurker]: 4,
    [EnemyVariant.BarrelLurker]: 5,
    [EnemyVariant.GlassLurker]: 6,
    [EnemyVariant.ThornLurker]: 7,
  } as Partial<Record<EnemyVariant, number>>,
  columns: 3,
  tellJitter: 1,
  warnJitter: 2,
  warnTint: 0xff6a5a,
  /** Ślepia błyskają co tyle ms w trakcie ostrzeżenia. */
  warnFlashMs: 90,
} as const;

/** Upiór (krok 49): świeci nad mrokiem; przezroczystość cielesny/bezcielesny; wynurzanie się przy pojawieniu. */
/**
 * Ektoplazma upiorów (krok 183a, ocena właściciela: „niech bije od nich ektoplazma, żywe jak lampki w Grzybni”):
 * pulsująca poświata ADD pod duchem i kapiące kropelki (`effects/Ectoplasm.ts`).
 */
export const ECTOPLASM_VISUAL = {
  tint: 0x5fffd0,
  /** Promień poświaty w promieniach ciała ducha. */
  haloScale: 3.6,
  haloAlpha: 0.7,
  /** Pulsowanie: okres i głębokość (jak lampki Grzybni). */
  pulseMs: 1400,
  pulseDepth: 0.35,
  drip: { frequencyMs: 170, lifespanMs: { min: 450, max: 900 }, fallSpeed: { min: 6, max: 22 }, alpha: 0.9 },
} as const;

export const GHOST_VISUAL = {
  solidAlpha: 0.9,
  phasedAlpha: 0.28,
  /** Wynurzanie: od tej alfy do pełnej przez czas `riseMs` z konfiguracji zasadzki. */
  riseFromAlpha: 0,
} as const;

/**
 * Rzuty łukiem (krok 41d): wygląd bomby, start przed rzucającym i wysokość łuku (wizualnie — bomba unosi się
 * nad swoim cieniem). Ogień na podłodze rysuje silnik (`effects/FirePatchRenderer.ts`, `FIRE_PATCH_VISUAL`).
 */
export const LOB_VISUALS: Readonly<Partial<Record<EnemyVariant, { readonly sheet: SpriteSheetId; readonly animation: string; readonly forwardOffset: number; readonly arcHeight: number }>>> = {
  [EnemyVariant.Cultist]: { sheet: 'tarBomb', animation: 'fly', forwardOffset: 12, arcHeight: 28 },
};

/**
 * Płonące plamy na podłodze (krok 114, zamiast dwóch rozmytych kół). Brzeg plamy to dokładny zasięg parzenia
 * (stopy bohatera): wypalona podłoga w całym kole, na brzegu najciemniejszy ton rampy ognia (bez czarnego obrysu,
 * §6b), w środku jasny żar i języki ognia. Smuga z nachodzących plam ma jeden obrys sumy kół.
 * Klatki skokowo co `frameMs` (6 kl./s); rozbłysk przy zapłonie, brzeg miga przed zgaśnięciem (parzy do końca).
 */
export const FIRE_PATCH_VISUAL = {
  /** Wypalona podłoga pod ogniem (zwykłe mieszanie): ciemna plama dokładnie w zasięgu. */
  char: { color: 0x200a06, alpha: 0.6 },
  /**
   * Obrys z pikseli (krok 176, zamiast gładkiej kreski 2 px): w samym brzegu zasięgu pas żarzących się węgli
   * (`ember` px; każdy węgiel mieni się w rampie ognia we własnym takcie), tuż za brzegiem ciemna skorupa
   * wypalonej posadzki (`crust` px — jak ciemny obrys telegrafów: styk to dokładny zasięg), w głąb plamy
   * rozproszona poświata żaru (`glow` px, Bayer). Kształt liczy `systems/FirePatchRim.ts`.
   */
  rim: {
    shape: { crust: 1, ember: 2, glow: 4 },
    crust: { color: 0x120504, alpha: 0.85 },
    /** Zewnętrzny piksel pasa: ciemniejsze węgle; wewnętrzny: jaśniejsze. */
    outerRamp: [0x7a1408, 0xb8240e, 0xd8481a, 0xb8240e],
    innerRamp: [0xd8481a, 0xf07a26, 0xffb648, 0xf07a26],
    emberAlpha: 0.95,
    glow: { color: 0xd8481a, alpha: 0.4 },
    /** Co ile klatek ognia węgiel zmienia ton (każdy we własnej fazie). */
    glimmerFrames: 2,
  },
  body: { color: 0xa82010, alpha: 0.4 },
  /**
   * Żar w środku: mała plama ma jedną kulę (`smallScale` promienia), duża (od `bigRadius`) kilka kul w różnych
   * miejscach — nachodzące się świecą jaśniej, kształt ognia jest nieregularny i drga o piksel co klatkę.
   */
  core: { color: 0xe0661c, alpha: 0.45, smallScale: 0.4, bigRadius: 14, blobsPerRadius: 1 / 8, maxBlobs: 4, blobScale: [0.28, 0.42], spread: 0.4 },
  /** Żyła żaru między nachodzącymi plamami smugi (grubość jako ułamek promienia) — smuga jest ciągła, nie z koralików. */
  vein: { scale: 0.6, alpha: 0.35 },
  hot: { color: 0xffd86a, alpha: 0.85 },
  frameMs: 166,
  /** Rozbłysk przy zapłonie: całe koło jasne przez tyle ms. */
  igniteMs: 120,
  igniteAlpha: 0.55,
  /** Dogasanie: przez ostatnie tyle ms bez języków ognia, brzeg miga (plama nadal parzy). */
  dyingMs: 500,
  dyingBlinkMs: 83,
  dyingEdgeAlpha: 0.35,
  /** Języki ognia (podstawa w środkowej części koła, czubek nie wychodzi za brzeg); wysokość rośnie z plamą. */
  tongues: { perRadius: 1 / 5, max: 6, maxHeight: 10, heightPerRadius: 0.6, spread: 0.6 },
  /** Iskry: piksele wznoszące się nad żarem (`rise` px na klatkę przez `lifeFrames` klatek), zawsze w kole. */
  sparks: { perRadius: 1 / 6, max: 4, rise: 2, lifeFrames: 3 },
} as const;

/**
 * Pocisk wariantu strzelającego: arkusz, animacja, przesunięcie startu przed strzelca (px)
 * i czy arkusz ma wiersze kierunków lotu (fala nietoperza).
 */
export interface EnemyProjectileVisual {
  readonly sheet: SpriteSheetId;
  readonly animation: string;
  readonly forwardOffset: number;
  readonly directional: boolean;
}

export const PLAYER_VISUAL = {
  sheet: 'barbarian',
  move: 'walk',
  idle: 'idle',
  attack: 'attack',
  groundShadow: WALKER_SHADOW,
} as const satisfies EnemyVisual;

/**
 * Krok U5a: postacie 2.0 (STYLEGUIDE §13.9) — nowe arkusze z bezruchem, trafieniem, dashem i śmiercią.
 * `false` przywraca stare arkusze bez zmian w logice (wyłącznik etapu U5).
 */
export const HERO_SPRITES_V2 = true;

/** Ile trwa poza trafienia bohatera 2.0 (ms); w tym czasie chód i bezruch ustępują trafieniu. */
export const HERO_HURT_POSE_MS = 260;

/** Barwa leżącego ciała bohatera 2.0 (zamiast dawnej szarości 0x555555). */
export const HERO_CORPSE_TINT = 0xa8a0a0;

const BARBARIAN_VISUAL_V2 = {
  sheet: 'barbarianV2',
  move: 'walk',
  idle: 'idle',
  attack: 'attack',
  hurt: 'hurt',
  dash: 'dash',
  death: 'die',
  groundShadow: WALKER_SHADOW,
} as const;

/** Wygląd bohatera; Czarodziejka ma dodatkowo animację promienia, łucznik etapy naciągania. */
export interface HeroVisual extends EnemyVisual {
  readonly attack: string;
  readonly idle: string;
  readonly channel?: string;
  /** Łucznik: animacje etapów naciągania łuku (od nałożenia strzały do pełnego naciągnięcia). */
  readonly drawStages?: readonly string[];
  /** Postacie 2.0 (krok U5a): poza trafienia, dash i śmierć; brak = jak przed upgradem (miganie, szarość). */
  readonly hurt?: string;
  readonly dash?: string;
  readonly death?: string;
  readonly groundShadow: NonNullable<EnemyVisual['groundShadow']>;
}

/** Wygląd grywalnych bohaterów (krok 37). */
export const HERO_VISUALS: Readonly<Record<HeroId, HeroVisual>> = {
  [HeroId.Barbarian]: HERO_SPRITES_V2 ? BARBARIAN_VISUAL_V2 : PLAYER_VISUAL,
  [HeroId.Sorceress]: HERO_SPRITES_V2
    ? {
        sheet: 'sorceressV2',
        move: 'walk',
        idle: 'idle',
        attack: 'cast',
        channel: 'channel',
        hurt: 'hurt',
        death: 'die',
        groundShadow: WALKER_SHADOW,
      }
    : {
        sheet: 'sorceress',
        move: 'walk',
        idle: 'idle',
        attack: 'cast',
        channel: 'channel',
        groundShadow: WALKER_SHADOW,
      },
  [HeroId.Archer]: HERO_SPRITES_V2
    ? {
        sheet: 'archerV2',
        move: 'walk',
        idle: 'idle',
        attack: 'release',
        drawStages: ['nock', 'half', 'full'],
        hurt: 'hurt',
        dash: 'dash',
        death: 'die',
        groundShadow: WALKER_SHADOW,
      }
    : {
        sheet: 'archer',
        move: 'walk',
        idle: 'idle',
        attack: 'release',
        drawStages: ['nock', 'half', 'full'],
        groundShadow: WALKER_SHADOW,
      },
};

/** Strzała łucznika: klatka według kierunku lotu (8 wierszy arkusza). */
export const ARCHER_ARROW_VISUAL = { sheet: 'archerArrow', animation: 'fly', fullAnimation: 'flyFull' } as const satisfies {
  sheet: SpriteSheetId;
  animation: string;
  fullAnimation: string;
};

/** Kula energii Czarodziejki: okrągła, bez kierunków (także na orbicie). */
export const SORCERESS_ORB_VISUAL = { sheet: 'sorceressOrb', animation: 'fly' } as const satisfies {
  sheet: SpriteSheetId;
  animation: string;
};

/** Pociski wariantów strzelających: kula maga (wg handoffu), fala nietoperza. */
export const ENEMY_PROJECTILE_VISUALS: Readonly<Partial<Record<EnemyVariant, EnemyProjectileVisual>>> = {
  [EnemyVariant.DemonMage]: { sheet: 'demonOrb', animation: 'fly', forwardOffset: 13, directional: false },
  [EnemyVariant.Bat]: { sheet: 'batWave', animation: 'fly', forwardOffset: 12, directional: true },
  [EnemyVariant.Fungoid]: { sheet: 'sporeBall', animation: 'fly', forwardOffset: 12, directional: false },
  [EnemyVariant.Sower]: { sheet: 'sporeBall', animation: 'fly', forwardOffset: 12, directional: false },
  [EnemyVariant.Sprayer]: { sheet: 'chlorineDrop', animation: 'fly', forwardOffset: 12, directional: false },
  [EnemyVariant.Owl]: { sheet: 'owlFeather', animation: 'fly', forwardOffset: 12, directional: true },
};

export interface BossVisual extends EnemyVisual {
  /** Animacja obrotu bossa w wirze miotły (krok 213): gra w pętli, a kierunek obraca się razem z ramieniem. */
  readonly spin?: string;
  /** Animacja przed atakiem danego rodzaju; ataki bez wpisu (np. uderzenie Strażnika) mają tylko telegraf. */
  readonly attacks: Readonly<Partial<Record<BossAttackKind, string>>>;
  /** Trwały ślad w miejscu śmierci bossa. */
  readonly deathDecal: CombatDecalKind;
  /** Animacja śmierci (arkusz kierunkowy); brak = tylko błysk i ślad. Nagroda czeka na jej koniec. */
  readonly death?: {
    readonly sheet: SpriteSheetId;
    readonly animation: string;
    /** Ostatnia klatka (plama) zostaje na podłodze zamiast zniknąć (Baron Dymu, krok 85). */
    readonly keepCorpse?: boolean;
    /** Znad zwłok unosi się dym (kłęby w przestrzeni ekranu) — `SMOKE_VISUAL.rise`. */
    readonly risingSmoke?: boolean;
  };
}

/**
 * Wygląd bossów. Strażnik (Sludge King) pluje przed atakami z pociskami / strefami na odległość;
 * uderzenie wokół siebie nie ma plucia — jego telegraf jest czytelny sam w sobie.
 * Matka Pająków: zew (złożenie) kończy się z pierwszym cieniem wylęgu, smagnięcie — w chwili uderzenia.
 */
export const BOSS_VISUALS: Readonly<Record<BossId, BossVisual>> = {
  [BossId.FloorGuardian]: {
    sheet: 'sludgeKing',
    move: 'move',
    attacks: { [BossAttackKind.Nova]: 'spit', [BossAttackKind.Barrage]: 'spit' },
    deathDecal: 'slime',
    death: { sheet: 'sludgeKingDeath', animation: 'die' },
  },
  [BossId.SpiderQueen]: {
    sheet: 'spiderQueen',
    move: 'walk',
    attacks: { [BossAttackKind.Brood]: 'birth', [BossAttackKind.Lash]: 'lash' },
    deathDecal: 'splat',
    death: { sheet: 'spiderQueenDeath', animation: 'die' },
  },
  // Król Pająków (krok 29): atak „stab” (zamach → sztylety → kosy) przed ścięciem, gradem sztyletów i rzutem kokonem.
  [BossId.SpiderKing]: {
    sheet: 'spiderKing',
    move: 'walk',
    attacks: {
      [BossAttackKind.Lash]: 'stab',
      [BossAttackKind.Flurry]: 'stab',
      [BossAttackKind.CocoonThrow]: 'stab',
      [BossAttackKind.Slam]: 'stab',
    },
    deathDecal: 'splat',
    death: { sheet: 'spiderKingDeath', animation: 'die' },
  },
  // Grzybowy Pożeracz (krok 39): zamach łapami, kąsanie, uczta (karmienie) i ryk zewu; skok bez animacji (przysiad).
  [BossId.FungalDevourer]: {
    sheet: 'fungalDevourer',
    move: 'walk',
    attacks: {
      [BossAttackKind.Cleave]: 'smash',
      [BossAttackKind.Slam]: 'smash',
      [BossAttackKind.Lash]: 'bite',
      [BossAttackKind.Feast]: 'feed',
      [BossAttackKind.Call]: 'roar',
      [BossAttackKind.SporeVolley]: 'spit',
      [BossAttackKind.Leap]: 'leap',
      [BossAttackKind.Hook]: 'grab',
    },
    deathDecal: 'splat',
    // Krok U6: kula pęka, sterta ciał zostaje na posadzce.
    death: { sheet: 'fungalDevourerDeath', animation: 'die', keepCorpse: true },
  },
  // Kat Otchłani (krok 41f): jak Strażnik Bram, do tego rzut hakiem i oddech palenisk.
  [BossId.AbyssExecutioner]: {
    sheet: 'abyssExecutioner',
    move: 'walk',
    attacks: {
      [BossAttackKind.Slam]: 'spin',
      [BossAttackKind.Cleave]: 'bash',
      [BossAttackKind.Hook]: 'hook',
      [BossAttackKind.Kindle]: 'kindle',
    },
    deathDecal: 'splat',
  },
  // Palacz (krok 182): zamach szuflą, rzut żarem, ruszt, buchnięcie pieca.
  [BossId.Stoker]: {
    sheet: 'stoker',
    move: 'walk',
    attacks: {
      [BossAttackKind.Cleave]: 'swing',
      [BossAttackKind.Barrage]: 'throw',
      [BossAttackKind.Grate]: 'stomp',
      [BossAttackKind.Slam]: 'belch',
    },
    deathDecal: 'splat',
    // Krok U6: Palacz pada twarzą w posadzkę przy zimnym piecu.
    death: { sheet: 'stokerDeath', animation: 'die', keepCorpse: true },
  },
  // Baron Dymu (krok 83): smuga dymu (puff), uderzenie brzuchem (slam), salwa puszek (throw); ryk wściekłości = łyk (drink).
  [BossId.SmokeBaron]: {
    sheet: 'smokeBaron',
    move: 'walk',
    attacks: {
      [BossAttackKind.Smoke]: 'puff',
      [BossAttackKind.Slam]: 'slam',
      [BossAttackKind.Barrage]: 'throw',
      [BossAttackKind.Roar]: 'drink',
    },
    deathDecal: 'splat',
    death: { sheet: 'smokeBaronDeath', animation: 'die', keepCorpse: true, risingSmoke: true },
  },
  // Blond sprzątaczka (krok 125): chlust, wiadro na sznurze, cios miotłą, krzyk (ryk wściekłości); stojąc poleruje.
  [BossId.CleanerBlonde]: {
    sheet: 'cleanerBlonde',
    move: 'walk',
    idle: 'polish',
    spin: 'polish',
    attacks: {
      [BossAttackKind.Spill]: 'spill',
      [BossAttackKind.Hook]: 'bucket',
      [BossAttackKind.Cleave]: 'broom',
      [BossAttackKind.BroomSpin]: 'broom',
      [BossAttackKind.Roar]: 'shout',
    },
    deathDecal: 'splat',
    death: { sheet: 'cleanerBlondeDeath', animation: 'die', keepCorpse: true },
  },
  // Brunetka (krok 126): cios miotłą, plątanie, chlust, krzyk (ryk wściekłości); stojąc poleruje.
  [BossId.CleanerDark]: {
    sheet: 'cleanerDark',
    move: 'walk',
    idle: 'polish',
    spin: 'polish',
    attacks: {
      [BossAttackKind.Cleave]: 'broom',
      [BossAttackKind.Tangle]: 'tangle',
      [BossAttackKind.Spill]: 'spill',
      [BossAttackKind.BroomSpin]: 'broom',
      [BossAttackKind.Roar]: 'shout',
    },
    deathDecal: 'splat',
    death: { sheet: 'cleanerDarkDeath', animation: 'die', keepCorpse: true },
  },
  // Brudna Wiedźma (krok 137): czar (bociany, ptaki, kwiat, rój), wir sukni, lot na bocianach, chichot (ryk wściekłości).
  [BossId.DirtyWitch]: {
    sheet: 'dirtyWitch',
    move: 'walk',
    attacks: {
      [BossAttackKind.StorkFlight]: 'cast',
      [BossAttackKind.BirdDive]: 'cast',
      [BossAttackKind.FlowerEye]: 'cast',
      [BossAttackKind.Brood]: 'cast',
      [BossAttackKind.Whirl]: 'whirl',
      [BossAttackKind.Leap]: 'fly',
      [BossAttackKind.Roar]: 'laugh',
    },
    deathDecal: 'splat',
    death: { sheet: 'dirtyWitchDeath', animation: 'die', keepCorpse: true },
  },
  // Strażnik Bram (krok 41e): wirowanie łańcuchem (slam) i uderzenie tarczą (cleave).
  [BossId.GateWarden]: {
    sheet: 'gateWarden',
    move: 'walk',
    attacks: { [BossAttackKind.Slam]: 'spin', [BossAttackKind.Cleave]: 'bash' },
    deathDecal: 'splat',
  },
};

/** Dog Barona (krok 83): bieg, skok z kłapnięciem; cień jak u wrogów (chodzi po ziemi). */
export const DOG_VISUAL = {
  sheet: 'blackDog',
  move: 'run',
  idle: 'idle',
  lunge: 'lunge',
  groundShadow: { width: 26, height: 10, offsetX: 0, offsetY: 8 },
  /** Pasek HP nad psem (osobny boss-pomocnik ma własny pasek). */
  bar: { width: 34, height: 4, offsetY: 26, back: 0x1b1a22, fill: 0xc8c0a8, enraged: 0xff7050 },
} as const;

/** Smuga dymu Barona (krok 83): kłęby dymu w strefach (telegraf — półprzezroczyste, w uderzeniu pęcznieją) i puszka w locie. */
export const SMOKE_VISUAL = {
  puff: { sheet: 'smokePuff', animation: 'grow' },
  can: { sheet: 'energyCan', animation: 'spin', arcHeight: 40 },
  /** Telegraf: kłęby w kolorze dymu zamiast czerwieni; krawędź strefy cienka, ciemna szarość. */
  telegraph: { fillAlpha: 0.28, edge: 0x6a665e, edgeAlpha: 0.7, color: 0xc8c4b8 },
  /** Kłąb po uderzeniu: rośnie do `scale` i gaśnie przez `fadeMs`. */
  burst: { scale: 1.6, fadeMs: 700 },
  /** Dym znad plamy po Baronie (krok 85): co `everyMs` kłąb o losowym miejscu w promieniu `spread` unosi się o `riseHeight` i gaśnie. */
  rise: { durationMs: 20000, everyMs: 320, spread: 18, riseHeight: 52, driftX: 12, lifeMs: 2600, scale: { from: 0.7, to: 1.5 }, alpha: 0.55 },
  /** Napis nad graczem po trafieniu dymem, gdy dog skacze. */
  text: '#d8d4c8',
} as const;

/** Pies w ścianie (krok 84): rysa → pękanie → dziura (klatki arkusza `wallHole`), wstrząsy i kurz. */
export const WALL_DOG_VISUAL = {
  sheet: 'wallHole',
  holeFrame: 3,
  shake: 0.0025,
  burstShake: { durationMs: 220, intensity: 0.007 },
  warnText: 'Rumble…',
  warnColor: '#d8d4c8',
  rubbleColor: 0x8a8470,
} as const;

/** Pierścień ognia Kata (wściekłość): pas ognia poza wolnym kołem (ADD, stała alfa), jasna krawędź koła. */
export const FIRE_RING_VISUAL = { fill: 0xa82010, fillAlpha: 0.4, edge: 0xe0701c, edgeAlpha: 0.8, edgeWidth: 3 } as const;

/** Tarcza bossa: łuk chronionego stożka rysowany przed bossem (cienki, w kolorze żaru, stała alfa). */
/** Znacznik wyjścia świty bossa (krok 80): pulsujący krąg w kolorze kości — nie czerwony, bo to nie strefa obrażeń. */
export const RETINUE_MARKER_VISUAL = { color: 0xd8c8a0, alpha: 0.7, fillAlpha: 0.15, radius: 12, pulseMs: 250, riseMs: 500 } as const;

export const SHIELD_ARC_VISUAL = { color: 0xe0701c, alpha: 0.45, width: 2, gap: 6 } as const;
/** Szarża Tarczownika (krok 99): pas toru w telegrafie i uderzenie w ścianę (wstrząs, napis). */
export const SHIELD_CHARGE_VISUAL = {
  color: 0xff3b30,
  laneAlpha: 0.16,
  lineAlpha: 0.7,
  /** Co tyle px sprawdzamy, gdzie tor trafia w ścianę (pas kończy się na niej). */
  clipStep: 8,
  impactRadius: 18,
  shakeMs: 120,
  shakeIntensity: 0.005,
  text: 'Ogłuszony!',
  textColor: '#9fb4ff',
} as const;

/**
 * Telegraf strefy obrażeń (krok 110): czerwony brzeg leży w całości wewnątrz strefy, a tuż za nim ciemny obrys
 * w kolorze obrysu postaci — granica czerwień/ciemność to dokładny zasięg, czytelny też na czerwonym bazalcie
 * Piekła. Wypełnienie rośnie od środka do brzegu; przez ostatnie `warnMs` brzeg miga jasno (zaraz uderzy).
 */
export const AREA_TELEGRAPH_VISUAL = {
  color: 0xff4040,
  outline: 0x1b1a22,
  outlineAlpha: 0.7,
  edgeAlpha: 0.9,
  fillAlpha: 0.14,
  progressAlpha: 0.32,
  warnMs: 180,
  /** Takt migania brzegu przed uderzeniem (skokowo, jak animacje). */
  warnBlinkMs: 60,
  warnColor: 0xfff2c0,
  /** Na ile kawałków dzielimy brzeg, szukając części zasłoniętych przez sąsiednie koła ataku. */
  outlineSegments: 48,
} as const;

/**
 * Wybuch strefy obrażeń (krok 110, zamiast rozmytego błysku): kilka klatek skokowo, wszystko w promieniu
 * strefy — błysk do samego brzegu, potem ogień, pierścień fali i iskry. Rysunek nigdy nie wychodzi poza
 * zasięg obrażeń, więc wybuch pokazuje, kogo trafił.
 */
export const BLAST_VISUAL = {
  frameMs: 60,
  /** Kolejne klatki: wypełnienie (kolor, alfa), pierścień brzegu (kolor, grubość, alfa), iskry (ile, alfa). */
  frames: [
    { fill: 0xfff2c0, fillAlpha: 0.6, ring: 0xffffff, ringWidth: 3, ringAlpha: 1, sparks: 0 },
    { fill: 0xffa040, fillAlpha: 0.55, ring: 0xfff2c0, ringWidth: 3, ringAlpha: 0.95, sparks: 10 },
    { fill: 0xd8402a, fillAlpha: 0.3, ring: 0xffa040, ringWidth: 2, ringAlpha: 0.8, sparks: 8 },
    { fill: 0x5a1a14, fillAlpha: 0.18, ring: 0xd8402a, ringWidth: 1, ringAlpha: 0.55, sparks: 4 },
  ],
  sparkColor: 0xfff2c0,
  /** Iskry (kwadraty `sparkSize` px) lecą od środka do `sparkReach` promienia. */
  sparkSize: 2,
  sparkReach: 0.92,
} as const;

/** Wybuch strąka zarodników (krok 111): jak `BLAST_VISUAL`, ale w turkusie soku i zieleni trucizny. */
export const SPORE_BLAST_VISUAL = {
  frameMs: 60,
  frames: [
    { fill: 0xe6fff8, fillAlpha: 0.55, ring: 0xffffff, ringWidth: 3, ringAlpha: 1, sparks: 0 },
    { fill: 0x5fe0d0, fillAlpha: 0.5, ring: 0xe6fff8, ringWidth: 3, ringAlpha: 0.95, sparks: 12 },
    { fill: 0x2f9a94, fillAlpha: 0.3, ring: 0x5fe0d0, ringWidth: 2, ringAlpha: 0.8, sparks: 9 },
    { fill: 0x1f1626, fillAlpha: 0.2, ring: 0x2f9a94, ringWidth: 1, ringAlpha: 0.55, sparks: 5 },
  ],
  sparkColor: 0x9ef2e6,
  sparkSize: 2,
  sparkReach: 0.92,
} as const;

/** Rozprysk kuli Czarodziejki (krok 50): pierścień w kolorze kul. */
export const ORB_SPLASH_VISUAL = { color: 0xb487ff, alpha: 0.7, fillAlpha: 0.18, durationMs: 220 } as const;
/** Ultimate (krok 98): napisy, poświata szału i tarczy, totem łucznika (sprite od kroku U5c), wstrząs. */
export const ULTIMATE_VISUAL = {
  text: { rage: '#ff8a6a', supernova: '#d9b8ff', totem: '#ffe08a' },
  rage: 0xff5a3c,
  shield: 0x8ae6ef,
  /**
   * Totem: sprite od kroku U5c (`sheet`, podstawa w `originY` komórki), `height` — od podstawy do oczu (stąd lecą strzały).
   * `wood`/`woodDark` zostają dla dawnego rysunku przy `HERO_SPRITES_V2 = false`.
   */
  totem: { sheet: 'totem', rise: 'rise', idle: 'idle', originY: 33 / 36, wood: 0x8a5a32, woodDark: 0x4e3018, glow: 0xffe08a, height: 25 },
  shakeMs: 160,
  shakeIntensity: 0.006,
  /**
   * Supernowa (krok 201): rozbieg — jądro rośnie, a pierścień zapada się z `windupRingRadius` do postaci; fale — grube
   * pierścienie z jasnym wypełnieniem (`ringMs` ich życia); błysk ekranu i silniejszy wstrząs przy pierwszej fali;
   * Przeciążenie — obracające się łuki wokół bohaterki.
   */
  supernova: {
    windupRingRadius: 64,
    windupCoreRadius: 13,
    ringMs: 480,
    ringStroke: 5,
    ringFillAlpha: 0.22,
    flashMs: 160,
    flashColor: 0xdcc4ff,
    flashAlpha: 0.22,
    shakeMs: 320,
    shakeIntensity: 0.011,
    auraRadius: 22,
    auraArcs: 3,
    auraSpinMs: 900,
  },
} as const;

/** Fala uderzeniowa Czarodziejki (krok 97): pierścień rośnie od środka do promienia fali i gaśnie. */
/** Krok 181: rozprysk, fala i teleport w fiolecie Czarodziejki (`SORCERY_COLORS`). */
export const BLINK_VISUAL = { radius: 14, durationMs: 220 } as const;
export const NOVA_VISUAL = { color: 0xc79bff, core: 0xf6eaff, alpha: 0.9, fillAlpha: 0.15, startScale: 0.25, durationMs: 260 } as const;

/** Pułapki i rzeczy do rozbicia ruin (krok 48). */
export const TRAP_VISUAL = {
  sheet: 'ruinsTraps',
  breakables: 'ruinsBreakables',
  dart: 'dart',
  /** Czerwona ramka płyty w ostrzeżeniu (jak telegrafy ataków). */
  warnColor: 0xff3b30,
  warnAlpha: 0.55,
  /** Linia strzału uzbrojonej pułapki. */
  lineAlpha: 0.35,
} as const;

/** Ukryta komnata (krok 46): odsłonięcie i kokony skarbu (wygląd kokonu leża). */
export const SECRET_ROOM_VISUAL = {
  /** Zapas (kafle) wokół komnaty przy podmianie obrazu — cienie i mury sąsiadów też się zmieniają. */
  redrawMargin: 3,
  /** Strefa trafienia kokonu skarbu (od kroku U4f model 2x — było 9). */
  cocoonRadius: 16,
  revealFlashRadius: 40,
  prizeFlashRadius: 26,
  shakeMs: 180,
  shakeIntensity: 0.004,
  emptyText: '#9c8f74',
  toastMs: 3000,
} as const;

/** Oznaczenie elity (krok 42): pierścień pod stopami (pulsuje), nazwa cech nad głową. */
export const ELITE_VISUAL = {
  ringGap: 5,
  ringThickness: 2,
  ringAlpha: 0.85,
  pulseMs: 700,
  labelOffset: 10,
  /** Krok U7: napis w pikselowym kroju (skala 1 — piksel fontu = piksel świata). */
  /** Plama wybuchu Wybuchowego i kolor jego strefy. */
  volatileZone: 0xffb02e,
  lifestealText: '#7dff9a',
  /** Komunikat o elicie, gdy pierwszy raz widzi gracza bliżej niż tyle (px; ok. pół widoku). */
  spotRange: 220,
  /**
   * Krok U5c (decyzja właściciela 13.11.2026): bez komunikatu z opisem elity na środku ekranu — napis cech nad wrogiem
   * („Wampiryczny”) wystarcza. `true` przywraca komunikat.
   */
  announceSpotted: false,
  toastMs: 3500,
} as const;

/**
 * Kokon spiżarni Pożeracza: oddech, drżenie przy zewie, zjedzenie albo rozdarcie (łupina zostaje na podłodze).
 * `variants` — liczba wierszy arkusza (twarz, dłoń, skulone ciało).
 */
export const LARDER_VISUAL = {
  sheet: 'devourerCocoon',
  variants: 3,
  idle: 'idle',
  shake: 'shake',
  eaten: 'eaten',
  tear: 'tear',
  groundShadow: { width: 18, height: 6, offsetX: 0, offsetY: 14 },
} as const;

/**
 * Sala tronowa Pożeracza (krok 39; tron usunięty w kroku U4b): naklejki podłogi (kolumny `throneDecals` w kolejności
 * `ThroneDecalKind`), krew na graczu po trafieniu i sok nad bossem przy leczeniu (wiersze `fungalFx`).
 */
export const THRONE_ROOM_VISUAL = {
  decals: 'throneDecals',
  fx: { sheet: 'fungalFx', animation: 'burst', bloodRow: 0, sapRow: 1 },
} as const;

/** Pajączek: bieg, zapłon (telegraf) i osobny arkusz wybuchu; cień od silnika (chodzi po ziemi). */
export const SPIDERLING_VISUAL = {
  sheet: 'spiderling',
  move: 'run',
  prime: 'prime',
  burst: { sheet: 'spiderlingBurst', animation: 'burst' },
  groundShadow: { width: 14, height: 8, offsetX: 1, offsetY: 3 },
} as const satisfies EnemyVisual & { readonly prime: string; readonly burst: { readonly sheet: SpriteSheetId; readonly animation: string } };

/** Żuk z roju Brudnej Wiedźmy (krok 137): zachowanie pajączka, inny wygląd. */
export const BEETLE_VISUAL = {
  sheet: 'beetle',
  move: 'run',
  prime: 'prime',
  burst: { sheet: 'beetleBurst', animation: 'burst' },
  groundShadow: { width: 14, height: 8, offsetX: 0, offsetY: 3 },
} as const satisfies EnemyVisual & { readonly prime: string; readonly burst: { readonly sheet: SpriteSheetId; readonly animation: string } };

/** Wygląd pajączka-kamikaze wg `SpiderlingDefinition.look`. */
export function spiderlingVisual(look: 'beetle' | undefined): typeof SPIDERLING_VISUAL | typeof BEETLE_VISUAL {
  return look === 'beetle' ? BEETLE_VISUAL : SPIDERLING_VISUAL;
}

/** Kokon: spoczynek, telegraf, rozdarcie; ostatnia klatka rozdarcia (strzępy) zostaje na podłodze. */
export const COCOON_VISUAL = {
  sheet: 'cocoon',
  idle: 'idle',
  fuse: 'fuse',
  burst: 'burst',
  groundShadow: { width: 16, height: 6, offsetX: 1, offsetY: 9 },
} as const;

/** Kokon skarbu (krok U4b): ta sama sylwetka co kokon leża, własny arkusz ze złotym szwem. */
export const TREASURE_COCOON_VISUAL = {
  sheet: 'treasureCocoon',
  idle: 'idle',
  burst: 'burst',
  groundShadow: COCOON_VISUAL.groundShadow,
} as const;

/** Purchawka i jej chmura (krok 28c). Chmura półprzezroczysta — gaz, pod którym widać walkę. */
/**
 * Palenisko (krok 41b): animacje faz i wygląd buchnięcia w strefie (dwa koła ognia w kolorach rampy płomienia,
 * mieszanie ADD ze stałą alfą — dozwolona półprzezroczystość efektów, STYLEGUIDE §6b). Światło paleniska jak
 * pochodnia: mniejsze, gdy się tli, pełne przy buchnięciu.
 */
export const BRAZIER_VISUAL = {
  sheet: 'brazier',
  idle: 'idle',
  warn: 'warn',
  burst: 'burst',
  fire: { outer: 0xa82010, inner: 0xe0701c, alpha: 0.3, innerScale: 0.6 },
  // Stałe promienie (każdy promień to osobna tekstura światła — bez płynnego rozrostu).
  light: { idleRadius: 40, warnRadius: 64, burstRadius: 96 },
} as const satisfies {
  readonly sheet: SpriteSheetId;
  readonly idle: string;
  readonly warn: string;
  readonly burst: string;
  readonly fire: { readonly outer: number; readonly inner: number; readonly alpha: number; readonly innerScale: number };
  readonly light: { readonly idleRadius: number; readonly warnRadius: number; readonly burstRadius: number };
};

/** Wygląd pułapki-purchawki wg `PuffballConfig.look` (krok 84: popielniczka palarni ma własny arkusz i chmurę dymu). */
export const PUFFBALL_VISUALS = {
  puffball: {
    sheet: 'puffball',
    idle: 'idle',
    fuse: 'fuse',
    burst: 'burst',
    groundShadow: { width: 16, height: 5, offsetX: 0, offsetY: 7 },
    // Krok 173 (poziom detalu 3): chmura gęstsza (0,6 → 0,75), wyrzut zarodników i skażona posadzka.
    cloud: { sheet: 'poisonCloud', grow: 'grow', swirl: 'swirl', alpha: 0.75, fadeMs: 600 },
    sporeBurst: { sheet: 'sporeBurst', animation: 'burst' },
    stain: { sheet: 'poisonStain', alpha: 0.55, fadeInMs: 300, fadeOutMs: 1200 },
  },
  ashtray: {
    sheet: 'ashtray',
    idle: 'idle',
    fuse: 'fuse',
    burst: 'burst',
    groundShadow: { width: 22, height: 6, offsetX: 0, offsetY: 8 },
    cloud: { sheet: 'smokeCloud', grow: 'grow', swirl: 'swirl', alpha: 0.7, fadeMs: 600 },
  },
} as const satisfies Record<'puffball' | 'ashtray', PuffballLook>;

export interface PuffballLook {
  readonly sheet: SpriteSheetId;
  readonly idle: string;
  readonly fuse: string;
  readonly burst: string;
  readonly groundShadow: NonNullable<EnemyVisual['groundShadow']>;
  readonly cloud: { readonly sheet: SpriteSheetId; readonly grow: string; readonly swirl: string; readonly alpha: number; readonly fadeMs: number };
  /** Wyrzut zarodników w chwili pęknięcia (krok 173) — pokazuje pełny zasięg chmury od pierwszej klatki. */
  readonly sporeBurst?: { readonly sheet: SpriteSheetId; readonly animation: string };
  /** Skażona posadzka pod chmurą (krok 173); po rozwianiu chmury schnie przez `fadeOutMs`. */
  readonly stain?: PoisonStainLook;
}

export interface PoisonStainLook {
  readonly sheet: SpriteSheetId;
  readonly alpha: number;
  readonly fadeInMs: number;
  readonly fadeOutMs: number;
}

export const PUFFBALL_VISUAL = {
  sheet: 'puffball',
  idle: 'idle',
  fuse: 'fuse',
  burst: 'burst',
  groundShadow: { width: 16, height: 5, offsetX: 0, offsetY: 7 },
  cloud: { sheet: 'poisonCloud', grow: 'grow', swirl: 'swirl', alpha: 0.75, fadeMs: 600 },
} as const satisfies {
  readonly sheet: SpriteSheetId;
  readonly idle: string;
  readonly fuse: string;
  readonly burst: string;
  readonly groundShadow: NonNullable<EnemyVisual['groundShadow']>;
  readonly cloud: { readonly sheet: SpriteSheetId; readonly grow: string; readonly swirl: string; readonly alpha: number; readonly fadeMs: number };
};

/** Lepka pajęczyna: arkusz wg rozmiaru w kaflach. */
export const STICKY_WEB_VISUAL = {
  sheets: { 1: 'stickyWebSmall', 2: 'stickyWebLarge' },
  animation: 'shimmer',
} as const satisfies { readonly sheets: Readonly<Record<1 | 2, SpriteSheetId>>; readonly animation: string };

/** Rzut siecią Matki Pająków: kłąb w locie i rosnąca plama. */
export const BOSS_WEB_VISUAL = {
  ball: { sheet: 'webBall', animation: 'spin' },
  patch: { sheet: 'bossWeb', grow: 'grow', shimmer: 'shimmer' },
  /** Wysokość łuku lotu kłębu (px, czysto wizualnie). */
  arcHeight: 36,
} as const;

/** Płaty z ataków bossów: sieć Matki Pająków, grzybnia Króla, grzyby Pożeracza, kałuża sprzątaczek (ten sam mechanizm). */
export const BOSS_PATCH_VISUALS = {
  web: BOSS_WEB_VISUAL.patch,
  mycelium: { sheet: 'myceliumPatch', grow: 'grow', shimmer: 'shimmer' },
  // Krok 111: grzyby więdną przez ostatnie `witherMs` (klatki 8–9) — gracz widzi, że płat zaraz zniknie.
  mushrooms: { sheet: 'mushroomTrail', grow: 'grow', shimmer: 'shimmer', wither: 'wither', witherMs: 600 },
  // Kałuża mydlin sprzątaczek (krok 125).
  water: { sheet: 'soapPuddle', grow: 'grow', shimmer: 'shimmer' },
  // Kwiat-oko Brudnej Wiedźmy (krok 137): tylko wygląd, pierścienie pyłku strzela BossFight.
  flower: { sheet: 'flowerEye', grow: 'grow', shimmer: 'shimmer' },
} as const satisfies Record<
  'web' | 'mycelium' | 'mushrooms' | 'water' | 'flower',
  { readonly sheet: SpriteSheetId; readonly grow: string; readonly shimmer: string; readonly wither?: string; readonly witherMs?: number }
>;

/**
 * Grzybowy Pożeracz w walce (krok 111, „scena wygląda tragicznie”): strąk zarodników w locie, rozprysk soku
 * przy lądowaniu, zarodniki unoszące się z grzbietu (czysto wizualnie, `Math.random`).
 */
export const DEVOURER_FX_VISUAL = {
  pod: { sheet: 'sporePod', animation: 'fly', arcHeight: 56 },
  /** Chwyt kończynami (krok 184): ręka leci prosto, za nią ramię (`arm` — skóra, `armOutline`, grubość w px). */
  hand: { sheet: 'devourerHand', animation: 'reach', arcHeight: 0 },
  grip: { sheet: 'devourerHand', animation: 'grip', arcHeight: 0 },
  arm: { color: 0xb7bcc6, outline: 0x1b1a22, width: 3 },
  /** Zarodniki z grzbietu: co `everyMs` jedna kropka soku unosi się o `rise` px i gaśnie. */
  motes: { everyMs: 140, enragedEveryMs: 70, spread: 22, rise: 26, lifeMs: 900, colors: [0x5fe0d0, 0x9ef2e6, 0x2f9a94] },
} as const satisfies {
  readonly pod: ThrownVisual;
  readonly hand: ThrownVisual;
  readonly grip: ThrownVisual;
  readonly arm: { readonly color: number; readonly outline: number; readonly width: number };
  readonly motes: unknown;
};

type ThrownVisual = { readonly sheet: SpriteSheetId; readonly animation: string; readonly arcHeight: number };

/**
 * Brudna Wiedźma w walce (krok 137): bocian i ptak lecą prosto (bez łuku, bocian obrócony w kierunku lotu), nasiono
 * łukiem; pociski pyłku i liści; pióra przy uderzeniu ptaka, zielony wybuch wiru. Czysto wizualne.
 */
export const WITCH_FX_VISUAL = {
  stork: { sheet: 'stork', animation: 'fly', arcHeight: 0 },
  bird: { sheet: 'diveBird', animation: 'dive', arcHeight: 0 },
  seed: { sheet: 'witchSeed', animation: 'fly', arcHeight: 40 },
  pollen: { sheet: 'witchPollen', animation: 'fly' },
  leaf: { sheet: 'witchLeaf', animation: 'fly' },
  dive: {
    frameMs: 60,
    frames: [
      { fill: 0xf4f6f8, fillAlpha: 0.55, ring: 0xffffff, ringWidth: 3, ringAlpha: 1, sparks: 0 },
      { fill: 0xd8dde4, fillAlpha: 0.45, ring: 0xf4f6f8, ringWidth: 2, ringAlpha: 0.9, sparks: 10 },
      { fill: 0x8a95a0, fillAlpha: 0.25, ring: 0xd8dde4, ringWidth: 1, ringAlpha: 0.7, sparks: 7 },
      { fill: 0x1f1626, fillAlpha: 0.15, ring: 0x8a95a0, ringWidth: 1, ringAlpha: 0.45, sparks: 4 },
    ],
    sparkColor: 0xffffff,
    sparkSize: 2,
    sparkReach: 0.92,
  },
  whirl: {
    frameMs: 60,
    frames: [
      { fill: 0xe8ffd8, fillAlpha: 0.5, ring: 0xffffff, ringWidth: 3, ringAlpha: 1, sparks: 0 },
      { fill: 0x6cc050, fillAlpha: 0.45, ring: 0xe8ffd8, ringWidth: 3, ringAlpha: 0.95, sparks: 12 },
      { fill: 0x2f7a3a, fillAlpha: 0.3, ring: 0x6cc050, ringWidth: 2, ringAlpha: 0.8, sparks: 9 },
      { fill: 0x1f1626, fillAlpha: 0.2, ring: 0x2f7a3a, ringWidth: 1, ringAlpha: 0.55, sparks: 5 },
    ],
    sparkColor: 0xff9a3c,
    sparkSize: 2,
    sparkReach: 0.92,
  },
} as const;

/** Kokon rzucany przez Króla Pająków (krok 29): spoczynkowe klatki kokonu leża, lot łukiem. */
export const KING_COCOON_VISUAL = {
  sheet: 'cocoon',
  animation: 'idle',
  /** Wysokość łuku lotu (px, czysto wizualnie). */
  arcHeight: 48,
} as const;

/** Królewski skok Matki Pająków (krok 26) — czysto wizualnie. */
export const BOSS_LEAP_VISUAL = {
  /** Wysokość łuku lotu (px). */
  arcHeight: 44,
  /** Skala sprite'a w szczycie lotu (bliżej kamery). */
  apexScale: 1.18,
  /** Przysiad przed skokiem: spłaszczenie (scaleX, scaleY). */
  crouch: { x: 1.08, y: 0.88 },
  /** Cień pod lecącą królową (elipsa, px). */
  shadow: { width: 52, height: 22 },
  /** Wstrząs kamery przy lądowaniu. */
  landShake: { durationMs: 220, intensity: 0.008 },
} as const;

/** Wylęg z sufitu (krok 26): pajączek widoczny na nici w końcówce cienia; promień pełnego cienia. */
/**
 * Sprzątaczki w walce (krok 125): chlust wody, wiadro w locie (sznur rysuje gra), okrzyki z napisami, winda
 * i błyski polerowania pod stojącą sprzątaczką. Czysto wizualne.
 */
export const CLEANER_FX_VISUAL = {
  splash: { sheet: 'waterSplash', animation: 'splash', count: 5 },
  bucket: { sheet: 'plasticBucket', animation: 'blue', arcHeight: 10, rope: 0xd8d4c8 },
  /** Napis okrzyku: biały z obrysem, nad głową, trzyma się `holdMs`. */
  shout: { color: '#f4f0e8', offsetY: 44, holdMs: 1300, riseMs: 400 },
  /** Napis przy wejściu na mokre (najwyżej co `minGapMs`). */
  slipText: { text: 'Ślisko!', color: '#bfe4ff', minGapMs: 2500 },
  elevator: { sheet: 'serviceElevator', open: 'open', close: 'close', closed: 'closed' },
  polish: { sheet: 'polishSparkle', animation: 'twinkle', everyMs: 140, spread: 22 },
  /** Plątanie (krok 126): włosie u stóp unieruchomionego bohatera i napis. */
  tangle: { sheet: 'broomTangle', grow: 'grow', hold: 'hold', break: 'break', offsetY: 6, text: 'Zaplątany!', color: '#c8c0d8' },
  /**
   * Wir miotły (krok 213): ramię miotły rysowane od bossa do zasięgu ostatniego uderzenia (jasny pas z ciemnym obrysem,
   * z włosiem na końcu), wybuch każdego obrotu w barwie mydlin zamiast czerwieni ognia.
   */
  spin: {
    armColor: 0xf4f0e8,
    armOutline: 0x2a2630,
    armWidth: 3,
    armAlpha: 0.9,
    bristleColor: 0x2a2630,
    bristleWidth: 7,
    bristleLength: 14,
    blast: {
      frameMs: 60,
      frames: [
        { fill: 0xffffff, fillAlpha: 0.5, ring: 0xffffff, ringWidth: 3, ringAlpha: 1, sparks: 0 },
        { fill: 0xbfe4ff, fillAlpha: 0.45, ring: 0xe8f6ff, ringWidth: 3, ringAlpha: 0.95, sparks: 14 },
        { fill: 0x7fb8e8, fillAlpha: 0.3, ring: 0xbfe4ff, ringWidth: 2, ringAlpha: 0.8, sparks: 10 },
        { fill: 0x3a4a6a, fillAlpha: 0.18, ring: 0x7fb8e8, ringWidth: 1, ringAlpha: 0.55, sparks: 5 },
      ],
      sparkColor: 0xffffff,
      sparkSize: 2,
      sparkReach: 0.95,
    },
  },
} as const;

export const SPIDERLING_DROP_VISUAL = {
  fallMs: 220,
  shadowRadius: 10,
} as const;

/** Wejście bossa na arenę i wściekłość — wstrząs kamery (królewski zew Matki Pająków). */
export const BOSS_PRESENCE_VISUAL = {
  introShake: { durationMs: 450, intensity: 0.006 },
  enrageShake: { durationMs: 600, intensity: 0.01 },
} as const;

/** Pocisk bossa (fale Novy). */
export const BOSS_PROJECTILE_VISUAL = { sheet: 'sludgeGlob', animation: 'fly' } as const;

/** Klucz animacji Phasera dla arkusza, animacji i kierunku. */
export function animationKey(sheet: SpriteSheetId, animation: string, direction = 0): string {
  return `${SPRITE_SHEETS[sheet].key}-${animation}-${direction}`;
}

// ---------------- łupy, kapliczka, pocisk gracza, znacznik celowania (krok 20) ----------------

/**
 * Atlas z generatora tools/loot_sprites.py (paleta C): klatki nazwane, różne rozmiary
 * (16×16 łupy i pociski, 32×32 kapliczka). Animacje 4-klatkowe w 6 kl./s jak postacie.
 */
export const LOOT_ATLAS = {
  key: 'atlas-loot',
  textureUrl: 'assets/sprites/loot.png',
  atlasUrl: 'assets/sprites/loot.json',
  fps: SPRITE_FPS,
} as const;

const numbered = (prefix: string, count: number): readonly string[] => Array.from({ length: count }, (_, i) => `${prefix}_${i}`);

export const LOOT_FRAMES = {
  coin: numbered('coin', 4),
  potion: numbered('potion', 1),
  shot: numbered('shot', 4),
  shotPierce: numbered('shot_pierce', 4),
  /** Znacznik celowania: 8 kierunków w kolejności wierszy postaci (N, NE, … NW). */
  aim: numbered('aim', 8),
  shrineActive: numbered('shrine_active', 4),
  shrineUsed: numbered('shrine_used', 1),
  /** Sakiewka na nóżkach (krok U8a, wydarzenie „złoto ucieka”). */
  purse: numbered('purse', 4),
  /** Przeklęta skrzynia (krok U8b): puls klątwy i otwarta. */
  cursedChest: numbered('cursed_chest', 4),
  cursedChestOpen: numbered('cursed_chest_open', 1),
  /** Rzymska kolumna pod nagrodę w komnacie wyboru (krok 244). */
  column: numbered('column', 1),
} as const;

/** Animacje atlasu łupów: nazwa → klatki (zapętlone). */
export const LOOT_ANIMATIONS = {
  coin: LOOT_FRAMES.coin,
  shot: LOOT_FRAMES.shot,
  shotPierce: LOOT_FRAMES.shotPierce,
  shrineActive: LOOT_FRAMES.shrineActive,
  purse: LOOT_FRAMES.purse,
  cursedChest: LOOT_FRAMES.cursedChest,
} as const;

export type LootAnimation = keyof typeof LOOT_ANIMATIONS;

export function lootAnimationKey(name: LootAnimation | `item-${string}`): string {
  return `${LOOT_ATLAS.key}-${name}`;
}

/**
 * Klatki małej ikony przedmiotu (świat: łup na ziemi, przynęta zasadzki; 20×20, krok 217): bazowy — 1 (statyczny),
 * z efektem i relikwia (krok 170) — 4 (iskra).
 */
export function itemFrames(id: ItemId, kind: ItemKind): readonly string[] {
  return numbered(`item_${id}`, kind === ItemKind.Stat ? 1 : 4);
}

/**
 * Duża ikona przedmiotu (28×28, krok 219): HUD, karty nagrody, pauza i ekran śmierci. Krok 220: forma rośnie z tierem —
 * `icon_<id>` (kopia 1), `icon_<id>_t2` (kopia 2), `icon_<id>_evo` (przemiana, błękitna obwódka); relikwie mają jedną ikonę.
 */
export function itemIconName(id: ItemId, kind: ItemKind, tier: ItemIconTier = 1): string {
  if (kind === ItemKind.Relic || tier <= 1) return `icon_${id}`;
  return tier === 2 ? `icon_${id}_t2` : `icon_${id}_evo`;
}

/**
 * Palacz (krok 182): bryła żaru w locie, ruszty w posadzce (światło przy buchnięciu), paszcza pieca w murze,
 * barwa łuku rozgrzanych drzwiczek (od żelaza do żaru).
 */
export const STOKER_VISUAL = {
  coal: { sheet: 'stokerCoal', animation: 'fly', arcHeight: 40 },
  grate: { sheet: 'stokerGrate', idle: 'idle', warn: 'warn', burn: 'burn', burnMs: 700 },
  furnace: { sheet: 'stokerFurnace', animation: 'idle', lightRadius: 120 },
  hotArc: 0xff7a2a,
  props: { sheet: 'stokerProps', tables: [0, 1], coalHeap: 2, chain: 3 },
} as const;

