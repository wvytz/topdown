import { EnemyType } from '@/core/combatTypes';
import type { DungeonFloor } from '@/core/dungeonTypes';
import { createRng, deriveSeed } from '@/core/random';
import { getDungeonConfigForFloor } from '@/config/gameConfig';
import { getEncounterConfigForFloor } from '@/config/combatConfig';
import { ELITE_CONFIG } from '@/config/eliteConfig';
import { AMBUSH_CONFIG } from '@/config/ambushConfig';
import { CURSED_CHEST_CONFIG } from '@/config/cursedChestConfig';
import { DEADLY_TRIAL_CONFIG } from '@/config/deadlyTrialConfig';
import { CRUSHER_CONFIG } from '@/config/crusherConfig';
import { MEMORY_CONFIG } from '@/config/memoryConfig';
import { LIGHT_TRIAL_CONFIG } from '@/config/lightTrialConfig';
import { FLOOD_CONFIG } from '@/config/floodConfig';
import { PENDULUM_CONFIG } from '@/config/pendulumConfig';
import { ENEMY_LOOT } from '@/config/lootConfig';
import { ITEM_BUDGET_CONFIG } from '@/config/itemBudgetConfig';
import { TOWER_CONFIG } from '@/config/towerConfig';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { runStairsCorner } from '@/dungeon/stairs';
import { planAmbushRoom } from '@/dungeon/AmbushPlanner';
import { planDeadlyTrial } from '@/dungeon/DeadlyTrialPlanner';
import { planShrineLocation } from '@/dungeon/ShrinePlanner';
import { assignLurkers, assignNesters, planEncounters } from '@/dungeon/EncounterPlanner';
import { secretArea } from '@/dungeon/SecretRoom';
import { hasAmbush } from '@/systems/Ambush';
import { planCursedChest, curseRoster } from '@/systems/CursedChest';
import { eliteAffixCount } from '@/systems/TowerLoop';
import { eliteLoot, rollElites } from '@/systems/Elites';
import type { ItemBudgetConfig } from '@/systems/ItemBudget';
import { ItemSource } from '@/systems/ItemBudget';
import { itemSourcesForFloor } from '@/systems/ItemSchedule';

// Sole jak w GameScene (pomiar odtwarza planowanie piętra bez Phasera).
const ENCOUNTER_SEED_SALT = 0xe11e;
const SHRINE_SEED_SALT = 0x5419;
const ELITE_SEED_SALT = 0xe117;
const NESTER_SEED_SALT = 0x6e57;
const LURKER_SEED_SALT = 0x1c4e;
const AMBUSH_ROOM_SEED_SALT = 0xa3b0;
const CRUSHER_ROOM_SEED_SALT = 0xc7a0;
const CURSED_CHEST_SEED_SALT = 0xc4e5;

export interface FloorItems {
  readonly floor: number;
  readonly boss: number;
  readonly shrine: number;
  readonly ambush: number;
  readonly chest: number;
  readonly trial: number;
  readonly vault: number;
  /** Oczekiwana liczba przedmiotów z elit (także z klątwy skrzyni) i zwykłych wrogów (zakładamy, że gracz zabija wszystkich). */
  readonly eliteDrops: number;
  readonly mobDrops: number;
}

export interface RunItems {
  readonly floors: readonly FloorItems[];
}

const TYPE_CHANCE = (type: EnemyType): number => ENEMY_LOOT[type].itemChance;

