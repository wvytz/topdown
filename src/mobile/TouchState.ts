import type { MovementIntent, Vector2 } from '@/core/types';

/** Jednorazowe wciśnięcia z dotyku, odczytywane raz na klatkę. */
export interface TouchTaps {
  readonly dash: boolean;
  readonly interact: boolean;
  /** Stuknięcie przycisku strzału — jeden strzał. */
  readonly shot: boolean;
  /** Krok 227: szybkie machnięcie przyciskiem strzału — strzał w tę stronę; null — celuje sam. */
  readonly flickAim: Vector2 | null;
  /** Stuknięcie przycisku ataku — jeden cios (u Czarodziejki kula, u łucznika krótki strzał). */
  readonly attack: boolean;
  /** Przycisk ultimate (krok 98). */
  readonly ultimate: boolean;
}

const NO_TAPS: TouchTaps = { dash: false, interact: false, shot: false, flickAim: null, attack: false, ultimate: false };

/**
 * Stan sterowania dotykowego (krok 96): TouchScene go zapisuje, TouchInput czyta raz na klatkę.
 * Jednorazowe wciśnięcia (dash, interakcja, stuknięcia) czekają w kolejce do odczytu, żeby krótki dotyk nie zginął.
 */
export class TouchState {
  /** Gracz dotknął ekranu — od tej chwili widać gałki i przyciski. */
  engaged = false;
  move: MovementIntent = { x: 0, y: 0 };
  /** Kierunek przeciągniętego przycisku ataku (wektor jednostkowy); null — kciuk nie celuje (atak celuje sam). */
  aim: Vector2 | null = null;
  /** Przycisk ataku (duże kółko) przytrzymany — ciosy, kule albo ostrzał z łuku. */
  attack = false;
  /** Przycisk strzału przytrzymany — salwa, promień Czarodziejki albo salwa łucznika. */
  shoot = false;
  /** Kierunek przeciągnięcia przycisku strzału (gałka strzału); null — strzał celuje sam. */
  shotAim: Vector2 | null = null;
  /** Łucznik: ostrzał automatyczny włączony stuknięciem ŁUK (krok U12c) — strzela w najbliższego wroga bez trzymania. */
  fireLock = false;
  private queued: TouchTaps = NO_TAPS;

  queueDash(): void {
    this.queued = { ...this.queued, dash: true };
  }

  queueInteract(): void {
    this.queued = { ...this.queued, interact: true };
  }

  queueUltimate(): void {
    this.queued = { ...this.queued, ultimate: true };
  }

  /** Stuknięcie przycisku strzału: jeden strzał w najbliższego wroga (albo w stronę machnięcia `aim`). */
  queueShot(aim: Vector2 | null = null): void {
    this.queued = { ...this.queued, shot: true, flickAim: aim };
  }

  /** Stuknięcie przycisku ataku: jeden cios w najbliższego wroga. */
  queueAttack(): void {
    this.queued = { ...this.queued, attack: true };
  }

  /** Zwraca i czyści jednorazowe wciśnięcia. */
  consumeTaps(): TouchTaps {
    const taps = this.queued;
    this.queued = NO_TAPS;
    return taps;
  }

  /** Puszczenie wszystkiego (pauza, nagroda, śmierć) — postać nie idzie dalej sama. */
  release(): void {
    this.move = { x: 0, y: 0 };
    this.aim = null;
    this.attack = false;
    this.shoot = false;
    this.shotAim = null;
    this.fireLock = false;
    this.queued = NO_TAPS;
  }
}

/** Jeden stan na grę: gałki żyją w osobnej scenie nad grą i HUD-em. */
export const touchState = new TouchState();
