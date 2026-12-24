import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { PENDULUM_CONFIG as C } from '@/config/pendulumConfig';
import {
  PendulumPhase,
  PendulumState,
  bladeHits,
  fitsPendulums,
  laneBand,
  localToUv,
  pendulumBotTarget,
  pendulumDims,
  planPendulumLayout,
  uvToLocal,
  type PendulumEvent,
  type PendulumHero,
  type PendulumLayout,
} from '@/systems/Pendulums';

const TILE = 32;
const sizes: [number, number][] = [
  [9, 5],
  [10, 5],
  [9, 8],
  [10, 10],
  [5, 9],
  [6, 10],
];

function layoutFor(seed: number, w = 10, h = 7, coop = false, flip = false): PendulumLayout {
  return planPendulumLayout(w, h, TILE, C, coop, flip, createRng(seed));
}

describe('układ wahadeł', () => {
  it('pokój musi być dość długi i szeroki; długość to dłuższy bok', () => {
    expect(fitsPendulums(8, 8, C, TILE)).toBe(false);
    expect(fitsPendulums(9, 4, C, TILE)).toBe(false);
    expect(fitsPendulums(9, 5, C, TILE)).toBe(true);
    expect(fitsPendulums(5, 9, C, TILE)).toBe(true);
    expect(fitsPendulums(10, 10, { ...C, enabled: false }, TILE)).toBe(false);
    expect(pendulumDims(5, 9)).toEqual({ axis: 'y', length: 9, across: 5 });
  });

  it('3–4 pasy mieszczą się w pokoju, z wolnymi końcami i wolnym pasem przy ścianie', () => {
    for (const [w, h] of sizes) {
      const layout = layoutFor(1, w, h);
      expect(layout.lanes.length).toBeGreaterThanOrEqual(C.lanes.min);
      expect(layout.lanes.length).toBeLessThanOrEqual(C.lanes.max);
      const band = laneBand(C);
      for (const lane of layout.lanes) {
        expect(lane.u - band).toBeGreaterThan(24);
        expect(lane.u + band).toBeLessThan(layout.lengthPx - 24);
        // Belka pośrodku zostawia przy każdej ścianie co najmniej `minSliverPx` wolnej posadzki.
        expect(layout.acrossPx / 2 - lane.halfLen).toBeGreaterThanOrEqual(C.lanes.minSliverPx - 0.001);
        // W skrajnym położeniu dotyka ściany, ale z niej nie wystaje.
        expect(lane.amplitude + lane.halfLen).toBeCloseTo(layout.acrossPx / 2, 5);
      }
      // Pasy nie nachodzą na siebie: między ich niebezpiecznymi przedziałami jest miejsce na stanie.
      for (let i = 1; i < layout.lanes.length; i++) {
        expect(layout.lanes[i]!.u - layout.lanes[i - 1]!.u - 2 * band).toBeGreaterThanOrEqual(2 * C.heroRadius);
      }
      expect(layout.finishU).toBeGreaterThan(layout.lanes[layout.lanes.length - 1]!.u + band);
    }
  });

  it('fazy pasów są deterministyczne z seeda i pochodzą z puli; kosy i wahadła na przemian', () => {
    const a = layoutFor(5);
    const b = layoutFor(5);
    expect(a.lanes.map((l) => l.offset)).toEqual(b.lanes.map((l) => l.offset));
    for (const lane of a.lanes) expect(C.phaseOffsets).toContain(lane.offset);
    expect(a.lanes.map((l) => l.kind)).toEqual(['pendulum', 'scythe', 'pendulum'].slice(0, 3));
    const other = [1, 2, 3, 4, 5, 6].map((s) => layoutFor(s).lanes.map((l) => l.offset).join());
    expect(new Set(other).size).toBeGreaterThan(1);
    expect(a.lanes[1]!.halfLen).toBeGreaterThan(a.lanes[0]!.halfLen);
  });

  it('płytki wstrzymania tylko w co-opie: po jednej na pas, w środku odstępu przed pasem', () => {
    expect(layoutFor(1, 10, 7, false).plates).toHaveLength(0);
    const layout = layoutFor(1, 10, 7, true);
    expect(layout.plates).toHaveLength(layout.lanes.length);
    layout.plates.forEach((plate, i) => {
      expect(plate.lane).toBe(i);
      expect(plate.u).toBeCloseTo(layout.lanes[i]!.u - C.lanes.pitchPx / 2, 5);
      // Płytka stoi poza niebezpiecznym przedziałem swojego pasa i poprzedniego.
      expect(Math.abs(plate.u - layout.lanes[i]!.u)).toBeGreaterThan(laneBand(C) + C.plate.radius);
    });
  });

  it('zamiana układu (u, v) i pikseli pokoju jest odwracalna w obu osiach i odwróceniach', () => {
    for (const [w, h] of [[10, 6], [6, 10]] as const) {
      for (const flip of [false, true]) {
        const layout = layoutFor(2, w, h, false, flip);
        for (const [u, v] of [[10, 20], [150, 70], [layout.lengthPx - 5, layout.acrossPx - 3]] as const) {
          const local = uvToLocal(layout, u, v);
          const back = localToUv(layout, local);
          expect(back.u).toBeCloseTo(u, 6);
          expect(back.v).toBeCloseTo(v, 6);
        }
        // Dłuższa oś pokoju to oś drogi.
        const end = uvToLocal(layout, layout.lengthPx, 0);
        if (layout.axis === 'x') expect(end.x).toBeCloseTo(flip ? 0 : layout.lengthPx, 6);
        else expect(end.y).toBeCloseTo(flip ? 0 : layout.lengthPx, 6);
      }
    }
  });
});

