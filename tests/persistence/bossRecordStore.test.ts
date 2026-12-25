import { describe, expect, it } from 'vitest';
import { BossRecordStore } from '@/persistence/BossRecordStore';
import { createWorkerBossTimeSource } from '@/persistence/remoteBossTimes';
import type { RemoteBossTimeSource } from '@/persistence/remoteBossTimes';
import type { BossRecord } from '@/systems/BossRecords';

const storage = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

const server = (initial: BossRecord[] = []) => {
  const sent: BossRecord[] = [];
  const source: RemoteBossTimeSource = {
    fetch: async () => initial,
    submit: async (record) => void sent.push(record),
  };
  return { source, sent };
};

const options = (name: string | null) => ({ storageKey: 'own', sharedKey: 'shared', timeoutMs: 1000, playerName: () => name });

describe('rekordy bossów w przeglądarce (krok 247)', () => {
  it('trzyma najlepszy własny czas', () => {
    const store = new BossRecordStore(storage(), null, options(null));
    store.record({ boss: 'a', coop: false, time: 30 });
    store.record({ boss: 'a', coop: false, time: 40 });
    expect(store.own()).toEqual([{ boss: 'a', coop: false, time: 30 }]);
  });

  it('dosyła tylko czasy lepsze od wspólnych, z zapamiętanym imieniem', async () => {
    const { source, sent } = server([{ boss: 'a', coop: false, time: 10, name: 'Misiek' }]);
    const store = new BossRecordStore(storage(), source, options('Leon'));
    store.record({ boss: 'a', coop: false, time: 30 });
    store.record({ boss: 'b', coop: false, time: 25 });
    await store.sync();
    expect(sent).toEqual([{ boss: 'b', coop: false, time: 25, name: 'Leon' }]);
    expect(store.best('a', false)?.name).toBe('Misiek');
    expect(store.best('b', false)?.name).toBe('Leon');
  });

  it('bez imienia czas czeka lokalnie', async () => {
    const { source, sent } = server();
    const store = new BossRecordStore(storage(), source, options(null));
    store.record({ boss: 'a', coop: false, time: 30 });
    await store.sync();
    expect(sent).toEqual([]);
    expect(store.best('a', false)?.time).toBe(30);
  });

  it('adapter workera zamienia 0/1 na tryb i pomija puste pola', async () => {
    const source = createWorkerBossTimeSource('https://w.example/', async () => new Response(JSON.stringify([{ boss: 'a', coop: 0, time: 5, name: null, hero: 'archer' }])), '/boss-times');
    expect(await source.fetch(new AbortController().signal)).toEqual([{ boss: 'a', coop: false, time: 5, hero: 'archer' }]);
  });
});
