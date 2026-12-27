import type { PlayerDevices } from '@/systems/coopDevices';

/**
 * „Kontynuuj” w co-opie (krok 263): zapis nie pamięta urządzeń (indeksy padów żyją tylko w sesji przeglądarki),
 * więc bierzemy te z ostatniej gry — czysta logika.
 */

/** Klucz rejestru gry: urządzenia z ostatniego runu co-op (bez bota) — żyją tyle co karta przeglądarki. */
export const COOP_DEVICES_KEY = 'coopDevices';

/**
 * Urządzenia graczy do wznowienia runu co-op: te, na których grano ostatnio w tej sesji. null — nie wiadomo
 * (świeżo otwarta strona) albo któryś pad odłączony; wtedy gracze dołączają od nowa na ekranie co-opu.
 */
export function resumableDevices(last: readonly PlayerDevices[] | undefined, connectedPads: readonly number[]): readonly PlayerDevices[] | null {
  if (!last || last.length < 2) return null;
  const missing = last.some((devices) => devices.bot === true || (typeof devices.pad === 'number' && !connectedPads.includes(devices.pad)));
  return missing ? null : last;
}
