import { describe, expect, it } from 'vitest';
import { ITEM_POOL } from '@/config/lootConfig';
import { createRng } from '@/core/random';
import { ChoiceVaultState, pickVaultItems } from '@/systems/ChoiceVault';

describe('komnata wyboru', () => {
  it('losuje 5 różnych przedmiotów, deterministycznie', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const a = pickVaultItems(ITEM_POOL, 5, createRng(seed));
      expect(a).toHaveLength(5);
      expect(new Set(a).size).toBe(5);
      expect(pickVaultItems(ITEM_POOL, 5, createRng(seed))).toEqual(a);
    }
  });

  it('krótsza pula daje krótszy rząd', () => {
    expect(pickVaultItems(ITEM_POOL.slice(0, 3), 5, createRng(1))).toHaveLength(3);
    expect(pickVaultItems([], 5, createRng(1))).toEqual([]);
  });

  it('każdy bohater bierze dokładnie jeden, piedestał tylko raz', () => {
    const state = new ChoiceVaultState(pickVaultItems(ITEM_POOL, 5, createRng(3)));
    expect(state.claim(0, 0)).toBe('ok');
    expect(state.claim(1, 0)).toBe('already');
    expect(state.claim(0, 1)).toBe('taken');
    expect(state.claim(9, 1)).toBe('invalid');
    expect(state.isDone([0, 1])).toBe(false);
    expect(state.claim(2, 1)).toBe('ok');
    expect(state.isDone([0, 1])).toBe(true);
    expect(state.ownerOf(0)).toBe(0);
    expect(state.ownerOf(2)).toBe(1);
    expect(state.ownerOf(1)).toBeNull();
  });

  it('solo: po jednym wzięciu koniec; martwy partner nie blokuje', () => {
    const state = new ChoiceVaultState(['a', 'b'] as never);
    expect(state.isDone([0])).toBe(false);
    state.claim(1, 0);
    expect(state.isDone([0])).toBe(true);
  });
});
