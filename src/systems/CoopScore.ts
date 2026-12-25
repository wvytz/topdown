import type { HitCredit, HitReport } from '@/core/combatTypes';

/** Wynik jednego bohatera od wejścia na piętro (co-op, krok 248: ekran „kto więcej” po bossie). */
export interface HeroTally {
  readonly damage: number;
  readonly kills: number;
  readonly combos: number;
  /** Ile razy podniósł partnera. */
  readonly revives: number;
  /** Ile razy sam padł. */
  readonly downs: number;
}

type MutableTally = { -readonly [K in keyof HeroTally]: number };

const emptyTally = (): MutableTally => ({ damage: 0, kills: 0, combos: 0, revives: 0, downs: 0 });

/** Licznik drużyny na jedno piętro. Miejsce 0 = P1, 1 = P2. Czysta logika. */
export class CoopScore {
  private readonly tallies: readonly [MutableTally, MutableTally] = [emptyTally(), emptyTally()];
  private readonly credits: readonly [HitCredit, HitCredit] = [this.creditFor(0), this.creditFor(1)];

  /** Podpis trafień bohatera z miejsca `seat`. */
  credit(seat: number): HitCredit {
    return this.credits[seat === 1 ? 1 : 0];
  }

  tally(seat: number): HeroTally {
    return this.tallies[seat === 1 ? 1 : 0];
  }

  /** Bohater padł; zwraca, ile razy padał wcześniej na tym piętrze. */
  downed(seat: number): number {
    const tally = this.tallies[seat === 1 ? 1 : 0];
    return tally.downs++;
  }

  /** Bohater z miejsca `seat` podniósł partnera. */
  revived(seat: number): void {
    this.tallies[seat === 1 ? 1 : 0].revives++;
  }

  private creditFor(seat: 0 | 1): HitCredit {
    return {
      seat,
      record: ({ damage, killed, combo }: HitReport): void => {
        const tally = this.tallies[seat];
        tally.damage += Math.max(0, damage);
        if (killed) tally.kills++;
        if (combo) tally.combos++;
      },
    };
  }
}

export interface RaceRow {
  readonly label: string;
  readonly values: readonly [number, number];
  /** Miejsce zwycięzcy wiersza; null — remis. */
  readonly winner: 0 | 1 | null;
}

function row(label: string, a: number, b: number, fewerWins = false): RaceRow {
  const values = [Math.round(a), Math.round(b)] as const;
  if (values[0] === values[1]) return { label, values, winner: null };
  const firstWins = fewerWins ? values[0] < values[1] : values[0] > values[1];
  return { label, values, winner: firstWins ? 0 : 1 };
}

/** Wiersze ekranu „kto więcej”. */
export function raceRows(first: HeroTally, second: HeroTally): RaceRow[] {
  return [
    row('OBRAŻENIA', first.damage, second.damage),
    row('POKONANI WROGOWIE', first.kills, second.kills),
    row('COMBO', first.combos, second.combos),
    row('PODNIESIENIA PARTNERA', first.revives, second.revives),
    row('UPADKI (MNIEJ = LEPIEJ)', first.downs, second.downs, true),
  ];
}

/** Nagłówek: kto zadał więcej obrażeń. */
export function raceHeadline(rows: readonly RaceRow[], tags: readonly [string, string]): string {
  const winner = rows[0]?.winner;
  return winner === null || winner === undefined ? 'REMIS!' : `${tags[winner]} ZADAJE WIĘCEJ!`;
}
