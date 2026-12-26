import { describe, expect, it } from 'vitest';
import { COOP_CONFIG } from '@/config/coopConfig';
import { PAD_BUTTON } from '@/config/gamepadConfig';
import { CoopJoinReader } from '@/systems/coopDevices';
import { MenuCommand, PadGameplayReader, PadMenuReader, padMenuText, padText, type PadSnapshot } from '@/systems/gamepadInput';
import { PadNormalizer, cyclePadChoice, padLabels, padModel, parsePadChoice, type RawPad } from '@/systems/padLayout';

const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36';
const CHROME_LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36';
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0';

const LITE_SE_D = '8BitDo Lite SE (Vendor: 2dc8 Product: 5111)';
const LITE_SE_D_FIREFOX = '2dc8-5111-8BitDo Lite SE';
const SWITCH = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';

const buttonsWith = (length: number, ...pressed: number[]): number[] => Array.from({ length }, (_, i) => Number(pressed.includes(i)));
const pad = (id: string, buttons: number[], axes: number[], mapping = ''): RawPad => ({ id, mapping, buttons, axes });
const read = (raw: RawPad, userAgent: string, normalizer = new PadNormalizer()): PadSnapshot => normalizer.read(0, raw, userAgent);
const pressed = (snapshot: PadSnapshot): number[] => snapshot.buttons.flatMap((value, i) => (value >= 0.5 ? [i] : []));

/** Osie Windows: X, Y, Z, dwie puste po spustach, Rz i krzyżak pod nr 9 (puszczony > 1). */
const winAxes = (rightX = 0, rightY = 0, hat = 1.2857): number[] => [0, 0, rightX, -1, -1, rightY, 0, 0, 0, hat];

