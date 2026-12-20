import { describe, expect, it } from 'vitest';
import { PressBuffer } from '@/systems/PressBuffer';

describe('PressBuffer', () => {
  it('wciśnięcie czeka na odczyt i jest zużywane przez pierwszy odczyt', () => {
    const b = new PressBuffer();
    b.press(32, 1000);
    expect(b.consume(32, 1030, 150)).toBe(true);
    expect(b.consume(32, 1031, 150)).toBe(false);
  });

  it('stare wciśnięcie (np. z pauzy) wygasa i też jest zużywane', () => {
    const b = new PressBuffer();
    b.press(32, 1000);
    expect(b.consume(32, 5000, 150)).toBe(false);
    expect(b.consume(32, 5001, 150)).toBe(false);
  });

  it('klawisze są niezależne, a clear czyści wszystko', () => {
    const b = new PressBuffer();
    b.press(32, 10);
    b.press(69, 10);
    expect(b.consume(69, 20, 150)).toBe(true);
    b.clear();
    expect(b.consume(32, 20, 150)).toBe(false);
  });
});
