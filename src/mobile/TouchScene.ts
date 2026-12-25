import Phaser from 'phaser';
import { UiText, uiTextFromStyle } from '@/ui/UiText';
import { SceneKey } from '@/core/types';
import { DEATH_TIMING } from '@/config/deathScreenConfig';
import {
  TOUCH_ARCHER_FIRE_LOCK,
  TOUCH_BUTTONS,
  TOUCH_BUTTONS_ARCADE,
  TOUCH_DEATH_BUTTONS,
  TOUCH_FEEDBACK,
  TOUCH_ICONS,
  TOUCH_LABELS,
  TOUCH_SHOT_HOLD_MS,
  TOUCH_STICK,
  TOUCH_TAP_MAX_MS,
  TOUCH_UI_SCALE,
  type TouchButtonSpec,
} from '@/config/touchConfig';
import { HeroId } from '@/core/heroTypes';
import { attackMode } from '@/input/attackMode';
import type { GameScene } from '@/scenes/GameScene';
import type { HudData } from '@/core/types';
import { MenuCommand } from '@/systems/gamepadInput';
import { dragDirection, stickState, stickToMovement } from '@/systems/touchAim';
import { buttonAt, followStickOrigin, placeButton, touchUiScale, type ScreenButton } from '@/systems/touchLayout';
import { touchState } from '@/mobile/TouchState';
import { TouchOverlay, type OverlayButton, type OverlayStick } from '@/mobile/TouchOverlay';

export const TOUCH_SCENE_KEY = 'TouchScene';

type ButtonId = 'attack' | 'shoot' | 'dash' | 'interact' | 'ultimate';
/** Przyciski ataku działają jak gałki zakotwiczone w miejscu dotknięcia. */
type StickButton = 'attack' | 'shoot';
/** Co teraz trwa: piętro (pełne sterowanie) albo scena próby pod nim (ruch, zryw i ataki — bez ultimate i pauzy). */
type Playing = { readonly kind: 'floor'; readonly game: GameScene } | { readonly kind: 'trial'; readonly key: string };
/** Sceny prób uruchamiane nad uśpionym piętrem (laboratorium): bez nich telefon zostawał bez sterowania. */
const TRIAL_SCENES = [SceneKey.Underwater, SceneKey.TrapVault] as const;
/** Przyciski w scenach prób (krok 235): tam też można bić stwory. */
const TRIAL_BUTTONS: readonly ButtonId[] = ['dash', 'attack', 'shoot', 'interact'];

