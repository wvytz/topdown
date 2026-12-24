import type { Vector2 } from '@/core/types';

/**
 * Odczyty sterowania dla nakładki `?input=1` (krok 209): co gra faktycznie zrozumiała z wciśniętych klawiszy
 * i jak daleko doleciał ostatni dash. Zwykły stan w pamięci — nic poza nakładką go nie czyta.
 */
export const inputProbe = {
  /** Kierunek ruchu po rozstrzygnięciu klawiszy (przeciwne strony: wygrywa świeższy). */
  move: { x: 0, y: 0 } as Vector2,
  /** Ile razy gra przyjęła wciśnięcie dasha (Spacja). */
  dashPresses: 0,
  /** Ile dashy faktycznie ruszyło (reszta trafiła na odnowienie). */
  dashesStarted: 0,
  /** Ile razy gra puściła „zawieszony” klawisz (Phaser miał wciśnięty, przeglądarka już nie). */
  releasedStale: 0,
  /** Długość ostatniego dasha w px (od startu do zatrzymania). */
  lastDashPx: 0,
  /** Nominalna długość dasha w px (prędkość × czas). */
  nominalDashPx: 0,
};
