import type { Rng } from '@/core/random';

/**
 * Zalewana komnata (kroki 198, 204; próba wody; zasady kategorii: `config/deadlyTrialConfig.ts`). Pusty pokój z ołtarzem
 * na jednej z kamiennych płyt wypiętrzonych nad posadzką. [E] zamyka kraty, trucizna zalewa podłogę od muru do środka
 * i zostają same płyty. Potem płyty toną turami w losowej kolejności (każda zapowiada się pęknięciami przed zatonięciem; w drugiej turze toną dwie naraz, od trzeciej czas jest krótszy o połowę),
 * a bohaterowie ratują się dashem z płyty na płytę. Zostaje jedna płyta: kto przetrwa na suchym jeszcze chwilę po
 * ostatnim zatonięciu, wygrywa. Kto stanie w wodzie (poza dashem), ponosi karę całej kategorii i próba kończy się bez
 * nagrody. Nie ma przełącznika ani wskazówki, która płyta ocaleje — liczy się czytanie zapowiedzi.
 *
 * Czysta logika bez Phasera. Układ liczymy w pikselach lokalnych pokoju: (0, 0) to lewy górny róg wnętrza.
 * Liczby: `config/floodConfig.ts`.
 */

/** Asysta dasha: stożek (pół-kąt w stopniach) wokół kierunku gracza, zasięg i siła „dociągnięcia” kierunku do stojącej płyty. */
export interface FloodDashAssistConfig {
  readonly enabled: boolean;
  /** Pół-kąt stożka (°): asysta działa, gdy cel mieści się tak blisko kierunku dasha. */
  readonly coneDeg: number;
  /** Jaką część odchylenia znosi asysta (1 = kierunek wprost na cel). */
  readonly pull: number;
  /** Najdalszy punkt płyty (px od bohatera), do którego asysta sięga; dalej dash i tak nie doleci. */
  readonly reachPx: number;
  /** Cel to punkt płyty cofnięty od jej brzegu o tyle px (lądowanie w głębi, nie na krawędzi). */
  readonly insetPx: number;
}

export interface FloodConfig {
  readonly enabled: boolean;
  /** Najmniejszy pokój (w kaflach) — dłuższy bok `longSide`, krótszy `shortSide` (w dowolnym ustawieniu). */
  readonly room: { readonly longSide: number; readonly shortSide: number };
  /** Siatka płyt: bok płyty i przerwa w px (dash ma ok. 70 px), najwięcej płyt w osi i najmniej płyt w próbie. */
  readonly lattice: { readonly plateSizePx: number; readonly gapPx: number; readonly maxPerAxis: number; readonly minPlates: number };
  /** Wąskie mostki (krok 206) między ortogonalnie sąsiednimi płytami: da się nimi przebiec „na farcie”, gdy dash jest w odnowieniu. */
  readonly bridge: { readonly widthPx: number; readonly slackPx: number };
  /** Czy kolejność zatonięć losuje się od nowa przy każdym uruchomieniu ołtarza (test: trasy nie da się zapamiętać). */
  readonly rerollEachAttempt: boolean;
  /** Tury zatonięć (krok 205): w której turze toną dwie płyty naraz i od której tury czas (odstęp i zapowiedź) skraca się. */
  readonly rounds: { readonly doubleRound: number; readonly fastFromRound: number; readonly fastFactor: number };
  /** Krok 208: ostatnia para płyt (przedostatnia stojąca i ocalała) sąsiaduje w osi, nie tylko po przekątnej — skok po skosie jest nieprecyzyjny. */
  readonly finalPairOrthogonal: boolean;
  /** Krok 208: asysta kierunku dasha wyłącznie w tej próbie (nie zmienia dasha poza nią, nie dotyczy bota). */
  readonly dashAssist: FloodDashAssistConfig;
  readonly timing: {
    /** Drżenie i zamknięcie krat przed pierwszym przybraniem wody (ms). */
    readonly windupMs: number;
    /** Co ile ms woda zalewa kolejny pierścień kafli (od muru do środka). */
    readonly ringMs: number;
    /** Po zalaniu ostatniego pierścienia płyty zaczynają się liczyć dopiero po tej zwłoce (ms). */
    readonly sinkDelayMs: number;
    /** Odstęp między turami zatonięć: pierwszy, potem malejący o `sinkIntervalStepMs` do `sinkIntervalMinMs` (ms); w szybkich turach razy `fastFactor`. */
    readonly sinkIntervalMs: number;
    readonly sinkIntervalStepMs: number;
    readonly sinkIntervalMinMs: number;
    /** Ile ms przed zatonięciem płyta się zapowiada (pęknięcia, nacieg); w szybkich turach razy `fastFactor`. */
    readonly warnMs: number;
    /** Jak długo po ostatnim zatonięciu trzeba jeszcze stać na suchym, żeby wygrać (ms). */
    readonly finalHoldMs: number;
    /** Po wygranej: jak długo trwa zjazd ocalałej płyty w otwór, zanim bohaterowie wyjadą na dole i kraty się otworzą (ms). */
    readonly descentMs: number;
    /** Po porażce: jak długo kraty zostają, zanim woda opadnie i się otworzą (ms). */
    readonly failHoldMs: number;
  };
  /** Ile ms z rzędu bohater może stać w wodzie (poza dashem), zanim próba się skończy (ms). */
  readonly waterGraceMs: number;
  /** O ile px poza brzeg płyty wciąż liczy się płyta (środek ciała na krawędzi). */
  readonly edgeSlackPx: number;
  /** Odległość (px) od ołtarza, z której działa [E]. */
  readonly interactRadius: number;
  /** Spowolnienie w wodzie: brnięcie piechotą przez przerwę nie ma szans, zanim bohater utonie. */
  readonly wade: { readonly pct: number; readonly durationMs: number };
  /** Bot-partner: długość dasha, margines lądowania i miejsca startu od brzegu płyty, zapas życia celu i wyprzedzenie skoku (px / ms). */
  readonly bot: { readonly dashPx: number; readonly landInsetPx: number; readonly launchInsetPx: number; readonly minLifeMs: number; readonly hopLeadMs: number };
}