/** Palec na ekranie: identyfikator dotyku i pozycja w pikselach CSS strony (krok 141; wcześniej płótna). */
interface TouchPoint {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

interface Stick {
  readonly pointerId: number;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  /** Kiedy kciuk dotknął przycisku (ms, performance.now) — dla przycisków ataku. */
  readonly downAt: number;
  /** Kciuk wyszedł poza martwą strefę (celowanie ręczne) — to nie jest stuknięcie. */
  dragged?: boolean;
}

/** Podłużny przycisk na płótnie gry: środek od prawego górnego rogu i rozmiar. */
interface PillSpec {
  readonly right: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface DeathButton {
  readonly label: string;
  readonly x: number;
  readonly action: () => void;
}

const STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'monospace',
  fontSize: '13px',
  color: '#e8e8f0',
  stroke: '#000000',
  strokeThickness: 3,
};
const BUTTONS: readonly ButtonId[] = ['attack', 'shoot', 'dash', 'interact', 'ultimate'];
/** Tryb arcade (krok 227): atak leci sam, więc przycisku ataku nie ma. */
const ARCADE_BUTTONS: readonly ButtonId[] = ['shoot', 'dash', 'interact', 'ultimate'];

/**
 * Sterowanie dotykowe wersji mobilnej (krok 96; przeniesione z gałęzi testowej, kroki „49–49d”).
 * Lewa część ekranu — pływająca gałka ruchu, która idzie za kciukiem. Prawa ręka (krok 96a, układ właściciela):
 * duże kółko ataku podstawowego (LPM), nad nim i w prawo atak PPM (strzał / promień / salwa), po lewej zryw,
 * nad zrywem E (tylko gdy coś zrobi); pauza pod minimapą. Duże kółko atakuje od razu przy dotknięciu i celuje
 * samo, przeciągnięcie przejmuje cel; PPM: przeciągnij — celujesz, stuknij — celuje samo.
 * Krok 227, tryb arcade (domyślny): atak podstawowy leci sam, duże kółko pod kciukiem to ZRYW. Gałki ataku
 * liczą przeciągnięcie od miejsca dotknięcia, obrót do pionu pauzuje grę, sceny prób mają ruch i zryw.
 * Krok 141 (tester: „ciężkie i niewygodne”): gałka i przyciski walki w pikselach CSS ekranu, przy jego
 * krawędziach — na szerokim telefonie w czarnych pasach obok płótna; rysuje je `TouchOverlay`.
 * Scena nad grą i HUD-em: tylko zapisuje `touchState`; pauza i przyciski ekranu śmierci (zamiast R / C / M)
 * zostają na płótnie gry.
 *
 * Dotyku słuchamy zdarzeniami przeglądarki na całej stronie (#game), nie przez Phasera — Phaser śledzi palce
 * tylko nad płótnem, a kciuki na telefonie leżą przy krawędziach, często w czarnych pasach obok płótna.
 * Menu, wybór bohatera, nagroda i pauza działają na zwykłym dotyku Phasera (stukanie w napisy i karty).
 */
export class TouchScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private pauseLabel!: UiText;
  private autoLabel!: UiText;
  private autoPointer: number | null = null;
  /** Postać gracza — od niej zależy, czy atak leci sam (krok 231). */
  private hero: HeroId = HeroId.Barbarian;
  private overlay!: TouchOverlay;
  private page!: HTMLElement;
  private deathLabels: UiText[] = [];
  private moveStick: Stick | null = null;
  /**
   * Przyciski ataku jako gałki (krok 96a): duże kółko (LPM) i PPM. Przeciągnięcie od przycisku wybiera
   * kierunek i atakuje — obrót o 180° i atak jednym kciukiem; przytrzymanie bez przeciągania atakuje
   * z celowaniem samym; krótkie stuknięcie — jeden atak w najbliższego wroga.
   */
  private sticks: Record<StickButton, Stick | null> = { attack: null, shoot: null };
  /** Palec, który dotknął przycisku pauzy — pauza rusza po jego puszczeniu (inaczej to samo puszczenie by ją zamknęło). */
  private pausePointer: number | null = null;
  private kit: keyof typeof TOUCH_LABELS.attack = 'melee';
  /** E coś teraz zrobi (schody, kapliczka) — tylko wtedy przycisk E jest widoczny i działa. */
  private canInteract = false;
  /** Pasek mocy ultimate pełny (krok 98) — przycisk świeci. */
  private ultimateReady = false;
  /** Ładowanie zrywu i paska mocy (0..1) — łuki wokół przycisków (krok U12b). */
  private dashReadiness = 1;
  private ultimateCharge = 0;
  /** Do kiedy (performance.now) przycisk świeci po stuknięciu. */
  private flashUntil: Partial<Record<ButtonId, number>> = {};
  private deathButtons: DeathButton[] = [];
  /** Od kiedy ekran śmierci czeka na gracza — przyciski wchodzą razem z napisem, nie pod kciukiem z walki. */
  private deathSince: number | null = null;
  /** Tryb arcade (atak sam) — czytany co klatkę, zmienia się w pauzie. */
  private arcade = true;
  /** Telefon w pionie — wtedy gra stoi. */
  private readonly portrait = window.matchMedia('(orientation: portrait)');
  /** Scena próby zatrzymana obrotem do pionu (piętro pauzuje się zwykłym menu). */
  private rotatePaused: string | null = null;

  constructor() {
    // Działa od startu gry: pierwszy dotyk (np. na ekranie startowym) włącza sterowanie dotykowe.
    super({ key: TOUCH_SCENE_KEY, active: true });
  }

