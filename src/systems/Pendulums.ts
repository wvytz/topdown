import type { Rng } from '@/core/random';

/**
 * Wahadła (krok 197, pomysł koordynatora, wybór właściciela 16.12): zabójcza próba rytmu. Pokój ma kilka pasów
 * w poprzek drogi; na każdym pasie wahadło albo kosa (długa belka) kołysze się od ściany do ściany. Belka zasłania
 * większość szerokości pasa, więc przejście jest możliwe tylko w rytmie: gdy belka jest po drugiej stronie.
 * Od uruchomienia ołtarza (start) trzeba dojść do drugiego końca pokoju; tempo kołysania rośnie z każdą sekundą.
 * Trafienie belką to porażka próby: kara jak w całej kategorii, bez drugiej szansy, bez nagrody.
 *
 * Co-op: na podłodze są płytki wstrzymania — kto na niej stoi, zatrzymuje wahadło danego pasa (do `holdMs`, potem
 * płytka się ładuje), więc partner może przejść. Wygrana, gdy wszyscy żywi bohaterowie są po drugiej stronie.
 *
 * Czysta logika bez Phasera. Układ liczymy w układzie próby (u, v): `u` — oś drogi (od końca startowego do mety),
 * `v` — oś w poprzek (od jednej ściany do drugiej); piksele względem lewego górnego rogu wnętrza pokoju zamieniają
 * `uvToLocal` i `localToUv`. Liczby: `config/pendulumConfig.ts`.
 */

/** Najdłuższy uwzględniany odstęp między klatkami i krok całkowania belek (ms). */
const MAX_STEP_MS = 250;
const SUB_STEP_MS = 16;

export type PendulumAxis = 'x' | 'y';

export type PendulumKind = 'pendulum' | 'scythe';

export interface PendulumConfig {
  readonly enabled: boolean;
  /** Najmniejszy pokój w kaflach: `minLength` mieści pasy z końcami, `minAcross` — szerokość pasa. */
  readonly room: { readonly minLength: number; readonly minAcross: number };
  readonly lanes: {
    readonly min: number;
    readonly max: number;
    /** Odstęp między osiami pasów (px). */
    readonly pitchPx: number;
    /** Najmniejsza odległość środka bohatera od ściany w poprzek (px) — tędy prowadzi trasa bota. */
    readonly edgeClearPx: number;
    /** Wolny pas przy ścianie, gdy belka jest pośrodku (px) — bez tego przejście byłoby niemożliwe. */
    readonly minSliverPx: number;
  };
  readonly blade: {
    /** Połowa grubości belki w osi drogi (px). */
    readonly halfU: number;
    /** Długość belki jako ułamek szerokości pokoju w poprzek (połowa długości liczona od środka pasa). */
    readonly pendulumFraction: number;
    readonly scytheFraction: number;
  };
  /** Promień ciała bohatera przy trafieniu (px) — stopy, nie cały sprite. */
  readonly heroRadius: number;
  readonly tempo: {
    /** Okres pełnego wahnięcia (ms) na starcie i po narośnięciu tempa (liniowo przez `rampMs`). */
    readonly periodStartMs: number;
    readonly periodEndMs: number;
    readonly rampMs: number;
  };
  /** Przesunięcia faz pasów (ułamek okresu), przydzielane pasom w losowej kolejności. */
  readonly phaseOffsets: readonly number[];
  readonly timing: { readonly windupMs: number; readonly winHoldMs: number; readonly failHoldMs: number };
  /** Płytki wstrzymania (tylko co-op). */
  readonly plate: {
    readonly radius: number;
    /** Ile ms płytka wstrzymuje pas, zanim się wyczerpie. */
    readonly holdMs: number;
    /** Po wyczerpaniu płytka działa dopiero po naładowaniu do tylu ms. */
    readonly resumeAtMs: number;
    /** Ładowanie, gdy nikt na niej nie stoi (ms ładunku na ms czasu). */
    readonly rechargePerMs: number;
  };
  /** Odległość (px) od ołtarza startowego, z której działa [E]. */
  readonly interactRadius: number;
  /** Założenia bota-partnera: zakres prędkości chodu (px/s) i czas reakcji, z których liczy okno przejścia pasa. */
  readonly bot: { readonly minSpeed: number; readonly maxSpeed: number; readonly reactMs: number; readonly stepMs: number; readonly marginPx: number };
}

export interface PendulumLane {
  readonly index: number;
  readonly kind: PendulumKind;
  /** Oś pasa w osi drogi (px). */
  readonly u: number;
  /** Połowa długości belki (px). */
  readonly halfLen: number;
  /** Wychylenie środka belki od środka pokoju (px); w skrajnym położeniu belka dotyka ściany. */
  readonly amplitude: number;
  /** Faza początkowa (ułamek okresu). */
  readonly offset: number;
}

