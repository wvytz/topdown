import type { Rng } from '@/core/random';

/**
 * Memory (krok 195, pomysł właściciela): zabójcza próba z płytkami. Pokój ma siatkę płytek; po dotknięciu ołtarza
 * płytki podświetlają się po kolei (sekwencja), a bohater musi wejść na nie w tej samej kolejności — na każdy krok
 * ma 2 s. Sekwencja rośnie z rundy na rundę (od 3 płytek o jedną w górę, jak w „Simon says”). Pomyłka albo
 * spóźnienie to porażenie: kara jak w całej kategorii, bez drugiej szansy, bez nagrody.
 *
 * Wariacja własna: w co-opie płytki są podzielone między bohaterów (szachownica barw) — płytkę zalicza tylko jej
 * właściciel, więc krok partnera trzeba zostawić partnerowi.
 *
 * Czysta logika bez Phasera. Układ liczymy w kaflach lokalnych pokoju: (0, 0) to lewy górny kafel wnętrza.
 * Liczby: `config/memoryConfig.ts`.
 */

export interface MemoryConfig {
  readonly enabled: boolean;
  /** Najmniejszy pokój (w kaflach): siatka płytek ma co najmniej `minPlates` płytek. */
  readonly room: { readonly minWidth: number; readonly minHeight: number };
  readonly grid: {
    /**
     * Odstępy między środkami płytek w kaflach, od najchętniej używanego (3 = dwa kafle przejścia między płytkami,
     * trudniej o przypadkowe wejście); gdy pokój jest za mały na `minPlates` płytek, następny z listy (2 = jeden kafel).
     */
    readonly spacings: readonly number[];
    readonly maxCols: number;
    readonly maxRows: number;
    readonly minPlates: number;
    /** Ile jest różnych run (każda płytka ma własną); co najmniej `maxCols * maxRows`. */
    readonly runes: number;
  };
  /** Długość sekwencji w pierwszej rundzie i liczba rund (każda kolejna o jeden dłuższa). */
  readonly rounds: { readonly startLength: number; readonly count: number };
  readonly timing: {
    /** Drżenie i zamknięcie krat przed pierwszym pokazem (ms). */
    readonly windupMs: number;
    /** Jak długo świeci płytka w pokazie i przerwa między płytkami (ms). */
    readonly showMs: number;
    readonly showGapMs: number;
    /** Przerwa po udanej rundzie przed kolejnym pokazem (ms). */
    readonly roundPauseMs: number;
    /** Czas na każdy krok (ms) — „2 sekundy” z projektu; pierwszy krok rundy dostaje dodatek. */
    readonly stepWindowMs: number;
    readonly firstStepBonusMs: number;
    /** Po wygranej i po porażce: jak długo kraty zostają, zanim się otworzą (ms). */
    readonly winHoldMs: number;
    readonly failHoldMs: number;
  };
  /** Połowa boku strefy płytki (px): ciało zalicza płytkę, gdy jego środek jest w strefie. */
  readonly plateHalf: number;
  /** Odległość (px) od ołtarza, z której działa [E]. */
  readonly interactRadius: number;
}

export interface MemoryPlate {
  readonly id: number;
  /** Kafel płytki w układzie lokalnym pokoju. */
  readonly tx: number;
  readonly ty: number;
  /** Właściciel w co-opie (szachownica): 0 — pierwszy bohater, 1 — drugi. */
  readonly owner: 0 | 1;
  /** Numer runy płytki (unikalny w pokoju): to ona się podświetla w pokazie, nie cała płytka. */
  readonly rune: number;
}

export interface MemoryLayout {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tilePx: number;
  /** Odstęp między płytkami użyty w tym pokoju (kafle). */
  readonly spacing: number;
  /** Kafel ołtarza (lokalny) — tam nie ma płytki. */
  readonly altar: { readonly tx: number; readonly ty: number };
  readonly plates: readonly MemoryPlate[];
  /** Pełna sekwencja ostatniej rundy; runda r używa jej początku. */
  readonly sequence: readonly number[];
}

/** Czy pokój wymiarów w kaflach mieści siatkę płytek. */
export function fitsMemory(width: number, height: number, config: MemoryConfig): boolean {
  if (!config.enabled || width < config.room.minWidth || height < config.room.minHeight) return false;
  const grid = gridSize(width, height, config);
  return grid.cols * grid.rows >= config.grid.minPlates;
}

