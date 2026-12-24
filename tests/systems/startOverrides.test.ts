import { describe, expect, it } from 'vitest';
import { parseStartOverrides } from '@/systems/startOverrides';
import { RunState, newRun } from '@/systems/RunState';
import { HeroId } from '@/core/heroTypes';
import { DeadlyTrialKind } from '@/systems/DeadlyTrials';

describe('start z adresu — run testowy (krok 41g)', () => {
  it('bez parametrów: zwykły run', () => {
    expect(parseStartOverrides('')).toEqual({ practice: false });
    expect(parseStartOverrides('?hero=sorceress')).toEqual({ practice: false });
  });

  it('piętro > 1 albo seed: run testowy', () => {
    expect(parseStartOverrides('?floor=6&hero=sorceress')).toEqual({ floor: 6, practice: true });
    expect(parseStartOverrides('?seed=3')).toEqual({ runSeed: 3, practice: true });
    expect(parseStartOverrides('?floor=1')).toEqual({ floor: 1, practice: false });
  });

  it('?boss=1: start w arenie, run testowy; inne wartości pomijane', () => {
    expect(parseStartOverrides('?boss=1&floor=3')).toEqual({ atBoss: true, floor: 3, practice: true });
    expect(parseStartOverrides('?boss=0')).toEqual({ practice: false });
  });

  it('?vault=1 (krok U4f): start w skarbcu pająków, run testowy', () => {
    expect(parseStartOverrides('?vault=1&floor=2')).toEqual({ atVault: true, floor: 2, practice: true });
    expect(parseStartOverrides('?vault=0')).toEqual({ practice: false });
  });

  it('wydarzenie w pokojach i przeklęta skrzynia z adresu (krok U8) — run testowy', () => {
    expect(parseStartOverrides('?event=purse')).toEqual({ roomEvent: 'purse', practice: true });
    expect(parseStartOverrides('?event=nope')).toEqual({ practice: false });
    expect(parseStartOverrides('?chest=1')).toEqual({ cursedChest: true, practice: true });
  });

  it('błędne wartości są pomijane', () => {
    expect(parseStartOverrides('?floor=0&seed=abc')).toEqual({ practice: false });
    expect(parseStartOverrides('?floor=2.5&seed=')).toEqual({ practice: false });
  });

  it('znacznik testowego runu przechodzi przez kolejne piętra', () => {
    const run = new RunState(newRun(HeroId.Sorceress, true));
    expect(run.snapshot(10).practice).toBe(true);
    expect(new RunState(newRun(HeroId.Barbarian)).snapshot(null).practice).toBe(false);
  });

  it('przełącznik wag z adresu (krok 188) robi run testowy', () => {
    expect(parseStartOverrides('?wagi=0')).toEqual({ practice: true });
    expect(parseStartOverrides('?wagi=1')).toEqual({ practice: true });
  });

  it('wyłączenie wiru miotły (krok 237) robi run testowy', () => {
    expect(parseStartOverrides('?spin=0')).toEqual({ practice: true });
  });

  it('adres wymusza zabójczą próbę (krok 197: ?torches=1)', () => {
    expect(parseStartOverrides('?torches=1').trial).toBe(DeadlyTrialKind.Torches);
    expect(parseStartOverrides('?memory=1').trial).toBe(DeadlyTrialKind.Memory);
    expect(parseStartOverrides('?trial=1').trial).toBe('any');
    expect(parseStartOverrides('?torches=0').trial).toBeUndefined();
  });
});