export interface PendulumPlate {
  /** Pas, który wstrzymuje. */
  readonly lane: number;
  readonly u: number;
  readonly v: number;
}

export interface PendulumLayout {
  readonly axis: PendulumAxis;
  /** true — koniec startowy jest przy większych współrzędnych pokoju (odwrócenie osi drogi). */
  readonly flip: boolean;
  readonly tilePx: number;
  readonly lengthPx: number;
  readonly acrossPx: number;
  readonly lanes: readonly PendulumLane[];
  /** Ołtarz startowy i meta (środek poprzecznie). */
  readonly startAltar: { readonly u: number; readonly v: number };
  readonly finishAltar: { readonly u: number; readonly v: number };
  /** Od tej wartości `u` bohater jest za ostatnim pasem. */
  readonly finishU: number;
  readonly plates: readonly PendulumPlate[];
}

export function pendulumDims(widthTiles: number, heightTiles: number): { readonly axis: PendulumAxis; readonly length: number; readonly across: number } {
  return widthTiles >= heightTiles ? { axis: 'x', length: widthTiles, across: heightTiles } : { axis: 'y', length: heightTiles, across: widthTiles };
}

/** Czy pokój wymiarów w kaflach mieści próbę. */
export function fitsPendulums(width: number, height: number, config: PendulumConfig, tilePx: number): boolean {
  if (!config.enabled) return false;
  const { length, across } = pendulumDims(width, height);
  if (length < config.room.minLength || across < config.room.minAcross) return false;
  return laneCount(length * tilePx, config) >= config.lanes.min;
}

/** Ile pasów mieści pokój: zostają po bokach pasy startowy i końcowy co najmniej o szerokości `pitch`/2 + ołtarz. */
export function laneCount(lengthPx: number, config: PendulumConfig): number {
  const { pitchPx, max } = config.lanes;
  const endsPx = pitchPx * 0.75;
  return Math.max(0, Math.min(max, Math.floor((lengthPx - 2 * endsPx) / pitchPx)));
}

/** Zamiana układu próby (u, v) w piksele lokalne pokoju (0, 0 = lewy górny róg wnętrza). */
export function uvToLocal(layout: Pick<PendulumLayout, 'axis' | 'flip' | 'lengthPx'>, u: number, v: number): { x: number; y: number } {
  const along = layout.flip ? layout.lengthPx - u : u;
  return layout.axis === 'x' ? { x: along, y: v } : { x: v, y: along };
}

export function localToUv(layout: Pick<PendulumLayout, 'axis' | 'flip' | 'lengthPx'>, point: { readonly x: number; readonly y: number }): { u: number; v: number } {
  const along = layout.axis === 'x' ? point.x : point.y;
  return { u: layout.flip ? layout.lengthPx - along : along, v: layout.axis === 'x' ? point.y : point.x };
}

/**
 * Układ pasów w pokoju `width × height` kafli. `flip` wybiera, który koniec jest startowy (strona wejścia do pokoju).
 * Fazy pasów to losowa kolejność `phaseOffsets` (deterministycznie z seeda); co drugi pas to kosa (dłuższa belka).
 */
export function planPendulumLayout(widthTiles: number, heightTiles: number, tilePx: number, config: PendulumConfig, coop: boolean, flip: boolean, rng: Rng): PendulumLayout {
  const { axis, length, across } = pendulumDims(widthTiles, heightTiles);
  const lengthPx = length * tilePx;
  const acrossPx = across * tilePx;
  const n = Math.max(1, laneCount(lengthPx, config));
  const pitch = config.lanes.pitchPx;
  const zone = (lengthPx - n * pitch) / 2;
  const offsets = [...config.phaseOffsets];
  for (let i = offsets.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [offsets[i], offsets[j]] = [offsets[j]!, offsets[i]!];
  }
  const lanes: PendulumLane[] = [];
  for (let i = 0; i < n; i++) {
    const kind: PendulumKind = i % 2 === 0 ? 'pendulum' : 'scythe';
    const fraction = kind === 'scythe' ? config.blade.scytheFraction : config.blade.pendulumFraction;
    const halfLen = Math.min((fraction * acrossPx) / 2, acrossPx / 2 - config.lanes.minSliverPx);
    lanes.push({ index: i, kind, u: zone + pitch * (i + 0.5), halfLen, amplitude: acrossPx / 2 - halfLen, offset: offsets[i % offsets.length] ?? 0 });
  }
  const mid = acrossPx / 2;
  const plates: PendulumPlate[] = coop ? lanes.map((lane) => ({ lane: lane.index, u: lane.u - pitch / 2, v: mid })) : [];
  return {
    axis,
    flip,
    tilePx,
    lengthPx,
    acrossPx,
    lanes,
    startAltar: { u: Math.min(zone * 0.5, tilePx * 0.6), v: mid },
    finishAltar: { u: lengthPx - Math.min(zone * 0.5, tilePx * 0.6), v: mid },
    finishU: zone + pitch * n,
    plates,
  };
}

