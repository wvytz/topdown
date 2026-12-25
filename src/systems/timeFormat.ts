/** Zapis czasu (krok 247). Ułamki są obcinane, nie zaokrąglane — zapis nigdy nie pokazuje czasu lepszego niż był. */

const two = (n: number): string => String(n).padStart(2, '0');

/** Czas całego runu: h:mm:ss (życzenie właściciela: „h:min:sec obok wyniku”). */
export function formatRunTime(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** Czas walki z bossem: m:ss.d — dziesiąte sekundy, żeby było się o co ścigać. */
export function formatBossTime(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  return `${Math.floor(tenths / 600)}:${two(Math.floor(tenths / 10) % 60)}.${tenths % 10}`;
}
