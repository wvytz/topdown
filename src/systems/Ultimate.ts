import type { HeroDefinition, UltimateConfig, UltimateGaugeConfig } from '@/core/heroTypes';
import type { Vector2 } from '@/core/types';
import type { PlayerLoadout } from '@/systems/PlayerLoadout';

/**
 * Pasek mocy ultimate (krok 98): rośnie z czasem i za zabicia, pełny pozwala użyć R.
 * W trakcie działania ultimate pasek stoi. Stan liczony z jawnego `now` (ms).
 */
export class UltimateGauge {
  private charge: number;
  private lastAt: number | null = null;
  private activeUntil = -Infinity;
  /** Krok 170, Fajka Barona: mnożnik ładowania z czasem. */
  private passiveMultiplier = 1;

  constructor(private readonly config: UltimateGaugeConfig) {
    this.charge = clamp01(config.startCharge);
  }

  /** 0..1; 1 = gotowy. */
  value(now: number): number {
    this.sync(now);
    return this.charge;
  }

  isReady(now: number): boolean {
    return this.value(now) >= 1;
  }

  /** Ultimate działa (pasek stoi). */
  isActive(now: number): boolean {
    return now < this.activeUntil;
  }

  /** Zmiana tempa ładowania z czasem (relikwia); dotychczasowy czas liczy się po staremu. */
  setPassiveMultiplier(multiplier: number, now: number): void {
    this.sync(now);
    this.passiveMultiplier = Math.max(0, multiplier);
  }

  addKill(now: number): void {
    this.sync(now);
    if (!this.isActive(now)) this.charge = clamp01(this.charge + this.config.perKill);
  }

  /** Zużywa pełny pasek; `activeMs` — jak długo ultimate działa (pasek wtedy nie rośnie). */
  tryUse(now: number, activeMs: number): boolean {
    if (!this.isReady(now)) return false;
    this.charge = 0;
    this.activeUntil = now + Math.max(0, activeMs);
    return true;
  }

  private sync(now: number): void {
    if (this.lastAt === null) {
      this.lastAt = now;
      return;
    }
    // Czas działania ultimate się nie liczy.
    const from = Math.max(this.lastAt, this.activeUntil);
    this.lastAt = Math.max(this.lastAt, now);
    if (now <= from) return;
    this.charge = clamp01(this.charge + ((now - from) / 1000) * this.config.passivePerSec * this.passiveMultiplier);
  }
}

/** Pasek mocy bohatera: wspólne liczby z nadpisaniami bohatera (krok 117: barbarzyńca mniej za zabicie). */
export function gaugeConfigFor(hero: HeroDefinition, base: UltimateGaugeConfig): UltimateGaugeConfig {
  return { ...base, ...hero.ultimateGauge };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

type Supernova = Extract<UltimateConfig, { kind: 'supernova' }>;

/** Krok 201: oś czasu Supernowej od użycia (ms): pierwsza fala, ostatnia fala i koniec działania (pasek mocy stoi do końca). */
export function supernovaTimeline(config: Supernova): { readonly firstWaveAt: number; readonly lastWaveAt: number; readonly end: number } {
  const offsets = config.waves.map((wave) => wave.atMs);
  const firstWaveAt = config.windupMs + (offsets.length > 0 ? Math.min(...offsets) : 0);
  const lastWaveAt = config.windupMs + (offsets.length > 0 ? Math.max(...offsets) : 0);
  const end = Math.max(config.windupMs + config.shieldMs, firstWaveAt + config.overchargeMs, lastWaveAt);
  return { firstWaveAt, lastWaveAt, end };
}

/** Krok 201: fale, które mają już wybuchnąć (indeksy od `fired`), gdy od użycia minęło `elapsedMs`. */
export function dueSupernovaWaves(config: Supernova, elapsedMs: number, fired: number): number[] {
  const due: number[] = [];
  for (let i = fired; i < config.waves.length; i++) {
    if (elapsedMs >= config.windupMs + (config.waves[i]?.atMs ?? Infinity)) due.push(i);
  }
  return due;
}

/** Krok 201: ile procent rozbiegu minęło (0..1) — rozmiar jądra i zapadającego się pierścienia. */
export function windupProgress(config: Supernova, elapsedMs: number): number {
  return config.windupMs > 0 ? Math.min(1, Math.max(0, elapsedMs / config.windupMs)) : 1;
}

/** Jak długo ultimate „trwa” (pasek wtedy stoi): szał, tarcza Supernowej albo totem. */
export function ultimateActiveMs(ultimate: UltimateConfig): number {
  switch (ultimate.kind) {
    case 'rage':
      return ultimate.durationMs;
    case 'supernova':
      return supernovaTimeline(ultimate).end;
    case 'totem':
      return ultimate.durationMs;
  }
}

/** Nietykalność z ultimate: szał (jeśli `invulnerable`) albo tarcza Supernowej; totem jej nie daje. */
export function ultimateGuardMs(ultimate: UltimateConfig): number {
  switch (ultimate.kind) {
    case 'rage':
      return ultimate.invulnerable ? ultimate.durationMs : 0;
    case 'supernova':
      return ultimate.windupMs + ultimate.shieldMs;
    case 'totem':
      return 0;
  }
}

/** Szał barbarzyńcy: szybsze i mocniejsze ciosy i strzały, szybszy chód. */
export function applyRage(loadout: PlayerLoadout, rage: Extract<UltimateConfig, { kind: 'rage' }>): PlayerLoadout {
  const { stats, combat } = loadout;
  const faster = (ms: number): number => Math.max(1, Math.round(ms * rage.attackCooldownMultiplier));
  const harder = (damage: number): number => Math.max(1, Math.round(damage * rage.damageMultiplier));
  return {
    ...loadout,
    stats: { ...stats, moveSpeed: Math.round(stats.moveSpeed * rage.moveSpeedMultiplier) },
    combat: {
      ...combat,
      meleeDamage: harder(combat.meleeDamage),
      attackCooldownMs: faster(combat.attackCooldownMs),
      ranged: { ...combat.ranged, damage: harder(combat.ranged.damage), shotIntervalMs: faster(combat.ranged.shotIntervalMs) },
    },
  };
}

/** Najbliższy cel w zasięgu (totem łucznika); null — nikogo. */
export function nearestInRange<T extends Vector2>(origin: Vector2, targets: readonly T[], range: number): T | null {
  let best: T | null = null;
  let bestDistance = range;
  for (const target of targets) {
    const d = Math.hypot(target.x - origin.x, target.y - origin.y);
    if (d <= bestDistance) {
      best = target;
      bestDistance = d;
    }
  }
  return best;
}
