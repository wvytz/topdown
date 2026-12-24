/**
 * Test dasha `?dashtest=1` (krok 210): seria prób „skocz na wskazany cel” z wynikiem w procentach i pikselach.
 * Służy do porównań (klawiatury, bohaterowie) — wszystkie progi tutaj, żeby wyniki z różnych dni były porównywalne.
 */
export const DASH_TEST_CONFIG = {
  /** Cel dasha liczy się jako trafiony, gdy lądowanie jest nie dalej niż tyle px od jego środka (pół kafla). */
  hitRadiusPx: 16,
  /** Kierunek dasha odbiegający o więcej stopni od celu uznajemy za „zły kierunek”. */
  wrongDirectionDeg: 20,
  /** Serie: ile prób na każdy z 8 kierunków (oś i skos) i ile prób „przerzutu” (najpierw przeciwny klawisz, potem właściwy). */
  repeatsPerDirection: 2,
  flipTrials: 4,
  /** Przerwa przed każdą próbą (ms, losowa) — gracz nie zgaduje momentu. */
  restMs: { min: 600, max: 1100 },
  /** Ile ms pokazujemy wynik próby. */
  resultMs: 900,
  /** Próba bez dasha przepada po tylu ms. */
  timeoutMs: 7000,
  /** Spacja doszła do przeglądarki, a dash nie ruszył po tylu ms → „zgubiona Spacja”. */
  lostMs: 250,
  /** Brakujący klawisz kierunku może dojść w tym oknie po Spacji (ms) — wtedy to „spóźniony klawisz”, nie brak. */
  lateKeyMs: 150,
  /** Gra rozumie „brak ruchu” mimo wciśniętego kierunku dłużej niż tyle ms → „zamrożenie”. */
  freezeMs: 150,
  /** Tyle ostatnich wyników trzymamy w pamięci przeglądarki do porównań. */
  historySize: 8,
  storageKey: 'topdown.dashtest.v1',
  /** Pole testowe: pół szerokości i pół wysokości (px). */
  arena: { halfWidth: 180, halfHeight: 130 },
} as const;
