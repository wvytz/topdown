import { describe, expect, it } from 'vitest';
import { GAMEPAD_CONFIG, PAD_AXIS, PAD_BUTTON } from '@/config/gamepadConfig';
import {
  ButtonEdges,
  MenuCommand,
  PadGameplayReader,
  PadMenuReader,
  combineMovement,
  menuCommandFromKey,
  pickActivePad,
  orderedButtons,
  PadAimTracker,
  stickVector,
  type PadSnapshot,
} from '@/systems/gamepadInput';

/** Migawka pada: wciśnięte przyciski (wartość 1 albo podana) i wychylenia osi. */
function pad(buttons: Partial<Record<number, number>> = {}, axes: Partial<Record<number, number>> = {}): PadSnapshot {
  return {
    buttons: Array.from({ length: 17 }, (_, i) => buttons[i] ?? 0),
    axes: Array.from({ length: 4 }, (_, i) => axes[i] ?? 0),
  };
}

describe('stickVector', () => {
  it('martwa strefa zeruje drobne wychylenie', () => {
    expect(stickVector(0.1, 0.1, 0.2)).toEqual({ x: 0, y: 0 });
  });

  it('poza strefą skaluje od zera do 1 i zachowuje kierunek', () => {
    const half = stickVector(0.6, 0, 0.2);
    expect(half.x).toBeCloseTo(0.5);
    expect(half.y).toBe(0);
    const full = stickVector(0, -1, 0.2);
    expect(full.y).toBeCloseTo(-1);
  });

  it('nigdy nie przekracza długości 1 (pady potrafią dać ukos > 1)', () => {
    const v = stickVector(1, 1, 0.2);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });
});

describe('ButtonEdges', () => {
  it('pierwsza klatka tylko zapamiętuje stan — trzymany przycisk się nie liczy', () => {
    const edges = new ButtonEdges();
    expect(edges.update([true, false])).toEqual(new Set());
    expect(edges.update([true, false])).toEqual(new Set());
    expect(edges.update([false, false])).toEqual(new Set());
    expect(edges.update([true, true])).toEqual(new Set([0, 1]));
  });

  it('po resecie (pad odłączony) znów zaczyna od zapamiętania stanu', () => {
    const edges = new ButtonEdges();
    edges.update([false]);
    edges.reset();
    expect(edges.update([true])).toEqual(new Set());
  });
});

describe('PadGameplayReader', () => {
  it('bez pada nic nie zwraca', () => {
    expect(new PadGameplayReader().read(null)).toBeNull();
  });

  it('lewa gałka to ruch, krzyżak ma pierwszeństwo', () => {
    const reader = new PadGameplayReader();
    expect(reader.read(pad({}, { [PAD_AXIS.leftX]: 1 }))!.move.x).toBeCloseTo(1);
    expect(reader.read(pad({ [PAD_BUTTON.Up]: 1 }, { [PAD_AXIS.leftX]: 1 }))!.move).toEqual({ x: 0, y: -1 });
  });

  it('prawa gałka daje jednostkowy kierunek celowania, w martwej strefie null', () => {
    const reader = new PadGameplayReader();
    expect(reader.read(pad({}, { [PAD_AXIS.rightX]: 0.1 }))!.aim).toBeNull();
    const aim = reader.read(pad({}, { [PAD_AXIS.rightX]: -0.5, [PAD_AXIS.rightY]: 0.5 }))!.aim!;
    expect(Math.hypot(aim.x, aim.y)).toBeCloseTo(1);
    expect(aim.x).toBeLessThan(0);
  });

  it('spusty są analogowe: liczą się od progu', () => {
    const reader = new PadGameplayReader();
    const below = GAMEPAD_CONFIG.pressThreshold / 2;
    expect(reader.read(pad({ [PAD_BUTTON.RT]: below }))!.attack).toBe(false);
    expect(reader.read(pad({ [PAD_BUTTON.RT]: 0.5, [PAD_BUTTON.LT]: 0.5 }))).toMatchObject({ attack: true, shoot: true });
  });

  it('krok 114: X — atak, B — drugi atak, Y — E, RB — ultimate; górne przyciski nie strzelają', () => {
    const reader = new PadGameplayReader();
    reader.read(pad());
    expect(reader.read(pad({ [PAD_BUTTON.X]: 1, [PAD_BUTTON.B]: 1 }))).toMatchObject({ attack: true, shoot: true, interact: false });
    reader.read(pad());
    expect(reader.read(pad({ [PAD_BUTTON.Y]: 1, [PAD_BUTTON.RB]: 1 }))).toMatchObject({ attack: false, shoot: false, interact: true, ultimate: true });
    expect(reader.read(pad({ [PAD_BUTTON.LB]: 1 }))).toMatchObject({ shoot: false, dash: true });
  });

  it('dash i interakcja są jednorazowe, a A trzymane przy starcie piętra nie robi dasha', () => {
    const reader = new PadGameplayReader();
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1 }))!.dash).toBe(false);
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1 }))!.dash).toBe(false);
    reader.read(pad());
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1, [PAD_BUTTON.Y]: 1 }))).toMatchObject({ dash: true, interact: true });
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1, [PAD_BUTTON.Y]: 1 }))).toMatchObject({ dash: false, interact: false });
  });
});

