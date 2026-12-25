-- Krok 247: czas runu przy wynikach i rekordy czasów walk z bossami. Uruchomić raz na istniejącej bazie:
--   npx wrangler d1 execute tower-crawler-scores --remote --file=migrations/0006_times.sql
ALTER TABLE scores ADD COLUMN time_ms INTEGER;
ALTER TABLE arena_scores ADD COLUMN time_ms INTEGER;
ALTER TABLE coop_scores ADD COLUMN time_ms INTEGER;
CREATE TABLE IF NOT EXISTS boss_times (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  boss       TEXT NOT NULL,
  coop       INTEGER NOT NULL,
  time_ms    INTEGER NOT NULL,
  name       TEXT,
  hero       TEXT,
  partner    TEXT,
  ip_hash    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS boss_times_best ON boss_times (boss, coop, time_ms);
CREATE INDEX IF NOT EXISTS boss_times_ip ON boss_times (ip_hash, created_at);
