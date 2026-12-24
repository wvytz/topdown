import { describe, expect, it } from 'vitest';
import { ItemKind } from '@/core/lootTypes';
import { REWARD_THEMES } from '@/config/rewardScreenConfig';
import { rewardRarity } from '@/systems/RewardRarity';

describe('rewardRarity', () => {
  it('przemiana ma pierwszeństwo przed rodzajem przedmiotu i kartą rozwoju', () => {
    expect(rewardRarity('evolution', ItemKind.Effect, true)).toBe('evolution');
    expect(rewardRarity('evolution', ItemKind.Stat, false)).toBe('evolution');
  });

  it('relikwia jest relikwią także wtedy, gdy ktoś oznaczył ją jako rozwój', () => {
    expect(rewardRarity('relic', ItemKind.Relic, false)).toBe('relic');
    expect(rewardRarity('relic', ItemKind.Relic, true)).toBe('relic');
  });

  it('karta rozwoju wygrywa z efektem broni, a bazowy przedmiot zostaje bazowy', () => {
    expect(rewardRarity('growth', ItemKind.Effect, true)).toBe('development');
    expect(rewardRarity('growth', ItemKind.Effect, false)).toBe('effect');
    expect(rewardRarity('new', ItemKind.Stat, false)).toBe('base');
    expect(rewardRarity('evolved', ItemKind.Effect, false)).toBe('effect');
  });

  it('każda rzadkość ma motyw, a wstążki mają tylko trzy najwyższe', () => {
    for (const rarity of ['base', 'effect', 'development', 'evolution', 'relic'] as const) {
      expect(REWARD_THEMES[rarity].accent).toBeGreaterThan(0);
    }
    expect(Object.values(REWARD_THEMES).filter((t) => t.ribbon !== null)).toHaveLength(3);
    expect(REWARD_THEMES.base.ribbon).toBeNull();
    expect(REWARD_THEMES.effect.ribbon).toBeNull();
  });
});
