/**
 * Podgląd przemiany na karcie nagrody (krok 229): przedmiot wiruje wokół pionowej osi, rozpędza się, na „kancie”
 * podmienia starą formę na nową, wyhamowuje i po chwili przenika z powrotem w starą. Czysta funkcja czasu —
 * rysuje to `effects/CardEvolvePreview.ts`.
 */

export interface EvolvePreviewConfig {
  /** Postój starej formy. */
  readonly restOldMs: number;
  /** Rozpędzanie obrotu starej formy (kończy się kantem). */
  readonly spinUpMs: number;
  /** Wyhamowanie obrotu nowej formy (zaczyna się kantem). */
  readonly spinDownMs: number;
  /** Postój nowej formy. */
  readonly restNewMs: number;
  /** Przenikanie z powrotem w starą formę. */
  readonly fadeBackMs: number;
  /** Liczba półobrotów przy rozpędzaniu — nieparzysta połówka (np. 4.5) kończy ruch dokładnie na kancie. */
  readonly spinUpHalfTurns: number;
  /** Liczba półobrotów przy hamowaniu (np. 3.5) — od kantu do ustawienia przodem. */
  readonly spinDownHalfTurns: number;
  /** Czas trwania pierścienia po podmianie formy. */
  readonly ringMs: number;
}

export interface EvolvePreviewFrame {
  readonly oldAlpha: number;
  readonly newAlpha: number;
  /** Szerokość ikony jako ułamek pełnej (obrót wokół pionowej osi), 0..1. */
  readonly width: number;
  /** Widać tył (ikona odbita i przyciemniona). */
  readonly back: boolean;
  /** Siła poświaty wokół ikony, 0..1. */
  readonly glow: number;
  /** Postęp pierścienia po podmianie (0..1) albo null. */
  readonly ring: number | null;
}

const GLOW_REST_OLD = 0.3;
const GLOW_REST_NEW = 0.65;

/** Długość jednej pętli podglądu. */
export function evolvePreviewLength(config: EvolvePreviewConfig): number {
  return config.restOldMs + config.spinUpMs + config.spinDownMs + config.restNewMs + config.fadeBackMs;
}

function face(angle: number): { readonly width: number; readonly back: boolean } {
  const c = Math.cos(angle);
  return { width: Math.abs(c), back: c < 0 };
}

/**
 * Klatka podglądu w chwili `time` od początku pętli. `calm` (ustawienie „mniej błysków”) — bez obrotu i pierścienia:
 * stara forma spokojnie przenika w nową.
 */
export function evolvePreviewFrame(time: number, config: EvolvePreviewConfig, calm: boolean): EvolvePreviewFrame {
  const length = evolvePreviewLength(config);
  let t = ((time % length) + length) % length;
  const still = { width: 1, back: false, ring: null };

  if (t < config.restOldMs) return { ...still, oldAlpha: 1, newAlpha: 0, glow: GLOW_REST_OLD };
  t -= config.restOldMs;

  const change = config.spinUpMs + config.spinDownMs;
  if (calm && t < change) {
    const p = t / change;
    return { ...still, oldAlpha: 1 - p, newAlpha: p, glow: GLOW_REST_OLD + (GLOW_REST_NEW - GLOW_REST_OLD) * p };
  }

  if (t < config.spinUpMs) {
    const p = t / config.spinUpMs;
    return { ...face(config.spinUpHalfTurns * Math.PI * p * p), oldAlpha: 1, newAlpha: 0, glow: GLOW_REST_OLD + (1 - GLOW_REST_OLD) * p, ring: null };
  }
  t -= config.spinUpMs;

  // Pierścień rusza w chwili podmiany i może trwać jeszcze na postoju nowej formy.
  const ring = !calm && t < config.ringMs ? t / config.ringMs : null;

  if (t < config.spinDownMs) {
    const p = t / config.spinDownMs;
    const start = Math.PI / 2;
    const angle = start + config.spinDownHalfTurns * Math.PI * (1 - (1 - p) * (1 - p));
    return { ...face(angle), oldAlpha: 0, newAlpha: 1, glow: 1 - (1 - GLOW_REST_NEW) * p, ring };
  }
  t -= config.spinDownMs;

  if (t < config.restNewMs) return { ...still, ring, oldAlpha: 0, newAlpha: 1, glow: GLOW_REST_NEW };
  t -= config.restNewMs;

  const p = t / config.fadeBackMs;
  return { ...still, oldAlpha: p, newAlpha: 1 - p, glow: GLOW_REST_NEW - (GLOW_REST_NEW - GLOW_REST_OLD) * p };
}

/**
 * Po wybraniu karty: czas pętli, od którego rusza ostatni obrót (początek rozpędzania), i czas, w którym nowa forma
 * stoi już przodem — podgląd zatrzymuje się na niej i nie wraca do starej.
 */
export function evolveCommitRange(config: EvolvePreviewConfig): { readonly from: number; readonly to: number } {
  return { from: config.restOldMs, to: config.restOldMs + config.spinUpMs + config.spinDownMs };
}