  create(): void {
    this.gfx = this.add.graphics();
    this.pauseLabel = uiTextFromStyle(this, 0, 0, '', { ...STYLE, fontSize: '16px' }).setOrigin(0.5).setVisible(false);
    this.autoLabel = uiTextFromStyle(this, 0, 0, '', { ...STYLE, fontSize: '16px' }).setOrigin(0.5).setVisible(false);
    const page = document.getElementById('game') ?? document.body;
    this.page = page;
    this.overlay = new TouchOverlay(page);
    const listen = (type: string, handler: (point: TouchPoint) => void): void => {
      page.addEventListener(
        type,
        (event) => {
          const touchEvent = event as TouchEvent;
          // Poza płótnem: bez udawanych kliknięć myszą i gestów przeglądarki (na płótnie robi to Phaser).
          if (touchEvent.target !== this.game.canvas && touchEvent.cancelable) touchEvent.preventDefault();
          for (const touch of Array.from(touchEvent.changedTouches)) handler(this.toScreen(touch));
        },
        { passive: false },
      );
    };
    listen('touchstart', (p) => this.onDown(p));
    listen('touchmove', (p) => this.onMove(p));
    listen('touchend', (p) => this.onUp(p));
    listen('touchcancel', (p) => this.onUp(p));
  }

  /** Pozycja palca w pikselach CSS strony (przyciski walki i gałka ruchu). */
  private toScreen(touch: Touch): TouchPoint {
    const rect = this.page.getBoundingClientRect();
    return { id: touch.identifier, x: touch.clientX - rect.left, y: touch.clientY - rect.top };
  }

  /** Punkt ekranu w pikselach płótna gry — także poza nim, w czarnych pasach (pauza, ekran śmierci). */
  private toCanvas(point: TouchPoint): TouchPoint {
    const page = this.page.getBoundingClientRect();
    const rect = this.game.canvas.getBoundingClientRect();
    return {
      id: point.id,
      x: ((point.x + page.left - rect.left) * this.scale.width) / rect.width,
      y: ((point.y + page.top - rect.top) * this.scale.height) / rect.height,
    };
  }

  /** Skala sterowania do wysokości ekranu (krok U12b). */
  private uiScale(): number {
    return touchUiScale(this.overlay.screen.height, TOUCH_UI_SCALE);
  }

  /** Wibracja (Android); przeglądarki bez niej i iPhone po cichu pomijają. */
  private buzz(pattern: number | readonly number[]): void {
    try {
      navigator.vibrate?.(pattern as number | number[]);
    } catch {
      // brak zgody na wibracje — bez skutku
    }
  }

  /** Przycisk świeci chwilę po stuknięciu, ale tylko gdy akcja naprawdę coś zrobi. */
  private flash(id: ButtonId, vibrate: number): void {
    this.flashUntil[id] = performance.now() + TOUCH_FEEDBACK.flashMs;
    this.buzz(vibrate);
  }

  /** Przyciski widoczne w bieżącym trybie sterowania. */
  private buttonIds(): readonly ButtonId[] {
    return this.arcade ? ARCADE_BUTTONS : BUTTONS;
  }

  /** Przyciski walki na ekranie bieżącego rozmiaru, liczone od krawędzi bezpiecznego obszaru. */
  private screenButtons(): Partial<Record<ButtonId, ScreenButton>> {
    const { width, height } = this.overlay.screen;
    const safe = this.overlay.safeArea;
    const screen = { width: width - safe.right, height: height - safe.bottom };
    const k = this.uiScale();
    const layout: Partial<Record<ButtonId, TouchButtonSpec>> = this.arcade ? TOUCH_BUTTONS_ARCADE : TOUCH_BUTTONS;
    return Object.fromEntries(this.buttonIds().map((id) => [id, placeButton(layout[id]!, screen, k)])) as Partial<Record<ButtonId, ScreenButton>>;
  }

