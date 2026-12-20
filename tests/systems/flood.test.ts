import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { FLOOD_CONFIG as C } from '@/config/floodConfig';
import { PARTNER_BOT_CONFIG } from '@/config/partnerBotConfig';
import {
  FloodPhase,
  FloodState,
  fitsFlood,
  planFloodHop,
  planFloodLayout,
  plateAt,
  replanFloodRounds,
  roundIntervalMs,
  roundWarnMs,
  plateCenter,
  sinkOffsets,
  tileRing,
  type FloodBody,
  type FloodLayout,
  type FloodPlate,
} from '@/systems/Flood';

const TILE = 32;
const sizes: [number, number][] = [
  [8, 5],
  [5, 8],
  [8, 8],
  [9, 8],
  [10, 7],
  [10, 10],
  [6, 9],
];

function layoutFor(seed: number, w = 9, h = 8): FloodLayout {
  return planFloodLayout(w, h, TILE, C, createRng(seed));
}

function body(layout: FloodLayout, plateId: number, slot: 0 | 1 = 0, dashing = false): FloodBody {
  return { slot, dashing, ...plateCenter(layout.plates[plateId]!) };
}

/** Odległość między prostokątami płyt w px (0 — stykają się albo nachodzą). */
function gapBetween(a: FloodPlate, b: FloodPlate): number {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.hypot(dx, dy);
}

