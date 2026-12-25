import { describe, expect, it } from 'vitest';
import { INPUT_HINTS, PAD_ACTIVITY_THRESHOLD } from '@/config/inputHintConfig';
import { attackInputLabel, attackLine, hintDevice, hintFor, looksLikeSteamDeck, padActive } from '@/systems/inputHints';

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

describe('Steam Deck w trybie pulpitu (krok 254)', () => {
  const deck = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0', screenWidth: 1280, screenHeight: 800 };

  it('rozpoznaje Linuksa z ekranem Decka, nic innego', () => {
    expect(looksLikeSteamDeck(deck)).toBe(true);
    expect(looksLikeSteamDeck({ ...deck, screenWidth: 800, screenHeight: 1280 })).toBe(true);
    expect(looksLikeSteamDeck({ ...deck, screenWidth: 1920, screenHeight: 1080 })).toBe(false);
    expect(looksLikeSteamDeck({ ...deck, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe(false);
    expect(looksLikeSteamDeck({ ...deck, userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile' })).toBe(false);
  });

  it('podpisy pauzy i końca runu na padzie nie odsyłają do klawiszy', () => {
    for (const text of [INPUT_HINTS.pauseMain, INPUT_HINTS.pauseSub, INPUT_HINTS.pauseSettings, INPUT_HINTS.deathPrompt, INPUT_HINTS.deathPromptArenas, INPUT_HINTS.deathPromptFloor, INPUT_HINTS.deathName]) {
      expect(text.pad).not.toMatch(/ENTER|ESC|R \/|Enter|Esc/);
      expect(text.pad).toContain('A');
    }
  });
});
