import type { ItemEvolutionConfig } from '@/core/lootTypes';
import { ItemId } from '@/core/lootTypes';

/**
 * Przemiany przedmiotów (krok 150, `#decyzja` właściciela „trzy kopie to przemiana”): +1 i +2 wzmacniają liczbę,
 * +3 zmienia mechanikę, bez nowych przycisków (pad, telefon i co-op bez zmian).
 *
 * Poziomy (krok 234, `#decyzja` właściciela 24.12 „Tak, z 5 miejscami”): kopie to poziomy +1…+5, bohater nosi
 * najwyżej 5 różnych przedmiotów (relikwie osobno, bez poziomów); +4 i +5 dają mniejsze przyrosty niż +1…+3.
 * Tablice po przemianie zaczynają się od +3.
 *
 * Balans na liczbach po kroku 145: cios barbarzyńcy ok. 47 obrażeń/s, łucznik ok. 37/s. Przemiana ma dawać
 * ok. +20–30% siły albo wyraźnie ułatwiać jedną rzecz — liczby do strojenia w testach właściciela.
 */
export const ITEM_EVOLUTION: ItemEvolutionConfig = {
  copies: 3,
  maxLevel: 5,
  slots: 5,
  items: {
    [ItemId.Blade]: {
      name: 'Fala ostrza',
      effect: 'co 3. atak wypuszcza falę ostrza, która leci przez wszystkich wrogów',
      after: '+2 obrażeń (też fali)',
    },
    // Decyzja właściciela: „napompowane serce” — przemieniający poziom daje podwójne HP.
    [ItemId.Heart]: {
      name: 'Napompowane serce',
      effect: 'przemiana daje +40 maks. HP zamiast +20',
      after: '+15 maks. HP',
    },
    // Buty: lewitacja z kroku 150 cofnięta w kroku 151 (`#decyzja` właściciela: „niedopuszczalne” — wyłączała
    // pułapki i plamy pięciu bossów). Krok U8c: Rozdeptanie (rekomendacja audytu upgradu, ustalenie 7 —
    // propozycja do oceny na podglądzie): pasuje do nawały, nie zmienia sterowania ani zasad pułapek.
    [ItemId.Boots]: {
      name: 'Rozdeptanie',
      effect: 'dash przez wrogów rani ich i odrzuca na boki',
      after: '+4% prędkości i +2 obrażeń rozdeptania',
    },
    [ItemId.Gloves]: {
      name: 'Rozpęd',
      effect: 'ciągły atak przyspiesza o kolejne +24%; przerwa w ataku zeruje rozpęd',
      after: 'rozpęd nabiera się szybciej',
    },
    [ItemId.Hourglass]: {
      name: 'Pętla czasu',
      effect: 'dash ma 2 ładunki — dwa zrywy jeden po drugim',
      after: 'dłuższa nietykalność po dashu (+0,04 s)',
    },
    [ItemId.Shuriken]: {
      name: 'Rykoszet',
      effect: 'strzał odbija się od ścian 2 razy zamiast się rozbić',
      next: 'strzał przebija 2 wrogów',
      after: 'strzał przebija o 1 wroga więcej',
    },
    [ItemId.ElectricArrow]: {
      name: 'Iskrownik',
      effect: 'kula przy ramieniu sama razi piorunem najbliższego wroga co 0,8 s',
      next: 'piorun skacze na 2 sąsiadów, dłuższe ogłuszenie',
      after: 'Iskrownik strzela częściej',
    },
    [ItemId.FireFist]: {
      name: 'Pożoga',
      effect: 'płonący wróg wybucha przy śmierci i podpala sąsiadów',
      next: 'mocniejsze podpalenie',
      after: 'mocniejszy wybuch (+3)',
    },
    [ItemId.Quiver]: {
      name: 'Kołczan bez dna',
      effect: 'ładunki wracają 2× szybciej, a strzał z ładunku leci podwójnie (Czarodziejka: +1 kula)',
      after: '+10% obrażeń strzału z ładunku',
    },
    [ItemId.VampireFang]: {
      name: 'Krwawa tarcza',
      effect: 'leczenie przy pełnym HP buduje tarczę do 15% bazowego HP',
      next: 'trafiony cios leczy mocniej',
      after: 'tarcza większa o 3% bazowego HP',
    },
    [ItemId.StormDash]: {
      name: 'Ślad burzy',
      effect: 'dash zostawia na 1,5 s ślad błyskawic, który rani wrogów',
      next: 'mocniejszy dash (+6 obrażeń)',
      after: '+4 obrażeń dasha i śladu',
    },
    [ItemId.FrostShard]: {
      name: 'Zamrożenie',
      effect: 'trafienie spowolnionego wroga zamraża go na 1 s; zamrożony pęka przy śmierci i spowalnia sąsiadów',
      next: 'silniejsze spowolnienie (50%)',
      after: 'spowolnienie +5%',
    },
  },
  heart: { bonusMaxHp: 20 },
  // Elektryczna strzała od 1. kopii: piorun przeskakuje z trafionego na 1 sąsiada (2. kopia — na 2).
  chain: { range: 60, damageFraction: 0.4, targetsPerCopy: 1, maxTargets: 2 },
  // Ok. 10 obrażeń/s w jeden cel (ok. 25% ostrzału łucznika) i więcej w tłumie; bije bossa pełną siłą.
  sparker: { intervalMs: [800, 700, 650], range: 160, damage: 8, chains: 2, chainRange: 70 },
  // Co 3. atak: fala ok. 135 px (300 px/s × 0,45 s), 75% obrażeń ataku, przebija wszystkich.
  bladeWave: { every: 3, damageFraction: 0.75, speed: 300, lifetimeMs: 450, radius: 7, knockback: 120 },
  // 3 stopnie po 8%: z Rękawicami +3 (+36%) rozpęd dochodzi do limitu +60% tempa (STAT_LIMITS).
  attackRamp: { stepPct: 0.08, steps: 3, stepEveryMs: [600, 500, 400], resetAfterMs: 700 },
  hourglass: { dashCharges: 2, guardAfterMs: [0, 40, 80] },
  ricochet: { bounces: 2, extraLifetimeMs: 250 },
  pyre: { radius: 32, damage: [12, 15, 18] },
  quiver: { rechargeMultiplier: 0.5, twinSpreadDeg: 8, extraOrbs: 1, extraVolleyArrows: 2, chargedDamage: [1, 1.1, 1.2] },
  bloodShield: { maxBaseHpPct: [0.15, 0.18, 0.21] },
  stormTrail: { durationMs: 1500, tickMs: 250, radius: 10, damageFraction: 0.35, spacing: 10 },
  // Krok U8c: ok. 2/3 ciosu barbarzyńcy w każdego dotkniętego; dash poszerzony o 6 px, żeby tłum dało się „rozdeptać”.
  stomp: { damage: [14, 16, 18], knockback: 320, radiusBonus: 6 },
  frost: { freezeMs: 1000, shatterRadius: 40, shatterSlow: { pct: 0.5, durationMs: 1500 } },
};

