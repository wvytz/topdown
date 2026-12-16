import type { Rng } from '@/core/random';

/**
 * Pochodnie (krok 197, pomysł koordynatora, akceptacja właściciela 16.12): zabójcza próba światła. Po dotknięciu ołtarza
 * pokój tonie w ciemności, a wzdłuż ścian stoją zgaszone pochodnie. Bohater niesie iskrę: wystarczy podejść do pochodni
 * (bez przycisku), żeby ją zapalić. Zapalona pochodnia pali się ograniczony czas i gaśnie — wcześniej ta, która stoi
 * dalej od ołtarza. Trzeba, żeby wszystkie paliły się naraz, zanim minie czas próby (ok. 20 s); zgasłą można zapalić
 * od nowa, ale płomienia, który jeszcze się pali, nie da się „dolać” — nie ma biegania w kółko bez końca.
 *
 * Wariacja własna: w co-opie każdy bohater niesie iskrę swojej barwy, a pochodnie mają dwie barwy na przemian —
 * pochodnię zapala tylko ten, kogo ma barwa. Czas palenia zostaje taki sam (każdy obchodzi cały obwód, co drugą pochodnię), ale zapalać trzeba we dwoje naraz.
 * Pomyłka (czas minął) obciąża tego, kto zostawił więcej zgaszonych pochodni swojej barwy.
 *
 * Czysta logika bez Phasera. Układ liczymy w kaflach lokalnych pokoju: (0, 0) to lewy górny kafel wnętrza.
 * Liczby: `config/lightTrialConfig.ts`.
 */

export interface LightTrialConfig {
  readonly enabled: boolean;
  /** Najmniejszy pokój (w kaflach). */
  readonly room: { readonly minWidth: number; readonly minHeight: number };
  readonly torches: {
    /** Co ile kafli wzdłuż obwodu stoi pochodnia (z tego liczba pochodni, zawsze parzysta). */
    readonly ringSpacing: number;
    readonly minCount: number;
    readonly maxCount: number;
    /** Najmniejsza odległość (kafle, Czebyszew) pochodni od wejścia do pokoju — przejście zostaje wolne. */
    readonly entranceClearance: number;
  };
  readonly timing: {
    /** Zapadanie ciemności i zamknięcie krat przed startem zegara (ms). */
    readonly windupMs: number;
    /** Czas na zapalenie wszystkich naraz, liczony od startu zegara (ms). */
    readonly limitMs: number;
    /** Po wygranej i po porażce: jak długo kraty zostają, zanim się otworzą (ms). */
    readonly winHoldMs: number;
    readonly failHoldMs: number;
  };
  /**
   * Czas palenia: z szacunku okrążenia (`tourMs` — idealna trasa od ołtarza przez wszystkie pochodnie w tempie
   * `refSpeed`) × `tourFactor`; każda pochodnia dalej od ołtarza niż najbliższa pali się krócej o `perTileMs` na kafel.
   */
  readonly burn: {
    readonly refSpeed: number;
    readonly tourFactor: number;
    readonly perTileMs: number;
    readonly minMs: number;
    /**
     * Mnożnik w co-opie. 1 — bez zmiany: barwy leżą na przemian, więc każdy z dwóch bohaterów i tak obchodzi cały obwód
     * (co drugą pochodnię), czyli jego okrążenie trwa mniej więcej tyle, co solo.
     */
    readonly coopScale: number;
  };
  /** Odległość (px) środka bohatera od pochodni, od której iskra ją zapala. */
  readonly igniteRadius: number;
  /** Odległość (px) od ołtarza, z której działa [E]. */
  readonly interactRadius: number;
}

export interface LightTorch {
  readonly id: number;
  /** Kafel pochodni w układzie lokalnym pokoju (zawsze na obwodzie wnętrza, przy murze). */
  readonly tx: number;
  readonly ty: number;
  /** Właściciel barwy w co-opie: 0 — pierwszy bohater, 1 — drugi. */
  readonly owner: 0 | 1;
  /** Odległość od ołtarza w kaflach. */
  readonly distTiles: number;
  /** Jak długo pali się po zapaleniu (ms). */
  readonly burnMs: number;
}

