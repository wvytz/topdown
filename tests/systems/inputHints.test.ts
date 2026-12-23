import { describe, expect, it } from 'vitest';
import { INPUT_HINTS, PAD_ACTIVITY_THRESHOLD } from '@/config/inputHintConfig';
import { attackInputLabel, attackLine, hintDevice, hintFor, padActive } from '@/systems/inputHints';

describe('podpowiedzi zależne od urządzenia (krok U9c)', () => {
  it('pad liczy się, gdy przycisk albo gałka przekroczy próg', () => {
    expect(padActive(null, PAD_ACTIVITY_THRESHOLD)).toBe(false);
    expect(padActive({ buttons: [0, 0.1], axes: [0.2, -0.3] }, PAD_ACTIVITY_THRESHOLD)).toBe(false);
    expect(padActive({ buttons: [1], axes: [] }, PAD_ACTIVITY_THRESHOLD)).toBe(true);
    expect(padActive({ buttons: [], axes: [0, -0.9] }, PAD_ACTIVITY_THRESHOLD)).toBe(true);
  });

  it('telefon zawsze dotyk, PC — ostatnio użyte urządzenie', () => {
    expect(hintDevice(true, 'pad')).toBe('touch');
    expect(hintDevice(false, 'pad')).toBe('pad');
    expect(hintDevice(false, 'keyboard')).toBe('keyboard');
  });

  it('każdy napis ma wersję dla klawiatury, pada i dotyku', () => {
    expect(hintFor(INPUT_HINTS.menuMain, 'pad')).toContain('A — OK');
    expect(hintFor(INPUT_HINTS.pressInteract, 'touch')).toBe('Stuknij E');
    for (const text of [INPUT_HINTS.menuMain, INPUT_HINTS.menuSub, INPUT_HINTS.menuFloor, INPUT_HINTS.heroSelect, INPUT_HINTS.slotDelete]) {
      for (const device of ['keyboard', 'pad', 'touch'] as const) expect(text[device].length).toBeGreaterThan(0);
    }
  });
});

describe('attackInputLabel — opis ataków na telefonie (krok 227)', () => {
  it('PC zostawia klawisze, telefon podaje nazwy przycisków', () => {
    expect(attackInputLabel('LPM', 'melee', 'keyboard', true)).toBe('LPM');
    expect(attackInputLabel('LPM', 'melee', 'touch', true)).toBe('AUTO');
    expect(attackInputLabel('LPM', 'archery', 'touch', false)).toBe('ŁUK');
    expect(attackInputLabel('PPM', 'sorcery', 'touch', true)).toBe('WYRWA');
    expect(attackInputLabel('R', 'archery', 'touch', true)).toBe('TOTEM');
  });

  it('nie powtarza nazwy przycisku, gdy opis sam się od niej zaczyna', () => {
    expect(attackLine('R', 'Totem: wabik', 'archery', 'touch', true)).toBe('Totem: wabik');
    expect(attackLine('R', 'Totem: wabik', 'archery', 'keyboard', true)).toBe('R — Totem: wabik');
  });
});
