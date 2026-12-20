import { HIGHSCORE_BOARDS, HIGHSCORE_CONFIG, HIGHSCORE_LEGACY_KEYS } from '@/config/lootConfig';
import type { HighscoreBoardId } from '@/config/lootConfig';
import type { ScoreComparator } from '@/systems/Highscores';
import { compareArenaScores, compareScores } from '@/systems/Highscores';
import { HighscoreStorage } from '@/persistence/HighscoreStorage';
import { SharedHighscores } from '@/persistence/SharedHighscores';
import { createRemoteScoreSource } from '@/persistence/remoteScores';
import { browserLocalStorage } from '@/persistence/scopedStorage';
import { currentPlatform } from '@/core/platform';
import { diag } from '@/diagnostics/DiagnosticsHub';

/**
 * Wersja mobilna (krok 96) ma własne, tylko lokalne tablice: automatyczne celowanie na dotyku ułatwia grę,
 * więc wyniki z telefonu nie mieszają się z wynikami z myszy. Wspólna tablica telefonów — do decyzji właściciela.
 */
const MOBILE_KEY_SUFFIX = '.mobile';

/** Porządek każdej tablicy: wspinaczka — złoto, areny (krok 91a) — najpierw osiągnięta arena. */
export const BOARD_ORDER: Readonly<Record<HighscoreBoardId, ScoreComparator>> = {
  tower: compareScores,
  arenas: compareArenaScores,
  coop: compareScores,
};

/** Magazyn, z którego da się usuwać klucze (localStorage albo atrapa w testach). */
export type RemovableStorage = Pick<Storage, 'removeItem'>;

/**
 * Po resecie tablic (krok 202) kasuje z przeglądarki klucze v1: lokalne rekordy, kolejkę niewysłanych wyników
 * i zapamiętane miejsca — także wariant telefonu (`.mobile`). Bezpieczne do wielokrotnego wołania.
 */
export function purgeLegacyHighscores(storage: RemovableStorage | null): void {
  if (!storage) return;
  for (const key of HIGHSCORE_LEGACY_KEYS) {
    for (const suffix of ['', MOBILE_KEY_SUFFIX]) {
      try {
        storage.removeItem(key + suffix);
      } catch {
        // Zablokowany magazyn — stare klucze po prostu zostają nieużywane.
      }
    }
  }
}

/** Tablica wyników (lokalna + wspólna) w przeglądarce — ta sama dla ekranu śmierci i ekranu startowego. */
export function createBoardHighscores(board: HighscoreBoardId): SharedHighscores {
  purgeLegacyHighscores(browserLocalStorage());
  const mobile = currentPlatform() === 'mobile';
  const suffix = mobile ? MOBILE_KEY_SUFFIX : '';
  const { path } = HIGHSCORE_BOARDS[board];
  const storageKey = HIGHSCORE_BOARDS[board].storageKey + suffix;
  const outboxKey = HIGHSCORE_BOARDS[board].outboxKey + suffix;
  const compare = BOARD_ORDER[board];
  const storage = HighscoreStorage.browserStorage();
  return new SharedHighscores(
    new HighscoreStorage(storage, HIGHSCORE_CONFIG.maxEntries, HIGHSCORE_CONFIG.podiumSize, storageKey, compare),
    mobile ? null : createRemoteScoreSource(path),
    storage,
    {
      maxEntries: HIGHSCORE_CONFIG.maxEntries,
      podiumSize: HIGHSCORE_CONFIG.podiumSize,
      timeoutMs: HIGHSCORE_CONFIG.remoteTimeoutMs,
      maxOutbox: HIGHSCORE_CONFIG.maxOutbox,
      outboxKey,
      compare,
      onRejected: (entry, status) => diag.note('score-rejected', { board, status, score: entry.score, floor: entry.floor }, 'warn', 'Worker odrzucił wynik na stałe'),
    },
  );
}