export interface LightLayout {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tilePx: number;
  /** Kafel ołtarza (lokalny) — środek pokoju. */
  readonly altar: { readonly tx: number; readonly ty: number };
  readonly torches: readonly LightTorch[];
  /** Szacunek okrążenia (ms) — z niego liczone są czasy palenia. */
  readonly tourMs: number;
}

export interface LocalTile {
  readonly tx: number;
  readonly ty: number;
}

/** Czy pokój wymiarów w kaflach mieści próbę. */
export function fitsLightTrial(width: number, height: number, config: LightTrialConfig): boolean {
  return config.enabled && width >= config.room.minWidth && height >= config.room.minHeight;
}

/** Kafle obwodu wnętrza zgodnie z ruchem wskazówek zegara, od lewego górnego rogu. */
export function ringTiles(width: number, height: number): LocalTile[] {
  const ring: LocalTile[] = [];
  for (let tx = 0; tx < width; tx++) ring.push({ tx, ty: 0 });
  for (let ty = 1; ty < height; ty++) ring.push({ tx: width - 1, ty });
  for (let tx = width - 2; tx >= 0; tx--) ring.push({ tx, ty: height - 1 });
  for (let ty = height - 2; ty >= 1; ty--) ring.push({ tx: 0, ty });
  return ring;
}

function tileCenter(tile: LocalTile, tilePx: number): { x: number; y: number } {
  return { x: (tile.tx + 0.5) * tilePx, y: (tile.ty + 0.5) * tilePx };
}

/**
 * Szacunek okrążenia (ms): zachłanna trasa od ołtarza do najbliższej niezapalonej pochodni, aż do ostatniej; iskra zapala
 * z `igniteRadius`, więc każdy odcinek jest o tyle krótszy. Służy do dobrania czasu palenia (i testów rozwiązywalności).
 */
export function idealTourMs(altar: LocalTile, tiles: readonly LocalTile[], tilePx: number, speed: number, igniteRadius: number): number {
  let at = tileCenter(altar, tilePx);
  const left = tiles.map((t) => tileCenter(t, tilePx));
  let total = 0;
  while (left.length > 0) {
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if (Math.hypot(left[i]!.x - at.x, left[i]!.y - at.y) < Math.hypot(left[best]!.x - at.x, left[best]!.y - at.y)) best = i;
    }
    const next = left.splice(best, 1)[0]!;
    total += Math.max(0, Math.hypot(next.x - at.x, next.y - at.y) - igniteRadius);
    at = next;
  }
  return (total / speed) * 1000;
}

/**
 * Układ pochodni: równo rozstawione na obwodzie wnętrza, z dala od wejść; barwy na przemian. `entrances` — kafle wejść
 * do pokoju w układzie lokalnym (leżą tuż za obrysem, więc mogą mieć współrzędną −1).
 */