/** Wygląd przemian (krok 150) — figury geometryczne do czasu arkuszy z generatora; czysto wizualne. */
export const EVOLUTION_VISUAL = {
  /** Piorun: zygzak z `segments` odcinków, odchylenie do `jitter` px, gaśnie przez `fadeMs`. */
  bolt: { segments: 6, jitter: 5, fadeMs: 140, outer: 0x6ec6ff, inner: 0xfffbe0, outerWidth: 3, innerWidth: 1 },
  /** Kula Iskrownika nad ramieniem: krąży po elipsie wokół punktu nad bohaterem. */
  sparker: { offsetY: -20, orbitX: 9, orbitY: 3, periodMs: 1400, radius: 3, glowRadius: 6, color: 0xfff06a, glow: 0x6ec6ff },
  /** Fala ostrza: półksiężyc w teksturze 20×20. */
  crescent: { key: 'evo-crescent', size: 20, color: 0xe8f4ff, edge: 0x8fc8ff },
  /** Krwawa tarcza: pierścień wokół bohatera, grubszy przy pełnej tarczy. */
  bloodShield: { radius: 15, color: 0xff3a5a, alpha: 0.7 },
  /** Ślad burzy: migoczące odcinki między punktami śladu. */
  stormTrail: { color: 0x9a86ff, core: 0xe6e0ff, width: 3 },
  /** Wybuch Pożogi i pęknięcie lodu. */
  pyreColor: 0xff7a2a,
  shatterColor: 0xbff4ff,
} as const;