  override update(): void {
    this.scene.bringToTop();
    this.overlay.fit(this.page.clientWidth, this.page.clientHeight);
    let playing = this.playingScene();
    if (this.portrait.matches) playing = this.holdForRotate(playing);
    else if (this.rotatePaused !== null) {
      // Gdy w międzyczasie otwarto pauzę (np. przełączenie aplikacji), to ona wznowi scenę.
      if (!this.scene.isActive(SceneKey.Pause)) this.scene.resume(this.rotatePaused);
      this.rotatePaused = null;
    }
    if (!playing) {
      this.releaseAll();
    } else {
      // Przytrzymanie PPM bez przeciągania: po chwili strzał z celowaniem samym.
      const now = performance.now();
      if (this.sticks.shoot && !touchState.shoot && now - this.sticks.shoot.downAt >= TOUCH_SHOT_HOLD_MS) touchState.shoot = true;
    }
    this.layoutDeathButtons();
    this.draw(playing);
  }

  /** Obrót do pionu (krok 227): napis „Obróć telefon” zasłania grę, więc gra staje (piętro — pauza, próba — zatrzymanie). */
  private holdForRotate(playing: Playing | null): null {
    if (playing?.kind === 'floor') playing.game.requestPause();
    else if (playing?.kind === 'trial') {
      this.scene.pause(playing.key);
      this.rotatePaused = playing.key;
    }
    return null;
  }

  /** Piętro albo scena próby, gdy trwa i przyjmuje sterowanie: nie pauza, nie nagroda, nie ekran śmierci. */
  private playingScene(): Playing | null {
    if (!touchState.engaged) return null;
    for (const key of TRIAL_SCENES) {
      if (!this.scene.isActive(key)) continue;
      const trial = this.scene.get(key) as unknown as { getHudData(): HudData; readonly heroKit: GameScene['heroKit']; readonly heroId: GameScene['heroId'] };
      const hud = trial.getHudData();
      if (hud.isPlayerDead || hud.death) return null;
      this.kit = trial.heroKit;
      this.hero = trial.heroId;
      this.arcade = attackMode.autoFor(this.hero);
      this.canInteract = hud.canInteract;
      this.dashReadiness = hud.dashReadiness;
      return { kind: 'trial', key };
    }
    if (!this.scene.isActive(SceneKey.Game)) return null;
    const game = this.scene.get(SceneKey.Game) as GameScene;
    const hud = game.getHudData();
    if (hud.isPlayerDead || hud.death) return null;
    this.kit = game.heroKit;
    this.hero = game.heroId;
    this.arcade = attackMode.autoFor(this.hero);
    this.canInteract = hud.canInteract;
    this.dashReadiness = hud.dashReadiness;
    this.ultimateCharge = hud.ultimate?.charge ?? 0;
    const ready = this.ultimateCharge >= 1;
    // Pasek mocy właśnie się napełnił: krótka wibracja zamiast wpatrywania się w przycisk.
    if (ready && !this.ultimateReady) this.buzz(TOUCH_FEEDBACK.vibrate.ultimateReady);
    this.ultimateReady = ready;
    return { kind: 'floor', game };
  }

