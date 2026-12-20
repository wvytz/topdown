import { DASH_TRAVEL_CONFIG } from '@/config/dashTravelConfig';
import type { Vector2 } from '@/core/types';

export interface DashTravelStep {
  /** Prędkość (px/s) na tę klatkę — pełna, a w ostatnim kroku taka, by zatrzymać się dokładnie na celu. */
  readonly speed: number;
  /** Dash dokończony (cel osiągnięty albo przekroczony): kończymy go w tej klatce. */
  readonly done: boolean;
  /** Przy przelocie (skok klatki) — o ile cofnąć ciało wzdłuż toru, by stało dokładnie na celu; 0 = bez korekty. */
  readonly pullBackPx: number;
}

/**
 * Śledzi drogę dasha: ile już przebył od startu wzdłuż kierunku i ile mu jeszcze brakuje do nominalnej długości.
 * Czysta logika (bez Phasera) — `Player` podaje pozycję i długość klatki, dostaje prędkość na tę klatkę.
 */
export class DashTravel {
  private origin: Vector2 | null = null;
  private heading: Vector2 = { x: 0, y: 0 };
  private distance = 0;

  /** Rozpoczyna śledzenie dasha z `origin` w kierunku `heading` (wektor jednostkowy) na `distance` px. */
  begin(origin: Vector2, heading: Vector2, distance: number): void {
    this.origin = { x: origin.x, y: origin.y };
    this.heading = heading;
    this.distance = distance;
  }

  end(): void {
    this.origin = null;
  }

  get active(): boolean {
    return this.origin !== null;
  }

  /** Droga przebyta od startu, mierzona wzdłuż kierunku dasha (ruch wzdłuż ściany liczy się tylko rzutem). */
  travelled(position: Vector2): number {
    if (!this.origin) return 0;
    return (position.x - this.origin.x) * this.heading.x + (position.y - this.origin.y) * this.heading.y;
  }

  /**
   * Krok na bieżącą klatkę (wołać na początku klatki, gdy ciało stoi tam, gdzie zostawiła je poprzednia).
   * `frameMs` — czas, który fizyka przebędzie w tej klatce z ustawioną prędkością.
   */
  step(position: Vector2, speed: number, frameMs: number): DashTravelStep {
    if (!this.origin) return { speed, done: false, pullBackPx: 0 };
    const remaining = this.distance - this.travelled(position);
    const { arriveEpsilonPx, minFrameMs, maxFrameMs } = DASH_TRAVEL_CONFIG;
    if (remaining <= arriveEpsilonPx) {
      return { speed: 0, done: true, pullBackPx: Math.max(0, -remaining) };
    }
    const frameSec = Math.min(maxFrameMs, Math.max(minFrameMs, frameMs)) / 1000;
    const needed = remaining / frameSec;
    // Ostatnia klatka: prędkość taka, by przebyć dokładnie resztę (nie więcej niż pełna prędkość).
    return needed <= speed ? { speed: needed, done: false, pullBackPx: 0 } : { speed, done: false, pullBackPx: 0 };
  }
}