/** Środek belki w osi poprzecznej przy fazie `phase` (ułamek okresu, bez zawijania). */
export function barCenterV(layout: Pick<PendulumLayout, 'acrossPx'>, lane: PendulumLane, phase: number): number {
  return layout.acrossPx / 2 + lane.amplitude * Math.sin(2 * Math.PI * (lane.offset + phase));
}

/** Czy punkt (u, v) trafia belka stojąca w `barV`. */
export function bladeHits(lane: PendulumLane, barV: number, point: { readonly u: number; readonly v: number }, config: PendulumConfig, extra = 0): boolean {
  const r = config.heroRadius + extra;
  return Math.abs(point.u - lane.u) <= config.blade.halfU + r && Math.abs(point.v - barV) <= lane.halfLen + r;
}

/** Połowa szerokości pasa niebezpiecznego w osi drogi (belka + promień ciała), px. */
export function laneBand(config: PendulumConfig): number {
  return config.blade.halfU + config.heroRadius;
}

export enum PendulumPhase {
  /** Ołtarz startowy czeka na dotyk. */
  Idle = 'idle',
  /** Kraty opadły, belki się rozkręcają. */
  Windup = 'windup',
  /** Belki kołyszą się, tempo rośnie; bohaterowie idą do mety. */
  Run = 'run',
  Win = 'win',
  Fail = 'fail',
  Done = 'done',
}

/** Bohater w układzie próby; do aktualizacji podajemy tylko żywych. */
export interface PendulumHero {
  /** Miejsce w drużynie (0/1). */
  readonly slot: 0 | 1;
  readonly u: number;
  readonly v: number;
}

export type PendulumEvent =
  | { readonly kind: 'run-start' }
  | { readonly kind: 'beat'; readonly lane: number }
  | { readonly kind: 'hold'; readonly lane: number; readonly on: boolean }
  | { readonly kind: 'reach'; readonly hero: 0 | 1 }
  | { readonly kind: 'hit'; readonly hero: 0 | 1; readonly lane: number }
  | { readonly kind: 'win' }
  | { readonly kind: 'done'; readonly won: boolean };

/** Przebieg próby od dotyku ołtarza do otwarcia krat. */
export class PendulumState {
  private current = PendulumPhase.Idle;
  private phaseStart = 0;
  private lastNow = 0;
  private runMs = 0;
  private won = false;
  private readonly phases: number[];
  private readonly held: boolean[];
  private readonly charge: number[];
  private readonly locked: boolean[];
  private readonly reached = new Set<number>();

  constructor(
    private readonly layout: PendulumLayout,
    private readonly config: PendulumConfig,
  ) {
    this.phases = layout.lanes.map(() => 0);
    this.held = layout.lanes.map(() => false);
    this.charge = layout.plates.map(() => config.plate.holdMs);
    this.locked = layout.plates.map(() => false);
  }

  get phase(): PendulumPhase {
    return this.current;
  }

  /** Kraty zamknięte, próba trwa. */
  get active(): boolean {
    return this.current !== PendulumPhase.Idle && this.current !== PendulumPhase.Done;
  }

  get succeeded(): boolean {
    return this.won;
  }

  /** Okres wahnięcia teraz (ms): rośnie tempo, więc maleje. */
  get period(): number {
    const { periodStartMs, periodEndMs, rampMs } = this.config.tempo;
    const t = Math.max(0, Math.min(1, this.runMs / rampMs));
    return periodStartMs + (periodEndMs - periodStartMs) * t;
  }

  /** Ułamek rozkręcenia tempa (0..1) — do paska i dźwięku. */
  get tempo(): number {
    return Math.max(0, Math.min(1, this.runMs / this.config.tempo.rampMs));
  }

  start(now: number): boolean {
    if (this.current !== PendulumPhase.Idle) return false;
    this.lastNow = now;
    this.enter(PendulumPhase.Windup, now);
    return true;
  }