  private onDown(pointer: TouchPoint): void {
    touchState.engaged = true;

    const onCanvas = this.toCanvas(pointer);
    const deathButton = this.deathButtons.find((b) => this.inDeathButton(b, onCanvas));
    if (deathButton) {
      deathButton.action();
      return;
    }
    const playing = this.playingScene();
    if (!playing) return;

    if (playing.kind === 'floor' && this.onPill(TOUCH_BUTTONS.pause, onCanvas)) {
      this.pausePointer = pointer.id;
      return;
    }
    const buttons = this.screenButtons() as Record<ButtonId, ScreenButton>;
    const usable = (id: ButtonId): boolean => (playing.kind !== 'trial' || TRIAL_BUTTONS.includes(id)) && (id !== 'interact' || this.canInteract);
    // Suwak AUTO: na małym telefonie stoi tuż nad umiejętnością, więc narysowane kółko ma pierwszeństwo przed
    // suwakiem (kciuk w walce go nie przełączy), a suwak przed poszerzoną strefą dotyku kółka.
    const onCircle = buttonAt(buttons, pointer, 1, usable);
    if (!onCircle && playing.kind === 'floor' && this.onPill(TOUCH_BUTTONS.autoSwitch, onCanvas)) {
      this.autoPointer = pointer.id;
      return;
    }
    const button = onCircle ?? buttonAt(buttons, pointer, TOUCH_BUTTONS.hitSlop, usable);
    if (button === 'dash') {
      touchState.queueDash();
      if (this.dashReadiness >= 1) this.flash('dash', TOUCH_FEEDBACK.vibrate.dash);
    } else if (button === 'interact') {
      touchState.queueInteract();
      this.flash('interact', TOUCH_FEEDBACK.vibrate.interact);
    } else if (button === 'ultimate') {
      touchState.queueUltimate();
      if (this.ultimateReady) this.flash('ultimate', TOUCH_FEEDBACK.vibrate.ultimate);
    } else if (button === 'attack' || button === 'shoot') {
      if (this.sticks[button]) return;
      // Krok 227: środek gałki w miejscu dotknięcia — kierunek to strona, w którą kciuk przeciągnie.
      this.sticks[button] = { pointerId: pointer.id, originX: pointer.x, originY: pointer.y, knobX: pointer.x, knobY: pointer.y, downAt: performance.now() };
      if (button === 'attack') {
        // Krok 141 (gra zręcznościowa): cios od razu przy dotknięciu, z celowaniem samym w najbliższego wroga;
        // przeciągnięcie przejmuje cel. Kolejka — żeby stuknięcie krótsze od klatki też dało cios.
        touchState.attack = true;
        touchState.aim = null;
        touchState.queueAttack();
      } else {
        // PPM rusza dopiero po przeciągnięciu albo przytrzymaniu (update) — ładunek nie leci w starą stronę.
        touchState.shoot = false;
        touchState.shotAim = null;
      }
    } else if (pointer.x < this.overlay.screen.width * TOUCH_STICK.moveZoneWidth && !this.moveStick) {
      this.moveStick = { pointerId: pointer.id, originX: pointer.x, originY: pointer.y, knobX: pointer.x, knobY: pointer.y, downAt: performance.now() };
    }
  }

  private onMove(pointer: TouchPoint): void {
    if (this.moveStick?.pointerId === pointer.id) {
      // Gałka ruchu idzie za kciukiem: zawrócenie nie wymaga cofania kciuka przez cały dawny środek.
      const origin = followStickOrigin({ x: this.moveStick.originX, y: this.moveStick.originY }, pointer, TOUCH_STICK.radius * this.uiScale());
      this.moveStick.originX = origin.x;
      this.moveStick.originY = origin.y;
      touchState.move = stickToMovement(this.updateStick(this.moveStick, pointer, TOUCH_STICK.radius * this.uiScale()));
    } else if (this.sticks.attack?.pointerId === pointer.id) {
      touchState.aim = this.drag(this.sticks.attack, pointer);
      if (touchState.aim) touchState.attack = true;
    } else if (this.sticks.shoot?.pointerId === pointer.id) {
      touchState.shotAim = this.drag(this.sticks.shoot, pointer);
      if (touchState.shotAim) touchState.shoot = true;
    }
  }

  /** Przeciągnięcie przycisku ataku: rysuje gałkę i podaje kierunek dopiero za progiem (drgnięcie to nie celowanie). */
  private drag(stick: Stick, pointer: TouchPoint): { x: number; y: number } | null {
    this.updateStick(stick, pointer, TOUCH_STICK.aimRadius * this.uiScale());
    const direction = dragDirection(pointer.x - stick.originX, pointer.y - stick.originY, TOUCH_STICK.dragThreshold * this.uiScale());
    if (direction) stick.dragged = true;
    return direction;
  }

