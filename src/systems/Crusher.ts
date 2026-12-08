import type { IntRange } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import type { GoldReward } from '@/systems/RoomEvents';

/**
 * Ołtarz zgniatacza (krok 193, pomysł właściciela): po uruchomieniu ołtarza kraty opadają, ściany pokoju się trzęsą
 * i zaczynają zbliżać do siebie. Są stare — wybrane kawałki kruszą się i zostawiają luki, w których da się przeczekać.
 * Gdy ruch się kończy, wolne zostaje tylko 4–6 płytek (same luki); kto stał gdzie indziej, zostaje zgnieciony
 * (obrażenia i przeniesienie do najbliższej luki, nie śmierć na miejscu).
 *
 * Czysta logika bez Phasera. Układ pokoju liczymy w pikselach „lokalnych”: (0, 0) to lewy górny róg wnętrza pokoju.
 * Każdy wiersz kafli ma własną parę tłoków (lewy i prawy), które jadą tak samo szybko, ale mogą zatrzymać się
 * wcześniej (`leftStop`/`rightStop` — miejsce kruszenia). Liczby: `config/crusherConfig.ts`.
 */

export interface CrusherConfig {
  /** Wyłącznik całości (plan U8: „wyłącznik każdej nowości w config”). */
  readonly enabled: boolean;
  /** Szansa na pokój z ołtarzem na piętrze (indeks = piętro − 1, dalej ostatnia). */
  readonly chanceByFloor: readonly number[];
  /** Najmniejszy pokój (w kaflach): szerokość mieści luki, wysokość — kilka wierszy tłoków. */
  readonly room: { readonly minWidth: number; readonly minHeight: number };
  readonly niches: {
    /** Ile luk (każda to jeden wiersz kafli). */
    readonly count: IntRange;
    /** Szerokość jednej luki w kaflach. */
    readonly size: IntRange;
    /** Suma kafli wszystkich luk — tyle wolnej posadzki zostaje na końcu („4–6 płytek”). */
    readonly totalTiles: IntRange;
    /** Luka kruszy się najwcześniej po tylu (0..1) drogi do środka pokoju — pierwsze sekundy bez schronienia. */
    readonly minRevealFraction: number;
  };
  readonly timing: {
    /** Drżenie ścian przed ruchem (ms) — telegraf. */
    readonly windupMs: number;
    /** Czas ruchu: baza + przyrost na kafel szerokości pokoju. */
    readonly closeBaseMs: number;
    readonly closePerTileMs: number;
    /** Tempo narastające: droga ∝ (czas)^potęga; 1 = stała prędkość, >1 = coraz szybciej. */
    readonly easePower: number;
    /** Ściany stoją zwarte, zanim się odsuną (ms). */
    readonly holdMs: number;
    /** Czas odsunięcia ścian po wygranej (ms). */
    readonly retractMs: number;
  };
  /** Ostrzeżenie przed skruszeniem kawałka ściany (ms): pęknięcia, pył, znacznik luki na podłodze. */
  readonly crumbleWarnMs: number;
  /** Połowa boku ciała bohatera (px). */
  readonly halfBody: number;
  readonly crush: {
    /** Obrażenia zgniecenia jako ułamek maksymalnego HP, ale nie mniej niż `minDamage`. */
    readonly damageFraction: number;
    readonly minDamage: number;
  };
  /** Odległość (px) od ołtarza, z której działa [E]. */
  readonly interactRadius: number;
  /** Złoto po przetrwaniu. */
  readonly reward: GoldReward;
  /** Ile różnych przedmiotów oddaje ołtarz po przetrwaniu (zabójcza próba płaci więcej niż zwykłe wydarzenia). */
  readonly rewardItems: number;
}

/** Jedna luka: wiersz kafli i przedział kolumn wnętrza pokoju, który zostaje wolny. */
export interface CrusherNiche {
  readonly row: number;
  readonly fromTile: number;
  readonly tiles: number;
}

export interface CrusherLayout {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tilePx: number;
  readonly niches: readonly CrusherNiche[];
  /** Droga lewego tłoka w wierszu (px od lewej ściany) — tam się zatrzymuje i kruszy. */
  readonly leftStop: readonly number[];
  /** Droga prawego tłoka w wierszu (px od prawej ściany). */
  readonly rightStop: readonly number[];
  /** Najdłuższa droga któregokolwiek tłoka. */
  readonly maxTravel: number;
  /** Czas ruchu (ms). */
  readonly closeMs: number;
}

function byFloor(table: readonly number[], floor: number): number {
  return table[Math.min(Math.max(0, floor - 1), table.length - 1)] ?? 0;
}

export function crusherChance(config: CrusherConfig, floorNumber: number): number {
  return config.enabled ? byFloor(config.chanceByFloor, floorNumber) : 0;
}