/** Siatka: pierwszy odstęp z listy, przy którym mieści się `minPlates` płytek (inaczej ostatni — najciaśniejszy). */
function gridSize(width: number, height: number, config: MemoryConfig): { cols: number; rows: number; spacing: number } {
  const { spacings, maxCols, maxRows, minPlates } = config.grid;
  let best = { cols: 0, rows: 0, spacing: spacings[spacings.length - 1] ?? 2 };
  for (const spacing of spacings) {
    // Płytki co `spacing` kafli z marginesem co najmniej jednego kafla od muru (wejścia zostają wolne).
    const fit = (size: number): number => Math.max(0, Math.floor((size - 3) / spacing) + 1);
    best = { cols: Math.min(maxCols, fit(width)), rows: Math.min(maxRows, fit(height)), spacing };
    if (best.cols * best.rows >= minPlates) return best;
  }
  return best;
}

/** Długość sekwencji w rundzie (0-based). */
export function roundLength(config: MemoryConfig, round: number): number {
  return config.rounds.startLength + round;
}

export function totalRounds(config: MemoryConfig): number {
  return config.rounds.count;
}

/**
 * Sekwencja: kolejne płytki nigdy się nie powtarzają pod rząd; w co-opie pierwsza runda zawiera płytki obu właścicieli
 * (inaczej jeden z bohaterów mógłby przez całą rundę nic nie robić).
 */
export function buildSequence(plates: readonly MemoryPlate[], length: number, coop: boolean, firstRound: number, rng: Rng): number[] {
  if (plates.length < 2) return plates.map((p) => p.id);
  let sequence: number[] = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    sequence = [];
    for (let i = 0; i < length; i++) {
      let pick = rng.int(0, plates.length - 1);
      if (i > 0 && plates[pick]!.id === sequence[i - 1]) pick = (pick + 1) % plates.length;
      sequence.push(plates[pick]!.id);
    }
    if (!coop) return sequence;
    const owners = new Set(sequence.slice(0, firstRound).map((id) => plates.find((p) => p.id === id)?.owner));
    if (owners.size > 1) return sequence;
  }
  return sequence;
}

/** Siatka płytek w pokoju `width × height` kafli: wyśrodkowana, bez płytki na kaflu ołtarza (środek pokoju). */
export function planMemoryLayout(widthTiles: number, heightTiles: number, tilePx: number, config: MemoryConfig, coop: boolean, rng: Rng): MemoryLayout {
  const { cols, rows, spacing } = gridSize(widthTiles, heightTiles, config);
  const spanX = spacing * (cols - 1) + 1;
  const spanY = spacing * (rows - 1) + 1;
  const startX = Math.floor((widthTiles - spanX) / 2);
  const startY = Math.floor((heightTiles - spanY) / 2);
  const altar = { tx: Math.floor(widthTiles / 2), ty: Math.floor(heightTiles / 2) };
  // Runy: losowa, ale unikalna w pokoju kolejność (deterministycznie z seeda).
  const runeOrder = Array.from({ length: config.grid.runes }, (_, i) => i);
  for (let i = runeOrder.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [runeOrder[i], runeOrder[j]] = [runeOrder[j]!, runeOrder[i]!];
  }
  const plates: MemoryPlate[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const tx = startX + col * spacing;
      const ty = startY + row * spacing;
      if (tx === altar.tx && ty === altar.ty) continue;
      plates.push({ id: plates.length, tx, ty, owner: ((col + row) % 2) as 0 | 1, rune: runeOrder[plates.length]! });
    }
  }
  const finalLength = roundLength(config, config.rounds.count - 1);
  const sequence = buildSequence(plates, finalLength, coop, config.rounds.startLength, rng);
  return { widthTiles, heightTiles, tilePx, spacing, altar, plates, sequence };
}

/** Środek płytki w pikselach lokalnych pokoju. */
export function plateCenter(layout: MemoryLayout, plate: MemoryPlate): { x: number; y: number } {
  return { x: (plate.tx + 0.5) * layout.tilePx, y: (plate.ty + 0.5) * layout.tilePx };
}

/** Płytka pod ciałem (środek w strefie płytki) albo null. */
export function plateUnder(layout: MemoryLayout, point: { readonly x: number; readonly y: number }, half: number): MemoryPlate | null {
  for (const plate of layout.plates) {
    const c = plateCenter(layout, plate);
    if (Math.abs(point.x - c.x) <= half && Math.abs(point.y - c.y) <= half) return plate;
  }
  return null;
}

/** Kafel lokalny punktu (piksele lokalne) albo null poza pokojem. */
export function tileOf(layout: MemoryLayout, point: { readonly x: number; readonly y: number }): { tx: number; ty: number } | null {
  const tx = Math.floor(point.x / layout.tilePx);
  const ty = Math.floor(point.y / layout.tilePx);
  if (tx < 0 || ty < 0 || tx >= layout.widthTiles || ty >= layout.heightTiles) return null;
  return { tx, ty };
}