describe('PadAimTracker', () => {
  const origin = { x: 0, y: 0 };
  const { stickHoldMs, autoAimRange } = GAMEPAD_CONFIG.aim;
  const input = (over: Partial<Parameters<PadAimTracker['update']>[0]>) => ({
    stick: null,
    move: { x: 0, y: 0 },
    attacking: false,
    origin,
    targets: [],
    now: 0,
    ...over,
  });

  it('prawa gałka wygrywa z ruchem', () => {
    const aim = new PadAimTracker();
    expect(aim.update(input({ stick: { x: 1, y: 0 }, move: { x: -1, y: 0 } }))).toEqual({ x: 1, y: 0 });
  });

  it('gałka lekko dociąga do wroga w wąskim stożku, ale nie do wroga z boku', () => {
    const aim = new PadAimTracker();
    const near = aim.update(input({ stick: { x: 1, y: 0 }, targets: [{ x: 100, y: 10, radius: 6 }] }));
    expect(near.y).toBeGreaterThan(0);
    const side = aim.update(input({ stick: { x: 1, y: 0 }, targets: [{ x: 0, y: 100, radius: 6 }] }));
    expect(side).toEqual({ x: 1, y: 0 });
  });

  it('po puszczeniu gałki jej kierunek chwilę zostaje, potem cel idzie za ruchem', () => {
    const aim = new PadAimTracker();
    aim.update(input({ stick: { x: 0, y: -1 }, now: 1000 }));
    expect(aim.update(input({ move: { x: 1, y: 0 }, now: 1000 + stickHoldMs - 1 }))).toEqual({ x: 0, y: -1 });
    expect(aim.update(input({ move: { x: 1, y: 0 }, now: 1000 + stickHoldMs }))).toEqual({ x: 1, y: 0 });
  });

  it('bohater stoi bez gałki — zostaje ostatni kierunek', () => {
    const aim = new PadAimTracker();
    aim.update(input({ move: { x: 0, y: 1 } }));
    expect(aim.update(input({}))).toEqual({ x: 0, y: 1 });
  });

  it('atak bez gałki celuje sam: najpierw wróg przed bohaterem, nie najbliższy za plecami', () => {
    const aim = new PadAimTracker();
    const targets = [
      { x: -40, y: 0, radius: 6 },
      { x: 150, y: 60, radius: 6 },
    ];
    const dir = aim.update(input({ move: { x: 1, y: 0 }, attacking: true, targets }));
    expect(dir.x).toBeGreaterThan(0);
    expect(dir.y).toBeGreaterThan(0);
  });

  it('przed bohaterem pusto — atak celuje w najbliższego wroga w zasięgu', () => {
    const aim = new PadAimTracker();
    const dir = aim.update(input({ move: { x: 1, y: 0 }, attacking: true, targets: [{ x: -50, y: 0, radius: 6 }] }));
    expect(dir).toEqual({ x: -1, y: 0 });
    const far = new PadAimTracker().update(
      input({ move: { x: 1, y: 0 }, attacking: true, targets: [{ x: -(autoAimRange + 50), y: 0, radius: 6 }] }),
    );
    expect(far).toEqual({ x: 1, y: 0 });
  });
});

describe('combineMovement', () => {
  it('sumuje klawiaturę i pad, ograniczając osie', () => {
    expect(combineMovement({ x: 1, y: 0 }, { x: 0.5, y: -0.5 })).toEqual({ x: 1, y: -0.5 });
  });
});

describe('menuCommandFromKey', () => {
  it('strzałki, WASD, Enter/Spacja, Esc/Backspace i X/Delete', () => {
    expect(menuCommandFromKey('ArrowUp')).toBe(MenuCommand.Up);
    expect(menuCommandFromKey('s')).toBe(MenuCommand.Down);
    expect(menuCommandFromKey('A')).toBe(MenuCommand.Left);
    expect(menuCommandFromKey('ArrowRight')).toBe(MenuCommand.Right);
    expect(menuCommandFromKey('Enter')).toBe(MenuCommand.Confirm);
    // Krok 130: spacja to dash — w menu nic nie zatwierdza.
    expect(menuCommandFromKey(' ')).toBeNull();
    expect(menuCommandFromKey('Backspace')).toBe(MenuCommand.Back);
    expect(menuCommandFromKey('Delete')).toBe(MenuCommand.Alt);
    expect(menuCommandFromKey('1')).toBeNull();
  });
});

