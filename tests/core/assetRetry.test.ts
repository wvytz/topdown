import { describe, expect, it } from 'vitest';
import { missingAssets, missingAssetsMessage, retryUrl, type RequiredAsset } from '@/core/assetRetry';

const ASSETS: RequiredAsset[] = [
  { kind: 'json', key: 'json-a', url: 'assets/tilesets/a.json' },
  { kind: 'image', key: 'tex-a', url: 'assets/tilesets/a.png' },
  { kind: 'json', key: 'json-b', url: 'assets/tilesets/b.json' },
];

describe('assetRetry', () => {
  it('wskazuje tylko brakujące zasoby', () => {
    const have = new Set(['json-a', 'tex-a']);
    expect(missingAssets(ASSETS, (a) => have.has(a.key)).map((a) => a.key)).toEqual(['json-b']);
  });

  it('nic nie brakuje, gdy wszystko załadowano', () => {
    expect(missingAssets(ASSETS, () => true)).toEqual([]);
  });

  it('dopisuje parametr próby do adresu', () => {
    expect(retryUrl('assets/x.json', 1)).toBe('assets/x.json?retry=1');
    expect(retryUrl('assets/x.json?v=2', 2)).toBe('assets/x.json?v=2&retry=2');
  });

  it('komunikat wymienia brakujące pliki i radę', () => {
    const msg = missingAssetsMessage([ASSETS[2]!]);
    expect(msg).toContain('assets/tilesets/b.json');
    expect(msg).toContain('Ctrl+F5');
  });
});
