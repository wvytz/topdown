import type { BroomSpinMotion } from '@/core/bossTypes';

/** Kąt ramienia miotły (rad) w chwili `now`: pełny obrót co `revolutionMs`, od `startAngle` w `startAt`. */
export function broomSpinAngle(motion: BroomSpinMotion, now: number): number {
  return motion.startAngle + (Math.PI * 2 * (now - motion.startAt)) / motion.revolutionMs;
}

/** Długość ramienia (px) w chwili `now`: rośnie liniowo od `reachFrom` do `reachTo` przez cały wir. */
export function broomSpinReach(motion: BroomSpinMotion, now: number): number {
  const span = Math.max(1, motion.endsAt - motion.startAt);
  const progress = Math.min(1, Math.max(0, (now - motion.startAt) / span));
  return motion.reachFrom + (motion.reachTo - motion.reachFrom) * progress;
}

/** Czy wir trwa w chwili `now` (od zapowiedzi obrotu do ostatniego uderzenia). */
export function isBroomSpinning(motion: BroomSpinMotion, now: number): boolean {
  return now >= motion.startAt && now < motion.endsAt;
}
