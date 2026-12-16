/**
 * Ponawianie krytycznych zasobów (arkusze kafli). Gdy przeglądarka nie pobierze pliku (zła sieć, zepsuty
 * cache po wdrożeniu), Phaser i tak kończy ładowanie, a BootScene dostawał `undefined` zamiast arkusza
 * i padał na `tileset.groups`. Czysta logika: co brakuje i pod jakim adresem spróbować jeszcze raz.
 */

/** Zasób wymagany do startu: klucz w cache Phasera i adres. */
export interface RequiredAsset {
  readonly kind: 'json' | 'image' | 'spritesheet';
  readonly key: string;
  readonly url: string;
}

/** Zasoby, których brakuje (według predykatu „czy jest w cache”). */
export function missingAssets(assets: readonly RequiredAsset[], exists: (asset: RequiredAsset) => boolean): RequiredAsset[] {
  return assets.filter((asset) => !exists(asset));
}

/** Adres z parametrem omijającym zepsuty cache przeglądarki; numer próby odróżnia kolejne podejścia. */
export function retryUrl(url: string, attempt: number): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}retry=${attempt}`;
}

/** Komunikat dla gracza, gdy po ponowieniu nadal brakuje plików. */
export function missingAssetsMessage(missing: readonly RequiredAsset[]): string {
  const names = missing.map((asset) => asset.url).join(', ');
  return `Nie udało się pobrać plików gry (${names}). Odśwież stronę z pominięciem cache (Ctrl+F5) i sprawdź połączenie.`;
}