describe('rozpoznawanie pada (krok 260)', () => {
  it('czyta producenta i model z id Chrome i Firefoksa', () => {
    expect(padModel(LITE_SE_D)).toEqual({ vendor: '2dc8', product: '5111' });
    expect(padModel(LITE_SE_D_FIREFOX)).toEqual({ vendor: '2dc8', product: '5111' });
    expect(padModel('57e-2009-Pro Controller')).toEqual({ vendor: '057e', product: '2009' });
    expect(padModel('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBeNull();
  });

  it('Nintendo i 8BitDo mają inne napisy, Xbox i 8BitDo Ultimate — jak Xbox', () => {
    expect(padLabels(SWITCH)).toBe('nintendo');
    expect(padLabels(LITE_SE_D)).toBe('nintendo');
    expect(padLabels('8BitDo Ultimate C (STANDARD GAMEPAD Vendor: 2dc8 Product: 3106)')).toBe('xbox');
    expect(padLabels('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(padLabels('28de-11ff-Microsoft X-Box 360 pad 0')).toBe('xbox');
  });
});

describe('8BitDo w trybie D, układ nieznany przeglądarce', () => {
  it('ustawia przyciski według położenia', () => {
    const expected: readonly [number, number][] = [
      [0, PAD_BUTTON.B], // prawy (A)
      [1, PAD_BUTTON.A], // dolny (B)
      [3, PAD_BUTTON.Y], // górny (X)
      [4, PAD_BUTTON.X], // lewy (Y)
      [6, PAD_BUTTON.LB],
      [7, PAD_BUTTON.RB],
      [8, PAD_BUTTON.LT],
      [9, PAD_BUTTON.RT],
      [10, PAD_BUTTON.Back],
      [11, PAD_BUTTON.Start],
    ];
    for (const [raw, standard] of expected) {
      expect(pressed(read(pad(LITE_SE_D, buttonsWith(15, raw), winAxes()), CHROME_WIN))).toEqual([standard]);
    }
  });

  it('Windows: prawa gałka to osie 2 i 5, krzyżak to oś 9', () => {
    const snapshot = read(pad(LITE_SE_D, buttonsWith(15), winAxes(0.5, -0.75, -1)), CHROME_WIN);
    expect(snapshot.axes).toEqual([0, 0, 0.5, -0.75]);
    expect(pressed(snapshot)).toEqual([PAD_BUTTON.Up]);
    expect(pressed(read(pad(LITE_SE_D, buttonsWith(15), winAxes(0, 0, 3 / 7)), CHROME_WIN))).toEqual([PAD_BUTTON.Down, PAD_BUTTON.Left]);
    // Oś 9 równa 0 (nic jeszcze nie przyszło) i puszczona nie wciskają krzyżaka.
    expect(pressed(read(pad(LITE_SE_D, buttonsWith(15), winAxes(0, 0, 0)), CHROME_WIN))).toEqual([]);
    expect(pressed(read(pad(LITE_SE_D, buttonsWith(15), winAxes()), CHROME_WIN))).toEqual([]);
  });

  it('Linux: prawa gałka to osie 2 i 3, krzyżak to dwie ostatnie', () => {
    const snapshot = read(pad(LITE_SE_D, buttonsWith(15), [0, 0, 0.5, -0.75, -1, -1, 1, 0]), CHROME_LINUX);
    expect(snapshot.axes).toEqual([0, 0, 0.5, -0.75]);
    expect(pressed(snapshot)).toEqual([PAD_BUTTON.Right]);
  });

  it('lewy przycisk (Y na obudowie) to atak, dolny to dash', () => {
    const reader = new PadGameplayReader();
    const normalizer = new PadNormalizer();
    reader.read(read(pad(LITE_SE_D, buttonsWith(15), winAxes()), CHROME_WIN, normalizer));
    const input = reader.read(read(pad(LITE_SE_D, buttonsWith(15, 4, 1), winAxes()), CHROME_WIN, normalizer));
    expect(input).toMatchObject({ attack: true, dash: true, shoot: false, interact: false });
  });
});

describe('8BitDo w trybie D w Firefoksie na Linuksie (udaje układ standardowy)', () => {
  const firefox = (buttons: number[], axes = [0, 0, 0, 0, 0, 0, 0, 0]): RawPad => pad(LITE_SE_D_FIREFOX, buttons, axes, 'standard');

  it('zamienia prawy z dolnym', () => {
    expect(pressed(read(firefox(buttonsWith(17, 0)), FIREFOX_LINUX))).toEqual([PAD_BUTTON.B]);
    expect(pressed(read(firefox(buttonsWith(17, 1)), FIREFOX_LINUX))).toEqual([PAD_BUTTON.A]);
    expect(pressed(read(firefox(buttonsWith(17, 2)), FIREFOX_LINUX))).toEqual([PAD_BUTTON.X]);
  });

  it('spusty z wartością pośrednią to prawa gałka, a L2/R2 przychodzą osiami', () => {
    const normalizer = new PadNormalizer();
    const moved = buttonsWith(17);
    moved[6] = 0.5;
    moved[7] = 0.9;
    const snapshot = read(firefox(moved), FIREFOX_LINUX, normalizer);
    expect(snapshot.axes[2]).toBeCloseTo(0);
    expect(snapshot.axes[3]).toBeCloseTo(0.8);
    expect(pressed(snapshot)).toEqual([]);
    // Pełne wychylenie (równe 1) po rozpoznaniu dalej jest gałką, nie spustem.
    const full = read(firefox(buttonsWith(17, 6, 7)), FIREFOX_LINUX, normalizer);
    expect(full.axes.slice(2)).toEqual([1, 1]);
    expect(pressed(full)).toEqual([]);
    // Wciśnięte L2 (oś 7): atak z lewego spustu, gałka w poziomie nie czytana.
    const l2 = read(firefox(buttonsWith(17, 6), [0, 0, 0, 0, 0, 0, -1, 1]), FIREFOX_LINUX, normalizer);
    expect(pressed(l2)).toEqual([PAD_BUTTON.LT]);
    expect(l2.axes[2]).toBe(0);
  });

  it('pad bez gałki na spustach zostaje, jak był', () => {
    const snapshot = read(firefox(buttonsWith(17, 7), [0, 0, 0.3, 0]), FIREFOX_LINUX);
    expect(snapshot.axes).toEqual([0, 0, 0.3, 0]);
    expect(pressed(snapshot)).toEqual([PAD_BUTTON.RT]);
  });
});

describe('napisy Nintendo (tryb S i 8BitDo)', () => {
  const nintendo = (...down: number[]): PadSnapshot => read(pad(SWITCH, buttonsWith(17, ...down), [0, 0, 0, 0], 'standard'), CHROME_WIN);
  const commands = (button: number): MenuCommand[] => {
    const reader = new PadMenuReader();
    reader.read(nintendo(), 0);
    return reader.read(nintendo(button), 16);
  };

  it('w menu zatwierdza przycisk z napisem A (prawy), cofa B (dolny), Y to lewy', () => {
    expect(commands(PAD_BUTTON.B)).toEqual([MenuCommand.Confirm]);
    expect(commands(PAD_BUTTON.A)).toEqual([MenuCommand.Back]);
    expect(commands(PAD_BUTTON.X)).toEqual([MenuCommand.Alt]);
    expect(commands(PAD_BUTTON.Start)).toEqual([MenuCommand.Pause]);
  });

  it('w co-opie dołącza przycisk z napisem A, wychodzi B', () => {
    const reader = new CoopJoinReader({ join: COOP_CONFIG.joinButtons, leave: COOP_CONFIG.leaveButtons });
    const frame = (snapshot: PadSnapshot) => ({ pads: [{ index: 0, snapshot }], keyboardJoin: false, keyboardLeave: false });
    reader.read(frame(nintendo()));
    expect(reader.read(frame(nintendo(PAD_BUTTON.B))).map((r) => r.action)).toEqual(['join']);
    expect(reader.read(frame(nintendo(PAD_BUTTON.A))).map((r) => r.action)).toEqual(['leave']);
  });

  it('napisy o walce nazywają przyciski jak na obudowie', () => {
    expect(padText('X / RT — atak · B / LT — strzał', 'nintendo')).toBe('Y / RT — atak · A / LT — strzał');
    expect(padText('RB — ultimate · A — dash · Y — kapliczka', 'nintendo')).toBe('RB — ultimate · B — dash · X — kapliczka');
    expect(padText('GAŁA A DASH', 'nintendo')).toBe('GAŁA B DASH');
    expect(padText('X / RT — atak', 'xbox')).toBe('X / RT — atak');
  });
});

describe('pady PlayStation i wybór pada (krok 262)', () => {
  it('rozpoznaje DualShock i DualSense w Chrome i Firefoksie', () => {
    expect(padLabels('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padLabels('054c-09cc-Wireless Controller')).toBe('playstation');
  });

  it('nazywa przyciski symbolami, spusty i Start po swojemu', () => {
    expect(padText('X / RT — atak · B / LT — strzał', 'playstation')).toBe('□ / R2 — atak · ○ / L2 — strzał');
    expect(padText('RB — ultimate · A — dash · Y — E · Start — pauza', 'playstation')).toBe('R1 — ultimate · ✖ — dash · △ — E · OPTIONS — pauza');
    expect(padMenuText('KRZYŻAK  WYBÓR · A — OK · B / START — wznów', 'playstation')).toBe('KRZYŻAK  WYBÓR · ✖ — OK · ○ / OPTIONS — wznów');
    expect(padMenuText('A — OK · B — WRÓĆ', 'nintendo')).toBe('A — OK · B — WRÓĆ');
  });

  it('pamięta wybór i przełącza w kółko', () => {
    expect(parsePadChoice(null)).toBe('auto');
    expect(parsePadChoice('playstation')).toBe('playstation');
    expect(parsePadChoice('coś innego')).toBe('auto');
    expect(cyclePadChoice('auto', 1)).toBe('xbox');
    expect(cyclePadChoice('auto', -1)).toBe('nintendo');
    expect(cyclePadChoice('nintendo', 1)).toBe('auto');
  });
});
