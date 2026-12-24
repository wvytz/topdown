import type Phaser from 'phaser';
import type { Vector2 } from '@/core/types';
import type { PlayerActions } from '@/entities/Player';
import { DASH_TRAVEL_CONFIG } from '@/config/dashTravelConfig';
import {
  TOUCH_AIM_ASSIST,
  TOUCH_AIM_POINT_DISTANCE,
  TOUCH_ARCADE,
  TOUCH_AUTO_AIM_HOLD_MS,
  TOUCH_AUTO_AIM_RANGE,
  TOUCH_ESCAPE,
} from '@/config/touchConfig';
import { attackMode } from '@/input/attackMode';
import { InputController } from '@/input/InputController';
import type { PlayerInput, PlayerInputContext } from '@/input/playerInput';
import { arcadeBreakableReach, arcadeFocus } from '@/systems/arcadeAttack';
import { assistAimDirection, autoAimDirection, escapeDirection, touchAimDirection, type AimTarget, type SightCheck } from '@/systems/touchAim';
import { touchState } from '@/mobile/TouchState';

/**
 * Sterowanie wersji mobilnej (krok 96): dotyk (gałki i przyciski z TouchScene), a do tego klawiatura i pad
 * (np. tablet z padem) — bez myszy, bo przeglądarka telefonu udaje kliknięcia myszą po każdym dotyku.
 *
 * Celowanie jak w Brawl Stars: przeciągnięcie przycisku od miejsca dotknięcia celuje ręcznie (z lekkim
 * dociąganiem do wroga), stuknięcie celuje samo w najbliższego widocznego wroga. Krok 227, tryb arcade
 * (domyślny): atak podstawowy leci sam, gdy cel jest w zasięgu; przycisk ataku wraca po wyłączeniu trybu.
 */
export class TouchInput implements PlayerInput {
  private readonly base: InputController;
  /** Ostatni kierunek celowania z dotyku. */
  private aim: Vector2 = { x: 1, y: 0 };
  /** Po automatycznym celowaniu kierunek trzyma się chwilę (kula Czarodziejki wylatuje po zamachu). */
  private holdAimUntil = -Infinity;
  /** Cel z pierścieniem (tryb arcade). */
  private focused: AimTarget | null = null;
  /** Zryw od wroga: kierunek trzymany przez bufor zrywu, gdy gałka ruchu stoi. */
  private escape: { readonly direction: Vector2; readonly until: number } | null = null;

  constructor(scene: Phaser.Scene) {
    this.base = new InputController(scene, { mouse: false });
  }

  focus(): AimTarget | null {
    return this.focused;
  }

  getActions(context: PlayerInputContext): PlayerActions {
    const base = this.base.getActions(context);
    if (!touchState.engaged) {
      this.focused = null;
      return base;
    }

    const taps = touchState.consumeTaps();
    const now = performance.now();
    const { origin } = context;
    const canSee: SightCheck = context.canSee ?? (() => true);
    const touchMove = touchState.move;
    let move = touchMove.x !== 0 || touchMove.y !== 0 ? touchMove : base.move;
    const standing = move.x === 0 && move.y === 0;

    // Zryw bez wychylonej gałki: od najbliższego wroga, nie w jego stronę.
    if (taps.dash && standing) {
      const away = escapeDirection(origin, context.targets(), TOUCH_ESCAPE.range, TOUCH_ESCAPE.probe, canSee);
      this.escape = away ? { direction: away, until: now + DASH_TRAVEL_CONFIG.inputBufferMs } : null;
    }
    if (standing && this.escape && now < this.escape.until) move = this.escape.direction;

    const arcade = context.hero === undefined || attackMode.autoFor(context.hero);
    const attackRange = context.attackRange ?? 0;
    const focus = arcade
      ? arcadeFocus(
          origin,
          context.targets(),
          context.breakables?.() ?? [],
          this.focused,
          {
            focus: TOUCH_AUTO_AIM_RANGE,
            attack: attackRange,
            breakable: arcadeBreakableReach(attackRange),
            stickiness: TOUCH_ARCADE.stickiness,
            matchRadius: TOUCH_ARCADE.matchRadius,
          },
          canSee,
        )
      : null;
    this.focused = focus?.target ?? null;

    // Ręczne celowanie: przeciągnięty przycisk albo szybkie machnięcie przyciskiem strzału.
    const shotAim = taps.flickAim ?? touchState.shotAim;
    const manual = shotAim ?? (arcade ? null : touchState.aim);
    const locked = !arcade && touchState.fireLock && !touchState.attack;
    const wantsAuto = arcade
      ? manual === null && (focus !== null || taps.shot || touchState.shoot)
      : locked || taps.attack || (taps.shot && !taps.flickAim) || (touchState.attack && touchState.aim === null) || (touchState.shoot && touchState.shotAim === null);
    let auto: Vector2 | null = null;
    if (wantsAuto) {
      auto = focus ? autoAimDirection(origin, [focus.target], Infinity) : autoAimDirection(origin, context.targets(), TOUCH_AUTO_AIM_RANGE, canSee);
    }

    let manualNow = false;
    if (auto) {
      this.aim = auto;
      this.holdAimUntil = now + TOUCH_AUTO_AIM_HOLD_MS;
    } else {
      const holding = now < this.holdAimUntil;
      const direction = touchAimDirection(shotAim, arcade ? null : touchState.aim, holding ? { x: 0, y: 0 } : move, this.aim);
      // Ręcznie prowadzony kciuk dostaje lekkie dociąganie do wroga w wąskim stożku.
      this.aim = manual ? assistAimDirection(origin, direction, context.targets(), TOUCH_AIM_ASSIST) : direction;
      manualNow = manual !== null;
      if (manual) this.holdAimUntil = -Infinity;
    }

    const attack = arcade ? (focus?.attack ?? false) : touchState.attack || taps.attack || (locked && auto !== null);
    return {
      move,
      aim: { x: origin.x + this.aim.x * TOUCH_AIM_POINT_DISTANCE, y: origin.y + this.aim.y * TOUCH_AIM_POINT_DISTANCE },
      attack: base.attack || attack,
      dash: base.dash || taps.dash,
      shoot: base.shoot || touchState.shoot || taps.shot,
      interact: base.interact || taps.interact,
      ultimate: base.ultimate || taps.ultimate,
      // Krok U12d: ręcznie prowadzony kciuk to celowanie ręczne, reszta (stuknięcie, przytrzymanie, ruch) — samo.
      aimSource: manualNow ? 'manual' : 'auto',
    };
  }
}
