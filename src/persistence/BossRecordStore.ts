import { BOSS_RECORD_CONFIG } from '@/config/bossRecordConfig';
import { HIGHSCORE_CONFIG } from '@/config/lootConfig';
import { NAME_FILTER_CONFIG } from '@/config/nameFilterConfig';
import { isNameAllowed } from '@/systems/NameFilter';
import { currentPlatform } from '@/core/platform';
import type { BossRecord } from '@/systems/BossRecords';
import { findRecord, isBossRecord, mergeRecords } from '@/systems/BossRecords';
import type { KeyValueStorage } from '@/persistence/HighscoreStorage';
import { PlayerName } from '@/persistence/PlayerName';
import { createRemoteBossTimeSource } from '@/persistence/remoteBossTimes';
import type { RemoteBossTimeSource } from '@/persistence/remoteBossTimes';
import { browserLocalStorage } from '@/persistence/scopedStorage';

export interface BossRecordStoreOptions {
  readonly storageKey: string;
  readonly sharedKey: string;
  readonly timeoutMs: number;
  /** Imię gracza z tablicy wyników; czas bez imienia nie idzie na wspólną listę, dopóki imię nie będzie znane. */
  readonly playerName: () => string | null;
}

/**
 * Rekordy bossów: własne (zapis natychmiast) i wspólne (kopia w przeglądarce, odświeżana z sieci).
 * Bez sieci nic nie ginie — przy następnym odświeżeniu lepsze własne czasy lecą na wspólną listę.
 */
export class BossRecordStore {
  private readonly memory = new Map<string, BossRecord[]>();

  constructor(
    private readonly storage: KeyValueStorage | null,
    private readonly remote: RemoteBossTimeSource | null,
    private readonly options: BossRecordStoreOptions,
  ) {}

  own(): BossRecord[] {
    return this.load(this.options.storageKey);
  }

  /** Ostatnio pobrana wspólna lista. */
  shared(): BossRecord[] {
    return this.load(this.options.sharedKey);
  }

  /** Najlepszy znany czas (własny albo wspólny). */
  best(boss: string, coop: boolean): BossRecord | null {
    return findRecord(mergeRecords(this.shared(), this.own()), boss, coop);
  }

  /** Zapisuje czas, jeśli jest lepszy od własnego. */
  record(entry: BossRecord): void {
    this.save(this.options.storageKey, mergeRecords(this.own(), [entry]));
  }

  /**
   * Pobiera wspólne rekordy i dosyła własne lepsze czasy (z imieniem). null = brak usługi albo sieci.
   */
  async sync(): Promise<BossRecord[] | null> {
    if (!this.remote) return null;
    let shared: BossRecord[];
    try {
      shared = (await this.remote.fetch(this.timeout())).filter(isBossRecord);
    } catch {
      return null;
    }
    const name = this.options.playerName();
    for (const mine of this.own()) {
      const owner = mine.name ?? name;
      const current = findRecord(shared, mine.boss, mine.coop);
      if (!owner || (current && current.time <= mine.time)) continue;
      const entry = { ...mine, name: owner };
      try {
        await this.remote.submit(entry, this.timeout());
      } catch {
        continue; // odrzucone albo brak sieci — spróbujemy przy następnym odświeżeniu
      }
      shared = mergeRecords([entry], shared);
    }
    this.save(this.options.sharedKey, shared);
    return shared;
  }

  private timeout(): AbortSignal {
    return AbortSignal.timeout(this.options.timeoutMs);
  }

  private load(key: string): BossRecord[] {
    const fallback = this.memory.get(key) ?? [];
    if (!this.storage) return [...fallback];
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(key) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter(isBossRecord) : [];
    } catch {
      return [...fallback];
    }
  }

  private save(key: string, records: BossRecord[]): void {
    this.memory.set(key, records);
    try {
      this.storage?.setItem(key, JSON.stringify(records));
    } catch {
      // Zablokowany magazyn — rekordy zostają w pamięci.
    }
  }
}

/** Rekordy w przeglądarce; telefon — jak przy tablicach wyników — ma tylko własne (krok 96). */
export function createBossRecordStore(): BossRecordStore {
  const mobile = currentPlatform() === 'mobile';
  const suffix = mobile ? '.mobile' : '';
  const storage = browserLocalStorage();
  const names = new PlayerName(storage);
  return new BossRecordStore(storage, mobile ? null : createRemoteBossTimeSource(BOSS_RECORD_CONFIG.path), {
    storageKey: BOSS_RECORD_CONFIG.storageKey + suffix,
    sharedKey: BOSS_RECORD_CONFIG.sharedKey + suffix,
    timeoutMs: HIGHSCORE_CONFIG.remoteTimeoutMs,
    playerName: () => {
      const name = names.load();
      return name && isNameAllowed(name, NAME_FILTER_CONFIG) ? name : null;
    },
  });
}