/** Czy pokój wymiarów w kaflach nadaje się na ołtarz zgniatacza. */
export function fitsCrusher(width: number, height: number, config: CrusherConfig): boolean {
  return width >= config.room.minWidth && height >= config.room.minHeight;
}

/** Rozmiary luk: losuje, aż suma mieści się w `totalTiles`; awaryjnie dwie luki po dwa kafle. */
function pickNicheSizes(maxCount: number, config: CrusherConfig, rng: Rng): number[] {
  const { count, size, totalTiles } = config.niches;
  const kMax = Math.min(count.max, maxCount);
  const kMin = Math.min(count.min, kMax);
  for (let attempt = 0; attempt < 60; attempt++) {
    const k = rng.int(kMin, kMax);
    const sizes = Array.from({ length: k }, () => rng.int(size.min, size.max));
    const sum = sizes.reduce((a, b) => a + b, 0);
    if (sum >= totalTiles.min && sum <= totalTiles.max) return sizes;
  }
  return Array.from({ length: kMin }, () => size.min);
}

/** Wiersze luk: różne i nieprzylegające (między lukami zawsze wiersz zwykłej ściany). */
function pickNicheRows(count: number, heightTiles: number, rng: Rng): number[] {
  const order = Array.from({ length: heightTiles }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const rows: number[] = [];
  for (const row of order) {
    if (rows.length >= count) break;
    if (rows.every((other) => Math.abs(other - row) >= 2)) rows.push(row);
  }
  return rows.sort((a, b) => a - b);
}

/**
 * Układ luk i dróg tłoków dla pokoju `widthTiles × heightTiles`. Zwykły wiersz: oba tłoki jadą do środka i się stykają.
 * Wiersz z luką: lewy tłok staje po `fromTile` kaflach, prawy — przed przedziałem luki; zostaje `tiles` kafli wolnych.
 * Luka nie kruszy się od razu: tłok, który ma stanąć pierwszy, dojeżdża na `minRevealFraction` drogi do środka.
 */
export function planCrusherLayout(widthTiles: number, heightTiles: number, tilePx: number, config: CrusherConfig, rng: Rng): CrusherLayout {
  const maxByRows = Math.max(1, Math.floor((heightTiles + 1) / 2));
  const sizes = pickNicheSizes(maxByRows, config, rng);
  const rows = pickNicheRows(sizes.length, heightTiles, rng);
  const niches: CrusherNiche[] = rows.map((row, i) => {
    const tiles = sizes[i]!;
    const earliest = Math.ceil((config.niches.minRevealFraction * widthTiles) / 2);
    let lo = earliest;
    let hi = widthTiles - tiles - earliest;
    if (hi < lo) {
      lo = 1;
      hi = widthTiles - tiles - 1;
    }
    return { row, fromTile: rng.int(lo, Math.max(lo, hi)), tiles };
  });

  const half = (widthTiles * tilePx) / 2;
  const leftStop = Array.from({ length: heightTiles }, () => half);
  const rightStop = Array.from({ length: heightTiles }, () => half);
  for (const niche of niches) {
    leftStop[niche.row] = niche.fromTile * tilePx;
    rightStop[niche.row] = (widthTiles - niche.fromTile - niche.tiles) * tilePx;
  }
  const maxTravel = Math.max(...leftStop, ...rightStop);
  return {
    widthTiles,
    heightTiles,
    tilePx,
    niches,
    leftStop,
    rightStop,
    maxTravel,
    closeMs: config.timing.closeBaseMs + config.timing.closePerTileMs * widthTiles,
  };
}

/** Ile kafli wolnej posadzki zostaje po zamknięciu (suma luk). */
export function freeTilesAtEnd(layout: CrusherLayout): number {
  return layout.niches.reduce((sum, n) => sum + n.tiles, 0);
}

/** Droga tłoków (px) po `elapsedMs` od startu ruchu: narasta z potęgą `easePower` (tempo rośnie). */
export function travelAt(layout: CrusherLayout, elapsedMs: number, config: CrusherConfig): number {
  const u = Math.min(1, Math.max(0, elapsedMs / layout.closeMs));
  return layout.maxTravel * Math.pow(u, config.timing.easePower);
}

/** Lewy i prawy czoło tłoków w wierszu (px lokalne) przy danej drodze. */
export interface RowFront {
  readonly left: number;
  readonly right: number;
}

export function rowFront(layout: CrusherLayout, travel: number, row: number): RowFront {
  const width = layout.widthTiles * layout.tilePx;
  return {
    left: Math.min(travel, layout.leftStop[row] ?? 0),
    right: width - Math.min(travel, layout.rightStop[row] ?? 0),
  };
}

export enum CrumbleState {
  /** Tłok jedzie. */
  Moving = 'moving',
  /** Zaraz stanie i się skruszy: pęknięcia, pył, znacznik luki. */
  Warning = 'warning',
  /** Stanął, ściana zniszczona. */
  Crumbled = 'crumbled',
}

/** Czas (ms od startu ruchu), w którym tłok w wierszu dojedzie do swojego końca. */
export function stopTimeMs(layout: CrusherLayout, stop: number, config: CrusherConfig): number {
  if (layout.maxTravel <= 0) return 0;
  return layout.closeMs * Math.pow(Math.min(1, stop / layout.maxTravel), 1 / config.timing.easePower);
}

/** Stan kruszenia tłoka luki: `side` — lewy albo prawy. Wiersze bez luki zawsze `Moving` (stykają się w środku). */
export function crumbleState(layout: CrusherLayout, row: number, side: 'left' | 'right', elapsedMs: number, config: CrusherConfig): CrumbleState {
  if (!layout.niches.some((n) => n.row === row)) return CrumbleState.Moving;
  const stop = (side === 'left' ? layout.leftStop : layout.rightStop)[row] ?? 0;
  const at = stopTimeMs(layout, stop, config);
  if (elapsedMs >= at) return CrumbleState.Crumbled;
  return elapsedMs >= at - config.crumbleWarnMs ? CrumbleState.Warning : CrumbleState.Moving;
}

/** Od którego momentu (ms od startu ruchu) luka jest widoczna: ostrzeżenie przed skruszeniem pierwszego tłoka. */
export function nicheRevealMs(layout: CrusherLayout, niche: CrusherNiche, config: CrusherConfig): number {
  const first = Math.min(
    stopTimeMs(layout, layout.leftStop[niche.row] ?? 0, config),
    stopTimeMs(layout, layout.rightStop[niche.row] ?? 0, config),
  );
  return Math.max(0, first - config.crumbleWarnMs);
}

export enum CrusherPhase {
  /** Ołtarz czeka na dotyk. */
  Idle = 'idle',
  /** Ściany drżą, kraty opadły. */
  Windup = 'windup',
  /** Ściany się zbliżają. */
  Closing = 'closing',
  /** Zwarte; przetrwanie zaliczone. */
  Hold = 'hold',
  /** Ściany się odsuwają, kraty w górę. */
  Retract = 'retract',
  Done = 'done',
}

/** Zmiana fazy w tej klatce (do efektów i nagrody); null — bez zmiany. */
export type CrusherChange = CrusherPhase.Closing | CrusherPhase.Hold | CrusherPhase.Retract | CrusherPhase.Done | null;

/** Przebieg zdarzenia od dotyku ołtarza do odsunięcia ścian. */
export class CrusherState {
  private current = CrusherPhase.Idle;
  private phaseStart = 0;

  constructor(
    private readonly layout: CrusherLayout,
    private readonly config: CrusherConfig,
  ) {}

  get phase(): CrusherPhase {
    return this.current;
  }

  /** Trwa walka ze ścianami (ruch albo drżenie przed nim) — kraty zamknięte. */
  get active(): boolean {
    return this.current === CrusherPhase.Windup || this.current === CrusherPhase.Closing || this.current === CrusherPhase.Hold;
  }

  /** Dotyk ołtarza; true tylko za pierwszym razem. */
  start(now: number): boolean {
    if (this.current !== CrusherPhase.Idle) return false;
    this.current = CrusherPhase.Windup;
    this.phaseStart = now;
    return true;
  }

  /** Czas od początku ruchu ścian (ms); przed ruchem 0, po nim — pełny czas ruchu. */
  closeElapsed(now: number): number {
    switch (this.current) {
      case CrusherPhase.Idle:
      case CrusherPhase.Windup:
        return 0;
      case CrusherPhase.Closing:
        return Math.min(this.layout.closeMs, now - this.phaseStart);
      default:
        return this.layout.closeMs;
    }
  }

  /** Droga tłoków (px) teraz: narasta w ruchu, stoi w zwarciu, wraca liniowo przy odsuwaniu. */
  travel(now: number): number {
    if (this.current === CrusherPhase.Retract) {
      const back = Math.min(1, Math.max(0, (now - this.phaseStart) / this.config.timing.retractMs));
      return this.layout.maxTravel * (1 - back);
    }
    if (this.current === CrusherPhase.Done) return 0;
    return travelAt(this.layout, this.closeElapsed(now), this.config);
  }

  update(now: number): CrusherChange {
    const t = this.config.timing;
    const age = now - this.phaseStart;
    switch (this.current) {
      case CrusherPhase.Windup:
        if (age >= t.windupMs) return this.enter(CrusherPhase.Closing, now);
        return null;
      case CrusherPhase.Closing:
        if (age >= this.layout.closeMs) return this.enter(CrusherPhase.Hold, now);
        return null;
      case CrusherPhase.Hold:
        if (age >= t.holdMs) return this.enter(CrusherPhase.Retract, now);
        return null;
      case CrusherPhase.Retract:
        if (age >= t.retractMs) return this.enter(CrusherPhase.Done, now);
        return null;
      default:
        return null;
    }
  }

  private enter<P extends Exclude<CrusherChange, null>>(phase: P, now: number): P {
    this.current = phase;
    this.phaseStart = now;
    return phase;
  }
}

/** Ciało bohatera w pikselach lokalnych pokoju (środek). */
export interface BodyPoint {
  readonly x: number;
  readonly y: number;
}

export type SqueezeResult =
  /** Nic nie dotyka ciała. */
  | { readonly kind: 'free' }
  /** Ściana odepchnęła ciało (albo wsunęło je w wiersz luki) — bez obrażeń. */
  | { readonly kind: 'pushed'; readonly x: number; readonly y: number }
  /** Nie ma miejsca: zgniecenie; ciało trafia do najbliższej luki. */
  | { readonly kind: 'crushed'; readonly x: number; readonly y: number };

function rowRange(layout: CrusherLayout, y: number, half: number): [number, number] {
  const last = layout.heightTiles - 1;
  const first = Math.min(last, Math.max(0, Math.floor((y - half) / layout.tilePx)));
  const end = Math.min(last, Math.max(0, Math.floor((y + half - 1e-6) / layout.tilePx)));
  return [first, end];
}

/**
 * Najbliższe schronienie: środek wiersza o największej wolnej szerokości mieszczącej ciało — najbliższy `from`.
 * Po skruszeniu to zawsze wiersz luki (jej szerokość nigdy nie spada poniżej kafla).
 */
export function refugeFor(layout: CrusherLayout, travel: number, from: BodyPoint, half: number): BodyPoint {
  let best: BodyPoint | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let row = 0; row < layout.heightTiles; row++) {
    const { left, right } = rowFront(layout, travel, row);
    if (right - left < half * 2) continue;
    const spot = { x: (left + right) / 2, y: (row + 0.5) * layout.tilePx };
    const d = Math.hypot(spot.x - from.x, spot.y - from.y);
    if (d < bestDistance) {
      best = spot;
      bestDistance = d;
    }
  }
  return best ?? { x: (layout.widthTiles * layout.tilePx) / 2, y: (layout.heightTiles * layout.tilePx) / 2 };
}