describe('belki i trafienia', () => {
  it('belka dotyka ścian w skrajnych położeniach i zasłania środek; przy ścianie zostaje wolne miejsce', () => {
    const layout = layoutFor(1, 10, 7);
    const state = new PendulumState(layout, C);
    const lane = layout.lanes[0]!;
    const mid = layout.acrossPx / 2;
    const ahead = (ms: number) => state.barVAhead(0, ms);
    const samples = Array.from({ length: 200 }, (_, i) => ahead((i / 200) * C.tempo.periodStartMs));
    expect(Math.max(...samples) - mid).toBeCloseTo(lane.amplitude, 0);
    expect(mid - Math.min(...samples)).toBeCloseTo(lane.amplitude, 0);
    // Belka pośrodku (v = mid) trafia środek pasa, a nie przy ścianie.
    expect(bladeHits(lane, mid, { u: lane.u, v: mid }, C)).toBe(true);
    expect(bladeHits(lane, mid, { u: lane.u, v: C.lanes.edgeClearPx }, C)).toBe(false);
    // Poza przedziałem w osi drogi belka nie trafia.
    expect(bladeHits(lane, mid, { u: lane.u + laneBand(C) + 1, v: mid }, C)).toBe(false);
  });
});

// --- przebieg próby ---

const idle: PendulumHero[] = [{ slot: 0, u: 20, v: 100 }];

function run(state: PendulumState, from: number, to: number, heroes: () => PendulumHero[], step = 16): { events: PendulumEvent[]; at: number } {
  const events: PendulumEvent[] = [];
  let at = from;
  for (; at <= to; at += step) {
    events.push(...state.update(at, heroes()));
    if (state.phase === PendulumPhase.Done) break;
  }
  return { events, at };
}

