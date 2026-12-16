import type { Rng } from '@/core/random';

/**
 * Zalewana komnata (krok 197, próba wody; zasady kategorii: `config/deadlyTrialConfig.ts`). Pusty pokój z ołtarzem
 * na kamiennej wyspie w jednym z narożników. [E] zamyka kraty, po chwili trucizna zalewa podłogę od krawędzi do
 * środka i zostają tylko kamienne wyspy. Przełącznik w przeciwległym narożniku wynurza się dopiero, gdy woda skończy
 * przybierać; do tego czasu trzeba przeskakiwać dashem z wyspy na wyspę (przerwa 1 kafla — dash ma ok. 2 kafli),
 * a każda wyspa kruszy się po jednym użyciu, więc nie da się wracać. Kto stanie w wodzie (nie w dashu), ponosi karę
 * całej kategorii i próba kończy się bez nagrody; dotknięcie wynurzonego przełącznika to wygrana.
 *
 * Czysta logika bez Phasera. Układ liczymy w kaflach lokalnych pokoju: (0, 0) to lewy górny kafel wnętrza.
 * Liczby: `config/floodConfig.ts`.
 */

export interface FloodConfig {
  readonly enabled: boolean;
  /** Najmniejszy pokój (w kaflach) — dłuższy bok `longSide`, krótszy `shortSide` (w dowolnym ustawieniu). */
  readonly room: { readonly longSide: number; readonly shortSide: number };
  /** Siatka wysp: bok wyspy i przerwa w kaflach (przerwa 1 — dash ma ok. 2 kafli) oraz najwięcej wysp w osi. */
  readonly lattice: { readonly islandSize: number; readonly gap: number; readonly maxPerAxis: number };
  /** Szansa, że wyspa spoza trasy start–przełącznik w ogóle powstanie (więcej wysp = więcej ślepych zaułków). */
  readonly extraIslandChance: number;
  readonly timing: {
    /** Drżenie i zamknięcie krat przed pierwszym przybraniem wody (ms). */
    readonly windupMs: number;
    /** Co ile ms woda zalewa kolejny pierścień kafli (od muru do środka). */
    readonly ringMs: number;
    /** Po zalaniu ostatniego pierścienia przełącznik wynurza się z tym opóźnieniem (ms). */
    readonly emergeDelayMs: number;
    /** Wyspa startowa kruszy się tyle ms po początku przybierania wody. */
    readonly startCrumbleMs: number;
    /** Pozostałe wyspy kruszą się tyle ms po pierwszym kroku na nie. */
    readonly crumbleMs: number;
    /** Ile ms przed zawaleniem wyspa pęka (znak ostrzegawczy). */
    readonly crackMs: number;
    /** Po wygranej i porażce: jak długo kraty zostają, zanim woda opadnie i się otworzą (ms). */
    readonly winHoldMs: number;
    readonly failHoldMs: number;
  };
  /** Ile ms z rzędu bohater może stać w wodzie (poza dashem), zanim próba się skończy (ms). */
  readonly waterGraceMs: number;
  /** O ile px poza brzeg wyspy wciąż liczy się jako wyspa (środek ciała na krawędzi). */
  readonly edgeSlackPx: number;
  /** Odległość (px) od ołtarza, z której działa [E]. */
  readonly interactRadius: number;
  /** Bot-partner: długość dasha, margines lądowania i miejsca startu od brzegu wyspy oraz zapasy czasu (px / ms). */
  readonly bot: { readonly dashPx: number; readonly landInsetPx: number; readonly launchInsetPx: number; readonly minLifeMs: number; readonly emergeLeadMs: number };
}

export enum FloodRole {
  Start = 'start',
  Stone = 'stone',
  Switch = 'switch',
}

export interface FloodIsland {
  readonly id: number;
  /** Lewy górny kafel wyspy w układzie lokalnym pokoju i jej wymiary w kaflach. */
  readonly tx: number;
  readonly ty: number;
  readonly w: number;
  readonly h: number;
  readonly role: FloodRole;
  /** Komórka siatki wysp. */
  readonly cx: number;
  readonly cy: number;
}

