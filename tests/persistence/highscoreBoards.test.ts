import { describe, expect, it } from 'vitest';
import { HIGHSCORE_BOARDS, HIGHSCORE_LEGACY_KEYS } from '@/config/lootConfig';
import { purgeLegacyHighscores } from '@/persistence/highscoreBoards';

describe('reset tablic wyników (krok 202)', () => {
  it('klucze bieżącej wersji nie pokrywają się z kluczami v1', () => {
    for (const board of Object.values(HIGHSCORE_BOARDS)) {
      for (const key of [board.storageKey, board.outboxKey, board.seenKey]) {
        expect(HIGHSCORE_LEGACY_KEYS).not.toContain(key);
      }
    }
    expect(HIGHSCORE_LEGACY_KEYS).toHaveLength(9);
  });

  it('kasuje stare klucze (też telefonu) i nie rusza nowych ani cudzych', () => {
    const data = new Map<string, string>();
    for (const key of HIGHSCORE_LEGACY_KEYS) {
      data.set(key, 'x');
      data.set(`${key}.mobile`, 'x');
    }
    data.set(HIGHSCORE_BOARDS.tower.storageKey, '[1]');
    data.set(`${HIGHSCORE_BOARDS.tower.outboxKey}.mobile`, '[2]');
    data.set('tower-crawler.player-name.v1', 'Ala');
    purgeLegacyHighscores({ removeItem: (k) => void data.delete(k) });
    expect([...data.keys()].sort()).toEqual(
      [HIGHSCORE_BOARDS.tower.storageKey, `${HIGHSCORE_BOARDS.tower.outboxKey}.mobile`, 'tower-crawler.player-name.v1'].sort(),
    );
  });

  it('bez magazynu albo przy błędzie magazynu nie rzuca', () => {
    expect(() => purgeLegacyHighscores(null)).not.toThrow();
    expect(() => purgeLegacyHighscores({ removeItem: () => { throw new Error('zablokowany'); } })).not.toThrow();
  });
});
