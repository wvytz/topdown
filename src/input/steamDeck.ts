import { currentPlatform } from '@/core/platform';
import { looksLikeSteamDeck } from '@/systems/inputHints';
import { lastDevice } from '@/input/lastDevice';

/** Przeglądarka Steam Decka w trybie pulpitu (krok 254) — tylko na PC, nigdy na telefonie. */
export function onSteamDeck(): boolean {
  if (typeof window === 'undefined' || currentPlatform() === 'mobile') return false;
  const { userAgent } = window.navigator;
  return looksLikeSteamDeck({ userAgent, screenWidth: window.screen.width, screenHeight: window.screen.height });
}

/** Czy przypomnieć o przełączeniu Decka w tryb pada: dopóki gracz nie gra padem. */
export const steamDeckHintWanted = (): boolean => lastDevice.current !== 'pad' && onSteamDeck();