describe('przebieg próby', () => {
  it('start tylko z ołtarza; po wstępie rusza bieg, tempo rośnie, okres maleje', () => {
    const layout = layoutFor(1, 10, 7);
    const state = new PendulumState(layout, C);
    expect(state.phase).toBe(PendulumPhase.Idle);
    expect(state.update(100, idle)).toEqual([]);
    expect(state.start(1000)).toBe(true);
    expect(state.start(1100)).toBe(false);
    expect(state.phase).toBe(PendulumPhase.Windup);
    const started = run(state, 1000, 1000 + C.timing.windupMs + 40, () => idle);
    expect(started.events).toContainEqual({ kind: 'run-start' });
    expect(state.phase).toBe(PendulumPhase.Run);
    const p0 = state.period;
    run(state, started.at, started.at + 10000, () => [{ slot: 0, u: 5, v: 10 }]);
    expect(state.period).toBeLessThan(p0);
    expect(state.tempo).toBeGreaterThan(0.3);
    run(state, 20000, 60000, () => [{ slot: 0, u: 5, v: 10 }]);
    expect(state.period).toBeGreaterThanOrEqual(C.tempo.periodEndMs - 1);
    expect(state.period).toBeLessThanOrEqual(C.tempo.periodStartMs);
  });

  it('wejście w belkę kończy próbę porażką, a po czasie wstrzymania — Done bez wygranej', () => {
    const layout = layoutFor(1, 10, 7);
    const state = new PendulumState(layout, C);
    state.start(0);
    run(state, 0, C.timing.windupMs + 40, () => idle);
    const lane = layout.lanes[0]!;
    // Bohater stoi w osi pasa, na wysokości belki: trafienie najpóźniej po chwili.
    let hit: PendulumEvent | undefined;
    const events = run(state, 2000, 6000, () => [{ slot: 0, u: lane.u, v: state.barV(0) }]).events;
    hit = events.find((e) => e.kind === 'hit');
    expect(hit).toEqual({ kind: 'hit', hero: 0, lane: 0 });
    expect(events.find((e) => e.kind === 'done')).toEqual({ kind: 'done', won: false });
    expect(state.succeeded).toBe(false);
  });

  it('meta po ostatnim pasie wygrywa (solo) i daje Done z wygraną', () => {
    const layout = layoutFor(1, 10, 7);
    const state = new PendulumState(layout, C);
    state.start(0);
    run(state, 0, C.timing.windupMs + 40, () => idle);
    const result = run(state, 2000, 6000, () => [{ slot: 0, u: layout.finishU + 3, v: 10 }]);
    expect(result.events.map((e) => e.kind)).toEqual(expect.arrayContaining(['reach', 'win', 'done']));
    expect(state.succeeded).toBe(true);
  });

  it('co-op: wygrana dopiero, gdy obaj żywi są na mecie; powalony nie blokuje', () => {
    const layout = layoutFor(1, 10, 7, true);
    const state = new PendulumState(layout, C);
    state.start(0);
    run(state, 0, C.timing.windupMs + 40, () => idle);
    const both: PendulumHero[] = [
      { slot: 0, u: layout.finishU + 3, v: 10 },
      { slot: 1, u: 10, v: layout.acrossPx - 10 },
    ];
    const r1 = run(state, 2000, 2400, () => both);
    expect(r1.events.some((e) => e.kind === 'win')).toBe(false);
    expect(state.hasReached(0)).toBe(true);
    // Partner powalony: do aktualizacji podajemy tylko żywych — pierwszy już jest na mecie.
    const r2 = run(state, 2500, 2900, () => [{ slot: 0, u: layout.finishU + 3, v: 10 }]);
    expect(r2.events.some((e) => e.kind === 'win')).toBe(true);
  });

  it('bohater, który już dotarł na metę, nie zginie od belki (są poza ostatnim pasem)', () => {
    const layout = layoutFor(1, 10, 7);
    const last = layout.lanes[layout.lanes.length - 1]!;
    expect(layout.finishU).toBeGreaterThan(last.u + laneBand(C));
  });
});

describe('płytki wstrzymania (co-op)', () => {
  function started(coop = true) {
    const layout = layoutFor(1, 10, 7, coop);
    const state = new PendulumState(layout, C);
    state.start(0);
    run(state, 0, C.timing.windupMs + 40, () => idle);
    return { layout, state };
  }

  it('stojący na płytce zatrzymuje belkę jej pasa; pozostałe się kołyszą', () => {
    const { layout, state } = started();
    const plate = layout.plates[1]!;
    const before = [state.barV(0), state.barV(1)];
    const events = run(state, 2000, 2800, () => [{ slot: 0, u: plate.u, v: plate.v }]).events;
    expect(events).toContainEqual({ kind: 'hold', lane: 1, on: true });
    expect(state.laneHeld(1)).toBe(true);
    const frozen = state.barV(1);
    run(state, 2820, 3200, () => [{ slot: 0, u: plate.u, v: plate.v }]);
    expect(state.barV(1)).toBeCloseTo(frozen, 6);
    expect(state.barV(0)).not.toBeCloseTo(before[0]!, 3);
  });

  it('wstrzymanie trwa najwyżej holdMs; potem płytka się blokuje, ładuje i znów działa', () => {
    const { layout, state } = started();
    const plate = layout.plates[0]!;
    const stand = () => [{ slot: 0 as const, u: plate.u, v: plate.v }];
    const first = run(state, 2000, 2000 + C.plate.holdMs + 200, stand).events;
    expect(first).toContainEqual({ kind: 'hold', lane: 0, on: true });
    expect(first).toContainEqual({ kind: 'hold', lane: 0, on: false });
    expect(state.plateCharge(0).locked).toBe(true);
    // Dalej stoi na płytce, ale pas już się rusza (płytka wyczerpana).
    const moving = state.barV(0);
    run(state, 4300, 4500, stand);
    expect(state.barV(0)).not.toBeCloseTo(moving, 3);
    // Zejście: ładowanie do progu odblokowuje.
    run(state, 4600, 4600 + C.plate.resumeAtMs / C.plate.rechargePerMs + 800, () => idle);
    expect(state.plateCharge(0).locked).toBe(false);
    expect(state.plateCharge(0).charge).toBeGreaterThan(0.4);
  });

  it('solo bez płytek nic nie wstrzymuje', () => {
    const { state } = started(false);
    run(state, 2000, 3000, () => idle);
    expect(state.laneHeld(0)).toBe(false);
  });
});