/** Czy zbiór płyt jest spójny po łączach układu. */
function isConnected(layout: FloodLayout, ids: ReadonlySet<number>): boolean {
  const first = ids.values().next();
  if (first.done) return true;
  const seen = new Set<number>([first.value]);
  const queue = [first.value];
  for (let head = 0; head < queue.length; head++) {
    for (const next of layout.links[queue[head]!] ?? []) {
      if (ids.has(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size === ids.size;
}

describe('Zalewana komnata: dopasowanie pokoju', () => {
  it('mieści siatkę co najmniej 3×2 w obu ustawieniach, nie mieści mniejszych pokoi', () => {
    expect(fitsFlood(8, 5, C)).toBe(true);
    expect(fitsFlood(5, 8, C)).toBe(true);
    expect(fitsFlood(9, 8, C)).toBe(true);
    expect(fitsFlood(7, 7, C)).toBe(false);
    expect(fitsFlood(7, 5, C)).toBe(false);
    expect(fitsFlood(10, 4, C)).toBe(false);
  });

  it('wyłączona próba nie pasuje nigdzie', () => {
    expect(fitsFlood(9, 8, { ...C, enabled: false })).toBe(false);
  });
});

describe('Zalewana komnata: układ płyt', () => {
  it.each(sizes)('pokój %i×%i: płyty w pokoju, osobno, pełna siatka, co najmniej 6', (w, h) => {
    for (let seed = 1; seed <= 60; seed++) {
      const layout = layoutFor(seed, w, h);
      expect(layout.plates.length).toBeGreaterThanOrEqual(C.lattice.minPlates);
      for (const plate of layout.plates) {
        expect(plate.x).toBeGreaterThanOrEqual(0);
        expect(plate.y).toBeGreaterThanOrEqual(0);
        expect(plate.x + plate.w).toBeLessThanOrEqual(w * TILE);
        expect(plate.y + plate.h).toBeLessThanOrEqual(h * TILE);
      }
      // Przerwa między dowolnymi dwiema płytami nie jest mniejsza niż skonfigurowana (po osi albo po przekątnej mniejsza niż 0).
      for (const a of layout.plates) {
        for (const b of layout.plates) {
          if (a.id >= b.id) continue;
          const dx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
          const dy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
          expect(Math.max(dx, dy)).toBeGreaterThanOrEqual(C.lattice.gapPx);
        }
      }
      expect(isConnected(layout, new Set(layout.plates.map((p) => p.id)))).toBe(true);
    }
  });

  it('schemat odległości: każdy przeskok do sąsiada mieści się w dashu, a przerwa jest szersza niż brnięcie w wodzie', () => {
    for (const [w, h] of sizes) {
      const layout = layoutFor(3, w, h);
      for (const a of layout.plates) {
        for (const id of layout.links[a.id] ?? []) {
          const b = layout.plates[id]!;
          const gap = gapBetween(a, b);
          expect(gap).toBeGreaterThan(0);
          expect(gap).toBeLessThanOrEqual(C.bot.dashPx * 0.5);
        }
      }
    }
    // Przerwa wyklucza przejście piechotą: ciało w wodzie (przerwa minus zapas przy obu brzegach) brnie wolniej niż
    // najszybszy chód (ok. 215 px/s po spowolnieniu `wade`) i nie zdąży przed upływem zwłoki.
    const wadeSpeed = 215 * (1 - C.wade.pct);
    const inWater = C.lattice.gapPx - 2 * C.edgeSlackPx;
    expect((inWater / wadeSpeed) * 1000).toBeGreaterThan(C.waterGraceMs * 0.5);
  });

  it('dash ląduje w głębi sąsiedniej płyty z szerokiego pasa startowego (łatwy skok, 70 i 77 px)', () => {
    const layout = layoutFor(3, 9, 8);
    const a = layout.plates[0]!;
    const b = layout.plates[1]!;
    for (const dash of [70, 77]) {
      let okPx = 0;
      for (let x = a.x; x <= a.x + a.w; x++) {
        const landing = x + dash;
        if (landing >= b.x + C.bot.landInsetPx && landing <= b.x + b.w - C.bot.landInsetPx) okPx++;
      }
      // Co najmniej połowa szerokości płyty to poprawny start skoku.
      expect(okPx).toBeGreaterThanOrEqual(a.w * 0.5);
    }
  });

  it('dash z środka płyty ląduje w głębi sąsiedniej przy każdej długości z zakresu fizyki (68–95 px)', () => {
    const layout = layoutFor(3, 9, 8);
    for (const a of layout.plates) {
      for (const id of layout.links[a.id] ?? []) {
        const b = layout.plates[id]!;
        const from = plateCenter(a);
        const to = plateCenter(b);
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        for (const dash of [68, 70, 77, 85, 95]) {
          const x = from.x + ((to.x - from.x) / length) * dash;
          const y = from.y + ((to.y - from.y) / length) * dash;
          // Przekątna: środek do środka to ok. 124 px, więc dash ląduje w przerwie — to skok z rogu, tu liczą się tylko osie.
          if (a.cx !== b.cx && a.cy !== b.cy) continue;
          expect(plateAt(layout, { x, y }, 0)?.id, `${a.id}→${b.id} dash ${dash}`).toBe(b.id);
        }
      }
    }
  });

  it('tury zatonięć: każda płyta raz, ocalała zostaje, pierwsza tura nie ma płyty startowej, stojące są spójne', () => {
    for (const [w, h] of sizes) {
      for (let seed = 1; seed <= 60; seed++) {
        const layout = layoutFor(seed, w, h);
        const all = layout.plates.map((p) => p.id);
        expect(layout.sinkOrder).toEqual(layout.sinkRounds.flat());
        expect(layout.sinkOrder.length).toBe(all.length - 1);
        expect(new Set(layout.sinkOrder).size).toBe(layout.sinkOrder.length);
        expect(layout.sinkOrder).not.toContain(layout.survivorId);
        expect([...layout.sinkOrder, layout.survivorId].sort((x, y) => x - y)).toEqual(all);
        expect(layout.sinkRounds[0]).not.toContain(layout.startId);
        const standing = new Set(all);
        for (const round of layout.sinkRounds) {
          for (const id of round) standing.delete(id);
          expect(isConnected(layout, standing)).toBe(true);
          // Z każdej tonącej płyty jest skok na płytę, która zostaje po całej turze.
          for (const id of round) expect(layout.links[id]!.some((n) => standing.has(n)), `${w}×${h} seed ${seed}`).toBe(true);
        }
        expect(standing.size).toBe(1);
      }
    }
  });

  it('druga tura to dwie płyty naraz, pozostałe po jednej', () => {
    for (const [w, h] of sizes) {
      for (let seed = 1; seed <= 60; seed++) {
        const rounds = layoutFor(seed, w, h).sinkRounds;
        expect(rounds[0]!.length).toBe(1);
        expect(rounds[1]!.length).toBe(2);
        for (const round of rounds.slice(2)) expect(round.length).toBe(1);
      }
    }
  });

  it('ołtarz jest w narożniku siatki', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const layout = layoutFor(seed);
      const start = layout.plates[layout.startId]!;
      const cols = Math.max(...layout.plates.map((p) => p.cx)) + 1;
      const rows = Math.max(...layout.plates.map((p) => p.cy)) + 1;
      expect([0, cols - 1]).toContain(start.cx);
      expect([0, rows - 1]).toContain(start.cy);
    }
  });

  it('jest deterministyczny dla seeda', () => {
    expect(layoutFor(11)).toEqual(layoutFor(11));
  });

  it('pierścienie liczą się od otworu pośrodku (leja) ku murom', () => {
    const layout = layoutFor(1, 9, 8);
    expect(tileRing(layout, 4, 3)).toBe(0);
    expect(tileRing(layout, 4, 4)).toBe(0);
    expect(tileRing(layout, 3, 3)).toBe(1);
    expect(tileRing(layout, 0, 0)).toBe(4);
    expect(tileRing(layout, 8, 7)).toBe(4);
    expect(layout.ringCount).toBe(5);
    for (const [w, h] of sizes) {
      const l = layoutFor(2, w, h);
      // Pierścienie rosną od środka: sąsiednie kafle różnią się o najwyżej 1, a mur jest najdalej.
      for (let ty = 0; ty < h; ty++) for (let tx = 0; tx + 1 < w; tx++) expect(Math.abs(tileRing(l, tx, ty) - tileRing(l, tx + 1, ty))).toBeLessThanOrEqual(1);
      expect(tileRing(l, 0, 0)).toBe(l.ringCount - 1);
    }
  });
});

describe('Zalewana komnata: mostki', () => {
  it('mostek łączy tylko sąsiadów w osi, leży w przerwie i jest wąski', () => {
    for (const [w, h] of sizes) {
      const layout = layoutFor(5, w, h);
      const cols = Math.max(...layout.plates.map((p) => p.cx)) + 1;
      const rows = Math.max(...layout.plates.map((p) => p.cy)) + 1;
      expect(layout.bridges.length).toBe(rows * (cols - 1) + cols * (rows - 1));
      for (const bridge of layout.bridges) {
        const a = layout.plates[bridge.a]!;
        const b = layout.plates[bridge.b]!;
        expect(a.cx === b.cx || a.cy === b.cy).toBe(true);
        expect(Math.min(bridge.w, bridge.h)).toBe(C.bridge.widthPx);
        expect(Math.max(bridge.w, bridge.h)).toBe(C.lattice.gapPx);
        // Mostek nie wchodzi w płyty: styka się z obiema.
        expect(gapBetween(a, { ...b, x: bridge.x, y: bridge.y, w: bridge.w, h: bridge.h })).toBe(0);
        expect(plateAt(layout, { x: bridge.x + bridge.w / 2, y: bridge.y + bridge.h / 2 }, 0)).toBeNull();
      }
    }
  });

  function risen(seed = 3): { state: FloodState; layout: FloodLayout; t: number } {
    const layout = layoutFor(seed);
    const state = new FloodState(layout, C);
    state.start(0);
    state.update(C.timing.windupMs);
    const t = state.risesAt + layout.ringCount * C.timing.ringMs + 10;
    state.update(t);
    return { state, layout, t };
  }

  it('po mostku da się przebiec na sąsiednią płytę, ale tylko w wąskim pasie', () => {
    const { state, layout, t } = risen();
    const bridge = layout.bridges.find((b) => b.w > b.h)!;
    const mid = { x: bridge.x + bridge.w / 2, y: bridge.y + bridge.h / 2 };
    expect(state.onBridge(mid, t)).toBe(true);
    expect(state.safeAt(mid, t)).toBe(true);
    const edge = { x: mid.x, y: bridge.y + bridge.h + C.bridge.slackPx - 0.5 };
    expect(state.safeAt(edge, t)).toBe(true);
    const off = { x: mid.x, y: bridge.y + bridge.h + C.bridge.slackPx + 3 };
    expect(state.safeAt(off, t)).toBe(false);
    // Pas bezpieczny jest wąski: kilkanaście px, nie cała przerwa.
    expect(2 * C.bridge.slackPx + C.bridge.widthPx).toBeLessThanOrEqual(C.lattice.gapPx / 2);
  });

  it('mostek znika razem z płytą, którą łączy', () => {
    const { state, layout, t } = risen();
    state.update(state.sinkStart);
    const firstId = layout.sinkOrder[0]!;
    const bridge = layout.bridges.find((b) => b.a === firstId || b.b === firstId)!;
    const mid = { x: bridge.x + bridge.w / 2, y: bridge.y + bridge.h / 2 };
    const at = state.sinkAt(firstId);
    expect(state.safeAt(mid, at - 1)).toBe(true);
    state.update(at);
    expect(state.safeAt(mid, at)).toBe(false);
    expect(t).toBeLessThan(at);
  });
});

describe('Zalewana komnata: nowa kolejność przy każdym podejściu', () => {
  it('replan zostawia płyty, mostki i płytę startową, zmienia tury i zachowuje gwarancje', () => {
    const base = layoutFor(7);
    const seen = new Set<string>();
    for (let i = 1; i <= 40; i++) {
      const next = replanFloodRounds(base, C, createRng(i * 7919));
      expect(next.plates).toBe(base.plates);
      expect(next.bridges).toBe(base.bridges);
      expect(next.startId).toBe(base.startId);
      expect(next.sinkRounds[0]).not.toContain(next.startId);
      expect(next.sinkRounds[1]!.length).toBe(2);
      const standing = new Set(next.plates.map((p) => p.id));
      for (const round of next.sinkRounds) {
        for (const id of round) standing.delete(id);
        expect(isConnected(next, standing)).toBe(true);
        for (const id of round) expect(next.links[id]!.some((n) => standing.has(n))).toBe(true);
      }
      expect(standing.size).toBe(1);
      seen.add(next.sinkOrder.join(','));
    }
    // 40 losowań daje wiele różnych tras (trasy nie da się zapamiętać).
    expect(seen.size).toBeGreaterThan(20);
  });

  it('ten sam strumień daje tę samą kolejność', () => {
    const base = layoutFor(7);
    expect(replanFloodRounds(base, C, createRng(5))).toEqual(replanFloodRounds(base, C, createRng(5)));
  });
});

describe('Zalewana komnata: czasy zatonięć', () => {
  it('odstęp między turami maleje o krok do minimum, a od trzeciej tury jest o połowę krótszy', () => {
    const base = (i: number): number => Math.max(C.timing.sinkIntervalMinMs, C.timing.sinkIntervalMs - i * C.timing.sinkIntervalStepMs);
    expect(roundIntervalMs(0, C)).toBe(C.timing.sinkIntervalMs);
    expect(roundIntervalMs(1, C)).toBe(base(1));
    for (let i = 2; i < 10; i++) expect(roundIntervalMs(i, C)).toBe(Math.round(base(i) * C.rounds.fastFactor));
    const offsets = sinkOffsets(5, C);
    expect(offsets.map((o, i) => o - (offsets[i - 1] ?? 0))).toEqual([0, 1, 2, 3, 4].map((i) => roundIntervalMs(i, C)));
  });

  it('zapowiedź jest krótsza niż odstęp przed turą i dość długa na reakcję, także w szybkich turach', () => {
    for (let i = 0; i < 10; i++) {
      expect(roundWarnMs(i, C)).toBeLessThan(roundIntervalMs(i, C));
      expect(roundWarnMs(i, C)).toBeGreaterThanOrEqual(700);
    }
    expect(roundWarnMs(0, C)).toBe(C.timing.warnMs);
    expect(roundWarnMs(2, C)).toBe(Math.round(C.timing.warnMs * C.rounds.fastFactor));
  });
});

describe('Zalewana komnata: przebieg', () => {
  function started(seed = 3): { state: FloodState; layout: FloodLayout } {
    const layout = layoutFor(seed);
    const state = new FloodState(layout, C);
    expect(state.start(0)).toBe(true);
    return { state, layout };
  }

  it('przechodzi przez fazy: Windup → Rising → Sinking → Win → Done', () => {
    const { state } = started();
    expect(state.phase).toBe(FloodPhase.Windup);
    expect(state.update(C.timing.windupMs - 1)).toEqual([]);
    expect(state.update(C.timing.windupMs).map((e) => e.kind)).toContain('rise');
    expect(state.phase).toBe(FloodPhase.Rising);
    expect(state.update(state.sinkStart - 1).map((e) => e.kind)).not.toContain('sinking');
    expect(state.update(state.sinkStart).map((e) => e.kind)).toContain('sinking');
    expect(state.phase).toBe(FloodPhase.Sinking);
    expect(state.update(state.winAt).map((e) => e.kind)).toContain('win');
    expect(state.phase).toBe(FloodPhase.Win);
    expect(state.succeeded).toBe(true);
    expect(state.descent(state.winAt - 1)).toBe(0);
    expect(state.descent(state.winAt + C.timing.descentMs / 2)).toBeCloseTo(0.5, 5);
    expect(state.update(state.winAt + C.timing.descentMs)).toContainEqual({ kind: 'done', won: true });
    expect(state.descent(state.winAt + C.timing.descentMs + 1)).toBe(1);
    expect(state.active).toBe(false);
  });

  it('start działa tylko raz', () => {
    const { state } = started();
    expect(state.start(10)).toBe(false);
  });

  it('suchy pokój w oknie przygotowania: nikt nie wpada, nic nie tonie', () => {
    const { state } = started();
    expect(state.safeAt({ x: 5, y: 5 }, 100)).toBe(true);
    expect(state.observe(100, [{ slot: 0, x: 5, y: 5, dashing: false }])).toEqual([]);
    expect(state.sinkAt(0)).toBe(Number.POSITIVE_INFINITY);
  });

  it('woda wypływa z otworu i zalewa pierścienie po kolei ku murom', () => {
    const { state } = started();
    state.update(C.timing.windupMs);
    const t0 = state.risesAt;
    // Woda wypływa z otworu pośrodku (9×8: środek to kafle (4,3) i (4,4)) i zalewa pierścienie ku murom.
    expect(state.tileFlooded(4, 3, t0)).toBe(true);
    expect(state.tileFlooded(3, 3, t0)).toBe(false);
    expect(state.tileFlooded(3, 3, t0 + C.timing.ringMs)).toBe(true);
    expect(state.tileFlooded(2, 3, t0 + C.timing.ringMs)).toBe(false);
    expect(state.tileFlooded(2, 3, t0 + 2 * C.timing.ringMs)).toBe(true);
    expect(state.tileFlooded(0, 0, t0 + 3 * C.timing.ringMs)).toBe(false);
    expect(state.tileFlooded(0, 0, t0 + 4 * C.timing.ringMs)).toBe(true);
  });

  it('płyty toną turami w ustalonej kolejności, każda najpierw się zapowiada; ocalała nie tonie', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const offsets = sinkOffsets(layout.sinkRounds.length, C);
    const events: string[] = [];
    for (let now = state.risesAt; now <= state.winAt; now += 20) {
      for (const e of state.update(now)) {
        if (e.kind === 'warn' || e.kind === 'sink') events.push(`${e.kind}:${e.plate}`);
      }
    }
    expect(events.filter((e) => e.startsWith('sink:')).map((e) => Number(e.split(':')[1])).sort((x, y) => x - y)).toEqual([...layout.sinkOrder].sort((x, y) => x - y));
    // Płyty jednej tury toną w tej samej klatce, a kolejne tury po sobie.
    for (const [round, ids] of layout.sinkRounds.entries()) for (const id of ids) expect(state.sinkAt(id)).toBe(state.sinkStart + offsets[round]!);
    for (const id of layout.sinkOrder) expect(events.indexOf(`warn:${id}`)).toBeLessThan(events.indexOf(`sink:${id}`));
    expect(events.some((e) => e.endsWith(`:${layout.survivorId}`))).toBe(false);
    const first = layout.sinkOrder[0]!;
    expect(state.sinkAt(first)).toBe(state.sinkStart + offsets[0]!);
    expect(state.sinkAt(layout.survivorId)).toBe(Number.POSITIVE_INFINITY);
  });

  it('zapowiedź rośnie od 0 do 1 w oknie tury (w szybkich turach krótszym), a utonięta płyta przestaje być stojąca', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const first = layout.sinkOrder[0]!;
    const at = state.sinkAt(first);
    state.update(state.sinkStart);
    expect(state.warning(first, at - C.timing.warnMs - 1)).toBe(0);
    expect(state.warning(first, at - C.timing.warnMs / 2)).toBeCloseTo(0.5, 5);
    const fast = layout.sinkRounds[2]![0]!;
    const fastWarn = roundWarnMs(2, C);
    expect(state.warnWindow(fast)).toBe(fastWarn);
    expect(state.warning(fast, state.sinkAt(fast) - fastWarn - 1)).toBe(0);
    expect(state.warning(fast, state.sinkAt(fast) - fastWarn / 2)).toBeCloseTo(0.5, 5);
    expect(state.standable(first, at - 1)).toBe(true);
    expect(state.standable(first, at)).toBe(false);
    expect(state.warning(layout.survivorId, at)).toBe(0);
  });

  it('bohater w wodzie przegrywa po krótkiej zwłoce, w dashu i na stojącej płycie nie', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const afterFlood = state.risesAt + layout.ringCount * C.timing.ringMs + 10;
    state.update(afterFlood);
    const start = layout.plates[layout.startId]!;
    const dx = start.cx === 0 ? start.w + C.lattice.gapPx / 2 : -C.lattice.gapPx / 2;
    const water: FloodBody = { slot: 0, dashing: false, x: start.x + dx, y: start.y + 10 };
    expect(plateAt(layout, water, C.edgeSlackPx)).toBeNull();
    expect(state.safeAt(water, afterFlood)).toBe(false);
    expect(state.wading(water, afterFlood)).toBe(true);
    expect(state.wading({ ...water, dashing: true }, afterFlood)).toBe(false);
    expect(state.observe(afterFlood, [{ ...water, dashing: true }])).toEqual([]);
    expect(state.observe(afterFlood, [body(layout, layout.startId, 1)])).toEqual([]);
    expect(state.observe(afterFlood + 10, [water])).toEqual([]);
    expect(state.observe(afterFlood + 10 + C.waterGraceMs, [water])).toEqual([{ kind: 'fail', slot: 0 }]);
    expect(state.phase).toBe(FloodPhase.Fail);
  });

  it('chwilowy dotyk wody (krócej niż zwłoka) nie kończy próby', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const t = state.risesAt + layout.ringCount * C.timing.ringMs + 10;
    state.update(t);
    const start = layout.plates[layout.startId]!;
    const water: FloodBody = { slot: 0, dashing: false, x: start.cx === 0 ? start.x + start.w + 12 : start.x - 12, y: start.y + 10 };
    state.observe(t, [water]);
    state.observe(t + C.waterGraceMs - 20, [body(layout, layout.startId)]);
    expect(state.observe(t + C.waterGraceMs + 100, [water])).toEqual([]);
    expect(state.phase).not.toBe(FloodPhase.Fail);
  });

  it('kto stoi na płycie, która właśnie tonie, wpada po zwłoce', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    state.update(state.sinkStart);
    const first = layout.sinkOrder[0]!;
    const at = state.sinkAt(first);
    const standing = body(layout, first);
    expect(state.safeAt(standing, at - 1)).toBe(true);
    state.update(at);
    expect(state.safeAt(standing, at)).toBe(false);
    state.observe(at, [standing]);
    expect(state.observe(at + C.waterGraceMs, [standing])).toEqual([{ kind: 'fail', slot: 0 }]);
  });

  it('wygrana dopiero po ostatnim zatonięciu plus czas na suchym', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    state.update(state.sinkStart);
    expect(state.update(state.lastSinkAt).map((e) => e.kind)).not.toContain('win');
    expect(state.update(state.winAt - 1).map((e) => e.kind)).not.toContain('win');
    expect(state.update(state.winAt)).toContainEqual({ kind: 'win' });
    expect(state.winAt - state.lastSinkAt).toBe(C.timing.finalHoldMs);
    expect(layout.sinkOrder.length).toBeGreaterThan(0);
  });

  it('porażka kończy się „done” bez wygranej po czasie trzymania krat', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const t = state.risesAt + layout.ringCount * C.timing.ringMs + 10;
    state.update(t);
    const start = layout.plates[layout.startId]!;
    const water: FloodBody = { slot: 0, dashing: false, x: start.cx === 0 ? start.x + start.w + 12 : start.x - 12, y: start.y + 10 };
    state.observe(t, [water]);
    state.observe(t + C.waterGraceMs, [water]);
    expect(state.update(t + C.waterGraceMs + C.timing.failHoldMs)).toContainEqual({ kind: 'done', won: false });
    expect(state.succeeded).toBe(false);
  });
});

