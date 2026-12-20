import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { DashTestSession, describeSummary, dirVector, planTrials, summarize, trialLabel } from '@/systems/DashTest';
import type { DashDir, DashTestFrame, DashTrialResult } from '@/systems/DashTest';

const MARKER = { x: 100, y: 100 };
const DIST = 77;

/** Prosty symulator gracza: reakcja po sygnale, dash do punktu startu + kierunek × długość + błąd. */
function play(opts: { missing?: DashDir[]; landingNoise?: number; skipSpace?: boolean } = {}) {
  const rng = createRng(5);
  const trials = planTrials(rng);
  const session = new DashTestSession(trials, MARKER, DIST, rng);
  let now = 0;
  let hero = { ...MARKER };
  let spacePresses = 0;
  let accepted = 0;
  let started = 0;
  let dashUntil = -1;
  let pressedAt = -1;
  const frame = (held: ReadonlySet<DashDir>): DashTestFrame => ({
    now,
    hero,
    dashing: now < dashUntil,
    dashReady: now >= dashUntil,
    dashesStarted: started,
    spacePresses,
    acceptedPresses: accepted,
    held,
    understood: { x: held.size > 0 ? 1 : 0, y: 0 },
  });
  session.update(frame(new Set()));
  now += 16;
  spacePresses++; // start testu
  accepted++;
  for (let i = 0; i < 20000 && session.phase !== 'done'; i++, now += 16) {
    const trial = session.trial;
    let held = new Set<DashDir>();
    if (session.phase === 'go' && trial) {
      held = new Set(trial.keys.filter((k) => !(opts.missing ?? []).includes(k)));
      if (pressedAt < 0) pressedAt = now + 200;
      if (now >= pressedAt && !opts.skipSpace) {
        pressedAt = -1;
        spacePresses++;
        accepted++;
        started++;
        dashUntil = now + 80;
        const n = opts.landingNoise ?? 0;
        hero = { x: MARKER.x + trial.dir.x * DIST + n, y: MARKER.y + trial.dir.y * DIST };
      }
    }
    session.update(frame(held));
    if (session.phase === 'rest') hero = { ...MARKER };
  }
  return session;
}

describe('planTrials', () => {
  it('daje 16 prób po 8 kierunkach i 4 przerzuty, a przerzut zaczyna od przeciwnego klawisza', () => {
    const trials = planTrials(createRng(1));
    expect(trials).toHaveLength(20);
    expect(trials.filter((t) => t.kind === 'axis')).toHaveLength(8);
    expect(trials.filter((t) => t.kind === 'diagonal')).toHaveLength(8);
    const flips = trials.filter((t) => t.kind === 'flip');
    expect(flips).toHaveLength(4);
    for (const flip of flips) expect(dirVector(flip.firstKeys!)).toEqual({ x: -flip.dir.x || 0, y: -flip.dir.y || 0 });
  });

  it('kierunki są jednostkowe, a opis klawiszy czytelny', () => {
    for (const t of planTrials(createRng(2))) expect(Math.hypot(t.dir.x, t.dir.y)).toBeCloseTo(1);
    expect(trialLabel({ kind: 'diagonal', dir: dirVector(['left', 'up']), keys: ['left', 'up'] })).toBe('← + ↑ + Spacja');
  });
});

describe('DashTestSession', () => {
  it('idealny gracz trafia wszystko i nie ma zarzutów do sprzętu ani gry', () => {
    const session = play();
    const s = summarize(session.results);
    expect(session.results).toHaveLength(20);
    expect(s.hits).toBe(20);
    expect(s.hitPct).toBe(100);
    expect(s.missingTrials + s.lostSpace + s.freezes + s.skipped).toBe(0);
    expect(describeSummary(s, DIST).verdict[0]).toContain('Wszystkie klawisze');
  });

  it('błąd lądowania większy niż promień celu to pudło', () => {
    const s = summarize(play({ landingNoise: 25 }).results.filter((r) => r.kind === 'axis' || r.kind === 'diagonal'));
    expect(s.hits).toBe(0);
    expect(s.avgErrorPx).toBeGreaterThan(20);
  });

  it('brak klawisza w przeglądarce jest przypisany sprzętowi', () => {
    const session = play({ missing: ['up'] });
    const s = summarize(session.results);
    expect(s.missingTrials).toBeGreaterThan(0);
    expect(describeSummary(s, DIST).verdict.join(' ')).toContain('SPRZĘT');
  });

  it('próba bez dasha przepada po limicie czasu', () => {
    const session = play({ skipSpace: true });
    const s = summarize(session.results);
    expect(s.skipped).toBeGreaterThan(0);
    expect(s.hits).toBe(0);
  });
});

describe('summarize', () => {
  const base: DashTrialResult = { kind: 'diagonal', skipped: false, hit: false, errorPx: 50, lengthPx: 77, landing: { x: 0, y: 0 }, angleErrDeg: 45, reactionMs: 300, missingKeys: [], lateKeyMs: 40, rawNotAccepted: false, lostSpace: false, freezes: 0 };

  it('zły kierunek ze spóźnionym klawiszem to „kolejność”, nie błąd gry ani sprzęt', () => {
    const s = summarize([base]);
    expect(s.wrongDirection).toBe(1);
    expect(s.wrongDirectionLate).toBe(1);
    expect(s.wrongDirectionGame).toBe(0);
    expect(describeSummary(s, 77).verdict.join(' ')).toContain('KOLEJNOŚĆ');
  });

  it('zły kierunek przy kompletnych klawiszach to błąd gry', () => {
    const s = summarize([{ ...base, lateKeyMs: null }]);
    expect(s.wrongDirectionGame).toBe(1);
    expect(describeSummary(s, 77).verdict.join(' ')).toContain('GRA');
  });
});