export interface FloodPlate {
  readonly id: number;
  /** Lewy górny róg płyty i wymiary w pikselach lokalnych pokoju. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Komórka siatki płyt. */
  readonly cx: number;
  readonly cy: number;
}

/** Mostek między dwiema sąsiednimi płytami: prostokąt w pikselach lokalnych i id łączonych płyt. */
export interface FloodBridge {
  readonly id: number;
  readonly a: number;
  readonly b: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface FloodLayout {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tilePx: number;
  readonly plates: readonly FloodPlate[];
  /** Mostki między ortogonalnymi sąsiadami (stoją, dopóki stoją obie płyty). */
  readonly bridges: readonly FloodBridge[];
  /** Płyta z ołtarzem (w narożniku siatki). */
  readonly startId: number;
  /** Tury zatonięć: id płyt toniętych naraz w danej turze (druga tura ma dwie). Ocalałej płyty tu nie ma. */
  readonly sinkRounds: readonly (readonly number[])[];
  /** Te same płyty w kolejności zatonięć (tury po kolei). */
  readonly sinkOrder: readonly number[];
  /** Ocalała płyta (nigdy nie tonie). */
  readonly survivorId: number;
  /** Ile pierścieni kafli zalewa woda (pierścień 0 to kafle przy murze). */
  readonly ringCount: number;
  /** Sąsiedzi płyt (przeskok jednym dashem, także po przekątnej), po id. */
  readonly links: readonly (readonly number[])[];
}

interface Lattice {
  readonly cols: number;
  readonly rows: number;
  readonly x0: number;
  readonly y0: number;
  readonly period: number;
}

function lattice(widthPx: number, heightPx: number, config: FloodConfig): Lattice {
  const { plateSizePx, gapPx, maxPerAxis } = config.lattice;
  const period = plateSizePx + gapPx;
  const cols = Math.min(maxPerAxis, Math.floor((widthPx + gapPx) / period));
  const rows = Math.min(maxPerAxis, Math.floor((heightPx + gapPx) / period));
  return {
    cols,
    rows,
    period,
    x0: Math.floor((widthPx - (cols * period - gapPx)) / 2),
    y0: Math.floor((heightPx - (rows * period - gapPx)) / 2),
  };
}

/** Czy pokój wymiarów w kaflach mieści siatkę płyt (co najmniej `minPlates`, w obu osiach po dwie). */
export function fitsFlood(width: number, height: number, config: FloodConfig, tilePx = 32): boolean {
  if (!config.enabled) return false;
  if (Math.max(width, height) < config.room.longSide || Math.min(width, height) < config.room.shortSide) return false;
  const grid = lattice(width * tilePx, height * tilePx, config);
  return grid.cols >= 2 && grid.rows >= 2 && grid.cols * grid.rows >= config.lattice.minPlates;
}

/**
 * Pierścień kafla (krok 207): 0 przy otworze pośrodku pokoju-leja, rośnie ku murom (odległość Czebyszewa od środka, w dół).
 * Woda wypływa z otworu i rozlewa się kolejnymi pierścieniami; poziomy leja (tarasy) są narysowane wg tych samych pierścieni.
 */
export function tileRing(layout: Pick<FloodLayout, 'widthTiles' | 'heightTiles'>, tx: number, ty: number): number {
  const dx = Math.abs(tx - (layout.widthTiles - 1) / 2);
  const dy = Math.abs(ty - (layout.heightTiles - 1) / 2);
  return Math.floor(Math.max(dx, dy));
}

/** Czy dwie płyty siatki sąsiadują (także po przekątnej) — między nimi mieści się jeden dash. */
function adjacent(a: { cx: number; cy: number }, b: { cx: number; cy: number }): boolean {
  return (a.cx !== b.cx || a.cy !== b.cy) && Math.abs(a.cx - b.cx) <= 1 && Math.abs(a.cy - b.cy) <= 1;
}

/** Czy dwie płyty siatki sąsiadują w osi (nie po przekątnej). */
function orthogonal(a: { cx: number; cy: number }, b: { cx: number; cy: number }): boolean {
  return Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) === 1;
}