/**
 * Symulacja bota-partnera: chód 120 px/s, dash `dashPx` co czas odnowienia bota, krok 50 ms (dash chwilowy).
 * Zwraca, czy bot dotrwał do wygranej bez wpadnięcia do wody.
 */
function simulateBot(seed: number, w: number, h: number, dashPx = 70, jitter = 0): { won: boolean; time: number } {
  const layout = planFloodLayout(w, h, TILE, C, createRng(seed));
  const state = new FloodState(layout, C);
  state.start(0);
  const home = plateCenter(layout.plates[layout.startId]!);
  const pos = { x: home.x + 10, y: home.y - 6 };
  let lastDash = -10_000;
  for (let now = 0; now < 60_000; now += 50) {
    state.update(now);
    if (state.phase === FloodPhase.Win) return { won: true, time: now };
    if (state.phase === FloodPhase.Fail || state.phase === FloodPhase.Done) return { won: false, time: now };
    const hop = planFloodHop(state, C, pos, now);
    if (hop) {
      const dx = hop.x - pos.x;
      const dy = hop.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (hop.dash && dist > 1 && now - lastDash >= PARTNER_BOT_CONFIG.refugeDashCooldownMs) {
        // Rzeczywisty dash odbiega od nominalnego o kilka kroków fizyki (do `jitter` px w obie strony, deterministycznie).
        const real = dashPx + jitter * Math.sin(now * 0.013);
        pos.x += (dx / dist) * real;
        pos.y += (dy / dist) * real;
        lastDash = now;
      } else if (dist > 6 && !hop.dash) {
        const step = Math.min(dist, 120 * 0.05);
        pos.x += (dx / dist) * step;
        pos.y += (dy / dist) * step;
      }
    }
    state.observe(now, [{ slot: 1, x: pos.x, y: pos.y, dashing: false }]);
    if ((state.phase as FloodPhase) === FloodPhase.Fail) return { won: false, time: now };
  }
  return { won: false, time: 60_000 };
}

