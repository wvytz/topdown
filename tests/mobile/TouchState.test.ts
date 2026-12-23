import { describe, expect, it } from 'vitest';
import { TouchState } from '@/mobile/TouchState';

describe('TouchState — ostrzał automatyczny łucznika (krok U12c)', () => {
  it('startuje wyłączony, a puszczenie wszystkiego (pauza, śmierć, nowe piętro) go wyłącza', () => {
    const state = new TouchState();
    expect(state.fireLock).toBe(false);
    state.fireLock = true;
    state.release();
    expect(state.fireLock).toBe(false);
  });
});

describe('TouchState — strzał z machnięcia (krok 227)', () => {
  it('niesie kierunek do jednego odczytu', () => {
    const state = new TouchState();
    state.queueShot({ x: 0, y: -1 });
    expect(state.consumeTaps()).toMatchObject({ shot: true, flickAim: { x: 0, y: -1 } });
    expect(state.consumeTaps()).toMatchObject({ shot: false, flickAim: null });
  });
});
