/**
 * Komnata wyboru (krok 223): pięć piedestałów, każdy bohater bierze jeden przedmiot. Współdzielony składnik
 * (`world/ChoiceVaultSite.ts`) — po Zatopionej cysternie i po biomie pułapek.
 */
export const CHOICE_VAULT_CONFIG = {
  /** Ile przedmiotów leży na piedestałach. */
  count: 5,
  /** Odstęp piedestałów w rzędzie (px); w wąskim pokoju zmniejszany do `maxWidthPx`. */
  spacingPx: 46,
  /** Największa szerokość rzędu (px), zwykle szerokość pokoju minus marginesy. */
  maxWidthPx: 240,
  /** Zasięg [E] od piedestału (px). */
  takeRadiusPx: 30,
  /** Krok 244 (właściciel: „nagrody nieproporcjonalnie duże”): jak łup na ziemi, bez powiększania. */
  iconScale: 1,
  /** Bot-partner bierze przedmiot po tylu ms od otwarcia komnaty. */
  botDelayMs: 2500,
} as const;

/** Wygląd i napisy (czysto wizualne). */
export const CHOICE_VAULT_VISUAL = {
  /** Rzymska kolumna: stopa tyle px pod środkiem piedestału; ikona tyle px nad nim (stoi na abakusie). */
  columnBottomPx: 14,
  iconLiftPx: 20,
  glow: 0xffe9a0,
  takenTint: 0x6e6a62,
  title: 'KAŻDY BIERZE JEDEN PRZEDMIOT',
  colors: { title: '#ffe9a0', prompt: '#ffe9a0', taken: '#9aa08c' },
  prompt: (name: string, effect: string): string => `[E] ${name} — ${effect}`,
  noRoom: (name: string): string => `${name}: brak miejsca`,
  taken: (tag: string): string => `wziął: ${tag}`,
} as const;
