import { PERF_CONFIG } from '@/config/perfConfig';
import { percentile } from '@/systems/FrameStats';

/**
 * Równe 60 klatek na szybkich ekranach (krok 250, telefon). Przy 120 Hz przeglądarka prosi o klatkę co 8 ms;
 * telefon zwykle nie mieści w tym każdej, więc tempo skacze między 120 a 60 i gra szarpie, a procesor się grzeje.
 * Gdy ekran odświeża wyraźnie szybciej niż 60 Hz (120, 144), rysujemy co drugie odświeżenie.
 */
export class FramePacer {
  private readonly intervals: number[] = [];
  private lastTime: number | null = null;
  private pending = 0;

  constructor(private readonly config = PERF_CONFIG.pacing) {}

  /**
   * Jedno odświeżenie ekranu: `time` — znacznik przeglądarki, `delta` — czas z pętli gry.
   * Zwraca czas do przekazania grze albo `null`, gdy to odświeżenie pomijamy (czas przechodzi na następne).
   */
  tick(time: number, delta: number): number | null {
    if (this.lastTime !== null) this.remember(time - this.lastTime);
    this.lastTime = time;
    this.pending += delta;
    const refresh = this.refreshMs();
    if (refresh !== null && refresh < this.config.capBelowMs && this.pending < this.config.targetMs - refresh / 2) return null;
    const passed = this.pending;
    this.pending = 0;
    return passed;
  }

  /**
   * Okres odświeżania ekranu: dolny decyl odstępów (klatka może się tylko spóźnić, nie przyjść wcześniej).
   * `null`, dopóki próbek jest za mało.
   */
  refreshMs(): number | null {
    if (this.intervals.length < this.config.minSamples) return null;
    return percentile([...this.intervals].sort((a, b) => a - b), 10);
  }

  private remember(interval: number): void {
    // Przerwa po uśpieniu karty albo dwa wywołania z tym samym znacznikiem nic nie mówią o ekranie.
    if (!(interval > 0) || interval > this.config.maxSampleMs) return;
    this.intervals.push(interval);
    if (this.intervals.length > this.config.windowSamples) this.intervals.shift();
  }
}
