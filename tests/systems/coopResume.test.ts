import { describe, expect, it } from 'vitest';
import { BOT_DEVICES, DEFAULT_COOP_DEVICES, KEYBOARD_MOUSE, SOLO_DEVICES, devicesFor, padDevice } from '@/systems/coopDevices';
import { CoopLobby } from '@/systems/coopLobby';
import { resumableDevices } from '@/systems/coopResume';

describe('resumableDevices (krok 263)', () => {
  const padAndKeyboard = [devicesFor(padDevice(0)), devicesFor(KEYBOARD_MOUSE)];

  it('oddaje urządzenia z ostatniej gry, w tej samej kolejności', () => {
    expect(resumableDevices(padAndKeyboard, [0])).toBe(padAndKeyboard);
  });

  it('bez pamięci ostatniej gry albo bez któregoś pada — trzeba dołączyć od nowa', () => {
    expect(resumableDevices(undefined, [0])).toBeNull();
    expect(resumableDevices(padAndKeyboard, [])).toBeNull();
    expect(resumableDevices([devicesFor(padDevice(0)), devicesFor(padDevice(1))], [1])).toBeNull();
  });

  it('nie bierze urządzeń runu z botem; tryb testowy z dowolnym padem przechodzi', () => {
    expect(resumableDevices([SOLO_DEVICES, BOT_DEVICES], [0])).toBeNull();
    expect(resumableDevices(DEFAULT_COOP_DEVICES, [])).toBe(DEFAULT_COOP_DEVICES);
  });
});

describe('CoopLobby.devicesByHero (krok 263)', () => {
  it('P1 to ten, kto wybrał bohatera P1, choćby dołączył drugi', () => {
    const lobby = new CoopLobby(2, 2);
    lobby.join(KEYBOARD_MOUSE, 1);
    lobby.join(padDevice(0), 0);
    expect(lobby.devicesByHero()).toEqual([devicesFor(padDevice(0)), devicesFor(KEYBOARD_MOUSE)]);
    expect(lobby.playerDevices()).toEqual([devicesFor(KEYBOARD_MOUSE), devicesFor(padDevice(0))]);
  });
});
