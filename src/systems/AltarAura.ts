import type { AltarAuraConfig } from '@/config/altarAuraConfig';

/**
 * Cykl aury ołtarza (krok 204): spokój → ładowanie → wybuch. Czysta funkcja czasu, żeby rysunek nie trzymał stanu,
 * a cykl dało się przetestować. `phaseMs` przesuwa cykl (każdy ołtarz ma swoje przesunięcie).
 */
export interface AltarAuraFrame {
  /** Numer cyklu (rośnie po każdym wybuchu). */
  readonly cycle: number;
  /** Zbieranie energii 0..1 (0 — spokój). */
  readonly charge: number;
  /** Postęp wybuchu 0..1, albo -1, gdy go nie ma. */
  readonly burst: number;
}

export function altarAuraFrame(now: number, config: AltarAuraConfig, phaseMs = 0): AltarAuraFrame {
  const t = now + phaseMs;
  const cycle = Math.floor(t / config.periodMs);
  const at = t - cycle * config.periodMs;
  const chargeStart = config.periodMs - config.chargeMs;
  return {
    cycle,
    charge: at >= chargeStart ? (at - chargeStart) / config.chargeMs : 0,
    burst: at < config.burstMs ? at / config.burstMs : -1,
  };
}
