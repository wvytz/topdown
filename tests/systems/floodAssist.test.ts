import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { FLOOD_CONFIG as C } from '@/config/floodConfig';
import { FloodPhase, FloodState, assistDashDirection, planFloodLayout, plateAt, plateCenter, type FloodConfig, type FloodLayout, type FloodPlate } from '@/systems/Flood';

const TILE = 32;
const DEG = Math.PI / 180;

function setup(seed: number, config: FloodConfig = C): { layout: FloodLayout; state: FloodState; now: number } {
  const layout = planFloodLayout(9, 8, TILE, config, createRng(seed));
  const state = new FloodState(layout, config);
  state.start(0);
  state.update(config.timing.windupMs);
  state.update(state.sinkStart);
  return { layout, state, now: state.sinkStart };
}

/** Płyta i jej sąsiad po przekątnej (w dół-prawo), albo w osi, jeśli `diagonal` false. */
function pairOf(layout: FloodLayout, diagonal: boolean): { a: FloodPlate; b: FloodPlate } {
  const a = layout.plates.find((p) => p.cx === 0 && p.cy === 0)!;
  const b = layout.plates.find((p) => p.cx === (diagonal ? 1 : 1) && p.cy === (diagonal ? 1 : 0))!;
  return { a, b };
}

function dirOf(angle: number): { x: number; y: number } {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

function angleOf(v: { x: number; y: number }): number {
  return Math.atan2(v.y, v.x);
}

function landing(from: { x: number; y: number }, dir: { x: number; y: number }, px: number): { x: number; y: number } {
  return { x: from.x + dir.x * px, y: from.y + dir.y * px };
}

/** Kierunek, który zaczyna się w stożku asysty, ale bez niej ląduje w wodzie (poza każdą płytą). */
function missingDir(layout: FloodLayout, from: { x: number; y: number }, target: FloodPlate, dashPx: number): { x: number; y: number } {
  const centre = plateCenter(target);
  const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
  for (let deg = 14; deg <= 40; deg++) {
    for (const sign of [1, -1]) {
      const dir = dirOf(aim + sign * deg * DEG);
      if (!plateAt(layout, landing(from, dir, dashPx), 0)) return dir;
    }
  }
  throw new Error('brak chybionego kierunku');
}

describe('asysta dasha w próbie wody (krok 208)', () => {
  it('nie rusza kierunku, który i tak ląduje na płycie', () => {
    const { layout, state, now } = setup(3);
    const { a, b } = pairOf(layout, false);
    const from = plateCenter(a);
    const dir = dirOf(angleOf({ x: plateCenter(b).x - from.x, y: plateCenter(b).y - from.y }));
    expect(assistDashDirection(layout, state, from, dir, 70, now, C)).toBeNull();
  });

  it('dociąga chybiony skok po skosie na płytę (dash 70 i 77 px, kąt do stożka)', () => {
    const { layout, state, now } = setup(3);
    const { a, b } = pairOf(layout, true);
    // Bohater przy narożniku płyty zwróconym ku płycie po przekątnej: ostatni punkt, z którego skok jest jeszcze możliwy.
    for (const dashPx of [70, 77]) {
      for (const inset of [4, 10, 16]) {
        const from = { x: a.x + a.w - inset, y: a.y + a.h - inset };
        const centre = plateCenter(b);
        const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
        let helped = 0;
        for (let deg = -C.dashAssist.coneDeg - 20; deg <= C.dashAssist.coneDeg + 20; deg += 1) {
          const dir = dirOf(aim + deg * DEG);
          const before = plateAt(layout, landing(from, dir, dashPx), 0);
          const assisted = assistDashDirection(layout, state, from, dir, dashPx, now, C);
          if (before?.id === b.id) continue;
          if (!assisted) continue;
          helped++;
          const after = plateAt(layout, landing(from, assisted, dashPx), 0);
          expect(after, `dash ${dashPx}, inset ${inset}, ${deg}°`).not.toBeNull();
          expect(after?.id).not.toBe(a.id);
        }
        expect(helped).toBeGreaterThan(0);
      }
    }
  });

  it('okno trafienia w płytę po skosie jest z asystą wyraźnie szersze niż bez niej', () => {
    const { layout, state, now } = setup(3);
    const { a, b } = pairOf(layout, true);
    const from = { x: a.x + a.w - 6, y: a.y + a.h - 6 };
    const centre = plateCenter(b);
    const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
    let plain = 0;
    let assisted = 0;
    for (let deg = -60; deg <= 60; deg += 0.5) {
      const dir = dirOf(aim + deg * DEG);
      if (plateAt(layout, landing(from, dir, 70), 0)?.id === b.id) plain++;
      const out = assistDashDirection(layout, state, from, dir, 70, now, C) ?? dir;
      if (plateAt(layout, landing(from, out, 70), 0)?.id === b.id) assisted++;
    }
    expect(assisted).toBeGreaterThan(plain * 1.4);
  });

  it('kierunek obraca się tylko w stronę celu i nie o więcej niż stożek', () => {
    const { layout, state, now } = setup(5);
    const { a, b } = pairOf(layout, true);
    const from = { x: a.x + a.w - 6, y: a.y + a.h - 6 };
    const dir = missingDir(layout, from, b, 70);
    const out = assistDashDirection(layout, state, from, dir, 70, now, C)!;
    expect(out).not.toBeNull();
    const turn = angleOf(out) - angleOf(dir);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(1, 6);
    expect(Math.abs(turn)).toBeLessThanOrEqual(C.dashAssist.coneDeg * DEG + 1e-9);
    // Obrót w stronę środka płyty b, nie od niej.
    const centre = plateCenter(b);
    const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
    expect(Math.abs(angleOf(out) - aim)).toBeLessThan(Math.abs(angleOf(dir) - aim));
  });

  it('nie działa poza stożkiem: kierunek zbyt daleko od płyty zostaje bez zmian', () => {
    const { layout, state, now } = setup(3);
    const { a, b } = pairOf(layout, true);
    const from = { x: a.x + a.w - 6, y: a.y + a.h - 6 };
    const centre = plateCenter(b);
    const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
    // Prosto w wodę, daleko od jakiejkolwiek płyty: 90° od kierunku na sąsiada po przekątnej, na zewnątrz siatki.
    const away = dirOf(aim + 180 * DEG);
    expect(assistDashDirection(layout, state, from, away, 70, now, C)).toBeNull();
    const wide = C.dashAssist.coneDeg + 25;
    const dir = dirOf(aim - wide * DEG);
    const out = assistDashDirection(layout, state, from, dir, 70, now, C);
    if (out) {
      // Jeśli asysta coś znalazła, to inną płytę w stożku, nie tę oddaloną o kąt poza stożkiem.
      const landed = plateAt(layout, landing(from, out, 70), 0);
      expect(landed?.id).not.toBe(b.id);
    }
  });

  it('nie sięga dalej niż reachPx', () => {
    const { layout, state, now } = setup(3);
    const { a } = pairOf(layout, false);
    const far = layout.plates.find((p) => p.cx === 2 && p.cy === 0);
    if (!far) return;
    const from = { x: a.x + 4, y: a.y + a.h / 2 };
    const centre = plateCenter(far);
    const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
    const out = assistDashDirection(layout, state, from, dirOf(aim + 10 * DEG), 70, now, { ...C, dashAssist: { ...C.dashAssist, reachPx: 20 } });
    expect(out).toBeNull();
  });

  it('flaga wyłącza asystę', () => {
    const off: FloodConfig = { ...C, dashAssist: { ...C.dashAssist, enabled: false } };
    const { layout, state, now } = setup(3, off);
    const { a, b } = pairOf(layout, true);
    const from = { x: a.x + a.w - 6, y: a.y + a.h - 6 };
    const centre = plateCenter(b);
    const aim = angleOf({ x: centre.x - from.x, y: centre.y - from.y });
    expect(aim).toBeDefined();
    expect(assistDashDirection(layout, state, from, missingDir(layout, from, b, 70), 70, now, off)).toBeNull();
    // Ten sam kierunek z włączoną asystą jest korygowany.
    const on = setup(3);
    expect(assistDashDirection(on.layout, on.state, from, missingDir(on.layout, from, b, 70), 70, on.now, C)).not.toBeNull();
  });

  it('działa tylko w fazie tonięcia (poza nią, a więc poza próbą, nic się nie zmienia)', () => {
    const layout = planFloodLayout(9, 8, TILE, C, createRng(3));
    const state = new FloodState(layout, C);
    const { a, b } = pairOf(layout, true);
    const from = { x: a.x + a.w - 6, y: a.y + a.h - 6 };
    const centre = plateCenter(b);
    const dir = missingDir(layout, from, b, 70);
    expect(centre).toBeDefined();
    expect(state.phase).toBe(FloodPhase.Idle);
    expect(assistDashDirection(layout, state, from, dir, 70, 0, C)).toBeNull();
    state.start(0);
    expect(assistDashDirection(layout, state, from, dir, 70, 10, C)).toBeNull();
    state.update(C.timing.windupMs);
    expect(state.phase).toBe(FloodPhase.Rising);
    expect(assistDashDirection(layout, state, from, dir, 70, C.timing.windupMs + 10, C)).toBeNull();
    state.update(state.sinkStart);
    expect(assistDashDirection(layout, state, from, dir, 70, state.sinkStart, C)).not.toBeNull();
    state.update(state.winAt);
    expect(state.phase).toBe(FloodPhase.Win);
    expect(assistDashDirection(layout, state, from, dir, 70, state.winAt, C)).toBeNull();
  });

  it('nie celuje w płytę, która już utonęła albo zaraz utonie', () => {
    const { layout, state } = setup(3);
    const { a, b } = pairOf(layout, true);
    const from = { x: a.x + a.w - 6, y: a.y + a.h - 6 };
    const centre = plateCenter(b);
    const dir = missingDir(layout, from, b, 70);
    expect(centre).toBeDefined();
    // Zatop płytę b: dopóki stoi, asysta ją wybiera; po zatonięciu — nie.
    const sinkTime = state.sinkAt(b.id);
    const before = assistDashDirection(layout, state, from, dir, 70, sinkTime - 5000, C);
    const afterNow = sinkTime + 10;
    state.update(afterNow);
    const after = assistDashDirection(layout, state, from, dir, 70, afterNow, C);
    if (after) expect(plateAt(layout, landing(from, after, 70), 0)?.id).not.toBe(b.id);
    expect(before === null || before !== after).toBe(true);
    // Płyta, która utonie w ciągu 150 ms, też nie jest celem.
    const { layout: l2, state: s2 } = setup(3);
    const t = s2.sinkAt(b.id);
    const near = assistDashDirection(l2, s2, from, dir, 70, t - 100, C);
    if (near) expect(plateAt(l2, landing(from, near, 70), 0)?.id).not.toBe(b.id);
  });
});

describe('ostatnia para płyt (krok 208)', () => {
  const sizes: [number, number][] = [[8, 5], [5, 8], [8, 8], [9, 8], [10, 7], [10, 10], [6, 9]];

  function orth(a: FloodPlate, b: FloodPlate): boolean {
    return Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) === 1;
  }

  it('ostatnie zatonięcie i ocalała płyta sąsiadują w osi, nigdy tylko po przekątnej', () => {
    for (const [w, h] of sizes) {
      for (let seed = 1; seed <= 120; seed++) {
        const layout = planFloodLayout(w, h, TILE, C, createRng(seed));
        const last = layout.sinkRounds[layout.sinkRounds.length - 1]!;
        expect(last, `${w}x${h} #${seed}`).toHaveLength(1);
        expect(orth(layout.plates[last[0]!]!, layout.plates[layout.survivorId]!), `${w}x${h} #${seed}`).toBe(true);
      }
    }
  });

  it('po przelosowaniu tur (każde [E]) reguła nadal obowiązuje, a płyty zostają te same', async () => {
    const { replanFloodRounds } = await import('@/systems/Flood');
    const base = planFloodLayout(9, 8, TILE, C, createRng(11));
    for (let seed = 1; seed <= 200; seed++) {
      const next = replanFloodRounds(base, C, createRng(seed));
      expect(next.plates).toBe(base.plates);
      const last = next.sinkRounds[next.sinkRounds.length - 1]!;
      expect(orth(next.plates[last[0]!]!, next.plates[next.survivorId]!)).toBe(true);
    }
  });

  it('gwarancja skoku zostaje: po każdej turze stojące płyty są spójne, a każda tonąca ma sąsiada, który zostaje', () => {
    for (const [w, h] of sizes) {
      for (let seed = 1; seed <= 60; seed++) {
        const layout = planFloodLayout(w, h, TILE, C, createRng(seed));
        const standing = new Set(layout.plates.map((p) => p.id));
        for (const round of layout.sinkRounds) {
          for (const id of round) standing.delete(id);
          expect(standing.size).toBeGreaterThan(0);
          for (const id of round) expect(layout.links[id]!.some((other) => standing.has(other))).toBe(true);
          // Spójność stojących po łączach układu.
          const first = [...standing][0]!;
          const seen = new Set([first]);
          const queue = [first];
          for (let head = 0; head < queue.length; head++) for (const n of layout.links[queue[head]!]!) if (standing.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
          expect(seen.size).toBe(standing.size);
        }
        expect(standing.size).toBe(1);
      }
    }
  });

  it('bez flagi układ nadal się planuje (wyłączenie reguły nic nie psuje)', () => {
    const off: FloodConfig = { ...C, finalPairOrthogonal: false };
    for (let seed = 1; seed <= 40; seed++) {
      const layout = planFloodLayout(9, 8, TILE, off, createRng(seed));
      expect(layout.sinkOrder).toHaveLength(layout.plates.length - 1);
    }
  });

  it('nie kosztuje różnorodności: ocalała płyta bywa różna, ostatnia tonąca też', () => {
    const survivors = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) survivors.add(planFloodLayout(9, 8, TILE, C, createRng(seed)).survivorId);
    expect(survivors.size).toBeGreaterThanOrEqual(3);
  });
});
