import { describe, expect, it } from 'vitest';
import { UNDERWATER_PROPS, VAULT_PROPS } from '@/config/biomePropsConfig';
import type { BiomePropsConfig } from '@/config/biomePropsConfig';
import { getDungeonConfigForFloor, TILE_SIZE } from '@/config/gameConfig';
import { TRAP_VAULT_CONFIG } from '@/config/trapVaultConfig';
import { UNDERWATER_CONFIG } from '@/config/underwaterConfig';
import { TileType } from '@/core/dungeonTypes';
import type { DungeonFloor } from '@/core/dungeonTypes';
import { createRng, deriveSeed } from '@/core/random';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { planBiomeProps, tileKey } from '@/systems/BiomeProps';
import type { BiomePropsPlan } from '@/systems/BiomeProps';
import { planTrapVault } from '@/systems/TrapVault';
import { planUnderwater } from '@/systems/Underwater';
import { vaultReservedTiles, wallsWithoutPillars } from '@/systems/VaultPropSpace';

interface Planned {
  readonly floor: DungeonFloor;
  readonly reserved: ReadonlySet<string>;
  readonly plan: BiomePropsPlan;
}

function underwater(seed: number): Planned {
  const C = UNDERWATER_CONFIG;
  const generated = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, 2));
  const uw = planUnderwater(generated, TILE_SIZE, C, 2, createRng(deriveSeed(seed, C.seedSalt)));
  const reserved = new Set([tileKey(Math.floor(uw.spawn.x / TILE_SIZE), Math.floor(uw.spawn.y / TILE_SIZE))]);
  const plan = planBiomeProps({ floor: uw.floor, tilePx: TILE_SIZE, reserved, route: uw.route }, UNDERWATER_PROPS, createRng(deriveSeed(seed, UNDERWATER_PROPS.seedSalt)));
  return { floor: uw.floor, reserved, plan };
}

function vault(seed: number): Planned {
  const C = TRAP_VAULT_CONFIG;
  const generated = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, 2));
  const tv = planTrapVault(generated, TILE_SIZE, C, 2, createRng(deriveSeed(seed, C.seedSalt)));
  const space = vaultReservedTiles(tv, TILE_SIZE);
  const plan = planBiomeProps(
    { floor: tv.floor, walls: wallsWithoutPillars(tv), tilePx: TILE_SIZE, reserved: space.reserved, blockedFaces: space.blockedFaces, route: tv.route },
    VAULT_PROPS,
    createRng(deriveSeed(seed, VAULT_PROPS.seedSalt)),
  );
  return { floor: tv.floor, reserved: space.reserved, plan };
}

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
const themes: readonly [string, (seed: number) => Planned, BiomePropsConfig][] = [
  ['zatopione toalety', underwater, UNDERWATER_PROPS],
  ['Komnaty Pułapek', vault, VAULT_PROPS],
];

const isFloor = (f: DungeonFloor, x: number, y: number): boolean => x >= 0 && y >= 0 && x < f.width && y < f.height && f.tiles[y * f.width + x] !== TileType.Wall;

describe.each(themes)('wystrój: %s (krok 232)', (_name, make, config) => {
  it('jest deterministyczny dla seeda', () => {
    expect(make(7).plan).toEqual(make(7).plan);
  });

  it('rzeczy stoją na posadzce, poza zarezerwowanymi kaflami i nie zachodzą na siebie', () => {
    for (const seed of seeds) {
      const { floor, reserved, plan } = make(seed);
      const used = new Set<string>();
      for (const p of plan.props) {
        for (let dy = 0; dy < p.def.h; dy++) {
          for (let dx = 0; dx < p.def.w; dx++) {
            const x = p.tile.x + dx;
            const y = p.tile.y + dy;
            expect(isFloor(floor, x, y)).toBe(true);
            expect(reserved.has(tileKey(x, y))).toBe(false);
            expect(used.has(tileKey(x, y))).toBe(false);
            used.add(tileKey(x, y));
          }
        }
      }
    }
  });

  it('limity rzeczy są zachowane, a ozdoby lic wiszą na murach z posadzką pod spodem', () => {
    const defs = [...config.landmarks, ...config.furniture, ...config.specials];
    for (const seed of seeds) {
      const { floor, plan } = make(seed);
      for (const def of defs) expect(plan.props.filter((p) => p.def.frame === def.frame).length).toBeLessThanOrEqual(def.max);
      for (const face of plan.faces) {
        for (let dx = 0; dx < face.w; dx++) {
          expect(isFloor(floor, face.tile.x + dx, face.tile.y)).toBe(false);
          expect(isFloor(floor, face.tile.x + dx, face.tile.y + 1)).toBe(true);
        }
      }
    }
  });

  it('wizytówka biomu trafia na prawie każdy poziom, a sale nie są puste', () => {
    let showpiece = 0;
    for (const seed of seeds) {
      const { plan } = make(seed);
      if (plan.props.some((p) => p.def.frame === config.landmarks[0]!.frame)) showpiece++;
      expect(plan.props.length).toBeGreaterThan(8);
    }
    expect(showpiece).toBeGreaterThanOrEqual(seeds.length * 0.9);
  });
});