export interface FloodLayout {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tilePx: number;
  readonly islands: readonly FloodIsland[];
  readonly startId: number;
  readonly switchId: number;
  /** Ile pierścieni kafli zalewa woda (pierścień 0 to kafle przy murze). */
  readonly ringCount: number;
  /** Sąsiedzi wysp (przeskok jednym dashem), po id. */
  readonly links: readonly (readonly number[])[];
}

interface Lattice {
  readonly cols: number;
  readonly rows: number;
  readonly x0: number;
  readonly y0: number;
  readonly period: number;
}

function lattice(width: number, height: number, config: FloodConfig): Lattice {
  const { islandSize, gap, maxPerAxis } = config.lattice;
  const period = islandSize + gap;
  const cols = Math.min(maxPerAxis, Math.floor((width + gap) / period));
  const rows = Math.min(maxPerAxis, Math.floor((height + gap) / period));
  return {
    cols,
    rows,
    period,
    x0: Math.floor((width - (cols * period - gap)) / 2),
    y0: Math.floor((height - (rows * period - gap)) / 2),
  };
}

/** Czy pokój wymiarów w kaflach mieści siatkę wysp, w której narożniki dzielą co najmniej dwa przeskoki. */
export function fitsFlood(width: number, height: number, config: FloodConfig): boolean {
  if (!config.enabled) return false;
  if (Math.max(width, height) < config.room.longSide || Math.min(width, height) < config.room.shortSide) return false;
  const grid = lattice(width, height, config);
  return grid.cols >= 2 && grid.rows >= 2 && Math.max(grid.cols, grid.rows) >= 3;
}

/** Pierścień kafla: 0 przy murze, rośnie ku środkowi pokoju. */
export function tileRing(layout: Pick<FloodLayout, 'widthTiles' | 'heightTiles'>, tx: number, ty: number): number {
  return Math.min(tx, ty, layout.widthTiles - 1 - tx, layout.heightTiles - 1 - ty);
}

/**
 * Układ wysp: ołtarz na wyspie w losowym narożniku siatki, przełącznik w narożniku przeciwległym, między nimi losowe
 * wyspy (ślepe zaułki) — każda wyspa jest osiągalna ze startu, a przełącznik zawsze ma trasę o co najmniej dwóch przeskokach.
 */
