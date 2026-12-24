import type { Vector2 } from '@/core/types';

/**
 * Radioaktywna ośmiornica Zatopionej cysterny (krok 225, uwaga Wicia: „macki, co łapią nas i przyciągają do siebie”).
 * Czysty automat: spoczynek → telegraf (macka celuje, można uciec) → chwyt (ciągnie ku ciału) → odpoczynek.
 * Z chwytu wyrywa dash; zbyt długi chwyt macka sama puszcza; dociągnięty bohater dostaje cios i zostaje odrzucony.
 * Bez krwi: ośmiornica świeci zielenią, a obrażenia to „zmiażdżenie” z odrzutem. Phaser tylko rysuje i przesuwa bohaterów.
 */

export interface OctopusConfig {
  readonly placement: {
    readonly maxTotal: number;
    /** Szansa na ośmiornicę w sali (poza startową). */
    readonly roomChance: number;
    /** Nie bliżej startu / wyrwy niż tyle kafli (żeby nie czekała na lądowisku ani na samym celu). */
    readonly minFromSpawnTiles: number;
    readonly minFromBreachTiles: number;
  };
  /** Bohater w tym promieniu od ciała budzi macki (telegraf). */
  readonly senseRadiusPx: number;
  /** Chwyt udaje się tylko wobec bohatera, który po telegrafie nadal jest w tym promieniu i nie zrobił dasha. */
  readonly reachPx: number;
  readonly telegraphMs: number;
  /** Prędkość przyciągania (px/s): zaczyna od `pullStartPx` i rośnie do `pullEndPx` w `pullRampMs` — pod koniec większa niż płynięcie, więc samym płynięciem się nie ucieknie. */
  readonly pullStartPx: number;
  readonly pullEndPx: number;
  readonly pullRampMs: number;
  /** Dociągnięty na tę odległość od środka ciała = zmiażdżenie. */
  readonly bodyRadiusPx: number;
  /** Po tylu ms macka sama się męczy i puszcza. */
  readonly maxHoldMs: number;
  /** Po wyrwaniu się dashem ośmiornica jest ogłuszona tyle ms. */
  readonly stunMs: number;
  readonly missCooldownMs: number;
  readonly tireCooldownMs: number;
  readonly crushCooldownMs: number;
  readonly damage: number;
  readonly knockbackPx: number;
}

export interface OctopusSpot {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export type OctopusPhase = 'idle' | 'telegraph' | 'grab' | 'recover';

export interface OctopusHero {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  /** Bohater jest w dashu (dash zrywa chwyt i unika telegrafowanego chwytu). */
  readonly dashing: boolean;
}

export type OctopusEventKind = 'telegraph' | 'grab' | 'miss' | 'free' | 'tire' | 'crush';

export interface OctopusEvent {
  readonly kind: OctopusEventKind;
  readonly hero: number;
}

export interface OctopusTick {
  readonly events: readonly OctopusEvent[];
  /** Przyciąganie w tej klatce: wektor prędkości (px/s) dla bohatera `hero`; null, gdy nikt nie jest trzymany. */
  readonly pull: { readonly hero: number; readonly x: number; readonly y: number } | null;
}

export class OctopusBrain {
  phase: OctopusPhase = 'idle';
  /** Indeks bohatera, którego dotyczy telegraf / chwyt; -1, gdy żaden. */
  target = -1;
  private timer = 0;
  private held = 0;

  constructor(
    readonly spot: OctopusSpot,
    private readonly cfg: OctopusConfig,
    startDelayMs = 0,
  ) {
    if (startDelayMs > 0) {
      this.phase = 'recover';
      this.timer = startDelayMs;
    }
  }

  /** Postęp bieżącej fazy 0..1 (telegraf: do chwytu; chwyt: do zmęczenia macki). */
  get progress(): number {
    if (this.phase === 'telegraph') return 1 - this.timer / this.cfg.telegraphMs;
    if (this.phase === 'grab') return Math.min(1, this.held / this.cfg.maxHoldMs);
    return 0;
  }

  /** Ogłuszona albo odpoczywająca: macki zwisają. */
  get resting(): boolean {
    return this.phase === 'recover';
  }

  private distanceTo(hero: OctopusHero): number {
    return Math.hypot(hero.x - this.spot.x, hero.y - this.spot.y);
  }

  private rest(ms: number): void {
    this.phase = 'recover';
    this.timer = ms;
    this.held = 0;
    this.target = -1;
  }

  update(dtMs: number, heroes: readonly OctopusHero[]): OctopusTick {
    const dt = Math.max(0, dtMs);
    const events: OctopusEvent[] = [];
    let pull: OctopusTick['pull'] = null;
    const cfg = this.cfg;
    const target = this.target >= 0 ? heroes[this.target] : undefined;

    if (this.phase === 'recover') {
      this.timer -= dt;
      if (this.timer <= 0) this.phase = 'idle';
    } else if (this.phase === 'idle') {
      let best = -1;
      let bestDistance = cfg.senseRadiusPx;
      heroes.forEach((hero, i) => {
        if (!hero.alive) return;
        const d = this.distanceTo(hero);
        if (d <= bestDistance) {
          bestDistance = d;
          best = i;
        }
      });
      if (best >= 0) {
        this.phase = 'telegraph';
        this.target = best;
        this.timer = cfg.telegraphMs;
        events.push({ kind: 'telegraph', hero: best });
      }
    } else if (this.phase === 'telegraph') {
      this.timer -= dt;
      if (!target || !target.alive) {
        this.rest(cfg.missCooldownMs);
      } else if (this.timer <= 0) {
        if (!target.dashing && this.distanceTo(target) <= cfg.reachPx) {
          this.phase = 'grab';
          this.held = 0;
          events.push({ kind: 'grab', hero: this.target });
        } else {
          events.push({ kind: 'miss', hero: this.target });
          this.rest(cfg.missCooldownMs);
        }
      }
    } else {
      // Chwyt.
      const index = this.target;
      this.held += dt;
      if (!target || !target.alive) {
        this.rest(cfg.tireCooldownMs);
      } else if (target.dashing) {
        events.push({ kind: 'free', hero: index });
        this.rest(cfg.stunMs);
      } else if (this.distanceTo(target) <= cfg.bodyRadiusPx) {
        events.push({ kind: 'crush', hero: index });
        this.rest(cfg.crushCooldownMs);
      } else if (this.held >= cfg.maxHoldMs) {
        events.push({ kind: 'tire', hero: index });
        this.rest(cfg.tireCooldownMs);
      } else {
        const d = this.distanceTo(target) || 1;
        const speed = cfg.pullStartPx + (cfg.pullEndPx - cfg.pullStartPx) * Math.min(1, this.held / cfg.pullRampMs);
        pull = { hero: index, x: ((this.spot.x - target.x) / d) * speed, y: ((this.spot.y - target.y) / d) * speed };
      }
    }
    return { events, pull };
  }

  /** Środek, ku któremu macka ciągnie / celuje (do rysunku). */
  anchor(): Vector2 {
    return { x: this.spot.x, y: this.spot.y };
  }
}
