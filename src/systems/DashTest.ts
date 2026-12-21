import { DASH_TEST_CONFIG as C } from '@/config/dashTestConfig';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';

export type DashDir = 'left' | 'right' | 'up' | 'down';
export type TrialKind = 'axis' | 'diagonal' | 'flip';

export interface DashTrialSpec {
  readonly kind: TrialKind;
  /** Kierunek do celu (wektor jednostkowy). */
  readonly dir: Vector2;
  /** Klawisze kierunku, które mają być wciśnięte w chwili Spacji. */
  readonly keys: readonly DashDir[];
  /** Przerzut: ten klawisz trzymamy najpierw (przeciwny do docelowego), potem dokładamy właściwy i Spację. */
  readonly firstKeys?: readonly DashDir[];
}

const ARROW: Record<DashDir, string> = { left: '←', right: '→', up: '↑', down: '↓' };
const OPPOSITE: Record<DashDir, DashDir> = { left: 'right', right: 'left', up: 'down', down: 'up' };

export function dirVector(keys: readonly DashDir[]): Vector2 {
  const x = Number(keys.includes('right')) - Number(keys.includes('left'));
  const y = Number(keys.includes('down')) - Number(keys.includes('up'));
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

/** Napis dla gracza: „← + ↑ + Spacja” albo „najpierw ←, potem → + Spacja”. */
export function trialLabel(spec: DashTrialSpec): string {
  const keys = spec.keys.map((k) => ARROW[k]).join(' + ');
  if (spec.firstKeys) return `najpierw przytrzymaj ${spec.firstKeys.map((k) => ARROW[k]).join(' + ')}, potem szybko ${keys} i Spacja`;
  return `${keys} + Spacja`;
}

/** Plan serii: po `repeatsPerDirection` prób na każdy z 8 kierunków i kilka przerzutów, w losowej kolejności. */
export function planTrials(rng: Rng): DashTrialSpec[] {
  const dirs: DashDir[][] = [['left'], ['right'], ['up'], ['down'], ['left', 'up'], ['right', 'up'], ['left', 'down'], ['right', 'down']];
  const trials: DashTrialSpec[] = [];
  for (const keys of dirs) {
    for (let i = 0; i < C.repeatsPerDirection; i++) trials.push({ kind: keys.length === 1 ? 'axis' : 'diagonal', dir: dirVector(keys), keys });
  }
  const axes: DashDir[] = ['left', 'right', 'up', 'down'];
  for (let i = 0; i < C.flipTrials; i++) {
    const final = axes[i % axes.length]!;
    trials.push({ kind: 'flip', dir: dirVector([final]), keys: [final], firstKeys: [OPPOSITE[final]] });
  }
  for (let i = trials.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [trials[i], trials[j]] = [trials[j]!, trials[i]!];
  }
  return trials;
}

export interface DashTrialResult {
  readonly kind: TrialKind;
  readonly skipped: boolean;
  readonly hit: boolean;
  /** Odległość lądowania od środka celu (px). */
  readonly errorPx: number;
  /** Faktyczna długość dasha (px). */
  readonly lengthPx: number;
  /** Gdzie dash wylądował (do narysowania). */
  readonly landing: Vector2;
  /** Odchylenie kierunku dasha od celu (stopnie). */
  readonly angleErrDeg: number;
  readonly reactionMs: number;
  /** Klawisze kierunku, których przeglądarka nie dostała (nawet po oknie spóźnienia). */
  readonly missingKeys: readonly DashDir[];
  /** Ile ms po Spacji doszedł spóźniony klawisz kierunku (null = nie było spóźnienia). */
  readonly lateKeyMs: number | null;
  /** Spacja doszła do przeglądarki, ale gra jej nie przyjęła. */
  readonly rawNotAccepted: boolean;
  /** Spacja doszła, a dash nie ruszył w `lostMs`. */
  readonly lostSpace: boolean;
  /** Ile razy gra rozumiała „brak ruchu” mimo wciśniętego kierunku. */
  readonly freezes: number;
}

export interface DashTestFrame {
  readonly now: number;
  readonly hero: Vector2;
  readonly dashing: boolean;
  readonly dashReady: boolean;
  /** Ile dashy ruszyło od początku testu. */
  readonly dashesStarted: number;
  /** Surowe wciśnięcia Spacji z przeglądarki (bez auto-repeat), narastająco. */
  readonly spacePresses: number;
  /** Wciśnięcia Spacji przyjęte przez grę, narastająco. */
  readonly acceptedPresses: number;
  /** Klawisze kierunku, które widzi przeglądarka (WASD i strzałki). */
  readonly held: ReadonlySet<DashDir>;
  /** Ruch zrozumiany przez grę. */
  readonly understood: Vector2;
}

export type DashTestPhase = 'intro' | 'rest' | 'go' | 'flight' | 'result' | 'done';

interface Scratch {
  goAt: number;
  firstPressAt: number | null;
  pendingMissing: DashDir[];
  checkAt: number;
  missing: DashDir[];
  lateKeyMs: number | null;
  rawNotAccepted: boolean;
  lostSpace: boolean;
  freezes: number;
  freezeMs: number;
  freezeCounted: boolean;
  startedBase: number;
  acceptedBase: number;
  dashStartedAt: number;
  /** Miejsce lądowania zapisane w chwili końca dasha (okno spóźnionego klawisza może trwać dłużej). */
  landing: Vector2 | null;
}

/** Przebieg testu: faza po fazie, bez Phasera — scena podaje klatkę (`update`) i rysuje to, co mówi `phase`. */
export class DashTestSession {
  phase: DashTestPhase = 'intro';
  index = 0;
  lastResult: DashTrialResult | null = null;
  readonly results: DashTrialResult[] = [];
  private seenSpace: number | null = null;
  private lastNow: number | null = null;
  private restUntil = 0;
  private resultUntil = 0;
  private scratch: Scratch | null = null;

  constructor(
    readonly trials: readonly DashTrialSpec[],
    readonly marker: Vector2,
    readonly distancePx: number,
    private readonly rng: Rng,
  ) {}

  get total(): number {
    return this.trials.length;
  }

  get trial(): DashTrialSpec | null {
    return this.trials[this.index] ?? null;
  }

  /** Środek celu bieżącej próby. */
  get target(): Vector2 | null {
    const t = this.trial;
    return t ? { x: this.marker.x + t.dir.x * this.distancePx, y: this.marker.y + t.dir.y * this.distancePx } : null;
  }

  /** Czy scena ma trzymać bohatera na znaczniku (przed dashem). */
  get pinned(): boolean {
    return this.phase === 'rest' || this.phase === 'go';
  }

  update(f: DashTestFrame): void {
    const dt = this.lastNow === null ? 0 : f.now - this.lastNow;
    this.lastNow = f.now;
    const newPress = this.seenSpace !== null && f.spacePresses > this.seenSpace;
    this.seenSpace = f.spacePresses;

    switch (this.phase) {
      case 'intro':
        if (newPress) this.beginRest(f.now);
        break;
      case 'rest':
        if (f.now >= this.restUntil && f.dashReady && !f.dashing) this.beginGo(f);
        break;
      case 'go':
        this.updateGo(f, dt, newPress);
        break;
      case 'flight':
        this.updateFlight(f);
        break;
      case 'result':
        if (f.now >= this.resultUntil) {
          this.index++;
          if (this.index >= this.trials.length) this.phase = 'done';
          else this.beginRest(f.now);
        }
        break;
      case 'done':
        break;
    }
  }

  private beginRest(now: number): void {
    this.phase = 'rest';
    this.restUntil = now + C.restMs.min + this.rng.next() * (C.restMs.max - C.restMs.min);
  }

  private beginGo(f: DashTestFrame): void {
    this.phase = 'go';
    this.scratch = {
      goAt: f.now,
      firstPressAt: null,
      pendingMissing: [],
      checkAt: 0,
      missing: [],
      lateKeyMs: null,
      rawNotAccepted: false,
      lostSpace: false,
      freezes: 0,
      freezeMs: 0,
      freezeCounted: false,
      startedBase: f.dashesStarted,
      acceptedBase: f.acceptedPresses,
      dashStartedAt: 0,
      landing: null,
    };
  }

  private updateGo(f: DashTestFrame, dt: number, newPress: boolean): void {
    const s = this.scratch!;
    const trial = this.trial!;

    // Zamrożenie: kierunek wciśnięty (przeglądarka go widzi), a gra rozumie „stój”.
    const frozen = f.held.size > 0 && f.understood.x === 0 && f.understood.y === 0;
    s.freezeMs = frozen ? s.freezeMs + dt : 0;
    if (!frozen) s.freezeCounted = false;
    if (frozen && s.freezeMs >= C.freezeMs && !s.freezeCounted) {
      s.freezes++;
      s.freezeCounted = true;
    }

    if (newPress) {
      s.firstPressAt ??= f.now;
      s.checkAt = f.now;
      s.pendingMissing = trial.keys.filter((k) => !f.held.has(k));
      s.missing = [...s.pendingMissing];
    }
    this.watchLateKeys(f);

    if (f.dashesStarted > s.startedBase) {
      this.phase = 'flight';
      s.dashStartedAt = f.now;
      return;
    }
    if (s.firstPressAt !== null && f.now - s.firstPressAt >= C.lostMs) {
      s.lostSpace = true;
      if (f.acceptedPresses === s.acceptedBase) s.rawNotAccepted = true;
    }
    if (f.now - s.goAt >= C.timeoutMs) this.finish(f, true);
  }

  /** Okno spóźnienia: brakujący klawisz, który dochodzi zaraz po Spacji, to spóźnienie, nie brak. */
  private watchLateKeys(f: DashTestFrame): void {
    const s = this.scratch!;
    if (s.pendingMissing.length === 0 || f.now - s.checkAt > C.lateKeyMs) return;
    const arrived = s.pendingMissing.filter((k) => f.held.has(k));
    if (arrived.length === 0) return;
    s.lateKeyMs = Math.round(f.now - s.checkAt);
    s.pendingMissing = s.pendingMissing.filter((k) => !arrived.includes(k));
    s.missing = s.pendingMissing.slice();
  }

  /** Lot dasha: czekamy na koniec dasha, a wynik zamykamy dopiero po oknie spóźnionego klawisza (miejsce lądowania zapamiętane). */
  private updateFlight(f: DashTestFrame): void {
    const s = this.scratch!;
    this.watchLateKeys(f);
    if (s.landing === null && !f.dashing && f.now - s.dashStartedAt >= 30) s.landing = { x: f.hero.x, y: f.hero.y };
    const windowOpen = s.pendingMissing.length > 0 && f.now - s.checkAt <= C.lateKeyMs;
    if (s.landing !== null && !windowOpen) this.finish(f, false);
  }

  private finish(f: DashTestFrame, skipped: boolean): void {
    const s = this.scratch!;
    const trial = this.trial!;
    const target = this.target!;
    const at = s.landing ?? f.hero;
    const vx = at.x - this.marker.x;
    const vy = at.y - this.marker.y;
    const length = Math.hypot(vx, vy);
    const dot = length > 0 ? (vx * trial.dir.x + vy * trial.dir.y) / length : -1;
    const result: DashTrialResult = {
      kind: trial.kind,
      skipped,
      hit: !skipped && Math.hypot(at.x - target.x, at.y - target.y) <= C.hitRadiusPx,
      errorPx: skipped ? this.distancePx : Math.hypot(at.x - target.x, at.y - target.y),
      lengthPx: length,
      landing: { x: at.x, y: at.y },
      angleErrDeg: skipped ? 180 : (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI,
      reactionMs: s.firstPressAt === null ? 0 : Math.round(s.firstPressAt - s.goAt),
      missingKeys: s.missing,
      lateKeyMs: s.lateKeyMs,
      rawNotAccepted: s.rawNotAccepted,
      lostSpace: s.lostSpace,
      freezes: s.freezes,
    };
    this.results.push(result);
    this.lastResult = result;
    this.phase = 'result';
    this.resultUntil = f.now + C.resultMs;
  }
}

export interface DashTestSummary {
  readonly total: number;
  readonly played: number;
  readonly hits: number;
  readonly hitPct: number;
  readonly avgErrorPx: number;
  readonly maxErrorPx: number;
  readonly avgLengthPx: number;
  readonly minLengthPx: number;
  readonly maxLengthPx: number;
  readonly wrongDirection: number;
  readonly wrongDirectionHardware: number;
  readonly wrongDirectionLate: number;
  readonly wrongDirectionGame: number;
  readonly avgReactionMs: number;
  readonly missingTrials: number;
  readonly lateTrials: number;
  readonly avgLateMs: number;
  readonly rawNotAccepted: number;
  readonly lostSpace: number;
  readonly freezes: number;
  readonly skipped: number;
  readonly byKind: Record<TrialKind, { readonly hits: number; readonly total: number }>;
}

const avg = (values: readonly number[]): number => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);

export function summarize(results: readonly DashTrialResult[]): DashTestSummary {
  const played = results.filter((r) => !r.skipped);
  const wrong = played.filter((r) => r.angleErrDeg > C.wrongDirectionDeg);
  const lates = played.filter((r) => r.lateKeyMs !== null);
  const byKind = { axis: { hits: 0, total: 0 }, diagonal: { hits: 0, total: 0 }, flip: { hits: 0, total: 0 } };
  for (const r of results) {
    byKind[r.kind] = { hits: byKind[r.kind].hits + Number(r.hit), total: byKind[r.kind].total + 1 };
  }
  const hits = results.filter((r) => r.hit).length;
  return {
    total: results.length,
    played: played.length,
    hits,
    hitPct: results.length === 0 ? 0 : Math.round((hits / results.length) * 100),
    avgErrorPx: avg(played.map((r) => r.errorPx)),
    maxErrorPx: Math.max(0, ...played.map((r) => r.errorPx)),
    avgLengthPx: avg(played.map((r) => r.lengthPx)),
    minLengthPx: played.length === 0 ? 0 : Math.min(...played.map((r) => r.lengthPx)),
    maxLengthPx: Math.max(0, ...played.map((r) => r.lengthPx)),
    wrongDirection: wrong.length,
    wrongDirectionHardware: wrong.filter((r) => r.missingKeys.length > 0).length,
    wrongDirectionLate: wrong.filter((r) => r.missingKeys.length === 0 && r.lateKeyMs !== null).length,
    wrongDirectionGame: wrong.filter((r) => r.missingKeys.length === 0 && r.lateKeyMs === null).length,
    avgReactionMs: avg(played.filter((r) => r.reactionMs > 0).map((r) => r.reactionMs)),
    missingTrials: results.filter((r) => r.missingKeys.length > 0).length,
    lateTrials: lates.length,
    avgLateMs: avg(lates.map((r) => r.lateKeyMs ?? 0)),
    rawNotAccepted: results.filter((r) => r.rawNotAccepted).length,
    lostSpace: results.filter((r) => r.lostSpace).length,
    freezes: results.reduce((sum, r) => sum + r.freezes, 0),
    skipped: results.length - played.length,
    byKind,
  };
}

const px = (n: number): string => `${Math.round(n)} px`;

/** Wynik prostymi słowami (po polsku): liczby, a pod spodem „co z tego wynika” — czyja to wina. */
export function describeSummary(s: DashTestSummary, nominalPx: number, settleMs = 0): { readonly numbers: string[]; readonly verdict: string[] } {
  const numbers = [
    `Trafione: ${s.hits} z ${s.total} (${s.hitPct}%) — cel liczy się, gdy lądujesz do ${C.hitRadiusPx} px od jego środka`,
    `Po osiach: ${s.byKind.axis.hits}/${s.byKind.axis.total}   po skosie: ${s.byKind.diagonal.hits}/${s.byKind.diagonal.total}   z przerzutem klawisza: ${s.byKind.flip.hits}/${s.byKind.flip.total}`,
    `Średni błąd lądowania: ${px(s.avgErrorPx)} (najgorszy ${px(s.maxErrorPx)})`,
    `Długość dasha: średnio ${px(s.avgLengthPx)} (od ${px(s.minLengthPx)} do ${px(s.maxLengthPx)}), nominalnie ${px(nominalPx)}`,
    `Zły kierunek (ponad ${C.wrongDirectionDeg}°): ${s.wrongDirection} prób`,
    `Czas reakcji od sygnału do Spacji: średnio ${Math.round(s.avgReactionMs)} ms`,
    `Spacja, której dash nie wykonał: ${s.lostSpace}   (nie dotarła do gry: ${s.rawNotAccepted})`,
    `Próby bez klawisza kierunku w przeglądarce: ${s.missingTrials}   ze spóźnionym klawiszem: ${s.lateTrials}${s.lateTrials > 0 ? ` (średnio ${Math.round(s.avgLateMs)} ms po Spacji)` : ''}`,
    `Postać stała mimo wciśniętego kierunku: ${s.freezes} razy`,
    ...(s.skipped > 0 ? [`Próby bez dasha (upłynął czas): ${s.skipped}`] : []),
  ];
  const verdict: string[] = [];
  if (s.missingTrials > 0) {
    verdict.push(`SPRZĘT: w ${s.missingTrials} próbach przeglądarka w ogóle nie dostała wymaganego klawisza kierunku (albo dostała dopiero po ponad ${C.lateKeyMs} ms). Gra nie mogła go zobaczyć — to klawiatura, jej połączenie albo system.`);
  }
  if (s.lateTrials > 0) {
    verdict.push(
      settleMs > 0
        ? `KOLEJNOŚĆ: w ${s.lateTrials} próbach drugi klawisz skosu doszedł średnio ${Math.round(s.avgLateMs)} ms PO Spacji. Gra czeka teraz ${settleMs} ms z wyborem kierunku, więc takie spóźnienia powinny być już złapane; pudło tutaj oznacza spóźnienie dłuższe niż ${settleMs} ms.`
        : `KOLEJNOŚĆ: w ${s.lateTrials} próbach drugi klawisz skosu doszedł średnio ${Math.round(s.avgLateMs)} ms PO Spacji, więc dash mógł pójść w złą stronę. To zwykła kolejność palców — gra może to złagodzić, czekając chwilę z wyborem kierunku (opóźnienie kierunku w adresie: &settle=30).`,
    );
  }
  if (s.rawNotAccepted > 0 || s.freezes > 0 || s.wrongDirectionGame > 0) {
    verdict.push(`GRA: ${s.rawNotAccepted} razy Spacja była w przeglądarce, a gra jej nie przyjęła, ${s.freezes} razy gra uznała „stój” mimo kierunku, ${s.wrongDirectionGame} razy kierunek dasha był zły mimo kompletu klawiszy. To mój błąd — wyślij mi ten wynik.`);
  }
  if (verdict.length === 0) {
    verdict.push(s.hitPct >= 90 ? 'Wszystkie klawisze doszły i gra je zrozumiała. Pozostałe pudła to kwestia celowania w sam skok.' : 'Klawisze i gra są w porządku; pudła wynikają z samego skoku (długość/kierunek).');
  }
  return { numbers, verdict };
}

export interface DashTestHistoryEntry {
  readonly at: number;
  readonly hero: string;
  readonly hitPct: number;
  readonly avgErrorPx: number;
  readonly missingTrials: number;
  readonly lostSpace: number;
  readonly freezes: number;
  /** Opóźniony wybór kierunku użyty w tym teście (ms; 0 = wyłączony). */
  readonly settleMs: number;
}

/** Linie porównania ze starszymi wynikami (najnowszy pierwszy). */
export function historyLines(history: readonly DashTestHistoryEntry[]): string[] {
  return history.map((h) => {
    const date = new Date(h.at);
    const when = `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    return `${when}  ${h.hero.padEnd(10)} trafione ${String(h.hitPct).padStart(3)}%  błąd ${Math.round(h.avgErrorPx)} px  brak klawisza ${h.missingTrials}  zgubiona Spacja ${h.lostSpace}  zamrożenia ${h.freezes}  opóźnienie kierunku ${h.settleMs ?? 0} ms`;
  });
}