export function planFloodLayout(widthTiles: number, heightTiles: number, tilePx: number, config: FloodConfig, rng: Rng): FloodLayout {
  const grid = lattice(widthTiles, heightTiles, config);
  const { cols, rows } = grid;
  const startCell = { cx: rng.chance(0.5) ? 0 : cols - 1, cy: rng.chance(0.5) ? 0 : rows - 1 };
  const switchCell = { cx: cols - 1 - startCell.cx, cy: rows - 1 - startCell.cy };
  const key = (cx: number, cy: number): number => cy * cols + cx;
  const near = (a: { cx: number; cy: number }, b: { cx: number; cy: number }): boolean => a.cx !== b.cx || a.cy !== b.cy ? Math.abs(a.cx - b.cx) <= 1 && Math.abs(a.cy - b.cy) <= 1 : false;

  const chosen = new Set<number>([key(startCell.cx, startCell.cy), key(switchCell.cx, switchCell.cy)]);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) if (rng.chance(config.extraIslandChance)) chosen.add(key(cx, cy));
  }
  const cells = (): { cx: number; cy: number }[] => [...chosen].map((k) => ({ cx: k % cols, cy: Math.floor(k / cols) }));
  const reachable = (): Set<number> => {
    const seen = new Set<number>([key(startCell.cx, startCell.cy)]);
    const queue = [startCell];
    for (let head = 0; head < queue.length; head++) {
      const here = queue[head]!;
      for (const c of cells()) {
        if (seen.has(key(c.cx, c.cy)) || !near(here, c)) continue;
        seen.add(key(c.cx, c.cy));
        queue.push(c);
      }
    }
    return seen;
  };
  // Trasa gwarantowana: gdy losowe wyspy nie łączą startu z przełącznikiem, dokładamy kroki po przekątnej.
  if (!reachable().has(key(switchCell.cx, switchCell.cy))) {
    let at = { ...startCell };
    while (at.cx !== switchCell.cx || at.cy !== switchCell.cy) {
      at = { cx: at.cx + Math.sign(switchCell.cx - at.cx), cy: at.cy + Math.sign(switchCell.cy - at.cy) };
      chosen.add(key(at.cx, at.cy));
    }
  }
  const connected = reachable();
  const cellsInOrder = cells()
    .filter((c) => connected.has(key(c.cx, c.cy)))
    .sort((a, b) => key(a.cx, a.cy) - key(b.cx, b.cy));

  const size = config.lattice.islandSize;
  const islands: FloodIsland[] = cellsInOrder.map((c, id) => {
    const isStart = c.cx === startCell.cx && c.cy === startCell.cy;
    const isSwitch = c.cx === switchCell.cx && c.cy === switchCell.cy;
    return {
      id,
      tx: grid.x0 + c.cx * grid.period,
      ty: grid.y0 + c.cy * grid.period,
      w: size,
      h: size,
      role: isStart ? FloodRole.Start : isSwitch ? FloodRole.Switch : FloodRole.Stone,
      cx: c.cx,
      cy: c.cy,
    };
  });
  const links = islands.map((a) => islands.filter((b) => b.id !== a.id && near(a, b)).map((b) => b.id));
  let maxRing = 0;
  for (let ty = 0; ty < heightTiles; ty++) for (let tx = 0; tx < widthTiles; tx++) maxRing = Math.max(maxRing, tileRing({ widthTiles, heightTiles }, tx, ty));
  return {
    widthTiles,
    heightTiles,
    tilePx,
    islands,
    startId: islands.find((i) => i.role === FloodRole.Start)!.id,
    switchId: islands.find((i) => i.role === FloodRole.Switch)!.id,
    ringCount: maxRing + 1,
    links,
  };
}

/** Prostokąt wyspy w pikselach lokalnych pokoju. */
export function islandRect(layout: FloodLayout, island: FloodIsland): { x: number; y: number; w: number; h: number } {
  return { x: island.tx * layout.tilePx, y: island.ty * layout.tilePx, w: island.w * layout.tilePx, h: island.h * layout.tilePx };
}