  /** Środek belki pasa (oś poprzeczna) teraz. */
  barV(lane: number): number {
    const l = this.layout.lanes[lane];
    return l ? barCenterV(this.layout, l, this.phases[lane] ?? 0) : this.layout.acrossPx / 2;
  }

  /** Środek belki za `aheadMs` przy stałym okresie i bez wstrzymania — do przewidywania bota. */
  barVAhead(lane: number, aheadMs: number): number {
    const l = this.layout.lanes[lane];
    if (!l) return this.layout.acrossPx / 2;
    return barCenterV(this.layout, l, (this.phases[lane] ?? 0) + aheadMs / this.period);
  }

  /** Szybkość belki pasa 0..1 (1 — przechodzi środek, 0 — skrajne wychylenie albo wstrzymana) — do pulsu pasów. */
  laneSpeed(lane: number): number {
    const l = this.layout.lanes[lane];
    if (!l || this.held[lane]) return 0;
    return Math.abs(Math.cos(2 * Math.PI * (l.offset + (this.phases[lane] ?? 0))));
  }

  /** Jak daleko jest wstęp (0..1): belki „rozkręcają się” w tym czasie. */
  windupProgress(now: number): number {
    if (this.current === PendulumPhase.Idle) return 0;
    if (this.current !== PendulumPhase.Windup) return 1;
    return Math.max(0, Math.min(1, (now - this.phaseStart) / this.config.timing.windupMs));
  }

  laneHeld(lane: number): boolean {
    return this.held[lane] ?? false;
  }

  /** Ładunek płytki 0..1 i czy jest zablokowana (czeka na naładowanie). */
  plateCharge(index: number): { readonly charge: number; readonly locked: boolean } {
    return { charge: (this.charge[index] ?? 0) / this.config.plate.holdMs, locked: this.locked[index] ?? false };
  }

  hasReached(slot: 0 | 1): boolean {
    return this.reached.has(slot);
  }

  /** Zaktualizuj próbę; `heroes` — żywi bohaterowie w układzie próby. */
  update(now: number, heroes: readonly PendulumHero[]): PendulumEvent[] {
    // Zegar belek idzie razem z zegarem gry (też przy wolnych klatkach); dłuższa przerwa (np. karta w tle) jest ucinana.
    const dt = Math.max(0, Math.min(MAX_STEP_MS, now - this.lastNow));
    this.lastNow = now;
    const age = now - this.phaseStart;
    const t = this.config.timing;
    switch (this.current) {
      case PendulumPhase.Windup:
        if (age >= t.windupMs) {
          this.enter(PendulumPhase.Run, now);
          return [{ kind: 'run-start' }];
        }
        return [];
      case PendulumPhase.Run:
        return this.run(dt, now, heroes);
      case PendulumPhase.Win:
        if (age >= t.winHoldMs) {
          this.enter(PendulumPhase.Done, now);
          return [{ kind: 'done', won: true }];
        }
        return [];
      case PendulumPhase.Fail:
        if (age >= t.failHoldMs) {
          this.enter(PendulumPhase.Done, now);
          return [{ kind: 'done', won: false }];
        }
        return [];
      default:
        return [];
    }
  }

  private run(dt: number, now: number, heroes: readonly PendulumHero[]): PendulumEvent[] {
    const events: PendulumEvent[] = [];
    this.updatePlates(dt, heroes, events);
    // Podkroki: przy wolnej klatce belka nie „przeskakuje” stojącego bohatera.
    let left = dt;
    do {
      const step = Math.min(SUB_STEP_MS, left);
      this.runMs += step;
      const period = this.period;
      this.layout.lanes.forEach((lane, i) => {
        if (this.held[i]) return;
        const before = this.phases[i] ?? 0;
        const after = before + step / period;
        this.phases[i] = after;
        // Skrajne wychylenia przy fazach 1/4 i 3/4 (po przesunięciu): co pół okresu „tyk”.
        if (Math.floor((lane.offset + after - 0.25) * 2) !== Math.floor((lane.offset + before - 0.25) * 2)) events.push({ kind: 'beat', lane: i });
      });
      for (const hero of heroes) {
        if (this.reached.has(hero.slot)) continue;
        for (const lane of this.layout.lanes) {
          if (!bladeHits(lane, this.barV(lane.index), hero, this.config)) continue;
          this.enter(PendulumPhase.Fail, now);
          events.push({ kind: 'hit', hero: hero.slot, lane: lane.index });
          return events;
        }
      }
      left -= step;
    } while (left > 0);
    for (const hero of heroes) {
      if (this.reached.has(hero.slot) || hero.u < this.layout.finishU) continue;
      this.reached.add(hero.slot);
      events.push({ kind: 'reach', hero: hero.slot });
    }
    if (heroes.length > 0 && heroes.every((h) => this.reached.has(h.slot))) {
      this.won = true;
      this.enter(PendulumPhase.Win, now);
      events.push({ kind: 'win' });
    }
    return events;
  }

