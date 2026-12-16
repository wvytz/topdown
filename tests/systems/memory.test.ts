import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { MEMORY_CONFIG as C, MEMORY_RUNES } from '@/config/memoryConfig';
import {
  MemoryPhase,
  MemoryState,
  fitsMemory,
  memoryPath,
  nearestFreeTile,
  planMemoryLayout,
  plateCenter,
  plateUnder,
  roundLength,
  tileOf,
} from '@/systems/Memory';

const TILE = 32;
const sizes: [number, number][] = [
  [7, 5],
  [8, 6],
  [9, 7],
  [11, 9],
  [12, 8],
];

function layoutFor(seed: number, w = 8, h = 6, coop = false) {
  return planMemoryLayout(w, h, TILE, C, coop, createRng(seed));
}

const noOwner = () => null;

describe('układ płytek', () => {
  it('pokój musi mieć dość miejsca; siatka ma 5–15 płytek z marginesem i bez płytki na ołtarzu', () => {
    expect(fitsMemory(6, 5, C)).toBe(false);
    expect(fitsMemory(7, 4, C)).toBe(false);
    expect(fitsMemory(7, 5, C)).toBe(true);
    expect(fitsMemory(9, 9, { ...C, enabled: false })).toBe(false);
    for (const [w, h] of sizes) {
      const layout = layoutFor(1, w, h);
      expect(layout.plates.length).toBeGreaterThanOrEqual(C.grid.minPlates - 1);
      expect(layout.plates.length).toBeLessThanOrEqual(C.grid.maxCols * C.grid.maxRows);
      for (const p of layout.plates) {
        expect(p.tx).toBeGreaterThanOrEqual(1);
        expect(p.ty).toBeGreaterThanOrEqual(1);
        expect(p.tx).toBeLessThanOrEqual(w - 2);
        expect(p.ty).toBeLessThanOrEqual(h - 2);
        expect(p.tx === layout.altar.tx && p.ty === layout.altar.ty).toBe(false);
      }
      // Między płytkami zawsze wolne kafle przejścia: odstęp pokoju z listy odstępów, co najmniej najciaśniejszy.
      expect(C.grid.spacings).toContain(layout.spacing);
      for (const a of layout.plates) for (const b of layout.plates) if (a !== b) expect(Math.max(Math.abs(a.tx - b.tx), Math.abs(a.ty - b.ty))).toBeGreaterThanOrEqual(layout.spacing);
    }
  });

  it('większy odstęp (3 kafle), gdy pokój mieści dość płytek; w ciasnym pokoju najciaśniejszy (2)', () => {
    expect(C.grid.spacings[0]).toBeGreaterThan(C.grid.spacings[C.grid.spacings.length - 1]!);
    expect(layoutFor(1, 9, 8).spacing).toBe(3);
    expect(layoutFor(1, 11, 9).spacing).toBe(3);
    expect(layoutFor(1, 7, 5).spacing).toBe(2);
    expect(fitsMemory(7, 5, C)).toBe(true);
  });

  it('każda płytka ma własną runę (unikalną w pokoju, z istniejącego zestawu); strefa kroku jest mniejsza niż kafel', () => {
    expect(C.grid.runes).toBeGreaterThanOrEqual(C.grid.maxCols * C.grid.maxRows);
    expect(MEMORY_RUNES.length).toBeGreaterThanOrEqual(C.grid.runes);
    for (const rune of MEMORY_RUNES) {
      expect(rune.length).toBe(7);
      for (const row of rune) expect(row).toMatch(/^[#.]{7}$/);
    }
    expect(new Set(MEMORY_RUNES.map((r) => r.join('/'))).size).toBe(MEMORY_RUNES.length);
    for (const [w, h] of sizes) {
      for (let seed = 0; seed < 20; seed++) {
        const runes = layoutFor(seed, w, h).plates.map((p) => p.rune);
        expect(new Set(runes).size).toBe(runes.length);
        for (const r of runes) expect(r).toBeLessThan(MEMORY_RUNES.length);
      }
    }
    expect(layoutFor(1, 9, 8).plates.map((p) => p.rune)).not.toEqual(layoutFor(2, 9, 8).plates.map((p) => p.rune));
    expect(C.plateHalf * 2).toBeLessThan(TILE * 0.7);
  });

  it('sekwencja ma długość ostatniej rundy, nie powtarza płytki pod rząd i jest deterministyczna', () => {
    for (const [w, h] of sizes) {
      for (let seed = 0; seed < 30; seed++) {
        const layout = layoutFor(seed, w, h);
        expect(layout.sequence.length).toBe(roundLength(C, C.rounds.count - 1));
        for (let i = 1; i < layout.sequence.length; i++) expect(layout.sequence[i]).not.toBe(layout.sequence[i - 1]);
        for (const id of layout.sequence) expect(layout.plates[id]).toBeDefined();
      }
    }
    expect(layoutFor(4)).toEqual(layoutFor(4));
    expect(JSON.stringify(layoutFor(1))).not.toEqual(JSON.stringify(layoutFor(2)));
  });

  it('w co-opie pierwsza runda zawiera płytki obu właścicieli (szachownica barw)', () => {
    for (let seed = 0; seed < 60; seed++) {
      const layout = layoutFor(seed, 9, 7, true);
      const owners = new Set(layout.sequence.slice(0, C.rounds.startLength).map((id) => layout.plates[id]!.owner));
      expect(owners.size).toBe(2);
    }
    const layout = layoutFor(1, 9, 7);
    expect(new Set(layout.plates.map((p) => p.owner)).size).toBe(2);
  });

  it('płytka pod ciałem: strefa wokół środka; kafel lokalny poza pokojem to null', () => {
    const layout = layoutFor(1);
    const plate = layout.plates[0]!;
    const c = plateCenter(layout, plate);
    expect(plateUnder(layout, c, C.plateHalf)?.id).toBe(plate.id);
    expect(plateUnder(layout, { x: c.x + C.plateHalf + 1, y: c.y }, C.plateHalf)).toBeNull();
    // Kafel przejścia obok płytki jest wolny w całości.
    expect(plateUnder(layout, { x: c.x + TILE, y: c.y }, C.plateHalf)).toBeNull();
    expect(tileOf(layout, { x: -1, y: 5 })).toBeNull();
    expect(tileOf(layout, { x: 40, y: 40 })).toEqual({ tx: 1, ty: 1 });
  });
});

describe('droga bota po kaflach', () => {
  it('omija płytki poza celem i dochodzi do każdej płytki z każdego wolnego kafla', () => {
    for (const [w, h] of sizes) {
      const layout = layoutFor(2, w, h);
      const taken = new Set(layout.plates.map((p) => `${p.tx},${p.ty}`));
      for (const goal of layout.plates) {
        for (const from of [{ tx: 0, ty: 0 }, nearestFreeTile(layout, { tx: w - 1, ty: h - 1 })]) {
          const path = memoryPath(layout, from, { tx: goal.tx, ty: goal.ty });
          expect(path).not.toBeNull();
          const last = path![path!.length - 1]!;
          expect(last).toEqual({ tx: goal.tx, ty: goal.ty });
          for (const step of path!.slice(0, -1)) expect(taken.has(`${step.tx},${step.ty}`)).toBe(false);
          // Kroki sąsiednie (cztery kierunki).
          let prev = from;
          for (const step of path!) {
            expect(Math.abs(step.tx - prev.tx) + Math.abs(step.ty - prev.ty)).toBe(1);
            prev = step;
          }
        }
      }
    }
  });

  it('bot stojący na płytce schodzi na najbliższy wolny kafel', () => {
    const layout = layoutFor(3);
    const plate = layout.plates[0]!;
    const free = nearestFreeTile(layout, { tx: plate.tx, ty: plate.ty });
    expect(layout.plates.some((p) => p.tx === free.tx && p.ty === free.ty)).toBe(false);
    expect(Math.abs(free.tx - plate.tx) + Math.abs(free.ty - plate.ty)).toBe(1);
  });
});

/** Przeprowadza stan przez pokaz do fazy wejścia i zwraca czas jej początku. */
function toInput(state: MemoryState, start: number): number {
  state.start(start);
  let t = start;
  for (let guard = 0; guard < 400 && state.phase !== MemoryPhase.Input; guard++) {
    t += 50;
    state.update(t, noOwner);
  }
  return t;
}

describe('przebieg próby', () => {
  it('Idle → Windup → Show → Input; start tylko raz; pokaz świeci płytki w kolejności sekwencji', () => {
    const layout = layoutFor(5);
    const state = new MemoryState(layout, C);
    expect(state.active).toBe(false);
    expect(state.start(0)).toBe(true);
    expect(state.start(10)).toBe(false);
    expect(state.phase).toBe(MemoryPhase.Windup);
    expect(state.litPlate(10)).toBeNull();
    const shown: number[] = [];
    let t = 0;
    while (state.phase !== MemoryPhase.Input) {
      t += 20;
      state.update(t, noOwner);
      const lit = state.litPlate(t);
      if (lit !== null && shown[shown.length - 1] !== lit) shown.push(lit);
      else if (lit !== null && shown.length === 0) shown.push(lit);
    }
    expect(shown.slice(0, roundLength(C, 0))).toEqual(layout.sequence.slice(0, roundLength(C, 0)));
    expect(state.active).toBe(true);
    expect(state.expected?.id).toBe(layout.sequence[0]);
  });

  it('poprawna sekwencja przechodzi wszystkie rundy i wygrywa; każda runda jest dłuższa o jeden krok', () => {
    const layout = layoutFor(6, 9, 7);
    const state = new MemoryState(layout, C);
    let t = toInput(state, 0);
    for (let round = 0; round < C.rounds.count; round++) {
      expect(state.round).toBe(round);
      expect(state.length).toBe(C.rounds.startLength + round);
      for (let i = 0; i < state.length; i++) {
        t += 600;
        const ev = state.stepOn(t, layout.sequence[i]!, 0, null);
        expect(ev[0]?.kind).toBe('step-ok');
      }
      if (round < C.rounds.count - 1) {
        expect(state.phase).toBe(MemoryPhase.Between);
        while (state.phase !== MemoryPhase.Input) {
          t += 50;
          state.update(t, noOwner);
        }
      }
    }
    expect(state.phase).toBe(MemoryPhase.Win);
    expect(state.succeeded).toBe(true);
    const done = state.update(t + C.timing.winHoldMs, noOwner);
    expect(done).toEqual([{ kind: 'done', won: true }]);
    expect(state.phase).toBe(MemoryPhase.Done);
    expect(state.active).toBe(false);
  });

  it('zła płytka kończy próbę porażką (bez drugiej szansy); winny to ten, kto wszedł', () => {
    const layout = layoutFor(7);
    const state = new MemoryState(layout, C);
    const t = toInput(state, 0);
    const wrong = layout.plates.find((p) => p.id !== layout.sequence[0])!.id;
    const ev = state.stepOn(t + 100, wrong, 1, null);
    expect(ev).toEqual([{ kind: 'fail', reason: 'wrong', plate: wrong, culprit: 1 }]);
    expect(state.phase).toBe(MemoryPhase.Fail);
    // Po porażce kolejne kroki nic nie zmieniają.
    expect(state.stepOn(t + 200, layout.sequence[0]!, 0, null)).toEqual([]);
    expect(state.update(t + 100 + C.timing.failHoldMs, noOwner)).toEqual([{ kind: 'done', won: false }]);
    expect(state.succeeded).toBe(false);
  });

  it('spóźnienie: 2 s na krok (pierwszy z dodatkiem), potem porażka z winą właściciela płytki', () => {
    const layout = layoutFor(8);
    const state = new MemoryState(layout, C);
    const t = toInput(state, 0);
    expect(state.stepTimeLeft(t)).toBeCloseTo(1, 5);
    // Pierwszy krok: okno 2 s + bonus.
    const first = C.timing.stepWindowMs + C.timing.firstStepBonusMs;
    expect(state.update(t + first - 10, noOwner)).toEqual([]);
    expect(state.stepTimeLeft(t + first / 2)).toBeCloseTo(0.5, 2);
    const wanted = layout.sequence[0]!;
    const ev = state.update(t + first, (id) => (id === wanted ? 1 : null));
    expect(ev).toEqual([{ kind: 'fail', reason: 'late', plate: wanted, culprit: 1 }]);

    // Drugi krok ma równe 2 s od poprzedniego.
    const state2 = new MemoryState(layout, C);
    const t2 = toInput(state2, 0);
    state2.stepOn(t2 + 300, layout.sequence[0]!, 0, null);
    expect(state2.update(t2 + 300 + C.timing.stepWindowMs - 10, noOwner)).toEqual([]);
    expect(state2.update(t2 + 300 + C.timing.stepWindowMs, noOwner)[0]).toMatchObject({ kind: 'fail', reason: 'late' });
  });

  it('podział płytek: płytkę zalicza tylko jej właściciel (partner na tej płytce to pomyłka)', () => {
    const layout = layoutFor(9, 9, 7, true);
    const wanted = layout.sequence[0]!;
    const owner = layout.plates[wanted]!.owner;
    const other = (owner === 0 ? 1 : 0) as 0 | 1;
    const bad = new MemoryState(layout, C);
    const t = toInput(bad, 0);
    expect(bad.stepOn(t + 100, wanted, other, owner)[0]).toMatchObject({ kind: 'fail', reason: 'wrong', culprit: other });
    const good = new MemoryState(layout, C);
    const t2 = toInput(good, 0);
    expect(good.stepOn(t2 + 100, wanted, owner, owner)[0]).toMatchObject({ kind: 'step-ok' });
    // Powalony właściciel (owner = null): każdy może zaliczyć.
    const solo = new MemoryState(layout, C);
    const t3 = toInput(solo, 0);
    expect(solo.stepOn(t3 + 100, wanted, other, null)[0]).toMatchObject({ kind: 'step-ok' });
  });

  it('wejście na płytkę poza fazą wejścia (pokaz, rozgrzewka) nie liczy się', () => {
    const layout = layoutFor(10);
    const state = new MemoryState(layout, C);
    expect(state.stepOn(0, 0, 0, null)).toEqual([]);
    state.start(0);
    expect(state.stepOn(10, 0, 0, null)).toEqual([]);
    expect(state.phase).toBe(MemoryPhase.Windup);
  });

  it('poprawna gra przechodzi próbę na każdym seedzie i rozmiarze pokoju (symulacja)', () => {
    for (let seed = 0; seed < 40; seed++) {
      const [w, h] = sizes[seed % sizes.length]!;
      const layout = layoutFor(seed, w, h, seed % 2 === 0);
      const state = new MemoryState(layout, C);
      let t = toInput(state, 0);
      let guard = 0;
      while (state.phase !== MemoryPhase.Win && guard++ < 3000) {
        if (state.phase === MemoryPhase.Input) {
          t += 700;
          state.stepOn(t, state.expected!.id, 0, null);
        } else {
          t += 50;
          state.update(t, noOwner);
        }
      }
      expect(state.phase).toBe(MemoryPhase.Win);
    }
  });
});
