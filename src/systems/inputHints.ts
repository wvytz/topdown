import { STEAM_DECK, type DeviceText, type HintDevice } from '@/config/inputHintConfig';
import { TOUCH_LABELS } from '@/config/touchConfig';
import type { HeroKit } from '@/core/heroTypes';
import type { PadSnapshot } from '@/systems/gamepadInput';

/**
 * Podpowiedzi zależne od urządzenia (krok U9c) — czysta logika: które urządzenie gracz właśnie trzyma
 * i jaki napis mu pokazać. Telefon zawsze gra dotykiem, PC — klawiaturą z myszą, dopóki nie ruszy pada.
 */

/** Czy pad coś w tej chwili robi (przycisk albo gałka powyżej progu). */
export function padActive(snapshot: PadSnapshot | null, threshold: number): boolean {
  if (!snapshot) return false;
  return snapshot.buttons.some((value) => value >= threshold) || snapshot.axes.some((value) => Math.abs(value) >= threshold);
}

/** Urządzenie podpowiedzi: telefon — dotyk, PC — ostatnio użyte (klawiatura z myszą albo pad). */
export function hintDevice(mobile: boolean, lastUsed: Exclude<HintDevice, 'touch'>): HintDevice {
  return mobile ? 'touch' : lastUsed;
}

/** Czy to wygląda na przeglądarkę w trybie pulpitu Steam Decka (krok 254). Służy tylko do podpowiedzi. */
export function looksLikeSteamDeck(env: { readonly userAgent: string; readonly screenWidth: number; readonly screenHeight: number }): boolean {
  const { width, height } = STEAM_DECK.screen;
  return (
    /Linux x86_64/.test(env.userAgent) &&
    !/Android/.test(env.userAgent) &&
    Math.max(env.screenWidth, env.screenHeight) === width &&
    Math.min(env.screenWidth, env.screenHeight) === height
  );
}

export const hintFor = (text: DeviceText, device: HintDevice): string => text[device];

/**
 * Napis przed opisem ataku bohatera (krok 227): PC — „LPM”, „PPM”, „R”; telefon — nazwa przycisku na ekranie,
 * a przy ataku lecącym samym „AUTO”.
 */
export function attackInputLabel(input: string, kit: HeroKit['kind'], device: HintDevice, autoAttack: boolean): string {
  if (device !== 'touch') return input;
  if (input === 'LPM') return autoAttack ? 'AUTO' : TOUCH_LABELS.attack[kit];
  if (input === 'PPM') return TOUCH_LABELS.shoot[kit];
  return input === 'R' ? TOUCH_LABELS.ultimate[kit] : input;
}

/** Wiersz ataku na karcie bohatera; gdy opis zaczyna się od nazwy przycisku („Totem: …”), nie powtarzamy jej. */
export function attackLine(input: string, text: string, kit: HeroKit['kind'], device: HintDevice, autoAttack: boolean): string {
  const label = attackInputLabel(input, kit, device, autoAttack);
  return text.toUpperCase().startsWith(`${label}:`) ? text : `${label} — ${text}`;
}