export function planLightLayout(
  widthTiles: number,
  heightTiles: number,
  tilePx: number,
  entrances: readonly LocalTile[],
  config: LightTrialConfig,
  coop: boolean,
  rng: Rng,
): LightLayout {
  const ring = ringTiles(widthTiles, heightTiles);
  const far = (t: LocalTile): boolean => entrances.every((e) => Math.max(Math.abs(e.tx - t.tx), Math.abs(e.ty - t.ty)) >= config.torches.entranceClearance);
  const usable = ring.map((t, index) => ({ t, index })).filter(({ t }) => far(t));
  const wanted = Math.round(ring.length / config.torches.ringSpacing / 2) * 2;
  const count = Math.max(2, Math.min(Math.min(config.torches.maxCount, Math.max(config.torches.minCount, wanted)), Math.floor(usable.length / 2) * 2));
  const step = ring.length / count;
  const offset = rng.next() * step;
  const chosen: { t: LocalTile; index: number }[] = [];
  const taken = new Set<number>();
  for (let i = 0; i < count; i++) {
    const target = (offset + i * step) % ring.length;
    let best: { t: LocalTile; index: number } | null = null;
    let bestGap = Number.POSITIVE_INFINITY;
    for (const candidate of usable) {
      if (taken.has(candidate.index)) continue;
      const raw = Math.abs(candidate.index - target);
      const gap = Math.min(raw, ring.length - raw);
      if (gap < bestGap) {
        best = candidate;
        bestGap = gap;
      }
    }
    if (!best) break;
    taken.add(best.index);
    chosen.push(best);
  }
  chosen.sort((a, b) => a.index - b.index);

  const altar = { tx: Math.floor(widthTiles / 2), ty: Math.floor(heightTiles / 2) };
  const tiles = chosen.map(({ t }) => t);
  const tourMs = idealTourMs(altar, tiles, tilePx, config.burn.refSpeed, config.igniteRadius);
  const dists = tiles.map((t) => Math.hypot(t.tx - altar.tx, t.ty - altar.ty));
  const nearest = Math.min(...dists);
  const scale = coop ? config.burn.coopScale : 1;
  const torches: LightTorch[] = tiles.map((t, id) => {
    const distTiles = dists[id]!;
    const burn = Math.max(config.burn.minMs, tourMs * config.burn.tourFactor - config.burn.perTileMs * (distTiles - nearest)) * scale;
    return { id, tx: t.tx, ty: t.ty, owner: (id % 2) as 0 | 1, distTiles, burnMs: Math.round(burn / 50) * 50 };
  });
  return { widthTiles, heightTiles, tilePx, altar, torches, tourMs };
}

/** Środek pochodni w pikselach lokalnych pokoju. */
export function torchCenter(layout: LightLayout, torch: LightTorch): { x: number; y: number } {
  return tileCenter(torch, layout.tilePx);
}

export enum LightPhase {
  /** Ołtarz czeka na dotyk. */
  Idle = 'idle',
  /** Kraty opadły, ciemność gęstnieje; zegar jeszcze nie ruszył. */
  Windup = 'windup',
  /** Zegar idzie, pochodnie można zapalać. */
  Play = 'play',
  /** Wszystkie się palą; kraty jeszcze stoją. */
  Win = 'win',
  /** Czas minął; kraty jeszcze stoją. */
  Fail = 'fail',
  Done = 'done',
}

/** Zdarzenie tej klatki (do efektów, dźwięku i nagrody). */
export type LightEvent =
  | { readonly kind: 'play-start' }
  | { readonly kind: 'ignite'; readonly torch: number; readonly lit: number; readonly total: number }
  | { readonly kind: 'burnout'; readonly torch: number }
  | { readonly kind: 'win' }
  | { readonly kind: 'fail'; readonly culprit: 0 | 1 | null }
  | { readonly kind: 'done'; readonly won: boolean };

/** Przebieg próby od dotyku ołtarza do otwarcia krat. */
export class LightTrialState {
  private current = LightPhase.Idle;
  private phaseStart = 0;
  private playStart = 0;
  /** Do kiedy pali się pochodnia (ms zegara gry); 0 — nigdy nie zapalona. */
  private readonly litUntil: number[];
  /** Czy zgaśnięcie pochodni zostało już zgłoszone. */
  private readonly burnReported: boolean[];

  constructor(
    private readonly layout: LightLayout,
    private readonly config: LightTrialConfig,
  ) {
    this.litUntil = layout.torches.map(() => 0);
    this.burnReported = layout.torches.map(() => true);
  }

  get phase(): LightPhase {
    return this.current;
  }

  /** Kraty zamknięte, próba trwa. */
  get active(): boolean {
    return this.current !== LightPhase.Idle && this.current !== LightPhase.Done;
  }

  get total(): number {
    return this.layout.torches.length;
  }

  /** Ile czasu trwa bieżąca faza (ms). */
  phaseAge(now: number): number {
    return now - this.phaseStart;
  }

  start(now: number): boolean {
    if (this.current !== LightPhase.Idle) return false;
    this.enter(LightPhase.Windup, now);
    return true;
  }

