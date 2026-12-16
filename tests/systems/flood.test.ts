import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { FLOOD_CONFIG as C } from '@/config/floodConfig';
import { PARTNER_BOT_CONFIG } from '@/config/partnerBotConfig';
import {
  FloodPhase,
  FloodRole,
  FloodState,
  fitsFlood,
  islandAt,
  islandCenter,
  islandRect,
  planFloodHop,
  planFloodLayout,
  tileRing,
  type FloodBody,
  type FloodLayout,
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

/** Najmniejsza liczba przeskoków start → przełącznik po wyspach. */
function hops(layout: FloodLayout): number {
  const dist = new Map<number, number>([[layout.startId, 0]]);
  const queue = [layout.startId];
  for (let head = 0; head < queue.length; head++) {
    for (const next of layout.links[queue[head]!] ?? []) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(queue[head]!)! + 1);
      queue.push(next);
    }
  }
  return dist.get(layout.switchId) ?? Number.POSITIVE_INFINITY;
}

function body(layout: FloodLayout, islandId: number, slot: 0 | 1 = 0, dashing = false): FloodBody {
  return { slot, dashing, ...islandCenter(layout, layout.islands[islandId]!) };
}

describe('Zalewana komnata: dopasowanie pokoju', () => {
  it('mieści siatkę 3×2 w obu ustawieniach, nie mieści mniejszych pokoi', () => {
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

describe('Zalewana komnata: układ wysp', () => {
  it.each(sizes)('pokój %i×%i: wyspy w pokoju, osobno, ze startem i przełącznikiem w przeciwnych narożnikach', (w, h) => {
    for (let seed = 1; seed <= 60; seed++) {
      const layout = layoutFor(seed, w, h);
      const start = layout.islands[layout.startId]!;
      const sw = layout.islands[layout.switchId]!;
      expect(start.role).toBe(FloodRole.Start);
      expect(sw.role).toBe(FloodRole.Switch);
      for (const island of layout.islands) {
        expect(island.tx).toBeGreaterThanOrEqual(0);
        expect(island.ty).toBeGreaterThanOrEqual(0);
        expect(island.tx + island.w).toBeLessThanOrEqual(w);
        expect(island.ty + island.h).toBeLessThanOrEqual(h);
      }
      // Przerwa co najmniej kafel między dowolnymi dwiema wyspami (po osi X albo Y).
      for (const a of layout.islands) {
        for (const b of layout.islands) {
          if (a.id >= b.id) continue;
          const gapX = Math.max(a.tx, b.tx) - Math.min(a.tx + a.w, b.tx + b.w);
          const gapY = Math.max(a.ty, b.ty) - Math.min(a.ty + a.h, b.ty + b.h);
          expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(1);
        }
      }
      expect(hops(layout)).toBeGreaterThanOrEqual(2);
      expect(Number.isFinite(hops(layout))).toBe(true);
    }
  });

  it('każda wyspa jest osiągalna ze startu', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const layout = layoutFor(seed);
      const seen = new Set<number>([layout.startId]);
      const queue = [layout.startId];
      for (let head = 0; head < queue.length; head++) {
        for (const next of layout.links[queue[head]!] ?? []) {
          if (!seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      expect(seen.size).toBe(layout.islands.length);
    }
  });

  it('jest deterministyczny dla seeda', () => {
    expect(layoutFor(11)).toEqual(layoutFor(11));
  });

  it('przeskok między sąsiednimi wyspami mieści się w dashu (ok. 70 px)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const layout = layoutFor(seed);
      for (const a of layout.islands) {
        for (const id of layout.links[a.id] ?? []) {
          const ra = islandRect(layout, a);
          const rb = islandRect(layout, layout.islands[id]!);
          const dx = Math.max(0, Math.max(ra.x, rb.x) - Math.min(ra.x + ra.w, rb.x + rb.w));
          const dy = Math.max(0, Math.max(ra.y, rb.y) - Math.min(ra.y + ra.h, rb.y + rb.h));
          expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(C.bot.dashPx * 0.7);
        }
      }
    }
  });

  it('pierścienie liczą się od muru do środka', () => {
    const layout = layoutFor(1, 9, 8);
    expect(tileRing(layout, 0, 3)).toBe(0);
    expect(tileRing(layout, 1, 1)).toBe(1);
    expect(layout.ringCount).toBe(4);
  });
});

describe('Zalewana komnata: przebieg', () => {
  function started(seed = 3): { state: FloodState; layout: FloodLayout } {
    const layout = layoutFor(seed);
    const state = new FloodState(layout, C);
    expect(state.start(0)).toBe(true);
    return { state, layout };
  }

  it('przechodzi przez fazy: Windup → Rising → Crossing', () => {
    const { state } = started();
    expect(state.phase).toBe(FloodPhase.Windup);
    expect(state.update(C.timing.windupMs - 1)).toEqual([]);
    expect(state.update(C.timing.windupMs).map((e) => e.kind)).toContain('rise');
    expect(state.phase).toBe(FloodPhase.Rising);
    const emerge = state.emergeAt;
    expect(state.update(emerge - 1).map((e) => e.kind)).not.toContain('emerge');
    expect(state.update(emerge).map((e) => e.kind)).toContain('emerge');
    expect(state.phase).toBe(FloodPhase.Crossing);
  });

  it('start działa tylko raz', () => {
    const { state } = started();
    expect(state.start(10)).toBe(false);
  });

  it('suchy pokój w oknie przygotowania: nikt nie wpada, nic się nie kruszy', () => {
    const { state } = started();
    expect(state.safeAt({ x: 5, y: 5 }, 100)).toBe(true);
    expect(state.observe(100, [{ slot: 0, x: 5, y: 5, dashing: false }])).toEqual([]);
  });

  it('woda zalewa pierścienie po kolei od muru', () => {
    const { state } = started();
    state.update(C.timing.windupMs);
    const t0 = state.risesAt;
    expect(state.tileFlooded(0, 3, t0)).toBe(true);
    expect(state.tileFlooded(1, 3, t0)).toBe(false);
    expect(state.tileFlooded(1, 3, t0 + C.timing.ringMs)).toBe(true);
    expect(state.tileFlooded(3, 3, t0 + 2 * C.timing.ringMs)).toBe(false);
    expect(state.tileFlooded(4, 4, t0 + 3 * C.timing.ringMs)).toBe(true);
  });

  it('bohater w wodzie przegrywa po krótkiej zwłoce, w dashu i na wyspie nie', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const t0 = state.risesAt;
    const afterFlood = t0 + layout.ringCount * C.timing.ringMs + 10;
    state.update(afterFlood);
    const gap = islandRect(layout, layout.islands[layout.startId]!);
    // Punkt w przerwie obok wyspy startowej (kafel przerwy jest zalany).
    const water: FloodBody = { slot: 0, dashing: false, x: gap.x + gap.w + TILE / 2 + 1, y: gap.y + 1 };
    expect(islandAt(layout, water, C.edgeSlackPx)).toBeNull();
    expect(state.safeAt(water, afterFlood)).toBe(false);
    expect(state.observe(afterFlood, [{ ...water, dashing: true }])).toEqual([]);
    expect(state.observe(afterFlood, [body(layout, layout.startId, 1)])).toEqual([]);
    expect(state.observe(afterFlood + 10, [water])).toEqual([]);
    const events = state.observe(afterFlood + 10 + C.waterGraceMs, [water]);
    expect(events).toEqual([{ kind: 'fail', slot: 0 }]);
    expect(state.phase).toBe(FloodPhase.Fail);
  });

  it('chwilowy dotyk wody (krócej niż zwłoka) nie kończy próby', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const t = state.risesAt + layout.ringCount * C.timing.ringMs + 10;
    state.update(t);
    const r = islandRect(layout, layout.islands[layout.startId]!);
    const water: FloodBody = { slot: 0, dashing: false, x: r.x + r.w + TILE / 2 + 1, y: r.y + 1 };
    state.observe(t, [water]);
    state.observe(t + C.waterGraceMs - 20, [body(layout, layout.startId)]);
    expect(state.observe(t + C.waterGraceMs + 100, [water])).toEqual([]);
    expect(state.phase).not.toBe(FloodPhase.Fail);
  });

  it('wyspa kruszy się po jednym użyciu, startowa po czasie od początku przybierania', () => {
    const { state, layout } = started(5);
    state.update(C.timing.windupMs);
    const t0 = state.risesAt;
    const stone = layout.islands.find((i) => i.role === FloodRole.Stone);
    // Układ może nie mieć zwykłych wysp: wtedy sprawdzamy tylko startową.
    expect(state.crumbleAt(layout.startId)).toBe(t0 + C.timing.startCrumbleMs);
    if (stone) {
      expect(state.crumbleAt(stone.id)).toBe(Number.POSITIVE_INFINITY);
      const events = state.observe(t0 + 100, [body(layout, stone.id)]);
      expect(events).toContainEqual({ kind: 'step', island: stone.id });
      expect(state.crumbleAt(stone.id)).toBe(t0 + 100 + C.timing.crumbleMs);
      expect(state.standable(stone.id, t0 + 100 + C.timing.crumbleMs - 1)).toBe(true);
      expect(state.standable(stone.id, t0 + 100 + C.timing.crumbleMs)).toBe(false);
      expect(state.update(t0 + 100 + C.timing.crumbleMs)).toContainEqual({ kind: 'crumble', island: stone.id });
      expect(state.crack(stone.id, t0 + 100 + C.timing.crumbleMs - C.timing.crackMs / 2)).toBeCloseTo(0.5, 5);
    }
    expect(state.standable(layout.startId, t0 + C.timing.startCrumbleMs)).toBe(false);
  });

  it('przełącznik zanim się wynurzy, jest wodą; po wynurzeniu dotyk wygrywa', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const early = state.emergeAt - 5;
    state.update(early);
    expect(state.standable(layout.switchId, early)).toBe(false);
    expect(state.observe(early, [body(layout, layout.switchId)])).toEqual([]);
    state.update(state.emergeAt);
    expect(state.standable(layout.switchId, state.emergeAt)).toBe(true);
    expect(state.observe(state.emergeAt, [body(layout, layout.switchId, 1)])).toEqual([{ kind: 'win', slot: 1 }]);
    expect(state.phase).toBe(FloodPhase.Win);
    expect(state.succeeded).toBe(true);
    const done = state.update(state.emergeAt + C.timing.winHoldMs);
    expect(done).toContainEqual({ kind: 'done', won: true });
    expect(state.active).toBe(false);
  });

  it('porażka kończy się „done” bez wygranej po czasie trzymania krat', () => {
    const { state, layout } = started();
    state.update(C.timing.windupMs);
    const t = state.risesAt + layout.ringCount * C.timing.ringMs + 10;
    state.update(t);
    const r = islandRect(layout, layout.islands[layout.startId]!);
    const water: FloodBody = { slot: 0, dashing: false, x: r.x + r.w + TILE / 2 + 1, y: r.y + 1 };
    state.observe(t, [water]);
    state.observe(t + C.waterGraceMs, [water]);
    expect(state.update(t + C.waterGraceMs + C.timing.failHoldMs)).toContainEqual({ kind: 'done', won: false });
    expect(state.succeeded).toBe(false);
  });

  it('czasy: przełącznik wynurza się z zapasem przed zawaleniem wyspy startowej', () => {
    const { state } = started();
    state.update(C.timing.windupMs);
    expect(state.emergeAt + 1500).toBeLessThan(state.crumbleAt(state.layout.startId));
  });
});

