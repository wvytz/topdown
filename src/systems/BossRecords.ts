import { BOSS_RECORD_ORDER, BOSS_RECORD_TEXT } from '@/config/bossRecordConfig';
import { knownHero } from '@/systems/deathScreen';
import type { StartBoardLine } from '@/systems/startScoreboard';
import { formatBossTime } from '@/systems/timeFormat';

/**
 * Rekordy czasów walk z bossami (krok 247) — czysta logika; zapis i sieć są w `persistence/`.
 * Rekord to najkrótszy czas na bossa, osobno w grze solo i w co-opie (dwóch bohaterów bije szybciej).
 */
export interface BossRecord {
  /** `BossId` gospodarza areny. */
  readonly boss: string;
  readonly coop: boolean;
  /** Czas walki w ms czasu gry (bez pauzy i wyboru kart). */
  readonly time: number;
  readonly hero?: string;
  readonly partner?: string;
  readonly name?: string;
}

export function isBossRecord(value: unknown): value is BossRecord {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const textOk = (field: unknown) => field === undefined || typeof field === 'string';
  return (
    typeof v.boss === 'string' && typeof v.coop === 'boolean' && typeof v.time === 'number' && Number.isFinite(v.time) && v.time > 0 &&
    textOk(v.name) && textOk(v.hero) && textOk(v.partner)
  );
}

export function findRecord(records: readonly BossRecord[], boss: string, coop: boolean): BossRecord | null {
  return records.find((r) => r.boss === boss && r.coop === coop) ?? null;
}

/** Najlepsze czasy z obu list, po jednym na bossa i tryb; przy remisie zostaje wpis z `first` (był wcześniej). */
export function mergeRecords(first: readonly BossRecord[], second: readonly BossRecord[] = []): BossRecord[] {
  const best = new Map<string, BossRecord>();
  for (const record of [...first, ...second]) {
    const key = `${record.boss}|${record.coop ? 1 : 0}`;
    const current = best.get(key);
    if (!current || record.time < current.time) best.set(key, record);
  }
  return [...best.values()];
}

/** `record` — lepszy niż wszystkie znane czasy, `personal` — lepszy tylko od własnego, `none` — słabszy. */
export type BossTimeVerdict = 'record' | 'personal' | 'none';

export function judgeBossTime(time: number, own: BossRecord | null, best: BossRecord | null): BossTimeVerdict {
  // Pierwszy własny czas przy braku innych rekordów też jest rekordem.
  if ((best === null || time < best.time) && (own === null || time < own.time)) return 'record';
  return own === null || time < own.time ? 'personal' : 'none';
}

export interface BossTimerState {
  readonly fighting: boolean;
  readonly defeated: boolean;
}

/**
 * Stoper jednej walki: rusza z przebudzeniem bossa i liczy każdą klatkę gry aż do zwycięstwa
 * (także chwile, gdy nikt nie „walczy”, np. boss wychodzi z windy). Pauza i karty nie wywołują `update`.
 */
export class BossTimer {
  private ms: number | null = null;
  private done = false;

  /** Zwraca czas walki dokładnie raz — w klatce zwycięstwa. */
  update(deltaMs: number, state: BossTimerState): number | null {
    if (this.done) return null;
    if (this.ms === null) {
      if (state.fighting) this.ms = 0;
      // Pokonany bez walki (skrót deweloperski) — nic nie liczymy.
      else if (state.defeated) this.done = true;
      return null;
    }
    this.ms += Math.max(0, deltaMs);
    if (!state.defeated) return null;
    this.done = true;
    return Math.round(this.ms);
  }

  /** Czas trwającej walki; null przed walką i po niej. */
  get elapsed(): number | null {
    return this.done ? null : this.ms;
  }
}

/** Sekcja tablicy na ekranie głównym: każdy boss wspinaczki w kolejności pięter, „—” gdy bez czasu. */
export function bossRecordLines(records: readonly BossRecord[], own: readonly BossRecord[], coop: boolean, title: string): StartBoardLine[] {
  const lines: StartBoardLine[] = [{ text: title, tone: 'title' }];
  for (const { id, label } of BOSS_RECORD_ORDER) {
    const record = findRecord(records, id, coop);
    if (!record) {
      lines.push({ text: `${label}  —`, tone: 'dim', hero: null });
      continue;
    }
    const mine = findRecord(own, id, coop);
    const isOwn = mine !== null && mine.time <= record.time;
    const holder = record.name ? `  ${record.name}` : '';
    lines.push({ text: `${label}  ${formatBossTime(record.time)}${holder}`, tone: isOwn ? 'own' : 'item', hero: knownHero(record.hero) });
  }
  return lines;
}

/**
 * Strony środka ekranu głównego z rekordami: rekordy (wszyscy), „twoje czasy”, gdy różnią się od rekordów,
 * i co-op, gdy ktoś w nim grał. Bez żadnego czasu — brak stron (tablice wyników stoją same).
 */
export function bossRecordPages(shared: readonly BossRecord[], own: readonly BossRecord[]): StartBoardLine[][] {
  const best = mergeRecords(shared, own);
  const pages: StartBoardLine[][] = [];
  const solo = (list: readonly BossRecord[]) => list.filter((r) => !r.coop);
  if (solo(best).length > 0) pages.push(bossRecordLines(best, own, false, BOSS_RECORD_TEXT.records));
  const beaten = solo(own).some((mine) => (findRecord(best, mine.boss, false)?.time ?? mine.time) < mine.time);
  if (beaten) pages.push(bossRecordLines(own, own, false, BOSS_RECORD_TEXT.own));
  if (best.some((r) => r.coop)) pages.push(bossRecordLines(best, own, true, BOSS_RECORD_TEXT.coop));
  return pages;
}
