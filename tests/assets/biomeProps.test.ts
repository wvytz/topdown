import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UNDERWATER_PROPS, VAULT_PILLARS, VAULT_PROPS, VAULT_STUB } from '@/config/biomePropsConfig';
import type { BiomePropsConfig, PropDef } from '@/config/biomePropsConfig';

const frames = (name: string): Set<string> =>
  new Set(Object.keys((JSON.parse(readFileSync(`public/assets/sprites/biomes/${name}.json`, 'utf8')) as { frames: Record<string, unknown> }).frames));

const needed = (config: BiomePropsConfig): string[] => {
  const own = (d: PropDef): string[] => {
    if (d.effect === 'clam') return [0, 1, 2].map((i) => `${d.frame}_${i}`);
    if (d.frames) return Array.from({ length: d.frames }, (_, i) => `${d.frame}_${i}`);
    return [d.frame];
  };
  // Strużka piasku jest rysowana z cząstek i kupki piasku, nie z własnej klatki.
  return [...[...config.landmarks, ...config.furniture, ...config.specials].flatMap(own), ...config.clutter.map((c) => c.frame), ...config.faces.map((f) => (f.frame === 'sandfall' ? 'sandpile' : f.frame))];
};

describe('atlasy wystroju biomów (krok 232)', () => {
  it('cysterna ma wszystkie klatki z konfiguracji i stworki', () => {
    const atlas = frames('uw-props');
    const fish = [0, 1, 2].flatMap((c) => [`fish${c}_0`, `fish${c}_1`]);
    for (const frame of [...needed(UNDERWATER_PROPS), ...fish, 'crab_0', 'crab_1', 'bigfish']) expect(atlas, frame).toContain(frame);
  });

  it('Komnaty Pułapek mają wszystkie klatki z konfiguracji, filary i stworki', () => {
    const atlas = frames('vault-props');
    for (const frame of [...needed(VAULT_PROPS), ...VAULT_PILLARS, VAULT_STUB, 'scarab_0', 'scarab_1', 'snake_0', 'snake_1', 'snake_2']) expect(atlas, frame).toContain(frame);
  });
});
