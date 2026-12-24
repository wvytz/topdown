import { describe, expect, it } from 'vitest';
import { areaInView } from '@/systems/viewCull';

const view = { x: 100, y: 100, width: 600, height: 340 };

describe('areaInView', () => {
  it('pokój w kadrze i na jego brzegu jest rysowany', () => {
    expect(areaInView({ x: 200, y: 200, width: 100, height: 100 }, view, 0)).toBe(true);
    expect(areaInView({ x: 690, y: 100, width: 100, height: 100 }, view, 0)).toBe(true);
  });

  it('pokój daleko poza kadrem nie, chyba że mieści się w zapasie', () => {
    const room = { x: 800, y: 100, width: 100, height: 100 };
    expect(areaInView(room, view, 0)).toBe(false);
    expect(areaInView(room, view, 128)).toBe(true);
    expect(areaInView({ x: 200, y: 900, width: 100, height: 100 }, view, 128)).toBe(false);
  });
});
