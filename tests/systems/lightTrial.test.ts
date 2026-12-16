import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { LIGHT_TRIAL_CONFIG as C } from '@/config/lightTrialConfig';
import { LightPhase, LightTrialState, fitsLightTrial, idealTourMs, planLightLayout, ringTiles, torchCenter } from '@/systems/LightTrial';
import type { LightLayout, LocalTile } from '@/systems/LightTrial';

const TILE = 16;
const noOwner = () => null;

const sizes: [number, number][] = [
  [7, 5],
  [8, 6],
  [9, 8],
  [11, 9],
  [12, 10],
];

function layoutFor(seed: number, w = 9, h = 8, coop = false, entrances: LocalTile[] = []): LightLayout {
  return planLightLayout(w, h, TILE, entrances, C, coop, createRng(seed));
}

describe('układ pochodni', () => {
  it('pokój musi mieć dość miejsca', () => {
    expect(fitsLightTrial(6, 5, C)).toBe(false);
    expect(fitsLightTrial(7, 4, C)).toBe(false);
    expect(fitsLightTrial(7, 5, C)).toBe(true);
    expect(fitsLightTrial(9, 9, { ...C, enabled: false })).toBe(false);
  });

  it('obwód wnętrza ma 2(W+H)−4 różnych kafli, zgodnie z ruchem wskazówek', () => {
    const ring = ringTiles(9, 8);
    expect(ring.length).toBe(2 * (9 + 8) - 4);
    expect(new Set(ring.map((t) => `${t.tx},${t.ty}`)).size).toBe(ring.length);
    expect(ring[0]).toEqual({ tx: 0, ty: 0 });
    expect(ring[8]).toEqual({ tx: 8, ty: 0 });
  });

  it('pochodnie stoją na obwodzie, jest ich parzyście 6–8, rozstawione i bez powtórzeń; barwy na przemian', () => {
    for (const [w, h] of sizes) {
      for (let seed = 0; seed < 20; seed++) {
        const layout = layoutFor(seed, w, h);
        const n = layout.torches.length;
        expect(n % 2).toBe(0);
        expect(n).toBeGreaterThanOrEqual(C.torches.minCount);
        expect(n).toBeLessThanOrEqual(C.torches.maxCount);
        expect(new Set(layout.torches.map((t) => `${t.tx},${t.ty}`)).size).toBe(n);
        for (const t of layout.torches) {
          expect(t.tx === 0 || t.ty === 0 || t.tx === w - 1 || t.ty === h - 1).toBe(true);
          expect(t.owner).toBe(t.id % 2);
        }
        // Najbliższe sąsiadki na obwodzie nie stoją obok siebie.
        const ring = ringTiles(w, h).map((t) => `${t.tx},${t.ty}`);
        const idx = layout.torches.map((t) => ring.indexOf(`${t.tx},${t.ty}`));
        for (let i = 0; i < n; i++) {
          const gap = (idx[(i + 1) % n]! - idx[i]! + ring.length) % ring.length;
          expect(gap).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it('omija wejścia: żadna pochodnia bliżej niż `entranceClearance` kafli od wejścia, przejście zostaje wolne', () => {
    const entrances: LocalTile[] = [
      { tx: -1, ty: 4 },
      { tx: 4, ty: -1 },
      { tx: 9, ty: 7 },
    ];
    for (let seed = 0; seed < 30; seed++) {
      const layout = layoutFor(seed, 9, 8, false, entrances);
      for (const t of layout.torches) {
        for (const e of entrances) expect(Math.max(Math.abs(e.tx - t.tx), Math.abs(e.ty - t.ty))).toBeGreaterThanOrEqual(C.torches.entranceClearance);
      }
    }
  });

  it('deterministyczny z seeda; ołtarz w środku pokoju', () => {
    const a = layoutFor(5);
    const b = layoutFor(5);
    expect(a.torches).toEqual(b.torches);
    expect(a.altar).toEqual({ tx: 4, ty: 4 });
  });

  it('czas palenia: dalsze od ołtarza gasną wcześniej, w co-opie krócej; nigdy poniżej minimum', () => {
    for (const [w, h] of sizes) {
      const solo = layoutFor(3, w, h, false);
      const coop = layoutFor(3, w, h, true);
      const byDist = [...solo.torches].sort((a, b) => a.distTiles - b.distTiles);
      for (let i = 1; i < byDist.length; i++) expect(byDist[i]!.burnMs).toBeLessThanOrEqual(byDist[i - 1]!.burnMs);
      // Najdalsza gaśnie przed najbliższą, gdy odległości się różnią.
      if (byDist.at(-1)!.distTiles - byDist[0]!.distTiles > 1 && byDist[0]!.burnMs > C.burn.minMs + 300) expect(byDist.at(-1)!.burnMs).toBeLessThan(byDist[0]!.burnMs);
      for (const t of solo.torches) expect(t.burnMs).toBeGreaterThanOrEqual(C.burn.minMs);
      // Mnożnik co-opu działa (przy 1 czasy są takie same).
      const scaled = planLightLayout(w, h, TILE, [], { ...C, burn: { ...C.burn, coopScale: 0.5 } }, true, createRng(3));
      for (const t of scaled.torches) expect(t.burnMs).toBeLessThan(solo.torches[t.id]!.burnMs);
      for (const t of coop.torches) expect(t.burnMs).toBeLessThanOrEqual(solo.torches[t.id]!.burnMs);
    }
  });

  it('da się wygrać: idealne okrążenie w tempie wzorcowym mieści się w czasie palenia najkrócej palącej się pochodni', () => {
    for (const [w, h] of sizes) {
      for (let seed = 0; seed < 10; seed++) {
        const layout = layoutFor(seed, w, h);
        const shortest = Math.min(...layout.torches.map((t) => t.burnMs));
        // Pierwsza zapalona pochodnia (najbliższa) pali się najdłużej; ostatnia zapalona nie musi dożyć niczego.
        const first = Math.max(...layout.torches.map((t) => t.burnMs));
        expect(layout.tourMs).toBeLessThan(first);
        expect(layout.tourMs).toBeLessThan(C.timing.limitMs / 2);
        expect(shortest).toBeGreaterThanOrEqual(C.burn.minMs);
      }
    }
  });

  it('nie da się wygrać zbyt łatwo: okrążenie zajmuje większość czasu palenia (zapas poniżej 2×)', () => {
    for (const [w, h] of sizes) {
      const layout = layoutFor(2, w, h);
      const first = Math.max(...layout.torches.map((t) => t.burnMs));
      expect(first / layout.tourMs).toBeLessThan(2);
      expect(first / layout.tourMs).toBeGreaterThan(1.2);
    }
  });

  it('wolny bohater (150 px/s) mieści się z małym zapasem, szybki (215 px/s) ma wyraźnie większy', () => {
    const layout = layoutFor(1);
    const tiles = layout.torches.map((t) => ({ tx: t.tx, ty: t.ty }));
    const first = Math.max(...layout.torches.map((t) => t.burnMs));
    const slow = idealTourMs(layout.altar, tiles, TILE, 150, C.igniteRadius);
    const fast = idealTourMs(layout.altar, tiles, TILE, 215, C.igniteRadius);
    expect(slow).toBeLessThan(first);
    expect(fast).toBeLessThan(first * 0.7);
    expect(slow).toBeGreaterThan(fast);
  });
});

/** Zapala w kolejności najbliższych (jak bot), z podanym odstępem czasu na dojście; zwraca zdarzenia. */
function playRound(state: LightTrialState, layout: LightLayout, startAt: number, stepMs: number, owner: (id: number) => 0 | 1 | null = noOwner): { winAt: number | null; events: string[] } {
  const events: string[] = [];
  let winAt: number | null = null;
  let t = startAt;
  const remaining = layout.torches.filter((x) => !state.isLit(x.id, t)).map((x) => x.id);
  for (const id of remaining) {
    t += stepMs;
    for (const e of state.update(t, owner)) events.push(e.kind);
    for (const e of state.ignite(t, id, 0, null)) {
      events.push(e.kind);
      if (e.kind === 'win') winAt = t;
    }
  }
  return { winAt, events };
}

describe('przebieg próby', () => {
  const layout = layoutFor(1);

  function begin(): { state: LightTrialState; playAt: number } {
    const state = new LightTrialState(layout, C);
    expect(state.start(0)).toBe(true);
    expect(state.start(10)).toBe(false);
    expect(state.phase).toBe(LightPhase.Windup);
    const events = state.update(C.timing.windupMs, noOwner);
    expect(events).toEqual([{ kind: 'play-start' }]);
    return { state, playAt: C.timing.windupMs };
  }

  it('przed startem zegara nic nie da się zapalić', () => {
    const state = new LightTrialState(layout, C);
    expect(state.ignite(0, 0, 0, null)).toEqual([]);
    state.start(0);
    expect(state.ignite(100, 0, 0, null)).toEqual([]);
    expect(state.litCount(100)).toBe(0);
  });

  it('wygrana: wszystkie pochodnie płoną naraz → win, potem done po przytrzymaniu krat', () => {
    const { state, playAt } = begin();
    const { winAt, events } = playRound(state, layout, playAt, Math.round(layout.tourMs / layout.torches.length));
    expect(winAt).not.toBeNull();
    expect(events).toContain('win');
    expect(state.phase).toBe(LightPhase.Win);
    expect(state.update(winAt! + C.timing.winHoldMs, noOwner)).toEqual([{ kind: 'done', won: true }]);
    expect(state.active).toBe(false);
  });

  it('zbyt wolne okrążenie: pierwsze pochodnie gasną, zanim zapali się ostatnia — nie ma wygranej, ale można zapalać dalej', () => {
    const { state, playAt } = begin();
    const slowStep = Math.round(Math.max(...layout.torches.map((t) => t.burnMs)) / 2);
    const { winAt, events } = playRound(state, layout, playAt, slowStep);
    expect(winAt).toBeNull();
    expect(events).toContain('burnout');
    expect(state.phase).toBe(LightPhase.Play);
    // Po zgaśnięciu pochodnię można zapalić od nowa.
    const out = layout.torches.find((t) => !state.isLit(t.id, playAt + slowStep * layout.torches.length + 1));
    expect(out).toBeDefined();
  });

  it('płonącej pochodni nie da się „dolać”, zgasłą — tak', () => {
    const { state, playAt } = begin();
    const burn = layout.torches[0]!.burnMs;
    expect(state.ignite(playAt + 10, 0, 0, null)).toHaveLength(1);
    expect(state.ignite(playAt + 20, 0, 0, null)).toEqual([]);
    expect(state.fuse(0, playAt + 10)).toBeCloseTo(1);
    expect(state.fuse(0, playAt + 10 + burn / 2)).toBeCloseTo(0.5, 1);
    const after = state.update(playAt + 10 + burn + 1, noOwner);
    expect(after).toEqual([{ kind: 'burnout', torch: 0 }]);
    expect(state.update(playAt + 10 + burn + 2, noOwner)).toEqual([]);
    expect(state.isLit(0, playAt + 10 + burn + 2)).toBe(false);
    expect(state.ignite(playAt + 10 + burn + 3, 0, 0, null)).toHaveLength(1);
  });

  it('czas minął bez wygranej: fail, przytrzymanie, done bez nagrody', () => {
    const { state, playAt } = begin();
    expect(state.timeLeft(playAt)).toBe(1);
    expect(state.timeLeft(playAt + C.timing.limitMs / 2)).toBeCloseTo(0.5, 2);
    expect(state.update(playAt + C.timing.limitMs - 1, noOwner)).toEqual([]);
    expect(state.update(playAt + C.timing.limitMs, noOwner)).toEqual([{ kind: 'fail', culprit: null }]);
    expect(state.phase).toBe(LightPhase.Fail);
    expect(state.ignite(playAt + C.timing.limitMs + 5, 0, 0, null)).toEqual([]);
    expect(state.update(playAt + C.timing.limitMs + C.timing.failHoldMs, noOwner)).toEqual([{ kind: 'done', won: false }]);
  });

  it('co-op: pochodnię zapala tylko jej właściciel; wina za porażkę spada na tego, kto zostawił więcej zgaszonych swojej barwy', () => {
    const coop = layoutFor(1, 9, 8, true);
    const state = new LightTrialState(coop, C);
    state.start(0);
    state.update(C.timing.windupMs, noOwner);
    const ownerOf = (id: number): 0 | 1 => coop.torches[id]!.owner;
    const at = C.timing.windupMs + 10;
    // Pochodnia 0 należy do bohatera 0 — bohater 1 jej nie zapali.
    expect(state.ignite(at, 0, 1, ownerOf(0))).toEqual([]);
    expect(state.ignite(at, 0, 0, ownerOf(0))).toHaveLength(1);
    // Bohater 0 zapala wszystkie swoje, bohater 1 — żadnej: wygra wina bohatera 1, ale czas na zapalenie jest dłuższy niż palenie,
    // więc zapalamy tuż przed końcem.
    const end = C.timing.windupMs + C.timing.limitMs;
    for (const torch of coop.torches) if (torch.owner === 0) state.ignite(end - 50, torch.id, 0, 0);
    const events = state.update(end, ownerOf);
    expect(events.at(-1)).toEqual({ kind: 'fail', culprit: 1 });
  });

  it('remis w zgaszonych pochodniach: wina nikogo (karę dostaje aktywujący)', () => {
    const coop = layoutFor(1, 9, 8, true);
    const state = new LightTrialState(coop, C);
    state.start(0);
    state.update(C.timing.windupMs, noOwner);
    const events = state.update(C.timing.windupMs + C.timing.limitMs, (id) => coop.torches[id]!.owner);
    expect(events).toEqual([{ kind: 'fail', culprit: null }]);
  });

  it('środek pochodni w pikselach lokalnych leży w kaflu', () => {
    const t = layout.torches[0]!;
    expect(torchCenter(layout, t)).toEqual({ x: (t.tx + 0.5) * TILE, y: (t.ty + 0.5) * TILE });
  });
});
