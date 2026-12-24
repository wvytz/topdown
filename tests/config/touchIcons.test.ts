import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOUCH_ICON_SHEET, TOUCH_ICONS, type TouchIconId } from '@/config/touchConfig';

describe('ikony przycisków telefonu (krok 228)', () => {
  it('arkusz ma dokładnie tyle pól, ile ikon w konfiguracji (tools/touch_icons.py)', () => {
    const png = readFileSync(new URL(`../../public/${TOUCH_ICON_SHEET.url}`, import.meta.url));
    // Nagłówek PNG: szerokość i wysokość w bajtach 16–23.
    expect(png.readUInt32BE(16)).toBe(TOUCH_ICON_SHEET.cell * TOUCH_ICON_SHEET.order.length);
    expect(png.readUInt32BE(20)).toBe(TOUCH_ICON_SHEET.cell);
  });

  it('każdy przycisk każdego bohatera ma ikonę z arkusza', () => {
    const used: TouchIconId[] = [TOUCH_ICONS.dash, TOUCH_ICONS.interact, TOUCH_ICONS.attackLocked];
    for (const id of ['attack', 'shoot', 'ultimate'] as const) used.push(...Object.values(TOUCH_ICONS[id]));
    for (const icon of used) expect(TOUCH_ICON_SHEET.order).toContain(icon);
  });
});
