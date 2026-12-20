import { describe, expect, it } from 'vitest';
import { InputTrace } from '@/systems/InputTrace';

describe('InputTrace', () => {
  it('śledzi wciśnięte klawisze i rekord naraz', () => {
    const t = new InputTrace();
    t.down('ArrowLeft', 1000);
    t.down('ArrowUp', 1010);
    t.down('Space', 1020);
    expect(t.held()).toEqual(['ArrowLeft', 'ArrowUp', 'Space']);
    expect(t.record()).toBe(3);
    t.up('ArrowLeft', 1100);
    expect(t.held()).toEqual(['ArrowUp', 'Space']);
    expect(t.record()).toBe(3);
  });

  it('auto-repeat nie dubluje klawisza, a czasy liczy od pierwszego zdarzenia', () => {
    const t = new InputTrace();
    t.down('KeyA', 500);
    t.down('KeyA', 530, true);
    expect(t.held()).toEqual(['KeyA']);
    expect(t.log().map((e) => e.at)).toEqual([0, 30]);
    expect(t.log()[1]?.repeat).toBe(true);
  });

  it('utrata fokusu czyści klawisze, dziennik ma ograniczoną długość', () => {
    const t = new InputTrace(3);
    t.down('KeyA', 0);
    t.down('KeyD', 1);
    t.blur(2);
    expect(t.held()).toEqual([]);
    t.down('KeyW', 3);
    expect(t.log()).toHaveLength(3);
  });
});
