import type { StatusApplication } from '@/core/combatTypes';

/**
 * Łączone ataki w co-opie (krok 248): jeden bohater spowalnia albo podpala, drugi trafia naznaczony cel mocniej.
 * Kto naznaczył cel i kiedy combo jest gotowe, pamięta `StatusEffects`; tu liczby. Czysta logika.
 */
export function comboDamage(damage: number, multiplier: number): number {
  return Math.max(damage, Math.round(damage * multiplier));
}

/**
 * Drugi atak w co-opie niesie spowolnienie (`mark`). Własne spowolnienie z przedmiotów (Lodowy odłamek) zostaje —
 * jest mocniejsze i niesie Zamrożenie.
 */
export function withCoopMark(status: StatusApplication, mark: StatusApplication | undefined): StatusApplication {
  if (!mark) return status;
  return { ...mark, ...status };
}