/**
 * Droga po kaflach pokoju omijająca płytki (poza celem) — dla bota-partnera: płytka pod nogami to nie jego krok.
 * Ruch tylko w czterech kierunkach (bez ścinania rogów). Zwraca kafle od startu (bez niego) do celu; null — brak drogi.
 */
export function memoryPath(layout: MemoryLayout, from: { tx: number; ty: number }, goal: { tx: number; ty: number }): { tx: number; ty: number }[] | null {
  const key = (t: { tx: number; ty: number }): number => t.ty * layout.widthTiles + t.tx;
  const blocked = new Set(layout.plates.filter((p) => !(p.tx === goal.tx && p.ty === goal.ty)).map((p) => key(p)));
  const cameFrom = new Map<number, { tx: number; ty: number } | null>([[key(from), null]]);
  const queue = [from];
  const steps = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head]!;
    if (here.tx === goal.tx && here.ty === goal.ty) {
      const path: { tx: number; ty: number }[] = [];
      for (let t: { tx: number; ty: number } | null = here; t && key(t) !== key(from); t = cameFrom.get(key(t)) ?? null) path.unshift(t);
      return path;
    }
    for (const { dx, dy } of steps) {
      const next = { tx: here.tx + dx, ty: here.ty + dy };
      if (next.tx < 0 || next.ty < 0 || next.tx >= layout.widthTiles || next.ty >= layout.heightTiles) continue;
      if (blocked.has(key(next)) || cameFrom.has(key(next))) continue;
      cameFrom.set(key(next), here);
      queue.push(next);
    }
  }
  return null;
}

/** Najbliższy kafel bez płytki (np. bot stoi na płytce i ma z niej zejść). */
export function nearestFreeTile(layout: MemoryLayout, from: { tx: number; ty: number }): { tx: number; ty: number } {
  const taken = new Set(layout.plates.map((p) => `${p.tx},${p.ty}`));
  let best = from;
  let bestD = Number.POSITIVE_INFINITY;
  for (let ty = 0; ty < layout.heightTiles; ty++) {
    for (let tx = 0; tx < layout.widthTiles; tx++) {
      if (taken.has(`${tx},${ty}`)) continue;
      const d = Math.abs(tx - from.tx) + Math.abs(ty - from.ty);
      if (d < bestD) {
        best = { tx, ty };
        bestD = d;
      }
    }
  }
  return best;
}

export enum MemoryPhase {
  /** Ołtarz czeka na dotyk. */
  Idle = 'idle',
  /** Kraty opadły, płytki budzą się do życia. */
  Windup = 'windup',
  /** Płytki podświetlają się po kolei. */
  Show = 'show',
  /** Bohater wchodzi na płytki; każdy krok ma limit czasu. */
  Input = 'input',
  /** Runda zaliczona, chwila przerwy przed dłuższą sekwencją. */
  Between = 'between',
  /** Wszystkie rundy zaliczone; kraty jeszcze stoją. */
  Win = 'win',
  /** Pomyłka albo spóźnienie; kraty jeszcze stoją. */
  Fail = 'fail',
  Done = 'done',
}

export type MemoryFailReason = 'wrong' | 'late';

/** Zdarzenie tej klatki (do efektów, dźwięku i nagrody). */
export type MemoryEvent =
  | { readonly kind: 'show-start'; readonly round: number }
  | { readonly kind: 'input-start'; readonly round: number }
  | { readonly kind: 'step-ok'; readonly plate: number; readonly index: number }
  | { readonly kind: 'round-ok'; readonly round: number }
  | { readonly kind: 'win' }
  | { readonly kind: 'fail'; readonly reason: MemoryFailReason; readonly plate: number | null; readonly culprit: 0 | 1 | null }
  | { readonly kind: 'done'; readonly won: boolean };

/** Przebieg próby od dotyku ołtarza do otwarcia krat. */
export class MemoryState {
  private current = MemoryPhase.Idle;
  private phaseStart = 0;
  private roundIndex = 0;
  private stepIndex = 0;
  private lastStepAt = 0;
  private won = false;

  constructor(
    private readonly layout: MemoryLayout,
    private readonly config: MemoryConfig,
  ) {}

  get phase(): MemoryPhase {
    return this.current;
  }

  /** Kraty zamknięte, próba trwa. */
  get active(): boolean {
    return this.current !== MemoryPhase.Idle && this.current !== MemoryPhase.Done;
  }

  get round(): number {
    return this.roundIndex;
  }

  get rounds(): number {
    return this.config.rounds.count;
  }

  get step(): number {
    return this.stepIndex;
  }

  get length(): number {
    return roundLength(this.config, this.roundIndex);
  }

  get succeeded(): boolean {
    return this.won;
  }