/** Czy płyty z `ids` tworzą spójny zbiór (każdą da się osiągnąć skokami po sąsiadach). */
function connected(plates: readonly FloodPlate[], ids: ReadonlySet<number>): boolean {
  const first = ids.values().next();
  if (first.done) return true;
  const seen = new Set<number>([first.value]);
  const queue = [first.value];
  for (let head = 0; head < queue.length; head++) {
    const here = plates[queue[head]!]!;
    for (const id of ids) {
      if (seen.has(id) || !adjacent(here, plates[id]!)) continue;
      seen.add(id);
      queue.push(id);
    }
  }
  return seen.size === ids.size;
}

/**
 * Tury zatonięć (krok 205): tura 1 — jedna płyta (nie startowa), tura 2 — dwie naraz, dalej po jednej. Po każdej turze
 * stojące płyty są spójne, a każda tonąca płyta ma sąsiada, który zostaje po całej turze. Ostatnia płyta zostaje.
 */
export function planSinkRounds(plates: readonly FloodPlate[], startId: number, config: FloodConfig, rng: Rng): number[][] {
  // Krok 208: ostatnia para ma sąsiadować w osi; kolejność może wpaść w ślepy zaułek, więc próbujemy kilka razy
  // (bez reguły na koniec — dla układów, w których nie da się inaczej).
  if (config.finalPairOrthogonal) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const rounds = tryPlanSinkRounds(plates, startId, config, rng, true);
      if (rounds) return rounds;
    }
  }
  return tryPlanSinkRounds(plates, startId, config, rng, false)!;
}

function tryPlanSinkRounds(plates: readonly FloodPlate[], startId: number, config: FloodConfig, rng: Rng, finalOrthogonal: boolean): number[][] | null {
  const remaining = new Set<number>(plates.map((p) => p.id));
  const sinkRounds: number[][] = [];
  // Zbiór stojących po turze musi być spójny, a każda tonąca płyta ma mieć sąsiada, który zostaje (skok na stojącą).
  const valid = (picked: readonly number[]): boolean => {
    const rest = new Set(remaining);
    for (const id of picked) rest.delete(id);
    if (rest.size === 0 || !connected(plates, rest)) return false;
    if (finalOrthogonal && rest.size === 2) {
      const [a, b] = [...rest];
      if (!orthogonal(plates[a!]!, plates[b!]!)) return false;
    }
    return picked.every((id) => [...rest].some((other) => adjacent(plates[id]!, plates[other]!)));
  };
  while (remaining.size > 1) {
    const round = sinkRounds.length + 1;
    const ids = [...remaining];
    let picked: number[] | null = null;
    if (round === config.rounds.doubleRound && remaining.size >= 4) {
      const pairs: number[][] = [];
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (valid([ids[i]!, ids[j]!])) pairs.push([ids[i]!, ids[j]!]);
      if (pairs.length > 0) picked = pairs[rng.int(0, pairs.length - 1)]!;
    }
    if (!picked) {
      let candidates = ids.filter((id) => valid([id]));
      if (candidates.length === 0) return null;
      if (sinkRounds.length === 0 && candidates.length > 1) candidates = candidates.filter((id) => id !== startId);
      picked = [candidates[rng.int(0, candidates.length - 1)]!];
    }
    sinkRounds.push(picked);
    for (const id of picked) remaining.delete(id);
  }
  return sinkRounds;
}

