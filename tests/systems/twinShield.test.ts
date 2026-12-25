import { describe, expect, it } from 'vitest';
import { ELITE_CONFIG } from '@/config/eliteConfig';
import { ENEMY_DEFINITIONS } from '@/config/combatConfig';
import { EliteAffix, EnemyType } from '@/core/combatTypes';
import { createRng } from '@/core/random';
import { TwinShield, TwinStrike } from '@/systems/TwinShield';
import { applyElite, assignTwinShields, availableAffixes } from '@/systems/Elites';

const CENTER = { x: 0, y: 0 };
const WEST = { x: -30, y: 0 };
const EAST = { x: 30, y: 0 };
const NORTH = { x: 0, y: -30 };
const config = ELITE_CONFIG.twin;

describe('Para tarcz (krok 249)', () => {
  it('jeden bohater nie przebije tarcz, choćby bił z obu stron', () => {
    const twin = new TwinShield(config);
    expect(twin.strike(CENTER, WEST, 0, 0)).toBe(TwinStrike.Blocked);
    expect(twin.strike(CENTER, EAST, 0, 100)).toBe(TwinStrike.Blocked);
    expect(twin.isOpen(100)).toBe(false);
  });

  it('cios partnera z przeciwnej strony rozbija tarcze na chwilę', () => {
    const twin = new TwinShield(config);
    twin.strike(CENTER, WEST, 0, 0);
    expect(twin.held(10)?.seat).toBe(0);
    expect(twin.strike(CENTER, EAST, 1, 500)).toBe(TwinStrike.Broke);
    expect(twin.strike(CENTER, WEST, 0, 600)).toBe(TwinStrike.Open);
    expect(twin.held(600)).toBeNull();
    expect(twin.strike(CENTER, WEST, 0, 500 + config.openMs)).toBe(TwinStrike.Blocked);
  });

  it('partner z tej samej strony albo z boku (90°) nie zdejmuje tarcz', () => {
    const twin = new TwinShield(config);
    twin.strike(CENTER, WEST, 0, 0);
    expect(twin.strike(CENTER, WEST, 1, 100)).toBe(TwinStrike.Blocked);
    const other = new TwinShield(config);
    other.strike(CENTER, WEST, 0, 0);
    expect(other.strike(CENTER, NORTH, 1, 100)).toBe(TwinStrike.Blocked);
  });

  it('trzymanie wygasa', () => {
    const twin = new TwinShield(config);
    twin.strike(CENTER, WEST, 0, 0);
    expect(twin.strike(CENTER, EAST, 1, config.holdMs)).toBe(TwinStrike.Blocked);
  });

  it('obrażenia bez autora (pułapki, żar) nie liczą się jako drugi bohater', () => {
    const twin = new TwinShield(config);
    twin.strike(CENTER, WEST, 0, 0);
    expect(twin.strike(CENTER, EAST, undefined, 100)).toBe(TwinStrike.Blocked);
  });
});

describe('Przydział pary tarcz', () => {
  const spawns = [
    { type: EnemyType.Rusher, room: 1 },
    { type: EnemyType.Kiter, room: 2 },
    { type: EnemyType.Lurker, room: 3 },
  ];
  const elites = [[EliteAffix.Shielded, EliteAffix.Swift], [], [EliteAffix.Swift]];

  it('jedna elita dostaje tarcze zamiast Tarczownika; Czyhacz i zwykli wrogowie bez zmian', () => {
    const result = assignTwinShields(spawns, elites, createRng(1), 1);
    expect(result[0]).toEqual([EliteAffix.TwinShield, EliteAffix.Swift]);
    expect(result[1]).toEqual([]);
    expect(result[2]).toEqual([EliteAffix.Swift]);
  });

  it('nie losuje się jako zwykła cecha (solo bez zmian)', () => {
    expect(availableAffixes(ELITE_CONFIG, EnemyType.Rusher, 7)).not.toContain(EliteAffix.TwinShield);
  });

  it('ma własne HP elity', () => {
    const base = ENEMY_DEFINITIONS[EnemyType.Rusher];
    const elite = applyElite(base, [EliteAffix.TwinShield], ELITE_CONFIG);
    expect(elite.maxHp).toBe(Math.round(base.maxHp * config.hpMultiplier));
  });
});
