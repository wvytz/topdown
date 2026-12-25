import { describe, expect, it } from 'vitest';
import { bossForFloor } from '@/config/bossConfig';
import { BOSS_RECORD_ORDER } from '@/config/bossRecordConfig';
import { TOWER_CONFIG } from '@/config/towerConfig';
import { HeroId } from '@/core/heroTypes';
import { formatScoreRow } from '@/systems/deathScreen';
import { NEW_RUN, RunState, newRun } from '@/systems/RunState';
import { startBoardValue } from '@/systems/startScoreboard';
import { BossTimer, bossRecordPages, findRecord, judgeBossTime, mergeRecords } from '@/systems/BossRecords';
import type { BossRecord } from '@/systems/BossRecords';
import { formatBossTime, formatRunTime } from '@/systems/timeFormat';

const r = (boss: string, time: number, name?: string, coop = false): BossRecord => ({ boss, time, coop, ...(name && { name }) });

describe('zapis czasu (krok 247)', () => {
  it('czas runu jako h:mm:ss, walki jako m:ss.d — ułamki obcięte', () => {
    expect(formatRunTime(0)).toBe('0:00:00');
    expect(formatRunTime(23 * 60_000 + 41_999)).toBe('0:23:41');
    expect(formatRunTime(3_600_000 + 2 * 60_000 + 3_000)).toBe('1:02:03');
    expect(formatBossTime(18_499)).toBe('0:18.4');
    expect(formatBossTime(83_400)).toBe('1:23.4');
  });
});

describe('stoper walki z bossem', () => {
  const fighting = { fighting: true, defeated: false };
  const quiet = { fighting: false, defeated: false };
  const won = { fighting: false, defeated: true };

  it('rusza z przebudzeniem, liczy też przerwy walki i oddaje czas raz', () => {
    const timer = new BossTimer();
    expect(timer.update(500, quiet)).toBeNull();
    expect(timer.elapsed).toBeNull();
    timer.update(16, fighting);
    timer.update(1000, fighting);
    timer.update(700, quiet); // np. boss wychodzi z windy
    expect(timer.elapsed).toBe(1700);
    expect(timer.update(0, won)).toBe(1700);
    expect(timer.update(0, won)).toBeNull();
    expect(timer.elapsed).toBeNull();
  });

  it('boss pokonany bez walki (skrót deweloperski) nie daje czasu', () => {
    const timer = new BossTimer();
    expect(timer.update(16, won)).toBeNull();
    expect(timer.update(16, fighting)).toBeNull();
    expect(timer.elapsed).toBeNull();
  });
});

describe('rekordy bossów', () => {
  it('najlepszy czas na bossa i tryb; co-op osobno', () => {
    const merged = mergeRecords([r('a', 20, 'Ala'), r('a', 9, 'Para', true)], [r('a', 15, 'Ola'), r('b', 30)]);
    expect(findRecord(merged, 'a', false)?.name).toBe('Ola');
    expect(findRecord(merged, 'a', true)?.name).toBe('Para');
    expect(findRecord(merged, 'b', false)?.time).toBe(30);
  });

  it('rozróżnia nowy rekord, własny najlepszy czas i słabszy', () => {
    expect(judgeBossTime(10, null, null)).toBe('record');
    expect(judgeBossTime(10, r('a', 20), r('a', 12))).toBe('record');
    expect(judgeBossTime(15, r('a', 20), r('a', 12))).toBe('personal');
    expect(judgeBossTime(15, null, r('a', 12))).toBe('personal');
    expect(judgeBossTime(25, r('a', 20), r('a', 12))).toBe('none');
    expect(judgeBossTime(12, r('a', 12), r('a', 12))).toBe('none');
  });

  it('lista ma bossów wspinaczki z pięter 1–7 w kolejności', () => {
    const floors = Array.from({ length: TOWER_CONFIG.floorsPerLoop }, (_, i) => bossForFloor(i + 1).id);
    expect(BOSS_RECORD_ORDER.map((b) => b.id)).toEqual(floors);
  });

  it('strony ekranu głównego: brak czasów — brak stron; „twoje czasy” tylko, gdy ktoś ma lepsze', () => {
    const boss = BOSS_RECORD_ORDER[0]!.id;
    expect(bossRecordPages([], [])).toEqual([]);
    expect(bossRecordPages([], [r(boss, 20_000, 'Leon')])).toHaveLength(1);
    const pages = bossRecordPages([r(boss, 10_000, 'Misiek')], [r(boss, 20_000, 'Leon')]);
    expect(pages.map((p) => p[0]!.text)).toEqual(['REKORDY BOSSÓW', 'TWOJE CZASY']);
    expect(pages[0]![1]!.text).toContain('0:10.0  Misiek');
    expect(pages[1]![1]!.text).toContain('0:20.0  Leon');
    expect(bossRecordPages([], [r(boss, 9_000, 'Para', true)]).map((p) => p[0]!.text)).toEqual(['BOSSOWIE W CO-OPIE']);
  });
});

describe('czas runu przy wyniku', () => {
  it('rośnie w runie i przechodzi przez punkt kontrolny piętra', () => {
    const run = new RunState(newRun(HeroId.Archer));
    run.addTime(16.6);
    run.addTime(1000);
    const next = new RunState(run.snapshot(50));
    next.addTime(500);
    expect(next.timeMs).toBe(1517);
  });

  it('run sprzed pomiaru nie dostaje zaniżonego czasu', () => {
    const { timeMs: _none, ...old } = NEW_RUN;
    const run = new RunState(old);
    run.addTime(1000);
    expect(run.timeMs).toBeNull();
    expect(run.snapshot(null).timeMs).toBeUndefined();
  });

  it('jest w wierszu tablicy na ekranie końca i w menu; wpis bez czasu wygląda jak dotąd', () => {
    const entry = { score: 1121, floor: 7, timestamp: 1, name: 'Leon' };
    const timed = { ...entry, time: 1_421_000 };
    const row = (e: typeof entry) => formatScoreRow({ rank: 1, entry: e, isCurrent: false });
    expect(row(entry)).toBe('1. Leon · 1121 złota · piętro 7');
    expect(row(timed)).toBe('1. Leon · 1121 złota · piętro 7 · 0:23:41');
    expect(startBoardValue(entry, false)).toBe('1121 zł · piętro 7');
    expect(startBoardValue(timed, false)).toBe('1121 zł · 0:23:41');
    expect(startBoardValue(timed, true)).toBe('a.7 · 1121 zł · 0:23:41');
  });
});
