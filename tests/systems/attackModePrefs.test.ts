import { describe, expect, it } from 'vitest';
import { HeroId } from '@/core/heroTypes';
import { parseManualHeroes, serializeManualHeroes, toggleManualHero } from '@/systems/attackModePrefs';

describe('atak automatyczny osobno dla każdej postaci (krok 231)', () => {
  it('bez zapisu każda postać ma atak automatyczny', () => {
    expect(parseManualHeroes(null, null).size).toBe(0);
  });

  it('przełączenie jednej postaci nie rusza pozostałych i da się cofnąć', () => {
    const manual = toggleManualHero(new Set(), HeroId.Archer);
    expect([...manual]).toEqual([HeroId.Archer]);
    expect(parseManualHeroes(serializeManualHeroes(manual), null)).toEqual(manual);
    expect(toggleManualHero(manual, HeroId.Archer).size).toBe(0);
  });

  it('dawne „ręczny” dotyczy wszystkich, ale nowy zapis ma pierwszeństwo', () => {
    expect(parseManualHeroes(null, 'manual').size).toBe(Object.values(HeroId).length);
    expect(parseManualHeroes(null, 'auto').size).toBe(0);
    expect(parseManualHeroes('[]', 'manual').size).toBe(0);
  });

  it('zepsuty zapis daje tryb domyślny, a nieznane nazwy są pomijane', () => {
    expect(parseManualHeroes('{', 'manual').size).toBe(0);
    expect(parseManualHeroes(`["ktos","${HeroId.Barbarian}"]`, null)).toEqual(new Set([HeroId.Barbarian]));
  });
});