describe('Zalewana komnata: bot-partner', () => {
  it.each(sizes)('zalicza próbę w pokoju %i×%i na wielu seedach', (w, h) => {
    for (let seed = 1; seed <= 80; seed++) expect(simulateBot(seed, w, h).won, `seed ${seed}`).toBe(true);
  });

  it('radzi sobie też z dłuższym dashem (teleport Czarodziejki, 77 px)', () => {
    for (const [w, h] of sizes) for (let seed = 1; seed <= 40; seed++) expect(simulateBot(seed, w, h, 77).won, `${w}×${h} seed ${seed}`).toBe(true);
  });

  it('wygrywa też, gdy dash bywa dłuższy lub krótszy od nominalnego (±12 px, jak przy teleporcie Czarodziejki)', () => {
    for (const [w, h] of sizes) for (let seed = 1; seed <= 40; seed++) expect(simulateBot(seed, w, h, 77, 12).won, `${w}×${h} seed ${seed}`).toBe(true);
    for (const [w, h] of sizes) for (let seed = 1; seed <= 40; seed++) expect(simulateBot(seed, w, h, 70, 8).won, `${w}×${h} seed ${seed}`).toBe(true);
  });

  it('nie planuje nic, gdy próba nie trwa', () => {
    const layout = layoutFor(2);
    const state = new FloodState(layout, C);
    expect(planFloodHop(state, C, { x: 10, y: 10 }, 0)).toBeNull();
  });

  it('przed przybieraniem stoi na płycie startowej', () => {
    const layout = layoutFor(2);
    const state = new FloodState(layout, C);
    state.start(0);
    const hop = planFloodHop(state, C, plateCenter(layout.plates[layout.startId]!), 100);
    expect(hop?.dash).toBe(false);
  });
});