  private onUp(pointer: TouchPoint): void {
    if (this.pausePointer === pointer.id) {
      this.pausePointer = null;
      const playing = this.playingScene();
      if (playing?.kind === 'floor' && this.onPill(TOUCH_BUTTONS.pause, this.toCanvas(pointer))) {
        this.releaseAll();
        playing.game.requestPause();
      }
    }
    if (this.autoPointer === pointer.id) {
      this.autoPointer = null;
      if (this.playingScene()?.kind === 'floor' && this.onPill(TOUCH_BUTTONS.autoSwitch, this.toCanvas(pointer))) this.toggleAuto();
    }
    if (this.moveStick?.pointerId === pointer.id) {
      this.moveStick = null;
      touchState.move = { x: 0, y: 0 };
    }
    const attack = this.sticks.attack;
    if (attack?.pointerId === pointer.id) {
      // Łucznik: krótkie stuknięcie bez przeciągania przełącza ostrzał automatyczny (krok U12c).
      if (this.kit === 'archery' && TOUCH_ARCHER_FIRE_LOCK.enabled && !attack.dragged && performance.now() - attack.downAt <= TOUCH_TAP_MAX_MS) {
        touchState.fireLock = !touchState.fireLock;
      }
      this.sticks.attack = null;
      touchState.attack = false;
      touchState.aim = null;
    }
    const shoot = this.sticks.shoot;
    if (shoot?.pointerId === pointer.id) {
      // Krótkie stuknięcie bez przeciągnięcia (jak w Brawl Stars): jeden strzał w najbliższego wroga.
      // Szybkie machnięcie (krok 227): strzał w jego stronę, nawet gdy gra nie zdążyła go odczytać.
      const quick = performance.now() - shoot.downAt <= TOUCH_TAP_MAX_MS;
      if (quick && !shoot.dragged && !touchState.shoot) touchState.queueShot();
      else if (quick && touchState.shotAim) touchState.queueShot(touchState.shotAim);
      this.sticks.shoot = null;
      touchState.shoot = false;
      touchState.shotAim = null;
    }
  }

  /** Gałka za kciukiem: gałka nie wychodzi poza promień, kierunek i siła z czystej funkcji. */
  private updateStick(stick: Stick, pointer: TouchPoint, radius: number) {
    const dx = pointer.x - stick.originX;
    const dy = pointer.y - stick.originY;
    const state = stickState(dx, dy, radius, TOUCH_STICK.deadzone);
    const length = Math.hypot(dx, dy);
    const clamp = length > radius ? radius / length : 1;
    stick.knobX = stick.originX + dx * clamp;
    stick.knobY = stick.originY + dy * clamp;
    return state;
  }

  private releaseAll(): void {
    this.moveStick = null;
    this.sticks = { attack: null, shoot: null };
    touchState.release();
  }

  /** Suwak AUTO: ruchu lewą gałką nie przerywa, gasi tylko rozpoczęty atak i ostrzał łucznika. */
  private toggleAuto(): void {
    attackMode.toggle(this.hero);
    this.arcade = attackMode.autoFor(this.hero);
    this.sticks.attack = null;
    touchState.attack = false;
    touchState.aim = null;
    touchState.fireLock = false;
    this.buzz(TOUCH_FEEDBACK.vibrate.interact);
  }

  private pillCenter(spec: PillSpec): { x: number; y: number } {
    return { x: this.scale.width - spec.right, y: spec.top };
  }

  private onPill(spec: PillSpec, pointer: TouchPoint): boolean {
    const c = this.pillCenter(spec);
    const slop = TOUCH_BUTTONS.hitSlop;
    // Niski przycisk: w pionie strefa jeszcze o 2 px większa; sąsiednie (pauza i suwak) się nie nachodzą.
    return Math.abs(pointer.x - c.x) <= (spec.width / 2) * slop && Math.abs(pointer.y - c.y) <= (spec.height / 2) * slop + 2;
  }

