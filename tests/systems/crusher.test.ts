import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { CRUSHER_CONFIG as C } from '@/config/crusherConfig';
import { DEADLY_TRIAL_CONFIG as TRIAL } from '@/config/deadlyTrialConfig';
import { trialPenalty } from '@/systems/DeadlyTrials';
import {
  CrumbleState,
  crusherDims,
  fitsCrusher,
  toLayoutSpace,
  CrusherPhase,
  CrusherState,
  crumbleState,
  freeTilesAtEnd,
  nicheCenters,
  nicheRevealMs,
  planCrusherLayout,
  refugeFor,
  resolveSqueeze,
  rowFront,
  stopTimeMs,
  travelAt,
} from '@/systems/Crusher';

const TILE = 32;
const HALF = C.halfBody;
const sizes: [number, number][] = [
  [6, 5],
  [7, 6],
  [8, 8],
  [10, 5],
  [10, 10],
];

function layoutFor(seed: number, w = 9, h = 7) {
  return planCrusherLayout(w, h, TILE, C, createRng(seed));
}

describe('układ luk', () => {
  it('2–3 luki, razem 4–6 kafli, w różnych nieprzylegających wierszach', () => {
    for (const [w, h] of sizes) {
      for (let seed = 0; seed < 60; seed++) {
        const layout = layoutFor(seed, w, h);
        expect(layout.niches.length).toBeGreaterThanOrEqual(C.niches.count.min);
        expect(layout.niches.length).toBeLessThanOrEqual(C.niches.count.max);
        const free = freeTilesAtEnd(layout);
        expect(free).toBeGreaterThanOrEqual(C.niches.totalTiles.min);
        expect(free).toBeLessThanOrEqual(C.niches.totalTiles.max);
        const rows = layout.niches.map((n) => n.row);
        for (let i = 1; i < rows.length; i++) expect(rows[i]! - rows[i - 1]!).toBeGreaterThanOrEqual(2);
        for (const n of layout.niches) {
          expect(n.row).toBeGreaterThanOrEqual(0);
          expect(n.row).toBeLessThan(h);
          expect(n.fromTile).toBeGreaterThanOrEqual(1);
          expect(n.fromTile + n.tiles).toBeLessThanOrEqual(w - 1);
        }
      }
    }
  });

  it('jest deterministyczny z seeda', () => {
    expect(layoutFor(7)).toEqual(layoutFor(7));
    expect(JSON.stringify(layoutFor(1))).not.toEqual(JSON.stringify(layoutFor(2)));
  });

  it('po pełnym ruchu zwykłe wiersze są zwarte, a luki mają dokładnie swoją szerokość', () => {
    for (let seed = 0; seed < 40; seed++) {
      const layout = layoutFor(seed);
      const nicheRows = new Map(layout.niches.map((n) => [n.row, n]));
      for (let row = 0; row < layout.heightTiles; row++) {
        const front = rowFront(layout, layout.maxTravel, row);
        const niche = nicheRows.get(row);
        expect(front.right - front.left).toBeCloseTo(niche ? niche.tiles * TILE : 0, 5);
        if (niche) expect(front.left).toBeCloseTo(niche.fromTile * TILE, 5);
      }
    }
  });

  it('pierwszy tłok luki staje dopiero po części drogi — pierwsze sekundy bez schronienia', () => {
    for (const [w, h] of sizes) {
      for (let seed = 0; seed < 40; seed++) {
        const layout = layoutFor(seed, w, h);
        for (const n of layout.niches) {
          const first = Math.min(layout.leftStop[n.row]!, layout.rightStop[n.row]!);
          expect(first).toBeGreaterThanOrEqual(Math.floor((C.niches.minRevealFraction * w * TILE) / 2) - TILE);
          expect(nicheRevealMs(layout, n, C)).toBeGreaterThan(C.timing.windupMs * 0.5);
        }
      }
    }
  });
});

describe('tempo', () => {
  it('droga rośnie coraz szybciej i kończy się na maksimum', () => {
    const layout = layoutFor(3);
    const mid = travelAt(layout, layout.closeMs / 2, C);
    expect(travelAt(layout, 0, C)).toBe(0);
    expect(mid).toBeLessThan(layout.maxTravel / 2);
    expect(travelAt(layout, layout.closeMs, C)).toBeCloseTo(layout.maxTravel, 6);
    expect(travelAt(layout, layout.closeMs * 3, C)).toBeCloseTo(layout.maxTravel, 6);
    let last = 0;
    for (let t = 0; t <= layout.closeMs; t += 250) {
      const d = travelAt(layout, t, C);
      expect(d).toBeGreaterThanOrEqual(last);
      last = d;
    }
  });

  it('czas stania tłoka zgadza się z drogą', () => {
    const layout = layoutFor(5);
    for (const n of layout.niches) {
      const stop = layout.leftStop[n.row]!;
      expect(travelAt(layout, stopTimeMs(layout, stop, C), C)).toBeCloseTo(stop, 4);
    }
  });
});