/**
 * Układ płyt: pełna siatka (każda płyta ma sąsiada na jeden dash), ołtarz na płycie w losowym narożniku. Kolejność
 * zatonięć jest losowa, ale po każdym zatonięciu stojące płyty tworzą spójny zbiór — więc z płyty, która ma utonąć,
 * zawsze jest skok na inną stojącą. Pierwsza nie jest płytą startową (bohaterowie dopiero się rozglądają).
 */
export function planFloodLayout(widthTiles: number, heightTiles: number, tilePx: number, config: FloodConfig, rng: Rng): FloodLayout {
  const grid = lattice(widthTiles * tilePx, heightTiles * tilePx, config);
  const { cols, rows } = grid;
  const size = config.lattice.plateSizePx;
  const plates: FloodPlate[] = [];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      plates.push({ id: cy * cols + cx, x: grid.x0 + cx * grid.period, y: grid.y0 + cy * grid.period, w: size, h: size, cx, cy });
    }
  }
  const startId = (rng.chance(0.5) ? 0 : rows - 1) * cols + (rng.chance(0.5) ? 0 : cols - 1);
  const sinkRounds = planSinkRounds(plates, startId, config, rng);
  const links = plates.map((a) => plates.filter((b) => adjacent(a, b)).map((b) => b.id));
  let maxRing = 0;
  for (let ty = 0; ty < heightTiles; ty++) for (let tx = 0; tx < widthTiles; tx++) maxRing = Math.max(maxRing, tileRing({ widthTiles, heightTiles }, tx, ty));
  return withRounds({ widthTiles, heightTiles, tilePx, plates, bridges: planBridges(plates, config), startId, sinkRounds: [], sinkOrder: [], survivorId: 0, ringCount: maxRing + 1, links }, sinkRounds);
}

/** Układ z podaną kolejnością tur (ocalała płyta to ta, której w turach brak). */
function withRounds(layout: FloodLayout, sinkRounds: readonly (readonly number[])[]): FloodLayout {
  const sinkOrder = sinkRounds.flat();
  const survivorId = layout.plates.find((p) => !sinkOrder.includes(p.id))!.id;
  return { ...layout, sinkRounds, sinkOrder, survivorId };
}

/** Ten sam układ płyt z nową, losową kolejnością zatonięć (przy każdym uruchomieniu ołtarza — trasy nie da się zapamiętać). */
export function replanFloodRounds(layout: FloodLayout, config: FloodConfig, rng: Rng): FloodLayout {
  return withRounds(layout, planSinkRounds(layout.plates, layout.startId, config, rng));
}

/** Mostki między płytami sąsiadującymi w osi (nie po przekątnej): wąski pas na środku wspólnej przerwy. */
function planBridges(plates: readonly FloodPlate[], config: FloodConfig): FloodBridge[] {
  const bridges: FloodBridge[] = [];
  const width = config.bridge.widthPx;
  for (const a of plates) {
    for (const b of plates) {
      if (b.id <= a.id) continue;
      if (a.cy === b.cy && Math.abs(a.cx - b.cx) === 1) {
        const left = a.cx < b.cx ? a : b;
        const right = left === a ? b : a;
        bridges.push({ id: bridges.length, a: a.id, b: b.id, x: left.x + left.w, y: left.y + (left.h - width) / 2, w: right.x - (left.x + left.w), h: width });
      } else if (a.cx === b.cx && Math.abs(a.cy - b.cy) === 1) {
        const top = a.cy < b.cy ? a : b;
        const bottom = top === a ? b : a;
        bridges.push({ id: bridges.length, a: a.id, b: b.id, x: top.x + (top.w - width) / 2, y: top.y + top.h, w: width, h: bottom.y - (top.y + top.h) });
      }
    }
  }
  return bridges;
}