export function islandCenter(layout: FloodLayout, island: FloodIsland): { x: number; y: number } {
  const r = islandRect(layout, island);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Wyspa pod punktem (z zapasem `slack` px poza brzeg) albo null; nie patrzy, czy wyspa jeszcze stoi. */
export function islandAt(layout: FloodLayout, point: { readonly x: number; readonly y: number }, slack: number): FloodIsland | null {
  for (const island of layout.islands) {
    const r = islandRect(layout, island);
    if (point.x >= r.x - slack && point.x <= r.x + r.w + slack && point.y >= r.y - slack && point.y <= r.y + r.h + slack) return island;
  }
  return null;
}

/** Kafel lokalny punktu (piksele lokalne) albo null poza pokojem. */
export function tileOf(layout: FloodLayout, point: { readonly x: number; readonly y: number }): { tx: number; ty: number } | null {
  const tx = Math.floor(point.x / layout.tilePx);
  const ty = Math.floor(point.y / layout.tilePx);
  if (tx < 0 || ty < 0 || tx >= layout.widthTiles || ty >= layout.heightTiles) return null;
  return { tx, ty };
}

export enum FloodPhase {
  /** Ołtarz czeka na dotyk. */
  Idle = 'idle',
  /** Kraty opadły, podłoga jeszcze sucha. */
  Windup = 'windup',
  /** Woda przybiera od muru do środka. */
  Rising = 'rising',
  /** Woda stoi, przełącznik wynurzony — trzeba do niego dotrzeć. */
  Crossing = 'crossing',
  /** Przełącznik dotknięty; kraty jeszcze stoją. */
  Win = 'win',
  /** Bohater w wodzie; kraty jeszcze stoją. */
  Fail = 'fail',
  Done = 'done',
}

/** Bohater widziany przez stan próby: miejsce w drużynie (0/1), środek ciała w pikselach lokalnych, czy w dashu. */
export interface FloodBody {
  readonly slot: 0 | 1;
  readonly x: number;
  readonly y: number;
  readonly dashing: boolean;
}

export type FloodEvent =
  | { readonly kind: 'rise' }
  | { readonly kind: 'emerge' }
  | { readonly kind: 'step'; readonly island: number }
  | { readonly kind: 'crumble'; readonly island: number }
  | { readonly kind: 'win'; readonly slot: 0 | 1 }
  | { readonly kind: 'fail'; readonly slot: 0 | 1 }
  | { readonly kind: 'done'; readonly won: boolean };

/** Przebieg próby od dotyku ołtarza do otwarcia krat. */
export class FloodState {
  private current = FloodPhase.Idle;
  private phaseStart = 0;
  private riseStart = 0;
  private won = false;
  /** Chwila pierwszego kroku na wyspę (po rozpoczęciu przybierania). */
  private readonly steppedAt = new Map<number, number>();
  private readonly crumbled = new Set<number>();
  private readonly unsafeSince = new Map<0 | 1, number>();

  constructor(
    readonly layout: FloodLayout,
    private readonly config: FloodConfig,
  ) {}

  get phase(): FloodPhase {
    return this.current;
  }

  /** Kraty zamknięte, próba trwa. */
  get active(): boolean {
    return this.current !== FloodPhase.Idle && this.current !== FloodPhase.Done;
  }

  get succeeded(): boolean {
    return this.won;
  }

  get risen(): boolean {
    return this.current === FloodPhase.Rising || this.current === FloodPhase.Crossing;
  }

  /** Chwila, w której woda zaczyna przybierać. */
  get risesAt(): number {
    return this.riseStart;
  }

  /** Chwila wynurzenia się przełącznika. */
  get emergeAt(): number {
    const { ringMs, emergeDelayMs } = this.config.timing;
    return this.riseStart + this.layout.ringCount * ringMs + emergeDelayMs;
  }

  start(now: number): boolean {
    if (this.current !== FloodPhase.Idle) return false;
    this.enter(FloodPhase.Windup, now);
    return true;
  }

  /** Chwila zawalenia wyspy (Infinity — jeszcze nie ruszyła; przełącznik nigdy się nie wali). */
  crumbleAt(id: number): number {
    const island = this.layout.islands[id];
    if (!island || island.role === FloodRole.Switch) return Number.POSITIVE_INFINITY;
    if (island.role === FloodRole.Start) return this.riseStart + this.config.timing.startCrumbleMs;
    const step = this.steppedAt.get(id);
    return step === undefined ? Number.POSITIVE_INFINITY : step + this.config.timing.crumbleMs;
  }

  /** Jak bardzo wyspa pęka (0 — cała, 1 — za chwilę się zawali), tylko w fazach z wodą. */
  crack(id: number, now: number): number {
    if (!this.risen) return 0;
    const at = this.crumbleAt(id);
    if (!Number.isFinite(at)) return 0;
    return Math.max(0, Math.min(1, 1 - (at - now) / this.config.timing.crackMs));
  }

  /** Czy na wyspie można stać: nie zawaliła się, a przełącznik wynurzył się z wody. */
  standable(id: number, now: number): boolean {
    const island = this.layout.islands[id];
    if (!island) return false;
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return true;
    if (this.crumbled.has(id) || now >= this.crumbleAt(id)) return false;
    if (island.role === FloodRole.Switch) return this.current !== FloodPhase.Rising || now >= this.emergeAt;
    return true;
  }

  /** Czy kafel jest już zalany (pierścień dotarł albo wyspa zniknęła). */
  tileFlooded(tx: number, ty: number, now: number): boolean {
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return false;
    return now >= this.riseStart + tileRing(this.layout, tx, ty) * this.config.timing.ringMs;
  }

  /** Czy punkt (piksele lokalne) jest na suchym: na stojącej wyspie albo na jeszcze niezalanej posadzce. */
  safeAt(point: { readonly x: number; readonly y: number }, now: number): boolean {
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return true;
    const island = islandAt(this.layout, point, this.config.edgeSlackPx);
    if (island && this.standable(island.id, now)) return true;
    const tile = tileOf(this.layout, point);
    return tile === null || !this.tileFlooded(tile.tx, tile.ty, now);
  }

  /** Ile czasu (0..1) zostało wodzie do pełnego zalania; 1 przed początkiem. */
  floodProgress(now: number): number {
    if (!this.risen && this.current !== FloodPhase.Win && this.current !== FloodPhase.Fail) return 0;
    const total = this.layout.ringCount * this.config.timing.ringMs;
    return Math.max(0, Math.min(1, (now - this.riseStart) / total));
  }

  /** Zmiany w czasie: początek przybierania, wynurzenie, zawalenia, koniec. */
  update(now: number): FloodEvent[] {
    const t = this.config.timing;
    const events: FloodEvent[] = [];
    switch (this.current) {
      case FloodPhase.Windup:
        if (now - this.phaseStart >= t.windupMs) {
          this.riseStart = now;
          this.enter(FloodPhase.Rising, now);
          events.push({ kind: 'rise' });
        }
        break;
      case FloodPhase.Rising:
      case FloodPhase.Crossing:
        break;
      case FloodPhase.Win:
        if (now - this.phaseStart >= t.winHoldMs) {
          this.enter(FloodPhase.Done, now);
          events.push({ kind: 'done', won: true });
        }
        return events;
      case FloodPhase.Fail:
        if (now - this.phaseStart >= t.failHoldMs) {
          this.enter(FloodPhase.Done, now);
          events.push({ kind: 'done', won: false });
        }
        return events;
      default:
        return events;
    }
    return this.timeEvents(now, events);
  }

  /** Wspólna część `update` w fazach z wodą (po przejściu Windup → Rising w tej samej klatce). */
  private timeEvents(now: number, events: FloodEvent[]): FloodEvent[] {
    if (this.current === FloodPhase.Rising && now >= this.emergeAt) {
      this.enter(FloodPhase.Crossing, now);
      events.push({ kind: 'emerge' });
    }
    if (this.risen) {
      for (const island of this.layout.islands) {
        if (this.crumbled.has(island.id) || now < this.crumbleAt(island.id)) continue;
        this.crumbled.add(island.id);
        events.push({ kind: 'crumble', island: island.id });
      }
    }
    return events;
  }

  /**
   * Bohaterowie w tej klatce: pierwszy krok na wyspę uruchamia jej kruszenie, dotknięcie wynurzonego przełącznika kończy
   * próbę wygraną, a stanie w wodzie dłużej niż `waterGraceMs` (poza dashem) — porażką tego bohatera.
   */
  observe(now: number, bodies: readonly FloodBody[]): FloodEvent[] {
    const events: FloodEvent[] = [];
    if (!this.risen) return events;
    // Wygrana ma pierwszeństwo: kto dotknął przełącznika w tej samej klatce, w której ktoś inny wpadł, wygrywa.
    for (const body of bodies) {
      const island = islandAt(this.layout, body, 0);
      if (!island || !this.standable(island.id, now)) continue;
      if (island.role === FloodRole.Switch) {
        this.won = true;
        this.enter(FloodPhase.Win, now);
        events.push({ kind: 'win', slot: body.slot });
        return events;
      }
      if (island.role === FloodRole.Stone && !this.steppedAt.has(island.id)) {
        this.steppedAt.set(island.id, now);
        events.push({ kind: 'step', island: island.id });
      }
    }
    for (const body of bodies) {
      if (body.dashing || this.safeAt(body, now)) {
        this.unsafeSince.delete(body.slot);
        continue;
      }
      const since = this.unsafeSince.get(body.slot) ?? now;
      this.unsafeSince.set(body.slot, since);
      if (now - since >= this.config.waterGraceMs) {
        this.enter(FloodPhase.Fail, now);
        events.push({ kind: 'fail', slot: body.slot });
        return events;
      }
    }
    return events;
  }

  private enter(phase: FloodPhase, now: number): void {
    this.current = phase;
    this.phaseStart = now;
  }
}

/** Co robi bot-partner w tej klatce: dokąd iść (piksele lokalne) i czy teraz dashować. */
export interface FloodHop {
  readonly x: number;
  readonly y: number;
  readonly dash: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Plan bota-partnera: stoi na wyspie startowej do początku przybierania, potem najkrótszą trasą po stojących wyspach
 * idzie do przełącznika; przeskakuje dashem z miejsca, z którego lądowanie wypada w głębi następnej wyspy, a przed
 * wynurzeniem przełącznika czeka na ostatniej wyspie. null — próba nie trwa albo nie ma na czym stać.
 */
export function planFloodHop(state: FloodState, config: FloodConfig, from: { readonly x: number; readonly y: number }, now: number): FloodHop | null {
  const { layout } = state;
  if (!state.active || state.phase === FloodPhase.Win || state.phase === FloodPhase.Fail || state.phase === FloodPhase.Done) return null;
  const standing = layout.islands.filter((i) => state.standable(i.id, now) && i.role !== FloodRole.Switch);
  const here = islandAt(layout, from, config.edgeSlackPx);
  const current = here && state.standable(here.id, now) ? here : null;
  if (!current) {
    // Poza wyspą (przed przybieraniem — np. po zebraniu drużyny): na najbliższą stojącą wyspę.
    let best: FloodIsland | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const island of standing) {
      const c = islandCenter(layout, island);
      const d = Math.hypot(c.x - from.x, c.y - from.y);
      if (d < bestD) {
        best = island;
        bestD = d;
      }
    }
    return best ? { ...islandCenter(layout, best), dash: false } : null;
  }
  const stay: FloodHop = { ...islandCenter(layout, current), dash: false };
  if (!state.risen || current.id === layout.switchId) return stay;

  const usable = (id: number): boolean => id === layout.switchId || (state.standable(id, now) && state.crumbleAt(id) - now >= config.bot.minLifeMs);
  const previous = new Map<number, number>([[current.id, -1]]);
  const queue = [current.id];
  for (let head = 0; head < queue.length && !previous.has(layout.switchId); head++) {
    for (const next of layout.links[queue[head]!] ?? []) {
      if (previous.has(next) || !usable(next)) continue;
      previous.set(next, queue[head]!);
      queue.push(next);
    }
  }
  if (!previous.has(layout.switchId)) return stay;
  let nextId = layout.switchId;
  for (let guard = 0; previous.get(nextId) !== current.id && guard < layout.islands.length; guard++) nextId = previous.get(nextId)!;
  const next = layout.islands[nextId]!;

  const target = islandCenter(layout, next);
  const waiting = next.role === FloodRole.Switch && now < state.emergeAt - config.bot.emergeLeadMs;
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const landing = { x: from.x + (dx / length) * config.bot.dashPx, y: from.y + (dy / length) * config.bot.dashPx };
  const r = islandRect(layout, next);
  const land = config.bot.landInsetPx;
  const lands = landing.x >= r.x + land && landing.x <= r.x + r.w - land && landing.y >= r.y + land && landing.y <= r.y + r.h - land;
  if (!waiting && lands) return { ...target, dash: true };
  // Punkt startu: miejsce w głębi obecnej wyspy najbliższe następnej, żeby przerwa była jak najkrótsza.
  const own = islandRect(layout, current);
  const edge = config.bot.launchInsetPx;
  const launch = { x: clamp(target.x, own.x + edge, own.x + own.w - edge), y: clamp(target.y, own.y + edge, own.y + own.h - edge) };
  return { ...launch, dash: false };
}