  isLit(id: number, now: number): boolean {
    return (this.litUntil[id] ?? 0) > now;
  }

  litCount(now: number): number {
    return this.litUntil.filter((until) => until > now).length;
  }

  /** Ile paliwa zostało w pochodni (0..1); 0 — zgaszona. */
  fuse(id: number, now: number): number {
    const left = (this.litUntil[id] ?? 0) - now;
    const burn = this.layout.torches[id]?.burnMs ?? 1;
    return left <= 0 ? 0 : Math.min(1, left / burn);
  }

  /** Ile czasu zostało do końca próby (0..1); 1 przed startem zegara. */
  timeLeft(now: number): number {
    if (this.current === LightPhase.Windup || this.current === LightPhase.Idle) return 1;
    if (this.current !== LightPhase.Play) return this.current === LightPhase.Win ? 1 : 0;
    return Math.max(0, Math.min(1, 1 - (now - this.playStart) / this.config.timing.limitMs));
  }

  /**
   * Iskra bohatera dotknęła pochodni. `hero` — jego miejsce w drużynie (0/1); `owner` — czyja to pochodnia (null: każdego —
   * solo albo właściciel powalony). Zapala tylko zgaszoną pochodnię i tylko w fazie gry.
   */
  ignite(now: number, id: number, hero: 0 | 1, owner: 0 | 1 | null): LightEvent[] {
    if (this.current !== LightPhase.Play || this.isLit(id, now)) return [];
    const torch = this.layout.torches[id];
    if (!torch || (owner !== null && owner !== hero)) return [];
    this.litUntil[id] = now + torch.burnMs;
    this.burnReported[id] = false;
    const lit = this.litCount(now);
    const events: LightEvent[] = [{ kind: 'ignite', torch: id, lit, total: this.total }];
    if (lit >= this.total) {
      this.enter(LightPhase.Win, now);
      events.push({ kind: 'win' });
    }
    return events;
  }

  /** `ownerOf(torchId)` — czyja to pochodnia (do przypisania winy za porażkę). */
  update(now: number, ownerOf: (torchId: number) => 0 | 1 | null): LightEvent[] {
    const t = this.config.timing;
    const age = now - this.phaseStart;
    switch (this.current) {
      case LightPhase.Windup:
        if (age >= t.windupMs) {
          this.enter(LightPhase.Play, now);
          this.playStart = now;
          return [{ kind: 'play-start' }];
        }
        return [];
      case LightPhase.Play: {
        const events: LightEvent[] = [];
        this.litUntil.forEach((until, id) => {
          if (!this.burnReported[id] && until <= now) {
            this.burnReported[id] = true;
            events.push({ kind: 'burnout', torch: id });
          }
        });
        if (now - this.playStart >= t.limitMs) {
          this.enter(LightPhase.Fail, now);
          events.push({ kind: 'fail', culprit: this.blame(now, ownerOf) });
        }
        return events;
      }
      case LightPhase.Win:
        if (age >= t.winHoldMs) {
          this.enter(LightPhase.Done, now);
          return [{ kind: 'done', won: true }];
        }
        return [];
      case LightPhase.Fail:
        if (age >= t.failHoldMs) {
          this.enter(LightPhase.Done, now);
          return [{ kind: 'done', won: false }];
        }
        return [];
      default:
        return [];
    }
  }

  /** Kto zostawił więcej zgaszonych pochodni swojej barwy; null — solo, remis albo wszyscy równo. */
  private blame(now: number, ownerOf: (torchId: number) => 0 | 1 | null): 0 | 1 | null {
    const dark = [0, 0];
    this.layout.torches.forEach((torch) => {
      const owner = ownerOf(torch.id);
      if (owner !== null && !this.isLit(torch.id, now)) dark[owner]!++;
    });
    if (dark[0] === dark[1]) return null;
    return dark[0]! > dark[1]! ? 0 : 1;
  }

  private enter(phase: LightPhase, now: number): void {
    this.current = phase;
    this.phaseStart = now;
  }
}
