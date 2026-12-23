import { describe, expect, it } from 'vitest';
import { TOUCH_ARCADE } from '@/config/touchConfig';
import { arcadeBreakableReach, arcadeFocus, arcadeReach, type ArcadeRanges } from '@/systems/arcadeAttack';

const ORIGIN = { x: 0, y: 0 };
const RANGES: ArcadeRanges = { focus: 280, attack: 50, breakable: 50, stickiness: 24, matchRadius: 32 };
const CLEAR = (): boolean => true;
const at = (x: number, y = 0, radius = 10) => ({ x, y, radius });

describe('arcadeReach — zasięg ataku lecącego samemu', () => {
  it('miecz tylko tam, gdzie cios sięgnie; kule i strzały z dystansu', () => {
    expect(arcadeReach('melee', 52)).toBe(52 - TOUCH_ARCADE.meleeMargin);
    expect(arcadeReach('sorcery', 52)).toBe(TOUCH_ARCADE.sorceryRange);
    expect(arcadeReach('archery', 52)).toBe(TOUCH_ARCADE.archeryRange);
    expect(arcadeBreakableReach(250)).toBe(TOUCH_ARCADE.breakableRange);
    expect(arcadeBreakableReach(50)).toBe(50);
  });
});

describe('arcadeFocus — cel i atak w trybie arcade', () => {
  it('wróg poza zasięgiem broni ma pierścień, ale bez ataku (pudło zbijałoby Passę)', () => {
    expect(arcadeFocus(ORIGIN, [at(120)], [], null, RANGES, CLEAR)).toEqual({ target: at(120), attack: false });
  });

  it('w zasięgu atakuje', () => {
    expect(arcadeFocus(ORIGIN, [at(55)], [], null, RANGES, CLEAR)?.attack).toBe(true);
  });

  it('nie wybiera wroga za ścianą', () => {
    expect(arcadeFocus(ORIGIN, [at(40)], [], null, RANGES, () => false)).toBeNull();
  });

  it('trzyma cel, aż inny będzie wyraźnie bliżej', () => {
    const held = arcadeFocus(ORIGIN, [at(101), at(-90)], [], { x: 100, y: 0 }, RANGES, CLEAR);
    expect(held?.target.x).toBe(101);
    const switched = arcadeFocus(ORIGIN, [at(101), at(-60)], [], { x: 100, y: 0 }, RANGES, CLEAR);
    expect(switched?.target.x).toBe(-60);
  });

  it('zmienia cel od razu, gdy tylko ten drugi jest w zasięgu ciosu', () => {
    const focus = arcadeFocus(ORIGIN, [at(70), at(-55)], [], { x: 70, y: 0 }, RANGES, CLEAR);
    expect(focus).toEqual({ target: at(-55), attack: true });
  });

  it('urnę obok rozbija tylko, gdy żaden wróg nie jest w zasięgu', () => {
    const urn = at(0, 30, 8);
    expect(arcadeFocus(ORIGIN, [at(200)], [urn], null, RANGES, CLEAR)).toEqual({ target: urn, attack: true });
    expect(arcadeFocus(ORIGIN, [at(40)], [urn], null, RANGES, CLEAR)?.target.x).toBe(40);
  });
});
