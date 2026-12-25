import { describe, expect, it } from 'vitest';
import { BIOMES, biomeForFloor } from '@/config/biomeConfig';
import { ENEMY_DEFINITIONS, ENEMY_VARIANTS, getEncounterConfigForFloor } from '@/config/combatConfig';
import { HORDE_CONFIG } from '@/config/hordeConfig';
import { JELLY_COOP_EXTRA, jellyPlacementForFloor } from '@/config/jellyConfig';
import { TOWER_CONFIG } from '@/config/towerConfig';
import { EnemyType } from '@/core/combatTypes';
import { RoomKind, TileType } from '@/core/dungeonTypes';
import { createRng } from '@/core/random';
import { planJellies } from '@/dungeon/EncounterPlanner';
import { findRoomEntrances } from '@/dungeon/arenaGates';
import { enemyDefinitionFor } from '@/systems/EnemyVariants';
import { hordeWaveSize } from '@/systems/Horde';
import { JellyPhase, JellyState } from '@/systems/Jelly';
import { sampleFloors } from '../helpers/floors';

describe('Galareta — budzenie (krok 246)', () => {
  it('śpi, aż ktoś ją obudzi; potem się wypiętrza i dopiero jest przytomna', () => {
    const jelly = new JellyState(450);
    expect(jelly.isDormant).toBe(true);
    expect(jelly.phase(10_000)).toBe(JellyPhase.Dormant);
    expect(jelly.wake(1000)).toBe(true);
    expect(jelly.wake(1100)).toBe(false);
    expect(jelly.isDormant).toBe(false);
    expect(jelly.phase(1449)).toBe(JellyPhase.Waking);
    expect(jelly.phase(1450)).toBe(JellyPhase.Awake);
  });

  it('spowalnia i jest wolniejsza od każdego innego archetypu poza gniazdem', () => {
    const jelly = ENEMY_DEFINITIONS[EnemyType.Jelly];
    expect(jelly.engulf!.slowPct).toBeGreaterThan(0.3);
    expect(jelly.moveSpeed).toBeLessThan(ENEMY_DEFINITIONS[EnemyType.Rusher].moveSpeed);
  });

  it('każde piętro wspinaczki ma galaretę w innym kolorze', () => {
    const colors = Array.from({ length: TOWER_CONFIG.floorsPerLoop }, (_, i) => {
      const variant = biomeForFloor(i + 1).enemyVariants[EnemyType.Jelly];
      return enemyDefinitionFor(ENEMY_DEFINITIONS[EnemyType.Jelly], variant, ENEMY_VARIANTS).color;
    });
    expect(new Set(colors).size).toBe(TOWER_CONFIG.floorsPerLoop);
    for (const biome of Object.values(BIOMES)) expect(ENEMY_VARIANTS[biome.enemyVariants[EnemyType.Jelly]].type).toBe(EnemyType.Jelly);
  });
});

describe('planJellies (krok 246)', () => {
  it('tylko zwykłe pokoje, na podłodze, z dala od wejść, innych wrogów i siebie nawzajem', () => {
    let total = 0;
    sampleFloors([2], 30).forEach((floor, i) => {
      const placement = jellyPlacementForFloor(2, false);
      const spawns = planJellies(floor, placement, [], createRng(i));
      total += spawns.length;
      for (const spawn of spawns) {
        const room = floor.rooms[spawn.room]!;
        expect(room.kind).toBe(RoomKind.Normal);
        expect(floor.tiles[spawn.tile.y * floor.width + spawn.tile.x]).toBe(TileType.Floor);
        for (const door of findRoomEntrances(floor, room)) {
          expect(Math.max(Math.abs(door.x - spawn.tile.x), Math.abs(door.y - spawn.tile.y))).toBeGreaterThan(placement.doorDistanceTiles);
        }
        const others = spawns.filter((s) => s !== spawn);
        for (const other of others) expect(Math.max(Math.abs(other.tile.x - spawn.tile.x), Math.abs(other.tile.y - spawn.tile.y))).toBeGreaterThan(1);
      }
      const occupied = spawns.map((s) => s.tile);
      const second = planJellies(floor, placement, occupied, createRng(i));
      for (const spawn of second) expect(occupied).not.toContainEqual(spawn.tile);
      expect(planJellies(floor, placement, [], createRng(i))).toEqual(spawns);
    });
    expect(total).toBeGreaterThan(30);
  });

  it('więcej galaret na piętrze 2 niż na 1; co-op dokłada', () => {
    const count = (floorNumber: number, coop: boolean) =>
      sampleFloors([floorNumber], 30).reduce((sum, floor, i) => sum + planJellies(floor, jellyPlacementForFloor(floorNumber, coop), [], createRng(i)).length, 0);
    expect(count(2, false)).toBeGreaterThan(count(1, false) * 1.5);
    expect(count(2, true)).toBeGreaterThan(count(2, false));
    expect(jellyPlacementForFloor(9, true).perRoom.max).toBe(jellyPlacementForFloor(9, false).perRoom.max + JELLY_COOP_EXTRA);
  });
});

describe('Trudniejsze piętro 2 (krok 246)', () => {
  it('więcej wrogów w pokoju i liczniejsza nawała niż na piętrze 1 i 3', () => {
    expect(getEncounterConfigForFloor(2).enemiesPerRoom).toEqual({ min: 2, max: 3 });
    expect(getEncounterConfigForFloor(3).enemiesPerRoom).toEqual({ min: 1, max: 2 });
    expect(hordeWaveSize(HORDE_CONFIG, 2)).toBeGreaterThan(hordeWaveSize(HORDE_CONFIG, 1) + 1);
    expect(hordeWaveSize(HORDE_CONFIG, 2)).toBeGreaterThan(hordeWaveSize(HORDE_CONFIG, 3));
    expect(HORDE_CONFIG.roomChanceByFloor[1]).toBe(1);
  });
});
