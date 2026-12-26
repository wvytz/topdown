import { EIGHTBITDO_FIREFOX_LINUX, EIGHTBITDO_RAW, PAD_AXIS, PAD_BUTTON, PAD_CHOICES, PAD_MODELS } from '@/config/gamepadConfig';
import { orderedButtons, type PadLabels, type PadSnapshot } from '@/systems/gamepadInput';

/**
 * Układ pada (krok 260) — czysta logika: z tego, co podaje przeglądarka, robi migawkę w układzie standardowym.
 * Położenie przycisków jest zawsze to samo (lewy — atak, dolny — dash), różnią się tylko napisy na obudowie.
 */

/** To, co o padzie mówi przeglądarka. */
export interface RawPad {
  readonly id: string;
  readonly mapping: string;
  readonly buttons: readonly number[];
  readonly axes: readonly number[];
}

export interface PadModel {
  readonly vendor: string;
  readonly product: string;
}

/** Producent i model z id pada: Chrome „… (… Vendor: 2dc8 Product: 5111)”, Firefox „2dc8-5111-nazwa”. */
export function padModel(id: string): PadModel | null {
  const match = /Vendor: ([0-9a-f]{4}) Product: ([0-9a-f]{4})/i.exec(id) ?? /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i.exec(id);
  if (!match) return null;
  const hex = (value: string): string => value.toLowerCase().padStart(4, '0');
  return { vendor: hex(match[1]!), product: hex(match[2]!) };
}

const xboxLabelled8BitDo = (model: PadModel): boolean => (PAD_MODELS.eightBitDoXboxLabels as readonly string[]).includes(model.product);

/** Wybór z ustawień (krok 262): rozpoznawanie samo albo wymuszone napisy. */
export type PadChoice = (typeof PAD_CHOICES)[number];

export const parsePadChoice = (stored: string | null): PadChoice => PAD_CHOICES.find((choice) => choice === stored) ?? 'auto';

export function cyclePadChoice(current: PadChoice, step: 1 | -1): PadChoice {
  return PAD_CHOICES[(PAD_CHOICES.indexOf(current) + step + PAD_CHOICES.length) % PAD_CHOICES.length]!;
}

export function padLabels(id: string): PadLabels {
  const model = padModel(id);
  if (model?.vendor === PAD_MODELS.nintendoVendor) return 'nintendo';
  if (model?.vendor === PAD_MODELS.sonyVendor) return 'playstation';
  return model?.vendor === PAD_MODELS.eightBitDoVendor && !xboxLabelled8BitDo(model) ? 'nintendo' : 'xbox';
}

const isLinux = (userAgent: string): boolean => /Linux/.test(userAgent) && !/Android/.test(userAgent);

/** Kierunki krzyżaka z jednej osi (osiem kroków od -1 do 1, od góry zgodnie z zegarem); inna wartość — puszczony. */
function hatAxis(value: number | undefined): { x: number; y: number } {
  const step = value === undefined ? Number.NaN : (value + 1) * 3.5;
  const index = Math.round(step);
  if (!(Math.abs(step - index) < 0.2) || index < 0 || index > 7) return { x: 0, y: 0 };
  return { x: [0, 1, 1, 1, 0, -1, -1, -1][index]!, y: [-1, -1, 0, 1, 1, 1, 0, -1][index]! };
}

/** 8BitDo w trybie D, którego układu przeglądarka nie zna (`mapping` inne niż „standard”). */
function rawEightBitDo(pad: RawPad, linux: boolean): { buttons: number[]; axes: number[] } {
  const buttons: number[] = Array<number>(PAD_BUTTON.Right + 2).fill(0);
  for (const [standard, raw] of Object.entries(EIGHTBITDO_RAW.buttons)) buttons[Number(standard)] = pad.buttons[raw] ?? 0;
  const layout = linux ? EIGHTBITDO_RAW.linux : EIGHTBITDO_RAW.other;
  let hat = { x: 0, y: 0 };
  if (!linux) hat = hatAxis(pad.axes[EIGHTBITDO_RAW.other.hat]);
  else if (pad.axes.length >= EIGHTBITDO_RAW.linux.minAxesWithHat) hat = { x: pad.axes[pad.axes.length - 2]!, y: pad.axes[pad.axes.length - 1]! };
  buttons[PAD_BUTTON.Up] = Number(hat.y < -0.5);
  buttons[PAD_BUTTON.Down] = Number(hat.y > 0.5);
  buttons[PAD_BUTTON.Left] = Number(hat.x < -0.5);
  buttons[PAD_BUTTON.Right] = Number(hat.x > 0.5);
  const axis = (index: number): number => pad.axes[index] ?? 0;
  return { buttons, axes: [axis(PAD_AXIS.leftX), axis(PAD_AXIS.leftY), axis(layout.rightX), axis(layout.rightY)] };
}

export class PadNormalizer {
  /** Które „spusty” pokazały wartość pośrednią, czyli są w rzeczywistości osiami prawej gałki. */
  private readonly stickButtons = new Set<string>();

  read(index: number, pad: RawPad, userAgent: string): PadSnapshot {
    const labels = padLabels(pad.id);
    const model = padModel(pad.id);
    if (model?.vendor === PAD_MODELS.eightBitDoVendor) {
      if (pad.mapping !== 'standard') return { ...rawEightBitDo(pad, isLinux(userAgent)), labels };
      if (/Firefox\//.test(userAgent) && isLinux(userAgent) && !xboxLabelled8BitDo(model)) return { ...this.firefoxEightBitDo(index, pad), labels };
    }
    return { buttons: orderedButtons(pad.buttons, pad.id, userAgent), axes: pad.axes, labels };
  }

  private firefoxEightBitDo(index: number, pad: RawPad): { buttons: number[]; axes: readonly number[] } {
    const layout = EIGHTBITDO_FIREFOX_LINUX;
    const buttons = [...pad.buttons];
    buttons[PAD_BUTTON.A] = pad.buttons[PAD_BUTTON.B] ?? 0;
    buttons[PAD_BUTTON.B] = pad.buttons[PAD_BUTTON.A] ?? 0;
    const hasTriggers = pad.axes.length >= layout.axesWithTriggers;
    const l2 = hasTriggers && pad.axes[layout.l2Axis]! > 0.5;
    const r2 = hasTriggers && pad.axes[layout.r2Axis]! > 0.5;
    const stick = (button: number, triggerHeld: boolean): number | null => {
      const value = pad.buttons[button] ?? 0;
      const key = `${index}:${pad.id}:${button}`;
      if (value > 0 && value < 1) this.stickButtons.add(key);
      if (!this.stickButtons.has(key)) return null;
      // Wciśnięte L2/R2 pisze po tym samym przycisku — wtedy tej osi gałki nie czytamy.
      return triggerHeld ? 0 : value * 2 - 1;
    };
    const x = stick(layout.rightXButton, l2);
    const y = stick(layout.rightYButton, r2);
    if (x === null && y === null) return { buttons, axes: pad.axes.slice(0, 4) };
    buttons[PAD_BUTTON.LT] = Number(l2);
    buttons[PAD_BUTTON.RT] = Number(r2);
    return { buttons, axes: [pad.axes[PAD_AXIS.leftX] ?? 0, pad.axes[PAD_AXIS.leftY] ?? 0, x ?? 0, y ?? 0] };
  }
}
