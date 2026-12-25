import type { BossRecord } from '@/systems/BossRecords';

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Wspólne rekordy bossów (krok 247). Obie metody rzucają przy błędzie sieci lub odpowiedzi. */
export interface RemoteBossTimeSource {
  fetch(signal: AbortSignal): Promise<BossRecord[]>;
  submit(record: BossRecord, signal: AbortSignal): Promise<void>;
}

/** Adapter workera Cloudflare: GET/POST na `<adres>/boss-times`. */
export function createWorkerBossTimeSource(baseUrl: string, fetchFn: FetchFn, path: string): RemoteBossTimeSource {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}${path}`;
  return {
    async fetch(signal) {
      const response = await fetchFn(endpoint, { signal });
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error(`${path}: zła odpowiedź`);
      return data.map((row: unknown) => {
        if (typeof row !== 'object' || row === null) return row;
        // Puste pola przychodzą jako `null`, a tryb co-op jako 0/1.
        const fields = Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null));
        return { ...fields, coop: Boolean(fields.coop) };
      }) as BossRecord[];
    },
    async submit(record, signal) {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boss: record.boss,
          coop: record.coop,
          time: record.time,
          name: record.name,
          hero: record.hero,
          ...(record.partner !== undefined && { partner: record.partner }),
        }),
        signal,
      });
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    },
  };
}

/** Bez `VITE_SCORES_URL` (podglądy, tryb dev) rekordy są tylko lokalne. */
export function createRemoteBossTimeSource(path: string): RemoteBossTimeSource | null {
  const url: unknown = import.meta.env.VITE_SCORES_URL;
  if (typeof url !== 'string' || url.trim() === '' || typeof fetch !== 'function') return null;
  return createWorkerBossTimeSource(url.trim(), (input, init) => fetch(input, init), path);
}