/** Środki luk (px lokalne) — cel bota i znaczniki. */
export function nicheCenters(layout: CrusherLayout): BodyPoint[] {
  return layout.niches.map((n) => ({
    x: (n.fromTile + n.tiles / 2) * layout.tilePx,
    y: (n.row + 0.5) * layout.tilePx,
  }));
}

/**
 * Rozstrzyga ciało względem tłoków. Ciało obejmuje wiersze, które dotyka; wolna szerokość to część wspólna ich
 * rozpiętości. Mieści się — ściana tylko odpycha. Nie mieści się, ale jakiś pojedynczy wiersz tak — ciało
 * wsuwa się w ten wiersz (luka jest ciasna, nie ma co karać za ocieranie o ścianę). Inaczej — zgniecenie.
 */
export function resolveSqueeze(layout: CrusherLayout, travel: number, body: BodyPoint, half: number): SqueezeResult {
  const width = layout.widthTiles * layout.tilePx;
  const [first, last] = rowRange(layout, body.y, half);
  let lo = 0;
  let hi = width;
  for (let row = first; row <= last; row++) {
    const front = rowFront(layout, travel, row);
    lo = Math.max(lo, front.left);
    hi = Math.min(hi, front.right);
  }
  if (hi - lo >= half * 2) {
    const x = Math.min(hi - half, Math.max(lo + half, body.x));
    return x === body.x ? { kind: 'free' } : { kind: 'pushed', x, y: body.y };
  }
  let best: { x: number; y: number; cost: number } | null = null;
  for (let row = first; row <= last; row++) {
    const front = rowFront(layout, travel, row);
    if (front.right - front.left < half * 2) continue;
    const y = Math.min((row + 1) * layout.tilePx - half, Math.max(row * layout.tilePx + half, body.y));
    const x = Math.min(front.right - half, Math.max(front.left + half, body.x));
    const cost = Math.abs(y - body.y) + Math.abs(x - body.x);
    if (!best || cost < best.cost) best = { x, y, cost };
  }
  if (best) return { kind: 'pushed', x: best.x, y: best.y };
  const refuge = refugeFor(layout, travel, body, half);
  return { kind: 'crushed', x: refuge.x, y: refuge.y };
}

/** Obrażenia zgniecenia: ułamek maksymalnego HP, nie mniej niż minimum. */
export function crushDamage(maxHp: number, config: CrusherConfig): number {
  return Math.max(config.crush.minDamage, Math.round(maxHp * config.crush.damageFraction));
}
