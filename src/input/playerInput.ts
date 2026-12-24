import type Phaser from 'phaser';
import type { Vector2 } from '@/core/types';
import type { PlayerActions } from '@/entities/Player';
import type { AimTarget } from '@/systems/touchAim';
import { InputController } from '@/input/InputController';
import type { HeroId } from '@/core/heroTypes';
import type { PlayerDevices } from '@/systems/coopDevices';

/** Co scena gry podaje źródłu sterowania w każdej klatce (krok 96). */
export interface PlayerInputContext {
  /** Pozycja bohatera — pad i dotyk podają kierunek, a akcje punkt celowania. */
  readonly origin: Vector2;
  /** Widoczni wrogowie i walczący boss — dla automatycznego celowania na dotyku i padzie (krok 114); mysz z nich nie korzysta. */
  readonly targets: () => Iterable<AimTarget>;
  /** Czy z miejsca bohatera widać punkt (krok 227) — dotyk nie celuje przez ściany; brak = zawsze widać. */
  readonly canSee?: (point: Vector2) => boolean;
  /** Rzeczy do rozbicia: urny, skrzynie, kokony skarbu (krok 227, tryb arcade). */
  readonly breakables?: () => Iterable<AimTarget>;
  /** Zasięg automatycznego ataku bohatera w trybie arcade (krok 227); brak = bez ataku samego. */
  readonly attackRange?: number;
  /** Postać gracza (krok 231): atak automatyczny na telefonie włącza się osobno dla każdej. */
  readonly hero?: HeroId;
}

/**
 * Gniazdo sterowania (krok 96): scena gry pyta o akcje bohatera, nie wiedząc, skąd przychodzą.
 * PC: mysz, klawiatura i pad (`InputController`); wersja mobilna podstawia dotyk (`src/mobile/`).
 */
export interface PlayerInput {
  /** Wywoływać raz na klatkę — „zjada” jednorazowe wciśnięcia. */
  getActions(context: PlayerInputContext): PlayerActions;
  /** Cel, który bohater ma na oku (krok 227) — scena rysuje wokół niego pierścień. */
  focus?(): AimTarget | null;
}

/** `devices` — urządzenia bohatera w co-opie (etap C1); brak = solo (wszystkie urządzenia naraz). */
export type PlayerInputFactory = (scene: Phaser.Scene, devices?: PlayerDevices) => PlayerInput;

let factory: PlayerInputFactory = (scene, devices) => new InputController(scene, devices ? { devices } : {});

/** Wersja mobilna podmienia źródło sterowania przy starcie, zanim powstanie scena gry. */
export function setPlayerInputFactory(next: PlayerInputFactory): void {
  factory = next;
}

export function createPlayerInput(scene: Phaser.Scene, devices?: PlayerDevices): PlayerInput {
  return factory(scene, devices);
}