  /** Płytka, na którą trzeba teraz wejść (tylko w fazie wejścia). */
  get expected(): MemoryPlate | null {
    if (this.current !== MemoryPhase.Input) return null;
    return this.layout.plates[this.layout.sequence[this.stepIndex] ?? -1] ?? null;
  }

  start(now: number): boolean {
    if (this.current !== MemoryPhase.Idle) return false;
    this.enter(MemoryPhase.Windup, now);
    return true;
  }

  /** Płytka podświetlona w pokazie teraz (id) albo null. */
  litPlate(now: number): number | null {
    if (this.current !== MemoryPhase.Show) return null;
    const { showMs, showGapMs } = this.config.timing;
    const age = now - this.phaseStart;
    const index = Math.floor(age / (showMs + showGapMs));
    if (index >= this.length || age % (showMs + showGapMs) >= showMs) return null;
    return this.layout.sequence[index] ?? null;
  }

  /** Ile czasu (0..1) zostało na bieżący krok; 1 poza fazą wejścia. */
  stepTimeLeft(now: number): number {
    if (this.current !== MemoryPhase.Input) return 1;
    const window = this.stepWindow();
    return Math.max(0, Math.min(1, 1 - (now - this.lastStepAt) / window));
  }

  private stepWindow(): number {
    const { stepWindowMs, firstStepBonusMs } = this.config.timing;
    return stepWindowMs + (this.stepIndex === 0 ? firstStepBonusMs : 0);
  }

  /**
   * Bohater wszedł na płytkę. `hero` — jego miejsce w drużynie (0/1); `owner` — kto ma zaliczać tę płytkę
   * (null: każdy — solo albo partner powalony). Poza fazą wejścia nic się nie dzieje.
   */
  stepOn(now: number, plateId: number, hero: 0 | 1, owner: 0 | 1 | null): MemoryEvent[] {
    if (this.current !== MemoryPhase.Input) return [];
    const wanted = this.layout.sequence[this.stepIndex];
    const right = plateId === wanted && (owner === null || owner === hero);
    if (!right) return this.fail('wrong', plateId, hero, now);
    const events: MemoryEvent[] = [{ kind: 'step-ok', plate: plateId, index: this.stepIndex }];
    this.stepIndex++;
    this.lastStepAt = now;
    if (this.stepIndex >= this.length) {
      events.push({ kind: 'round-ok', round: this.roundIndex });
      if (this.roundIndex + 1 >= this.config.rounds.count) {
        this.won = true;
        this.enter(MemoryPhase.Win, now);
        events.push({ kind: 'win' });
      } else {
        this.enter(MemoryPhase.Between, now);
      }
    }
    return events;
  }

  /** `ownerOf(plateId)` — kto zalicza tę płytkę (do przypisania winy za spóźnienie). */
  update(now: number, ownerOf: (plateId: number) => 0 | 1 | null): MemoryEvent[] {
    const t = this.config.timing;
    const age = now - this.phaseStart;
    switch (this.current) {
      case MemoryPhase.Windup:
        if (age >= t.windupMs) return this.beginShow(now);
        return [];
      case MemoryPhase.Show:
        if (age >= this.length * (t.showMs + t.showGapMs)) {
          this.enter(MemoryPhase.Input, now);
          this.stepIndex = 0;
          this.lastStepAt = now;
          return [{ kind: 'input-start', round: this.roundIndex }];
        }
        return [];
      case MemoryPhase.Input:
        if (now - this.lastStepAt >= this.stepWindow()) {
          const wanted = this.layout.sequence[this.stepIndex] ?? null;
          return this.fail('late', wanted, wanted === null ? null : ownerOf(wanted), now);
        }
        return [];
      case MemoryPhase.Between:
        if (age >= t.roundPauseMs) {
          this.roundIndex++;
          return this.beginShow(now);
        }
        return [];
      case MemoryPhase.Win:
        if (age >= t.winHoldMs) {
          this.enter(MemoryPhase.Done, now);
          return [{ kind: 'done', won: true }];
        }
        return [];
      case MemoryPhase.Fail:
        if (age >= t.failHoldMs) {
          this.enter(MemoryPhase.Done, now);
          return [{ kind: 'done', won: false }];
        }
        return [];
      default:
        return [];
    }
  }

  private beginShow(now: number): MemoryEvent[] {
    this.enter(MemoryPhase.Show, now);
    this.stepIndex = 0;
    return [{ kind: 'show-start', round: this.roundIndex }];
  }

  private fail(reason: MemoryFailReason, plate: number | null, culprit: 0 | 1 | null, now: number): MemoryEvent[] {
    this.enter(MemoryPhase.Fail, now);
    return [{ kind: 'fail', reason, plate, culprit }];
  }

  private enter(phase: MemoryPhase, now: number): void {
    this.current = phase;
    this.phaseStart = now;
  }
}
