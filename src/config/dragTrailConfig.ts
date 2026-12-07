/**
 * Smuga spowolnienia z podłoża (lepka pajęczyna, jedwab skarbca, szlam): lekka biała kreska u stóp bohatera
 * ciągnąca się za nim, gdy idzie po lepkim terenie. Zastępuje barwienie postaci (decyzja właściciela 7.12.2026).
 * Czysto wizualne — mechanika spowolnienia zostaje w `StickyWebs` / `StatusEffects`.
 */
export const DRAG_TRAIL = {
  /** Po tylu ms punkt smugi całkiem znika (smuga blaknie po zejściu z pajęczyny albo po zatrzymaniu). */
  lifeMs: 450,
  /** Nowy punkt dopiero po przesunięciu stóp o tyle px — rzadsze punkty to krótsza, gładsza smuga. */
  minStepPx: 3,
  /** Górny limit punktów jednej smugi. */
  maxPoints: 16,
  /** Prędkość (px/s), poniżej której bohater „stoi” i smuga się nie wydłuża. */
  minSpeed: 8,
  color: 0xffffff,
  /** Przezroczystość przy świeżym punkcie (subtelnie — nie zasłania podłogi ani wrogów). */
  maxAlpha: 0.65,
  /** Grubość kreski (px): przy bohaterze i na końcu ogona. */
  width: { head: 6, tail: 1 },
} as const;

export type DragTrailConfig = typeof DRAG_TRAIL;