export function plateCenter(plate: FloodPlate): { x: number; y: number } {
  return { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 };
}

/** Płyta pod punktem (z zapasem `slack` px poza brzeg) albo null; nie patrzy, czy płyta jeszcze stoi. */
export function plateAt(layout: FloodLayout, point: { readonly x: number; readonly y: number }, slack: number): FloodPlate | null {
  for (const plate of layout.plates) {
    if (point.x >= plate.x - slack && point.x <= plate.x + plate.w + slack && point.y >= plate.y - slack && point.y <= plate.y + plate.h + slack) return plate;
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

/** Czy tura (od 0) jest szybka: od `fastFromRound` (numeracja od 1) czas jest skrócony o `fastFactor`. */
function isFastRound(round: number, config: FloodConfig): boolean {
  return round + 1 >= config.rounds.fastFromRound;
}

/** Odstęp przed turą (od 0) w ms: maleje z numerem tury, nie poniżej minimum; w szybkich turach skrócony. */
export function roundIntervalMs(round: number, config: FloodConfig): number {
  const t = config.timing;
  const base = Math.max(t.sinkIntervalMinMs, t.sinkIntervalMs - round * t.sinkIntervalStepMs);
  return isFastRound(round, config) ? Math.round(base * config.rounds.fastFactor) : base;
}

/** Zapowiedź płyty z tury (od 0) w ms: w szybkich turach krótsza o ten sam czynnik. */
export function roundWarnMs(round: number, config: FloodConfig): number {
  return isFastRound(round, config) ? Math.round(config.timing.warnMs * config.rounds.fastFactor) : config.timing.warnMs;
}

/** Czasy zatonięć tur od początku „okresu tonięcia” (ms): skumulowane odstępy. */
export function sinkOffsets(roundCount: number, config: FloodConfig): number[] {
  const offsets: number[] = [];
  let at = 0;
  for (let i = 0; i < roundCount; i++) {
    at += roundIntervalMs(i, config);
    offsets.push(at);
  }
  return offsets;
}

export enum FloodPhase {
  /** Ołtarz czeka na dotyk. */
  Idle = 'idle',
  /** Kraty opadły, podłoga jeszcze sucha. */
  Windup = 'windup',
  /** Woda przybiera od muru do środka. */
  Rising = 'rising',
  /** Woda stoi, płyty toną jedna po drugiej. */
  Sinking = 'sinking',
  /** Ostatnie zatonięcie za nami, wszyscy na suchym; kraty jeszcze stoją. */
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
  | { readonly kind: 'sinking' }
  | { readonly kind: 'warn'; readonly plate: number }
  | { readonly kind: 'sink'; readonly plate: number }
  | { readonly kind: 'win' }  // początek zjazdu płyty
  | { readonly kind: 'fail'; readonly slot: 0 | 1 }
  | { readonly kind: 'done'; readonly won: boolean };

/** Przebieg próby od dotyku ołtarza do otwarcia krat. */
export class FloodState {
  private current = FloodPhase.Idle;
  private phaseStart = 0;
  private riseStart = 0;
  private won = false;
  private readonly offsets: readonly number[];
  /** Numer tury (od 0) każdej płyty, która tonie. */
  private readonly roundById = new Map<number, number>();
  private readonly sunk = new Set<number>();
  private readonly warned = new Set<number>();
  private readonly unsafeSince = new Map<0 | 1, number>();

  constructor(
    readonly layout: FloodLayout,
    private readonly config: FloodConfig,
  ) {
    this.offsets = sinkOffsets(layout.sinkRounds.length, config);
    layout.sinkRounds.forEach((ids, round) => ids.forEach((id) => this.roundById.set(id, round)));
  }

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

  /** Woda już stoi (przybiera albo płyty toną). */
  get risen(): boolean {
    return this.current === FloodPhase.Rising || this.current === FloodPhase.Sinking;
  }

  /** Chwila, w której woda zaczyna przybierać. */
  get risesAt(): number {
    return this.riseStart;
  }

  /** Chwila, od której liczą się zatonięcia (po zalaniu ostatniego pierścienia i zwłoce). */
  get sinkStart(): number {
    const { ringMs, sinkDelayMs } = this.config.timing;
    return this.riseStart + this.layout.ringCount * ringMs + sinkDelayMs;
  }

  /** Chwila ostatniego zatonięcia. */
  get lastSinkAt(): number {
    return this.sinkStart + (this.offsets[this.offsets.length - 1] ?? 0);
  }

  /** Postęp zjazdu ocalałej płyty po wygranej: 0 do wygranej, potem 0..1 do końca próby (krok 207). */
  descent(now: number): number {
    if (this.current === FloodPhase.Done && this.won) return 1;
    if (this.current !== FloodPhase.Win) return 0;
    return Math.max(0, Math.min(1, (now - this.phaseStart) / this.config.timing.descentMs));
  }

  /** Chwila wygranej: ostatnie zatonięcie plus czas na suchym. */
  get winAt(): number {
    return this.lastSinkAt + this.config.timing.finalHoldMs;
  }

  start(now: number): boolean {
    if (this.current !== FloodPhase.Idle) return false;
    this.enter(FloodPhase.Windup, now);
    return true;
  }

  /** Chwila zatonięcia płyty (Infinity — ocalała albo próba jeszcze nie ruszyła). */
  sinkAt(id: number): number {
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return Number.POSITIVE_INFINITY;
    const round = this.roundById.get(id);
    return round === undefined ? Number.POSITIVE_INFINITY : this.sinkStart + this.offsets[round]!;
  }

  /** Jak bardzo płyta się zapowiada (0 — spokojna, 1 — za chwilę zatonie), tylko gdy stoi woda. */
  warning(id: number, now: number): number {
    if (!this.risen && this.current !== FloodPhase.Win) return 0;
    const at = this.sinkAt(id);
    if (!Number.isFinite(at) || this.sunk.has(id)) return 0;
    return Math.max(0, Math.min(1, 1 - (at - now) / this.warnWindow(id)));
  }

  /** Długość zapowiedzi płyty (ms) — zależy od jej tury. */
  warnWindow(id: number): number {
    return roundWarnMs(this.roundById.get(id) ?? 0, this.config);
  }

  /** Czy na płycie można stać: nie utonęła. */
  standable(id: number, now: number): boolean {
    if (!this.layout.plates[id]) return false;
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return true;
    return !this.sunk.has(id) && now < this.sinkAt(id);
  }

  /** Czy mostek stoi: obie łączone płyty jeszcze stoją. */
  bridgeStanding(bridge: FloodBridge, now: number): boolean {
    return this.standable(bridge.a, now) && this.standable(bridge.b, now);
  }

  /** Czy punkt (piksele lokalne) jest na stojącym mostku (z niewielkim zapasem `bridge.slackPx` na boki). */
  onBridge(point: { readonly x: number; readonly y: number }, now: number): boolean {
    const slack = this.config.bridge.slackPx;
    for (const bridge of this.layout.bridges) {
      if (point.x < bridge.x - slack || point.x > bridge.x + bridge.w + slack || point.y < bridge.y - slack || point.y > bridge.y + bridge.h + slack) continue;
      if (this.bridgeStanding(bridge, now)) return true;
    }
    return false;
  }

  /** Czy kafel jest już zalany (pierścień dotarł). */
  tileFlooded(tx: number, ty: number, now: number): boolean {
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return false;
    return now >= this.riseStart + tileRing(this.layout, tx, ty) * this.config.timing.ringMs;
  }

  /** Czy punkt (piksele lokalne) jest na suchym: na stojącej płycie albo na jeszcze niezalanej posadzce. */
  safeAt(point: { readonly x: number; readonly y: number }, now: number): boolean {
    if (this.current === FloodPhase.Idle || this.current === FloodPhase.Windup) return true;
    const plate = plateAt(this.layout, point, this.config.edgeSlackPx);
    if (plate && this.standable(plate.id, now)) return true;
    if (this.onBridge(point, now)) return true;
    const tile = tileOf(this.layout, point);
    return tile === null || !this.tileFlooded(tile.tx, tile.ty, now);
  }

  /** Zmiany w czasie: początek przybierania, zapowiedzi i zatonięcia płyt, wygrana, koniec. */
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
      case FloodPhase.Win:
        if (now - this.phaseStart >= t.descentMs) {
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
      case FloodPhase.Rising:
      case FloodPhase.Sinking:
        break;
      default:
        return events;
    }
    if (this.current === FloodPhase.Rising && now >= this.sinkStart) {
      this.enter(FloodPhase.Sinking, now);
      events.push({ kind: 'sinking' });
    }
    if (this.current === FloodPhase.Sinking) {
      for (const id of this.layout.sinkOrder) {
        const at = this.sinkAt(id);
        if (!this.warned.has(id) && now >= at - this.warnWindow(id)) {
          this.warned.add(id);
          events.push({ kind: 'warn', plate: id });
        }
        if (!this.sunk.has(id) && now >= at) {
          this.sunk.add(id);
          events.push({ kind: 'sink', plate: id });
        }
      }
      if (now >= this.winAt) {
        this.won = true;
        this.enter(FloodPhase.Win, now);
        events.push({ kind: 'win' });
      }
    }
    return events;
  }

  /**
   * Bohaterowie w tej klatce: stanie w wodzie dłużej niż `waterGraceMs` (poza dashem) kończy próbę porażką tego bohatera.
   * Płyta, która właśnie utonęła, liczy się jak woda od tej klatki — zapowiedź dała na to czas.
   */
  observe(now: number, bodies: readonly FloodBody[]): FloodEvent[] {
    const events: FloodEvent[] = [];
    if (!this.risen) return events;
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

  /** Czy bohater (slot) stoi teraz w wodzie poza dashem — do spowolnienia „brnięcia” (nie kończy próby). */
  wading(body: FloodBody, now: number): boolean {
    return this.risen && !body.dashing && !this.safeAt(body, now);
  }

  private enter(phase: FloodPhase, now: number): void {
    this.current = phase;
    this.phaseStart = now;
  }
}

/**
 * Asysta dasha (krok 208): gdy w trwającej próbie gracz dashuje w stronę stojącej płyty, ale jego kierunek mija ją o kilka
 * stopni (skok po skosie jest nieprecyzyjny), kierunek jest lekko dociągany do tej płyty. Celem jest punkt płyty najbliższy
 * nominalnemu miejscu lądowania, cofnięty od brzegu o `insetPx`. Działa tylko, gdy cel leży w stożku `coneDeg` wokół kierunku
 * gracza i nie dalej niż `reachPx`. `from` i wynik w pikselach lokalnych (względem początku układu płyt); zwraca jednostkowy
 * kierunek albo null, gdy asysta nic nie zmienia (wyłączona, próba nie w fazie tonięcia, brak celu w stożku).
 */
export function assistDashDirection(
  layout: FloodLayout,
  state: FloodState,
  from: { readonly x: number; readonly y: number },
  dir: { readonly x: number; readonly y: number },
  dashPx: number,
  now: number,
  config: FloodConfig,
): { readonly x: number; readonly y: number } | null {
  const assist = config.dashAssist;
  if (!assist.enabled || state.phase !== FloodPhase.Sinking) return null;
  const length = Math.hypot(dir.x, dir.y);
  if (length === 0) return null;
  const ux = dir.x / length;
  const uy = dir.y / length;
  const here = plateAt(layout, from, 0);
  const landing = { x: from.x + ux * dashPx, y: from.y + uy * dashPx };
  const coneRad = (assist.coneDeg * Math.PI) / 180;
  const aimAngle = Math.atan2(uy, ux);
  let best: { delta: number; abs: number } | null = null;
  for (const plate of layout.plates) {
    if (plate.id === here?.id || !state.standable(plate.id, now + 150)) continue;
    const inset = Math.min(assist.insetPx, plate.w / 2, plate.h / 2);
    const target = { x: clamp(landing.x, plate.x + inset, plate.x + plate.w - inset), y: clamp(landing.y, plate.y + inset, plate.y + plate.h - inset) };
    const distance = Math.hypot(target.x - from.x, target.y - from.y);
    if (distance < 1 || distance > assist.reachPx) continue;
    let delta = Math.atan2(target.y - from.y, target.x - from.x) - aimAngle;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const abs = Math.abs(delta);
    if (abs > coneRad || (best && abs >= best.abs)) continue;
    best = { delta, abs };
  }
  if (!best || best.abs < 1e-6) return null;
  const turned = aimAngle + best.delta * clamp(assist.pull, 0, 1);
  return { x: Math.cos(turned), y: Math.sin(turned) };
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
 * Plan bota-partnera: do początku tonięcia stoi na płycie startowej. Potem wie, która płyta utonie kiedy: stoi na
 * swojej, aż do `hopLeadMs` przed jej zatonięciem (wcześniej czeka w miejscu, z którego dash ląduje w środku celu), a wtedy
 * przeskakuje dashem na sąsiednią płytę, która utonie najpóźniej (ocalała — nigdy). null — próba nie trwa albo nie ma na
 * czym stać.
 */
export function planFloodHop(state: FloodState, config: FloodConfig, from: { readonly x: number; readonly y: number }, now: number): FloodHop | null {
  const { layout } = state;
  if (!state.active || state.phase === FloodPhase.Win || state.phase === FloodPhase.Fail || state.phase === FloodPhase.Done) return null;
  const here = plateAt(layout, from, config.edgeSlackPx);
  const current = here && state.standable(here.id, now) ? here : null;
  if (!current) {
    // Poza płytą (przed przybieraniem — np. po zebraniu drużyny): na najbliższą stojącą płytę.
    let best: FloodPlate | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const plate of layout.plates) {
      if (!state.standable(plate.id, now)) continue;
      const c = plateCenter(plate);
      const d = Math.hypot(c.x - from.x, c.y - from.y);
      if (d < bestD) {
        best = plate;
        bestD = d;
      }
    }
    return best ? { ...plateCenter(best), dash: false } : null;
  }
  const stay: FloodHop = { ...plateCenter(current), dash: false };
  if (state.phase !== FloodPhase.Sinking && state.phase !== FloodPhase.Rising) return stay;
  if (state.phase === FloodPhase.Rising && now < state.sinkStart - config.bot.hopLeadMs) return stay;

  // Cel: sąsiednia stojąca płyta, która utonie najpóźniej (z zapasem życia, żeby nie lądować na zapowiedzianej).
  let next: FloodPlate | null = null;
  let nextAt = Number.NEGATIVE_INFINITY;
  for (const id of layout.links[current.id] ?? []) {
    const plate = layout.plates[id]!;
    if (!state.standable(id, now)) continue;
    const at = state.sinkAt(id);
    if (at - now < config.bot.minLifeMs) continue;
    if (at > nextAt) {
      next = plate;
      nextAt = at;
    }
  }
  const mine = state.sinkAt(current.id);
  // Dopóki stoimy na płycie, która tonie później niż cel (albo wcale), zostajemy; tak samo przed wyprzedzeniem skoku.
  if (!next || mine === Number.POSITIVE_INFINITY || nextAt <= mine) return stay;
  const target = plateCenter(next);
  const waiting = mine - now > config.bot.hopLeadMs;
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const landing = { x: from.x + (dx / length) * config.bot.dashPx, y: from.y + (dy / length) * config.bot.dashPx };
  const land = config.bot.landInsetPx;
  const lands = landing.x >= next.x + land && landing.x <= next.x + next.w - land && landing.y >= next.y + land && landing.y <= next.y + next.h - land;
  if (!waiting && lands) return { ...target, dash: true };
  // Punkt startu: taki, z którego dash `dashPx` ląduje w środku następnej płyty (nie na jej brzegu) — dash bywa o kilka
  // px dłuższy albo krótszy (kroki fizyki), a środek płyty zostawia zapas z obu stron. Gdy punkt wypada poza
  // obecną płytą (przekątna), staje na jej brzegu najbliżej celu.
  const edge = config.bot.launchInsetPx;
  const cc = plateCenter(current);
  const ux = target.x - cc.x;
  const uy = target.y - cc.y;
  const ul = Math.hypot(ux, uy) || 1;
  const launch = {
    x: clamp(target.x - (ux / ul) * config.bot.dashPx, current.x + edge, current.x + current.w - edge),
    y: clamp(target.y - (uy / ul) * config.bot.dashPx, current.y + edge, current.y + current.h - edge),
  };
  return { ...launch, dash: false };
}