/** Planuje jedno piętro tak jak `GameScene.create` i liczy przedmioty z każdego źródła. */
export function simulateFloorItems(runSeed: number, floor: number, budget: ItemBudgetConfig): FloorItems {
  const gen = new DungeonGenerator(getDungeonConfigForFloor(floor));
  let dungeon: DungeonFloor = gen.generate(deriveSeed(runSeed, floor), { stairsCorner: runStairsCorner(runSeed) });
  const scheduled = itemSourcesForFloor(runSeed, floor, budget);
  const allowed = (source: ItemSource, legacy: boolean): boolean => (scheduled === null ? legacy : scheduled.has(source));

  let ambush = 0;
  if (allowed(ItemSource.Ambush, hasAmbush(runSeed, floor, AMBUSH_CONFIG))) {
    const plan = planAmbushRoom(dungeon, AMBUSH_CONFIG, createRng(deriveSeed(dungeon.seed, AMBUSH_ROOM_SEED_SALT)));
    if (plan) {
      dungeon = plan.floor;
      ambush = 1;
    }
  }
  let trial = 0;
  const trialRng = createRng(deriveSeed(dungeon.seed, CRUSHER_ROOM_SEED_SALT));
  const configs = { trial: DEADLY_TRIAL_CONFIG, crusher: CRUSHER_CONFIG, memory: MEMORY_CONFIG, light: LIGHT_TRIAL_CONFIG, flood: FLOOD_CONFIG, pendulums: PENDULUM_CONFIG };
  if (scheduled === null || scheduled.has(ItemSource.Trial)) {
    const plan = planDeadlyTrial(dungeon, floor, configs, trialRng, scheduled === null ? null : 'any');
    if (plan) {
      dungeon = plan.floor;
      trial = DEADLY_TRIAL_CONFIG.rewardItems;
    }
  }
  const vault = secretArea(dungeon) ? 1 : 0;

  // Wrogowie i elity jak w setupCombat.
  const encounters = getEncounterConfigForFloor(floor);
  const rng = createRng(deriveSeed(dungeon.seed, ENCOUNTER_SEED_SALT));
  const nested = assignNesters(dungeon, planEncounters(dungeon, encounters, rng), encounters.nester, createRng(deriveSeed(dungeon.seed, NESTER_SEED_SALT)));
  const spawns = assignLurkers(dungeon, nested, encounters.lurker, createRng(deriveSeed(dungeon.seed, LURKER_SEED_SALT)));
  const affixes = rollElites(spawns, ELITE_CONFIG, floor, eliteAffixCount(floor, TOWER_CONFIG), createRng(deriveSeed(dungeon.seed, ELITE_SEED_SALT)));
  let eliteDrops = 0;
  let mobDrops = 0;
  spawns.forEach((spawn, i) => {
    if (affixes[i]!.length > 0) eliteDrops += eliteLoot(ENEMY_LOOT[spawn.type], ELITE_CONFIG).itemChance;
    else mobDrops += TYPE_CHANCE(spawn.type);
  });

  // Skrzynia: po zaplanowaniu reszty, z kapliczką i Czyhaczami do ominięcia (jak w GameScene).
  let shrine = 0;
  let chest = 0;
  const shrineTile = planShrineLocation(dungeon, createRng(deriveSeed(dungeon.seed, SHRINE_SEED_SALT)));
  if (shrineTile && allowed(ItemSource.Shrine, true)) shrine = 1;
  const lurkerDens = spawns.filter((s) => s.type === EnemyType.Lurker).map((s) => s.tile);
  const chestRng = createRng(deriveSeed(dungeon.seed, CURSED_CHEST_SEED_SALT));
  const chestPlan = planCursedChest(dungeon, floor, CURSED_CHEST_CONFIG, chestRng, [...(shrineTile ? [shrineTile] : []), ...lurkerDens], scheduled !== null && scheduled.has(ItemSource.Chest));
  if (chestPlan && allowed(ItemSource.Chest, true)) {
    chest = 1;
    // Elity klątwy też mają szansę na przedmiot (to zwykłe elity).
    const roster = curseRoster(CURSED_CHEST_CONFIG, floor, chestRng);
    for (const type of roster) eliteDrops += eliteLoot(ENEMY_LOOT[type], ELITE_CONFIG).itemChance;
  }
  return { floor, boss: 1, shrine, ambush, chest, trial, vault, eliteDrops, mobDrops };
}

/** Piętra 1–7 runu (jak zwykła wspinaczka) liczone dla seeda. */
export function simulateRunItems(runSeed: number, budget: ItemBudgetConfig = ITEM_BUDGET_CONFIG, floors = TOWER_CONFIG.floorsPerLoop): RunItems {
  return { floors: Array.from({ length: floors }, (_, i) => simulateFloorItems(runSeed, i + 1, budget)) };
}

export function totalOf(run: RunItems, pick: (f: FloorItems) => number): number {
  return run.floors.reduce((sum, f) => sum + pick(f), 0);
}

export const itemsOf = (f: FloorItems): number => f.boss + f.shrine + f.ambush + f.chest + f.trial + f.vault + f.eliteDrops + f.mobDrops;
