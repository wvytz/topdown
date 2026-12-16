import type { Rng } from '@/core/random';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';

/**
 * Zabójcze próby (krok 195): wspólny język kategorii — rodzaje prób, losowanie na piętro, kara i nagroda.
 * Czysta logika bez Phasera; konkretne próby: `systems/Crusher.ts` (ołtarz zgniatacza) i `systems/Memory.ts`.
 */
export enum DeadlyTrialKind {
  /** Ściany zbliżają się z lewej i prawej. */
  CrusherHorizontal = 'crusher-h',
  /** Ściany zbliżają się z góry i z dołu. */
  CrusherVertical = 'crusher-v',
  /** Płytki do zapamiętania i przejścia w kolejności. */
  Memory = 'memory',
  /** Ciemny pokój: zapal wszystkie pochodnie naraz, zanim minie czas (krok 197). */
  Torches = 'torches',
  /** Zalewana komnata: woda przybiera, trzeba dashem przeskakiwać z wyspy na wyspę do przełącznika. */
  Flood = 'flood',
  /** Rząd wahadeł i kos: trzeba przejść na drugi koniec pokoju w rytmie (krok 199). */
  Pendulums = 'pendulums',
}

/** Wymuszenie próby z adresu: konkretna, „crusher” (dowolny kierunek) albo „any” (dowolna). */
export type TrialForce = DeadlyTrialKind | 'crusher' | 'any';

export const ALL_TRIAL_KINDS: readonly DeadlyTrialKind[] = [DeadlyTrialKind.CrusherHorizontal, DeadlyTrialKind.CrusherVertical, DeadlyTrialKind.Memory, DeadlyTrialKind.Torches, DeadlyTrialKind.Flood, DeadlyTrialKind.Pendulums];

export function isCrusherKind(kind: DeadlyTrialKind): boolean {
  return kind === DeadlyTrialKind.CrusherHorizontal || kind === DeadlyTrialKind.CrusherVertical;
}

/** Czy wymuszenie dopuszcza ten rodzaj. */
export function forceAllows(force: TrialForce, kind: DeadlyTrialKind): boolean {
  if (force === 'any') return true;
  if (force === 'crusher') return isCrusherKind(kind);
  return force === kind;
}

function byFloor(table: readonly number[], floor: number): number {
  return table[Math.min(Math.max(0, floor - 1), table.length - 1)] ?? 0;
}

/** Szansa na próbę na piętrze; 0, gdy kategoria jest wyłączona. */
export function trialChance(config: DeadlyTrialConfig, floorNumber: number): number {
  return config.enabled ? byFloor(config.chanceByFloor, floorNumber) : 0;
}

function weightOf(config: DeadlyTrialConfig, kind: DeadlyTrialKind): number {
  switch (kind) {
    case DeadlyTrialKind.CrusherHorizontal:
      return config.weights.crusherHorizontal;
    case DeadlyTrialKind.CrusherVertical:
      return config.weights.crusherVertical;
    case DeadlyTrialKind.Memory:
      return config.weights.memory;
    case DeadlyTrialKind.Torches:
      return config.weights.torches;
    case DeadlyTrialKind.Flood:
      return config.weights.flood;
    case DeadlyTrialKind.Pendulums:
      return config.weights.pendulums;
  }
}

/**
 * Kolejność rodzajów do wypróbowania na piętrze: losowa z wagami (bez zwracania). Pierwszy, na który jest pokój,
 * wygrywa; reszta to zapas. `allowed` zawęża do wymuszonych.
 */
export function rollTrialOrder(config: DeadlyTrialConfig, rng: Rng, allowed: readonly DeadlyTrialKind[] = ALL_TRIAL_KINDS): DeadlyTrialKind[] {
  const pool = allowed.filter((kind) => weightOf(config, kind) > 0);
  const order: DeadlyTrialKind[] = [];
  while (pool.length > 0) {
    const total = pool.reduce((sum, kind) => sum + weightOf(config, kind), 0);
    let pick = rng.next() * total;
    let index = 0;
    for (; index < pool.length - 1; index++) {
      pick -= weightOf(config, pool[index]!);
      if (pick < 0) break;
    }
    order.push(pool.splice(index, 1)[0]!);
  }
  return order;
}

/** Kara za porażkę: ile HP odebrać, żeby zostało `leaveHp` (0, gdy bohater ma tyle albo mniej). */
export function trialPenalty(currentHp: number, config: DeadlyTrialConfig): number {
  return Math.max(0, Math.round(currentHp) - config.penalty.leaveHp);
}

/** HP po karze (nigdy więcej niż przed nią). */
export function hpAfterPenalty(currentHp: number, config: DeadlyTrialConfig): number {
  return currentHp - trialPenalty(currentHp, config);
}
