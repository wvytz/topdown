import { describe, expect, it } from 'vitest';
import { DRAG_TRAIL } from '@/config/dragTrailConfig';
import { DragTrail, dragTrailActive, showSlowTint } from '@/systems/DragTrail';

const FRAME = 16;

function walk(trail: DragTrail, from: number, frames: number, emitting = true): number {
  let now = from;
  for (let i = 0; i < frames; i++, now += FRAME) trail.update(emitting, i * 2, 0, now);
  return now;
}

describe('DragTrail — biała smuga u stóp na lepkim terenie', () => {
  it('wydłuża się, gdy bohater idzie po pajęczynie', () => {
    const trail = new DragTrail(DRAG_TRAIL);
    const end = walk(trail, 0, 8);
    expect(trail.size).toBeGreaterThan(2);
    expect(trail.segments(end).length).toBeGreaterThan(0);
  });

  it('nie dodaje punktów, gdy bohater stoi (krok mniejszy niż minStepPx)', () => {
    const trail = new DragTrail(DRAG_TRAIL);
    trail.update(true, 10, 10, 0);
    for (let now = FRAME; now < 200; now += FRAME) trail.update(true, 10.5, 10, now);
    expect(trail.size).toBe(1);
    expect(trail.segments(200)).toHaveLength(0);
  });

  it('blaknie i znika po lifeMs od zejścia z pajęczyny', () => {
    const trail = new DragTrail(DRAG_TRAIL);
    const end = walk(trail, 0, 8);
    const fresh = Math.max(...trail.segments(end).map((s) => s.alpha));
    const later = end + DRAG_TRAIL.lifeMs / 2;
    trail.update(false, 0, 0, later);
    const fading = trail.segments(later);
    expect(fading.length).toBeGreaterThan(0);
    expect(Math.max(...fading.map((s) => s.alpha))).toBeLessThan(fresh);
    trail.update(false, 0, 0, end + DRAG_TRAIL.lifeMs + FRAME);
    expect(trail.size).toBe(0);
  });

  it('nigdy nie jest bardziej widoczna niż maxAlpha i ma ograniczoną liczbę punktów', () => {
    const trail = new DragTrail(DRAG_TRAIL);
    const end = walk(trail, 0, 200);
    expect(trail.size).toBeLessThanOrEqual(DRAG_TRAIL.maxPoints);
    for (const s of trail.segments(end)) {
      expect(s.alpha).toBeLessThanOrEqual(DRAG_TRAIL.maxAlpha);
      expect(s.width).toBeLessThanOrEqual(DRAG_TRAIL.width.head);
    }
  });

  it('po przerwie w emisji nie łączy nowej smugi ze starą', () => {
    const trail = new DragTrail(DRAG_TRAIL);
    trail.update(true, 0, 0, 0);
    trail.update(true, 10, 0, FRAME);
    trail.update(false, 50, 0, 2 * FRAME);
    trail.update(true, 200, 0, 3 * FRAME);
    trail.update(true, 210, 0, 4 * FRAME);
    const segments = trail.segments(4 * FRAME);
    expect(segments).toHaveLength(2);
    expect(segments.every((s) => Math.abs(s.x2 - s.x1) <= 10)).toBe(true);
  });

  it('clear() usuwa smugę od razu', () => {
    const trail = new DragTrail(DRAG_TRAIL);
    walk(trail, 0, 8);
    trail.clear();
    expect(trail.size).toBe(0);
  });
});

describe('dragTrailActive', () => {
  it('smuga tylko w ruchu, na spowalniającym podłożu i poza dashem', () => {
    expect(dragTrailActive(true, false, 60, DRAG_TRAIL.minSpeed)).toBe(true);
    expect(dragTrailActive(false, false, 60, DRAG_TRAIL.minSpeed)).toBe(false);
    expect(dragTrailActive(true, true, 60, DRAG_TRAIL.minSpeed)).toBe(false);
    expect(dragTrailActive(true, false, 0, DRAG_TRAIL.minSpeed)).toBe(false);
  });
});

describe('showSlowTint — pajęczyna nie barwi postaci', () => {
  it('spowolnienie tylko z podłoża: bez barwy', () => {
    expect(showSlowTint(1000, -Infinity, 500)).toBe(false);
  });
  it('spowolnienie z innego źródła (kokon, trafienie) barwi jak dotąd, także na pajęczynie', () => {
    expect(showSlowTint(-Infinity, 1000, 500)).toBe(true);
    expect(showSlowTint(1000, 1000, 500)).toBe(true);
  });
  it('bez spowolnienia nic nie zmienia (decyduje statusTint)', () => {
    expect(showSlowTint(-Infinity, -Infinity, 500)).toBe(true);
  });
});