  /** Ekran śmierci na dotyku: imię (okno przeglądarki z klawiaturą telefonu) albo nowa wspinaczka / bohater / menu. */
  private layoutDeathButtons(): void {
    const game = touchState.engaged && this.scene.isActive(SceneKey.Game) ? (this.scene.get(SceneKey.Game) as GameScene) : null;
    const choice = game?.deathChoice ?? null;
    if (choice === null) this.deathSince = null;
    else this.deathSince ??= this.time.now;
    const ready = this.deathSince !== null && this.time.now - this.deathSince >= DEATH_TIMING.promptAt;
    if (game && ready && choice === 'name') {
      this.deathButtons = this.row([
        ['PODAJ IMIĘ', () => game.submitPlayerName(window.prompt('Imię na tablicę wyników:'))],
        ['BEZ IMIENIA', () => game.submitPlayerName(null)],
      ]);
    } else if (game && ready && choice === 'restart') {
      this.deathButtons = this.row([
        ['NOWA WSPINACZKA', () => game.deathCommand(MenuCommand.Confirm)],
        ['ZMIEŃ BOHATERA', () => game.deathCommand(MenuCommand.Alt)],
        ['MENU', () => game.deathCommand(MenuCommand.Back)],
      ]);
    } else {
      this.deathButtons = [];
    }
    while (this.deathLabels.length < this.deathButtons.length) {
      this.deathLabels.push(uiTextFromStyle(this, 0, 0, '', { ...STYLE, fontSize: '15px' }).setOrigin(0.5));
    }
    this.deathLabels.forEach((label, i) => {
      const button = this.deathButtons[i];
      label.setVisible(Boolean(button));
      if (button) label.setText(button.label).setPosition(button.x, TOUCH_DEATH_BUTTONS.y);
    });
  }

  /** Przyciski w rzędzie, wyśrodkowane. */
  private row(buttons: readonly (readonly [string, () => void])[]): DeathButton[] {
    const { width, gap } = TOUCH_DEATH_BUTTONS;
    const total = buttons.length * width + (buttons.length - 1) * gap;
    const left = this.scale.width / 2 - total / 2 + width / 2;
    return buttons.map(([label, action], i) => ({ label, action, x: left + i * (width + gap) }));
  }

  private inDeathButton(button: DeathButton, pointer: TouchPoint): boolean {
    const { y, width, height } = TOUCH_DEATH_BUTTONS;
    return Math.abs(pointer.x - button.x) <= width / 2 && Math.abs(pointer.y - y) <= height / 2;
  }

  private draw(playing: Playing | null): void {
    const g = this.gfx.clear();
    for (const button of this.deathButtons) {
      const { y, width, height } = TOUCH_DEATH_BUTTONS;
      g.fillStyle(0x1a1a24, 0.85).fillRect(button.x - width / 2, y - height / 2, width, height);
      g.lineStyle(2, 0xf1e2a9, 0.9).strokeRect(button.x - width / 2, y - height / 2, width, height);
    }
    this.pauseLabel.setVisible(playing?.kind === 'floor');
    this.autoLabel.setVisible(playing?.kind === 'floor');
    if (!playing) {
      this.overlay.draw(null);
      return;
    }
    if (playing.kind === 'floor') {
      this.drawPauseButton(g, this.pauseLabel);
      this.drawAutoSwitch(g, this.autoLabel);
    }

    const screen = this.screenButtons() as Record<ButtonId, ScreenButton>;
    const buttons: OverlayButton[] = [];
    for (const id of this.buttonIds()) {
      if (id === 'interact' && !this.canInteract) continue;
      if (playing.kind === 'trial' && !TRIAL_BUTTONS.includes(id)) continue;
      const flashing = performance.now() < (this.flashUntil[id] ?? 0);
      const active = (id === 'attack' && (touchState.attack || touchState.fireLock)) || (id === 'shoot' && touchState.shoot) || flashing;
      const ready = id === 'ultimate' && this.ultimateReady;
      const progress = id === 'dash' ? this.dashReadiness : id === 'ultimate' ? this.ultimateCharge : undefined;
      const icon =
        id === 'attack' && touchState.fireLock
          ? TOUCH_ICONS.attackLocked
          : id === 'attack' || id === 'shoot' || id === 'ultimate'
            ? TOUCH_ICONS[id][this.kit]
            : TOUCH_ICONS[id];
      const tone = id === 'attack' || id === 'shoot' ? this.kit : id === 'interact' ? 'use' : id;
      buttons.push({ ...screen[id], icon, tone, state: active ? 'active' : ready ? 'ready' : 'idle', primary: id === (this.arcade ? 'dash' : 'attack'), progress });
    }
    const sticks: OverlayStick[] = [];
    if (this.moveStick) sticks.push({ ...this.moveStick, radius: TOUCH_STICK.radius * this.uiScale() });
    for (const id of ['attack', 'shoot'] as const) {
      const stick = this.sticks[id];
      // Przycisk ataku: obwódka zasięgu przeciągnięcia i gałka pod kciukiem.
      if (stick) sticks.push({ ...stick, radius: TOUCH_STICK.aimRadius * this.uiScale() });
    }
    const { left, bottom } = TOUCH_STICK.restHint;
    const k = this.uiScale();
    const restX = left * k + this.overlay.safeArea.left;
    const restY = this.overlay.screen.height - this.overlay.safeArea.bottom - bottom * k;
    const restHint = this.moveStick ? null : { originX: restX, originY: restY, knobX: restX, knobY: restY, radius: TOUCH_STICK.radius * this.uiScale() };
    this.overlay.draw({ buttons, sticks, restHint, scale: k });
  }