// --- bot ---

/** Prosty symulator bohatera: idzie do celu bota z prędkością `speed`. */
function simulateBot(layout: PendulumLayout, start: { u: number; v: number }, speed: number, dt = 16, limitMs = 90000) {
  const state = new PendulumState(layout, C);
  let pos = { ...start };
  state.start(0);
  let now = 0;
  let result: 'win' | 'hit' | 'timeout' = 'timeout';
  for (; now < limitMs; now += dt) {
    const hero: PendulumHero = { slot: 0, u: pos.u, v: pos.v };
    const events = state.update(now, [hero]);
    if (events.some((e) => e.kind === 'hit')) {
      result = 'hit';
      break;
    }
    if (events.some((e) => e.kind === 'win')) {
      result = 'win';
      break;
    }
    if (state.phase === PendulumPhase.Run) {
      const target = pendulumBotTarget(layout, state, pos, C);
      const dx = target.u - pos.u;
      const dy = target.v - pos.v;
      const d = Math.hypot(dx, dy);
      if (d > 6) pos = { u: pos.u + (dx / d) * speed * (dt / 1000), v: pos.v + (dy / d) * speed * (dt / 1000) };
    }
  }
  return { result, now };
}

describe('bot-partner', () => {
  it('przechodzi wszystkie pokoje na każdym seedzie, z różnych miejsc startu i z różną prędkością', () => {
    for (const [w, h] of sizes) {
      for (let seed = 1; seed <= 6; seed++) {
        for (const speed of [150, 175, 215]) {
          const layout = layoutFor(seed, w, h, seed % 2 === 0, seed % 3 === 0);
          const startV = seed % 2 === 0 ? 20 : layout.acrossPx - 20;
          const out = simulateBot(layout, { u: layout.startAltar.u + 10, v: startV }, speed);
          expect({ w, h, seed, speed, result: out.result }).toEqual({ w, h, seed, speed, result: 'win' });
          // Trwa rozsądnie długo: nie utyka przy pasie.
          expect(out.now).toBeLessThan(45000);
        }
        // Wolne klatki (50 ms): bot przeskakuje po 9 px i zatrzymuje się dalej od celu — nadal przechodzi.
        const slow = simulateBot(planPendulumLayout(w, h, TILE, C, false, false, createRng(seed)), { u: 30, v: 100 }, 175, 50);
        expect({ w, h, seed, result: slow.result }).toEqual({ w, h, seed, result: 'win' });
      }
    }
  });
});

describe('uczciwość: gracz ma okno na przejście na każdym tempie', () => {
  it('w końcowym tempie przy ścianie jest okno co najmniej 2× dłuższe niż czas przejścia', () => {
    for (const [w, h] of sizes) {
      const layout = layoutFor(3, w, h);
      const state = new PendulumState(layout, C);
      const speed = 150;
      const cross = ((2 * laneBand(C) + 14) / speed) * 1000;
      for (const lane of layout.lanes) {
        for (const edge of [C.lanes.edgeClearPx, layout.acrossPx - C.lanes.edgeClearPx]) {
          // Okres końcowy: sprawdzamy przez ścisłe próbkowanie jednego okresu przy `periodEndMs`.
          const period = C.tempo.periodEndMs;
          const step = 10;
          let longest = 0;
          let run = 0;
          for (let t = 0; t < period * 2; t += step) {
            const phase = t / period;
            const v = layout.acrossPx / 2 + lane.amplitude * Math.sin(2 * Math.PI * (lane.offset + phase));
            if (bladeHits(lane, v, { u: lane.u, v: edge }, C, 3)) run = 0;
            else {
              run += step;
              longest = Math.max(longest, run);
            }
          }
          expect(longest).toBeGreaterThan(cross * 2);
        }
      }
      void state;
    }
  });
});