describe('PadMenuReader', () => {
  const { repeatDelayMs, repeatIntervalMs } = GAMEPAD_CONFIG.menu;

  it('A, B, Y i Start dają komendy na zboczu', () => {
    const reader = new PadMenuReader();
    reader.read(pad(), 0);
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1 }), 16)).toEqual([MenuCommand.Confirm]);
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1 }), 32)).toEqual([]);
    expect(reader.read(pad({ [PAD_BUTTON.B]: 1, [PAD_BUTTON.Y]: 1, [PAD_BUTTON.Start]: 1 }), 48)).toEqual([
      MenuCommand.Back,
      MenuCommand.Alt,
      MenuCommand.Pause,
    ]);
  });

  it('przycisk trzymany przy wejściu na ekran nie działa', () => {
    const reader = new PadMenuReader();
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1 }), 0)).toEqual([]);
    expect(reader.read(pad({ [PAD_BUTTON.A]: 1 }), 16)).toEqual([]);
  });

  it('kierunek: od razu, potem powtarzanie przy przytrzymaniu', () => {
    const reader = new PadMenuReader();
    reader.read(pad(), 0);
    const down = pad({ [PAD_BUTTON.Down]: 1 });
    expect(reader.read(down, 100)).toEqual([MenuCommand.Down]);
    expect(reader.read(down, 100 + repeatDelayMs - 1)).toEqual([]);
    expect(reader.read(down, 100 + repeatDelayMs)).toEqual([MenuCommand.Down]);
    expect(reader.read(down, 100 + repeatDelayMs + repeatIntervalMs)).toEqual([MenuCommand.Down]);
  });

  it('gałka działa jak krzyżak po przeważającej osi, dopiero od progu', () => {
    const reader = new PadMenuReader();
    reader.read(pad(), 0);
    expect(reader.read(pad({}, { [PAD_AXIS.leftX]: 0.3 }), 16)).toEqual([]);
    expect(reader.read(pad({}, { [PAD_AXIS.leftX]: -0.9, [PAD_AXIS.leftY]: 0.5 }), 32)).toEqual([MenuCommand.Left]);
  });

  it('kierunek trzymany przy wejściu na ekran działa dopiero po puszczeniu', () => {
    const reader = new PadMenuReader();
    const up = pad({ [PAD_BUTTON.Up]: 1 });
    expect(reader.read(up, 0)).toEqual([]);
    expect(reader.read(up, 10_000)).toEqual([]);
    reader.read(pad(), 10_016);
    expect(reader.read(up, 10_032)).toEqual([MenuCommand.Up]);
  });
});

describe('pickActivePad — kilka padów naraz (krok 254: pad Xbox obok Steam Decka)', () => {
  const idle = { buttons: [0, 0], axes: [0.1, 0, 0, 0] };
  const pressed = { buttons: [1, 0], axes: [0, 0, 0, 0] };
  const pushed = { buttons: [0, 0], axes: [0, -0.9, 0, 0] };
  const pads = (a: typeof idle, b: typeof idle) => [
    { index: 0, snapshot: a },
    { index: 1, snapshot: b },
  ];

  it('bez padów — żaden, na starcie — pierwszy', () => {
    expect(pickActivePad(null, [])).toBeNull();
    expect(pickActivePad(null, pads(idle, idle))).toBe(0);
  });

  it('przechodzi na ten, który gracz rusza, i zostaje na nim po puszczeniu', () => {
    expect(pickActivePad(0, pads(idle, pressed))).toBe(1);
    expect(pickActivePad(0, pads(idle, pushed))).toBe(1);
    expect(pickActivePad(1, pads(idle, idle))).toBe(1);
  });

  it('drugi pad nie zabiera gry, dopóki pierwszy działa; po odłączeniu gra przechodzi dalej', () => {
    expect(pickActivePad(0, pads(pressed, pressed))).toBe(0);
    expect(pickActivePad(1, [{ index: 0, snapshot: idle }])).toBe(0);
  });
});

describe('orderedButtons — X i Y na Steam Decku w Firefoksie (krok 256)', () => {
  const firefoxDeck = 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0';
  // Fizyczne X przychodzi pod numerem Y (3).
  const pressedX = [0, 0, 0, 1];

  it('wirtualny pad Steama i Deck: X na obudowie znów jest X', () => {
    expect(orderedButtons(pressedX, '28de-11ff-Microsoft X-Box 360 pad 0', firefoxDeck)).toEqual([0, 0, 1, 0]);
    expect(orderedButtons(pressedX, '28de-1205-Steam Deck', firefoxDeck)).toEqual([0, 0, 1, 0]);
  });

  it('pad Xbox, Windows i inne przeglądarki zostają bez zmian', () => {
    expect(orderedButtons(pressedX, '045e-02ea-Microsoft X-Box One S pad', firefoxDeck)).toEqual(pressedX);
    expect(orderedButtons(pressedX, '28de-11ff-pad', 'Mozilla/5.0 (Windows NT 10.0; rv:146.0) Gecko/20100101 Firefox/146.0')).toEqual(pressedX);
    expect(orderedButtons(pressedX, 'Microsoft X-Box 360 pad 0 (STANDARD GAMEPAD Vendor: 28de Product: 11ff)', 'Mozilla/5.0 (X11; Linux x86_64) Chrome/146.0 Safari/537.36')).toEqual(pressedX);
  });
});
