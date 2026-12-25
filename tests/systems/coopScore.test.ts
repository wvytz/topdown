import { describe, expect, it } from 'vitest';
import { CoopScore, raceHeadline, raceRows } from '@/systems/CoopScore';

describe('licznik „kto więcej” (krok 248)', () => {
  it('sumuje obrażenia, pokonanych i combo osobno dla miejsc', () => {
    const score = new CoopScore();
    score.credit(0).record({ damage: 20, killed: false, combo: false });
    score.credit(0).record({ damage: 40, killed: true, combo: true });
    score.credit(1).record({ damage: 15, killed: true, combo: false });
    expect(score.tally(0)).toMatchObject({ damage: 60, kills: 1, combos: 1 });
    expect(score.tally(1)).toMatchObject({ damage: 15, kills: 1, combos: 0 });
    expect(score.credit(1).seat).toBe(1);
  });

  it('powalenia zwracają, ile razy bohater padał wcześniej', () => {
    const score = new CoopScore();
    expect(score.downed(1)).toBe(0);
    expect(score.downed(1)).toBe(1);
    expect(score.downed(0)).toBe(0);
    score.revived(0);
    expect(score.tally(0)).toMatchObject({ revives: 1, downs: 1 });
    expect(score.tally(1)).toMatchObject({ revives: 0, downs: 2 });
  });

  it('wskazuje zwycięzcę wiersza; przy upadkach mniej znaczy lepiej', () => {
    const score = new CoopScore();
    score.credit(1).record({ damage: 100, killed: false, combo: false });
    score.downed(1);
    const rows = raceRows(score.tally(0), score.tally(1));
    expect(rows[0]).toMatchObject({ values: [0, 100], winner: 1 });
    expect(rows[1]?.winner).toBeNull();
    expect(rows[4]).toMatchObject({ values: [0, 1], winner: 0 });
    expect(raceHeadline(rows, ['P1', 'P2'])).toBe('P2 ZADAJE WIĘCEJ!');
    expect(raceHeadline(raceRows(score.tally(0), score.tally(0)), ['P1', 'P2'])).toBe('REMIS!');
  });
});