/** Symulacja bota-partnera: chód 120 px/s, dash `dashPx` co czas odnowienia bota, krok 50 ms (dash chwilowy). */
function simulateBot(seed: number, w: number, h: number, dashPx = 70): { won: boolean; time: number } {
  const layout = planFloodLayout(w, h, TILE, C, createRng(seed));
  const state = new FloodState(layout, C);
  state.start(0);
  const home = islandCenter(layout, layout.islands[layout.startId]!);
  const pos = { x: home.x + 10, y: home.y - 6 };
  let lastDash = -10_000;
  for (let now = 0; now < 15_000; now += 50) {
    state.update(now);
    if (state.phase === FloodPhase.Win) return { won: true, time: now };
    if (state.phase === FloodPhase.Fail || state.phase === FloodPhase.Done) return { won: false, time: now };
    const hop = planFloodHop(state, C, pos, now);
    if (hop) {
      const dx = hop.x - pos.x;
      const dy = hop.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (hop.dash && dist > 1 && now - lastDash >= PARTNER_BOT_CONFIG.refugeDashCooldownMs) {
        pos.x += (dx / dist) * dashPx;
        pos.y += (dy / dist) * dashPx;
        lastDash = now;
      } else if (dist > 6 && !hop.dash) {
        const step = Math.min(dist, 120 * 0.05);
        pos.x += (dx / dist) * step;
        pos.y += (dy / dist) * step;
      }
    }
    state.observe(now, [{ slot: 1, x: pos.x, y: pos.y, dashing: false }]);
    if ((state.phase as FloodPhase) === FloodPhase.Win) return { won: true, time: now };
  }
  return { won: false, time: 15_000 };
}

describe('Zalewana komnata: bot-partner', () => {
  it.each(sizes)('zalicza próbę w pokoju %i×%i na wielu seedach', (w, h) => {
    for (let seed = 1; seed <= 80; seed++) expect(simulateBot(seed, w, h).won, `seed ${seed}`).toBe(true);
  });

  it('radzi sobie też z dłuższym dashem (teleport Czarodziejki, 77 px)', () => {
    for (const [w, h] of sizes) for (let seed = 1; seed <= 40; seed++) expect(simulateBot(seed, w, h, 77).won, `${w}×${h} seed ${seed}`).toBe(true);
  });

  it('nie planuje nic, gdy próba nie trwa', () => {
    const layout = layoutFor(2);
    const state = new FloodState(layout, C);
    expect(planFloodHop(state, C, { x: 10, y: 10 }, 0)).toBeNull();
  });

  it('przed przybieraniem stoi na wyspie startowej', () => {
    const layout = layoutFor(2);
    const state = new FloodState(layout, C);
    state.start(0);
    const hop = planFloodHop(state, C, islandCenter(layout, layout.islands[layout.startId]!), 100);
    expect(hop?.dash).toBe(false);
  });
});