  /** Pauza: ciemna pigułka ze złotą obwódką, ikonka ⏸ i podpis — widać ją od razu, w przeciwieństwie do samego „II”. */
  private drawPauseButton(g: Phaser.GameObjects.Graphics, label: UiText): void {
    const c = this.pillCenter(TOUCH_BUTTONS.pause);
    const { width, height } = TOUCH_BUTTONS.pause;
    const left = c.x - width / 2;
    const top = c.y - height / 2;
    g.fillStyle(0x1a1a24, 0.8).fillRoundedRect(left, top, width, height, height / 2);
    g.lineStyle(2, 0xf1e2a9, 0.9).strokeRoundedRect(left, top, width, height, height / 2);
    // Ikonka: dwie pionowe belki po lewej, podpis obok.
    const iconX = left + 15;
    g.fillStyle(0xf1e2a9, 1).fillRect(iconX - 5, c.y - 7, 4, 14).fillRect(iconX + 2, c.y - 7, 4, 14);
    label.setText(TOUCH_LABELS.pause).setColor('#f1e2a9').setPosition(c.x + 12, c.y);
  }

  /** Suwak AUTO: włączony — zielony tor, gałka po prawej; wyłączony — szary, gałka po lewej. */
  private drawAutoSwitch(g: Phaser.GameObjects.Graphics, label: UiText): void {
    const c = this.pillCenter(TOUCH_BUTTONS.autoSwitch);
    const { width, height } = TOUCH_BUTTONS.autoSwitch;
    const on = this.arcade;
    g.fillStyle(0x1a1a24, 0.8).fillRoundedRect(c.x - width / 2, c.y - height / 2, width, height, height / 2);
    g.lineStyle(2, on ? 0xf1e2a9 : 0x7a7a90, 0.9).strokeRoundedRect(c.x - width / 2, c.y - height / 2, width, height, height / 2);
    const trackLeft = c.x + 14;
    g.fillStyle(on ? 0x2f9e58 : 0x44445a, 1).fillRoundedRect(trackLeft, c.y - 8, 32, 16, 8);
    const knobX = on ? trackLeft + 24 : trackLeft + 8;
    g.fillStyle(0x1b1a22, 1).fillCircle(knobX, c.y, 11);
    g.fillStyle(on ? 0xfff4d0 : 0xb0b0c4, 1).fillCircle(knobX, c.y, 9);
    label.setText(TOUCH_LABELS.autoSwitch).setColor(on ? '#f1e2a9' : '#9a9ab0').setPosition(c.x - 20, c.y);
  }

}