describe('kruszenie', () => {
  it('tłok luki: jedzie, ostrzega, kruszy się; zwykły wiersz tylko jedzie', () => {
    const layout = layoutFor(4);
    const niche = layout.niches[0]!;
    const at = stopTimeMs(layout, layout.leftStop[niche.row]!, C);
    expect(crumbleState(layout, niche.row, 'left', at - C.crumbleWarnMs - 1, C)).toBe(CrumbleState.Moving);
    expect(crumbleState(layout, niche.row, 'left', at - 1, C)).toBe(CrumbleState.Warning);
    expect(crumbleState(layout, niche.row, 'left', at, C)).toBe(CrumbleState.Crumbled);
    const plain = Array.from({ length: layout.heightTiles }, (_, i) => i).find((r) => !layout.niches.some((n) => n.row === r))!;
    expect(crumbleState(layout, plain, 'left', layout.closeMs, C)).toBe(CrumbleState.Moving);
  });
});

describe('przebieg zdarzenia', () => {
  it('drżenie, ruch, zwarcie, odsunięcie, koniec; start tylko raz', () => {
    const layout = layoutFor(2);
    const state = new CrusherState(layout, C);
    expect(state.phase).toBe(CrusherPhase.Idle);
    expect(state.update(100)).toBeNull();
    expect(state.start(1000)).toBe(true);
    expect(state.start(1100)).toBe(false);
    expect(state.phase).toBe(CrusherPhase.Windup);
    expect(state.active).toBe(true);
    expect(state.travel(1000 + C.timing.windupMs - 1)).toBe(0);
    expect(state.update(1000 + C.timing.windupMs)).toBe(CrusherPhase.Closing);
    const closeStart = 1000 + C.timing.windupMs;
    expect(state.travel(closeStart + layout.closeMs / 2)).toBeGreaterThan(0);
    expect(state.update(closeStart + layout.closeMs)).toBe(CrusherPhase.Hold);
    expect(state.travel(closeStart + layout.closeMs + 10)).toBeCloseTo(layout.maxTravel, 6);
    const holdStart = closeStart + layout.closeMs;
    expect(state.update(holdStart + C.timing.holdMs)).toBe(CrusherPhase.Retract);
    expect(state.active).toBe(false);
    const retractStart = holdStart + C.timing.holdMs;
    expect(state.travel(retractStart + C.timing.retractMs / 2)).toBeCloseTo(layout.maxTravel / 2, 6);
    expect(state.update(retractStart + C.timing.retractMs)).toBe(CrusherPhase.Done);
    expect(state.travel(retractStart + C.timing.retractMs + 1)).toBe(0);
  });
});

describe('zgniatanie', () => {
  const layout = layoutFor(11, 9, 7);
  const width = layout.widthTiles * TILE;

  it('na początku nic nie dotyka ciała', () => {
    expect(resolveSqueeze(layout, 0, { x: width / 2, y: 3.5 * TILE }, HALF)).toEqual({ kind: 'free' });
  });

  it('ściana odpycha ciało w lukę po stronie, z której jedzie, bez obrażeń', () => {
    const travel = 100;
    const result = resolveSqueeze(layout, travel, { x: 50, y: 0.5 * TILE + (layout.niches.some((n) => n.row === 0) ? 0 : 0) }, HALF);
    // Wiersz 0: jeśli nie jest luką, lewa ściana jest na 100 px, więc ciało dostaje x ≥ 100 + połowa ciała.
    if (!layout.niches.some((n) => n.row === 0)) {
      expect(result.kind).toBe('pushed');
      if (result.kind === 'pushed') expect(result.x).toBeCloseTo(100 + HALF, 5);
    }
  });

  it('ciało w środku pokoju jest zgniecione, gdy przejście zniknie, i ląduje w luce', () => {
    const plain = Array.from({ length: layout.heightTiles }, (_, i) => i).find((r) => !layout.niches.some((n) => n.row === r))!;
    const body = { x: width / 2, y: (plain + 0.5) * TILE };
    expect(resolveSqueeze(layout, layout.maxTravel, body, HALF).kind).toBe('crushed');
    const result = resolveSqueeze(layout, layout.maxTravel, body, HALF);
    if (result.kind !== 'crushed') throw new Error('oczekiwano zgniecenia');
    const inNiche = layout.niches.some(
      (n) => Math.floor(result.y / TILE) === n.row && result.x >= n.fromTile * TILE && result.x <= (n.fromTile + n.tiles) * TILE,
    );
    expect(inNiche).toBe(true);
  });

  it('bohater w luce nigdy nie jest zgnieciony — przez cały ruch i odsuwanie', () => {
    for (let seed = 0; seed < 30; seed++) {
      const l = layoutFor(seed, 8 + (seed % 3), 6 + (seed % 4));
      for (const center of nicheCenters(l)) {
        for (let t = 0; t <= l.closeMs; t += 100) {
          const travel = travelAt(l, t, C);
          const r = resolveSqueeze(l, travel, center, HALF);
          expect(r.kind === 'crushed').toBe(false);
        }
        for (let back = l.maxTravel; back >= 0; back -= 8) expect(resolveSqueeze(l, back, center, HALF).kind).not.toBe('crushed');
      }
    }
  });

  it('ciało zahaczające o sąsiedni, zwarty wiersz wsuwa się w wiersz luki zamiast ginąć', () => {
    const index = layout.niches.findIndex((n) => n.row > 0);
    const niche = layout.niches[index]!;
    const center = nicheCenters(layout)[index]!;
    const straddling = { x: center.x, y: niche.row * TILE + 3 };
    const r = resolveSqueeze(layout, layout.maxTravel, straddling, HALF);
    expect(r.kind).toBe('pushed');
    if (r.kind === 'pushed') expect(Math.floor(r.y / TILE)).toBe(niche.row);
  });

  it('schronienie to wiersz mieszczący ciało, najbliższy', () => {
    const spot = refugeFor(layout, layout.maxTravel, { x: 10, y: 10 }, HALF);
    const row = Math.floor(spot.y / TILE);
    expect(layout.niches.some((n) => n.row === row)).toBe(true);
  });
});