  private updatePlates(dt: number, heroes: readonly PendulumHero[], events: PendulumEvent[]): void {
    const { plate } = this.config;
    this.layout.plates.forEach((p, i) => {
      const occupied = heroes.some((h) => Math.hypot(h.u - p.u, h.v - p.v) <= plate.radius);
      let charge = this.charge[i] ?? 0;
      let locked = this.locked[i] ?? false;
      const holding = occupied && !locked;
      if (holding) {
        charge -= dt;
        if (charge <= 0) {
          charge = 0;
          locked = true;
        }
      } else {
        charge = Math.min(plate.holdMs, charge + dt * plate.rechargePerMs);
        if (locked && charge >= plate.resumeAtMs) locked = false;
      }
      this.charge[i] = charge;
      this.locked[i] = locked;
      const nowHeld = occupied && !locked;
      if (nowHeld !== this.held[p.lane]) {
        this.held[p.lane] = nowHeld;
        events.push({ kind: 'hold', lane: p.lane, on: nowHeld });
      }
    });
  }

  private enter(phase: PendulumPhase, now: number): void {
    this.current = phase;
    this.phaseStart = now;
  }
}

/** Punkt w układzie próby. */
export interface UvPoint {
  readonly u: number;
  readonly v: number;
}

/**
 * Cel dla bota-partnera (układ próby): idzie od pasa do pasa po krawędzi pokoju, stoi tuż przed pasem i rusza,
 * gdy przewidywana belka nie dosięgnie go przez cały czas przejścia. Bot nie używa płytek wstrzymania.
 */
export function pendulumBotTarget(layout: PendulumLayout, state: PendulumState, from: UvPoint, config: PendulumConfig): UvPoint {
  const band = laneBand(config);
  const edge = config.lanes.edgeClearPx;
  const low = edge;
  const high = layout.acrossPx - edge;
  if (from.u >= layout.finishU) return from;
  // Naprawdę w środku pasa (przy wolnej klatce bot może zatrzymać się tuż za miejscem oczekiwania, ale jeszcze przed
  // pasem) — dokończ przejście do następnego miejsca oczekiwania.
  const inside = layout.lanes.find((lane) => Math.abs(from.u - lane.u) < band - 1);
  if (inside) return { u: standU(layout, inside.index + 1, config), v: from.v };
  const next = layout.lanes.find((lane) => lane.u > from.u);
  if (!next) return { u: layout.finishU + 12, v: from.v };
  const stand = standU(layout, next.index, config);
  const wantV = Math.abs(from.v - low) <= Math.abs(from.v - high) ? low : high;
  // Bot staje 6 px przed celem, więc „na miejscu” znaczy: w granicach 8 px.
  if (Math.abs(from.v - wantV) > 8) return { u: Math.min(from.u, stand), v: wantV };
  if (from.u < stand - 7) return { u: stand, v: from.v };
  // Stoi przed pasem: ruszyć, jeśli belka nie dosięgnie go w żadnym możliwym czasie przejścia przez pas — od
  // najwcześniejszego wejścia (szybki bohater) do najpóźniejszego wyjścia (wolny), bo belka jest groźna w całym oknie.
  const { minSpeed, maxSpeed, reactMs, stepMs, marginPx } = config.bot;
  const enterPx = Math.max(0, next.u - band - from.u);
  const exitPx = next.u + band + 6 - from.u;
  const fromMs = Math.max(0, (enterPx / maxSpeed) * 1000 - stepMs);
  const toMs = reactMs + (exitPx / minSpeed) * 1000 + stepMs;
  for (let t = fromMs; t <= toMs; t += stepMs) {
    if (bladeHits(next, state.barVAhead(next.index, t), { u: next.u, v: from.v }, config, marginPx)) {
      // Czeka; gdy wolna klatka wyniosła go bliżej pasa niż miejsce oczekiwania, cofa się na nie.
      return from.u > stand + 4 ? { u: stand, v: from.v } : from;
    }
  }
  return { u: standU(layout, next.index + 1, config), v: from.v };
}

/** Miejsce oczekiwania przed pasem `lane` (tuż przed jego niebezpiecznym przedziałem); dla ostatniego +1 — meta. */
export function standU(layout: PendulumLayout, lane: number, config: PendulumConfig): number {
  const next = layout.lanes[lane];
  if (!next) return layout.finishU + 12;
  return next.u - laneBand(config) - 14;
}