/**
 * Symulacja ludzkiego gracza: czeka na zapowiedź swojej płyty, po czasie reakcji skacze (po odnowieniu dasha) na sąsiednią
 * płytę, która utonie najpóźniej. Dowodzi, że nawet szybkie tury i dwie płyty naraz da się przejść z realną reakcją.
 */
function simulateReactive(seed: number, w: number, h: number, reactionMs: number, cooldownMs: number): boolean {
  const layout = planFloodLayout(w, h, TILE, C, createRng(seed));
  const state = new FloodState(layout, C);
  state.start(0);
  let at = layout.startId;
  let lastDash = Number.NEGATIVE_INFINITY;
  let landedAt = 0;
  for (let now = 0; now < 90_000; now += 10) {
    state.update(now);
    if (state.phase === FloodPhase.Win) return true;
    if (state.phase === FloodPhase.Fail || state.phase === FloodPhase.Done) return false;
    if (state.phase !== FloodPhase.Sinking) continue;
    if (!state.standable(at, now)) return false;
    if (state.warning(at, now) <= 0) continue;
    const noticed = Math.max(landedAt, state.sinkAt(at) - state.warnWindow(at));
    if (now - noticed < reactionMs || now - lastDash < cooldownMs) continue;
    let best = -1;
    let bestAt = -1;
    for (const next of layout.links[at]!) {
      if (!state.standable(next, now)) continue;
      if (state.sinkAt(next) > bestAt) {
        best = next;
        bestAt = state.sinkAt(next);
      }
    }
    if (best < 0) return false;
    at = best;
    lastDash = now;
    landedAt = now;
  }
  return false;
}

describe('Zalewana komnata: ludzki gracz (reakcja i odnowienie dasha)', () => {
  it.each([250, 350, 450])('przechodzi próbę z reakcją %i ms i odnowieniem dasha 700 ms we wszystkich pokojach', (reaction) => {
    for (const [w, h] of sizes) for (let seed = 1; seed <= 80; seed++) expect(simulateReactive(seed, w, h, reaction, 700), `${w}×${h} seed ${seed}`).toBe(true);
  });
});
