/** Napis dla urządzenia, którego gracz używa; na padzie z nazwami przycisków jak na obudowie (krok 262). */
import { PAD_CHOICE_NAMES } from '@/config/gamepadConfig';
import type { DeviceText } from '@/config/inputHintConfig';
import { lastDevice } from '@/input/lastDevice';
import { padChoice } from '@/input/padChoice';
import { padMenuText } from '@/systems/gamepadInput';

/** Podpowiedzi menu i ekranów między grą (nie o walce — te idą przez `padText`). */
export function menuHint(text: DeviceText): string {
  const device = lastDevice.current;
  return device === 'pad' ? padMenuText(text[device], lastDevice.padLabels) : text[device];
}

/** Nazwa wyboru pada do ustawień; przy „automatycznym” także to, co gra rozpoznała (gdy gracz gra padem). */
export function padChoiceName(): string {
  const choice = padChoice.current;
  if (choice !== 'auto' || lastDevice.current !== 'pad') return PAD_CHOICE_NAMES[choice];
  return `${PAD_CHOICE_NAMES.auto} (${PAD_CHOICE_NAMES[lastDevice.padLabels]})`;
}