describe('kara za zgniecenie', () => {
  it('zawsze zostawia 25 HP: odbiera różnicę, nigdy nie leczy i nie zabija', () => {
    expect(trialPenalty(100, TRIAL)).toBe(75);
    expect(trialPenalty(85, TRIAL)).toBe(60);
    expect(trialPenalty(26, TRIAL)).toBe(1);
    expect(trialPenalty(25, TRIAL)).toBe(0);
    expect(trialPenalty(10, TRIAL)).toBe(0);
    for (const hp of [1, 10, 25, 60, 100, 140]) expect(hp - trialPenalty(hp, TRIAL)).toBe(Math.min(hp, TRIAL.penalty.leaveHp));
  });
});

describe('oś ruchu ścian (krok 195)', () => {
  it('pokój pasuje do osi, gdy ma dość długi bok wzdłuż ruchu i dość wierszy w poprzek', () => {
    expect(fitsCrusher(6, 5, C, 'x')).toBe(true);
    expect(fitsCrusher(6, 5, C, 'y')).toBe(false);
    expect(fitsCrusher(5, 6, C, 'y')).toBe(true);
    expect(fitsCrusher(5, 6, C, 'x')).toBe(false);
    expect(fitsCrusher(9, 9, C, 'x')).toBe(true);
    expect(fitsCrusher(9, 9, C, 'y')).toBe(true);
    expect(fitsCrusher(9, 9, { ...C, enabled: false }, 'x')).toBe(false);
  });

  it('wymiary układu: pionowo długość to wysokość pokoju, a wierszy tyle, ile kafli szerokości', () => {
    expect(crusherDims(8, 6, 'x')).toEqual({ length: 8, rows: 6 });
    expect(crusherDims(8, 6, 'y')).toEqual({ length: 6, rows: 8 });
  });

  it('transpozycja jest własną odwrotnością', () => {
    const p = { x: 12, y: 40 };
    expect(toLayoutSpace(toLayoutSpace(p, 'y'), 'y')).toEqual(p);
    expect(toLayoutSpace(p, 'x')).toEqual(p);
    expect(toLayoutSpace(p, 'y')).toEqual({ x: 40, y: 12 });
  });

  it('układ pionowy to ten sam układ z zamienionymi wymiarami: luki i zwarcie zachowują zasady', () => {
    for (const [w, h] of [[5, 6], [7, 9], [9, 7]] as const) {
      for (let seed = 0; seed < 40; seed++) {
        const dims = crusherDims(w, h, 'y');
        const layout = planCrusherLayout(dims.length, dims.rows, TILE, C, createRng(seed));
        expect(layout.widthTiles).toBe(h);
        expect(layout.heightTiles).toBe(w);
        const free = freeTilesAtEnd(layout);
        expect(free).toBeGreaterThanOrEqual(C.niches.totalTiles.min);
        expect(free).toBeLessThanOrEqual(C.niches.totalTiles.max);
      }
    }
  });
});
