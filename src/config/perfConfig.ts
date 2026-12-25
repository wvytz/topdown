/**
 * Licznik wydajności `?perf=1` (krok U0): ile ostatnich klatek liczymy i progi „wolnej” klatki.
 * Ten sam licznik czyta skrypt `npm run perf`, żeby pomiar z automatu i z telefonu właściciela był porównywalny.
 */
export const PERF_CONFIG = {
  /** Okno statystyk: ostatnie klatki (ok. 5 s przy 60 FPS). */
  windowFrames: 300,
  /** Klatka dłuższa niż tyle ms gubi 60 FPS. */
  slowFrameMs: 1000 / 60 + 1,
  /** Klatka dłuższa niż tyle ms to widoczne szarpnięcie (poniżej 30 FPS). */
  jankFrameMs: 1000 / 30 + 1,
  /** Co ile ms odświeżać napis licznika. */
  refreshMs: 500,
  /**
   * Równe klatki na telefonie (krok 250, `systems/FramePacer.ts`): ekran z odświeżaniem częstszym niż `capBelowMs`
   * (120, 144 Hz) dostaje klatkę co drugie odświeżenie. 90 Hz i 60 Hz bez zmian.
   */
  pacing: { capBelowMs: 9.5, targetMs: 1000 / 60, minSamples: 30, windowSamples: 90, maxSampleMs: 100 },
  /** `?fps=max` — bez ograniczenia, do porównania na telefonie. */
  uncappedParam: 'fps',
  uncappedValue: 'max',
} as const;

/** Krok 233: zapas (px świata) wokół komnaty próby, zanim przestaniemy ją rysować — wahadła i aury wystają poza pokój. */
export const RENDER_CULL_MARGIN_PX = 128;
