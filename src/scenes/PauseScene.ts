import Phaser from 'phaser';
import { UiText, uiTextFromStyle } from '@/ui/UiText';
import { PAUSE_CONFIG } from '@/config/pauseConfig';
import type { PauseReason } from '@/config/pauseConfig';
import { SAVE_TEXT } from '@/config/saveConfig';
import { SceneKey } from '@/core/types';
import { SaveStorage } from '@/persistence/SaveStorage';
import { PlayerName } from '@/persistence/PlayerName';
import { HighscoreStorage } from '@/persistence/HighscoreStorage';
import { NameBox } from '@/browser/NameBox';
import { NAME_BOX_TEXT } from '@/config/nameFilterConfig';
import { saveSummary } from '@/systems/SaveGame';
import { MenuCommand, padText } from '@/systems/gamepadInput';
import { currentPlatform } from '@/core/platform';
import type { HeroId } from '@/core/heroTypes';
import type { HudFloorModifier } from '@/core/types';
import { attackMode } from '@/input/attackMode';
import { PAD_CHOICE_TEXT } from '@/config/gamepadConfig';
import { padChoice } from '@/input/padChoice';
import { menuHint, padChoiceName } from '@/input/padHints';
import { bindPadMenu } from '@/input/PadMenuInput';
import { lastDevice } from '@/input/lastDevice';
import { steamDeckHintWanted } from '@/input/steamDeck';
import { INPUT_HINTS, STEAM_DECK } from '@/config/inputHintConfig';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { AUDIO_TEXT, MUSIC_PRESET_NAMES, MUTE_KEY } from '@/config/audioConfig';
import { menuCommandFromKey } from '@/systems/gamepadInput';
import { isPauseItemSpaceSafe, isSpaceKey, spaceConfirms } from '@/systems/spaceConfirm';
import { SPACE_CONFIRM_CONFIG } from '@/config/menuConfig';
import { volumeLabel } from '@/systems/AudioSettings';
import { DISPLAY_CONFIG, DISPLAY_TEXT } from '@/config/displayConfig';
import { display } from '@/input/DisplayControls';
import { RENDER_QUALITY_TEXT } from '@/config/renderQualityConfig';
import { screenFx } from '@/effects/ScreenFx';
import { PauseItem, PausePage, movePauseCursor, pageOf, pauseBack, pauseItems, slotOf } from '@/systems/pauseMenu';
import type { PauseMenuOptions } from '@/systems/pauseMenu';
import { ResumeCountdown } from '@/systems/ResumeCountdown';
import type { BuildRow } from '@/systems/BuildSummary';
import { feedbackUi } from '@/diagnostics/FeedbackBox';
import { drawFrame } from '@/ui/UiFrame';
import { UI_PALETTE } from '@/config/uiConfig';
import { LOOT_ATLAS } from '@/config/spriteConfig';
import { itemIconFrame } from '@/entities/Pickup';
import { ITEM_STATUS, STATUS_CATEGORIES, STATUS_ICONS, STATUS_ICON_VISUAL } from '@/config/statusIconConfig';
import { statusBadgeTexture } from '@/effects/statusBadges';

export interface PauseSceneData {
  readonly reason: PauseReason;
  /** Wołane po zamknięciu ekranu — scena gry wznawia się sama. */
  readonly onResume: () => void;
  /** Zapis w ręcznym slocie (krok 91); null = zapis niedostępny (odtwarzanie nagrania). Zwraca, czy magazyn przyjął zapis. */
  readonly onSave: ((slot: number) => boolean) | null;
  /** Krok 121: trwa walka z bossem — zapisu nie ma, a wyjście do menu kończy run. */
  readonly saveLocked?: boolean;
  /** Wyjście do menu głównego — scena gry sama zamyka pauzę i HUD. */
  readonly onQuit: () => void;
  /** Krok 133: pauza z Entera w grze — od razu okienko „Napisz do autora”, a po wysłaniu powrót do gry. */
  readonly openFeedback?: boolean;
  /** Krok 162: zebrane przedmioty do strony „Moje przedmioty” — jedna sekcja na bohatera (co-op: dwie). */
  readonly build?: readonly BuildSection[];
  /** Krok 251: modyfikator piętra — karta na wejściu znika szybko, pełny opis zostaje tutaj. */
  readonly floorModifier?: HudFloorModifier | null;
  /** Postać gracza (krok 231): pozycja „Atak” na dotyku dotyczy tylko jej. */
  readonly hero: HeroId;
}

/** Przedmioty jednego bohatera na stronie „Moje przedmioty”. */
export interface BuildSection {
  readonly title: string;
  readonly rows: readonly BuildRow[];
}

/** Wiersz strony: napis pozycji (dla głośności także − i +). */
interface PauseRow {
  readonly item: PauseItem;
  readonly text: UiText;
}

/** Tyle ms po zamknięciu okienka czatu kliknięcie obok listy nie wznawia gry. */
const FEEDBACK_CLICK_GUARD_MS = 300;

const COLORS = { item: '#e8e8f0', selected: '#f5c542', dim: '#80809a', hint: '#a0a0b8', ok: '#9be08a', error: '#ff7a6a' } as const;

/** Litery przycisków w części „PAD” jak na obudowie pada gracza (krok 260); klawiatura bez zmian. */
function padControlLines(lines: readonly string[]): readonly string[] {
  const header = lines.indexOf('PAD');
  return lines.map((line, i) => (header >= 0 && i > header ? padText(line, lastDevice.padLabels) : line));
}

/**
 * Nakładka pauzy (krok 70). GameScene jest w tym czasie wstrzymana, a jej czas zamrożony (PauseClock),
 * więc nakładka nie używa tweenów ani czasu sceny.
 * Krok 120: krótkie menu (Wznów, Zapisz grę, Dźwięk i obraz, Sterowanie, Menu główne) z podstronami
 * (`systems/pauseMenu.ts`). Mysz: najechanie wybiera, kliknięcie potwierdza, kliknięcie obok listy na stronie
 * głównej wznawia (powrót do okna po utracie fokusu). Klawiatura: strzałki / WASD i Enter, Esc — wstecz (na głównej
 * wznów), P — wznów; skróty 1 / 2 / 3 (zapis), M (menu), N (dźwięk), O i F (obraz) działają na każdej stronie.
 * Pad: ↑ ↓ + A, ← → głośność, B — wstecz, Start — wznów, Y — menu główne.
 * Krok 130: „Wznów” nie zamyka nakładki od razu — menu znika, plansza prześwituje i trwa odliczanie 3-2-1
 * (czas gry dalej zamrożony). Esc / P / Start / B w trakcie odliczania wraca do pauzy, utrata fokusu też.
 */
export class PauseScene extends Phaser.Scene {
  private resumed = false;
  private readonly saves = new SaveStorage(SaveStorage.browserStorage());
  /** Krok U9b: imię gracza i okienko jego zmiany. */
  private readonly playerName = new PlayerName(HighscoreStorage.browserStorage());
  private readonly nameBox = new NameBox(this.playerName);
  private pauseData!: PauseSceneData;
  private options!: PauseMenuOptions;
  private mobile = false;
  private page = PausePage.Main;
  private cursor: PauseItem | null = null;
  /** Zmiana strony czeka do `update` — nie niszczymy napisu w trakcie obsługi jego kliknięcia. */
  private pendingPage: { readonly page: PausePage; readonly cursor: PauseItem | null } | null = null;
  private pageLayer!: Phaser.GameObjects.Container;
  private rows: PauseRow[] = [];
  /** Kratki checkboxów (krok 238) — przerysowywane w `refresh`. */
  private checks: Phaser.GameObjects.Graphics | null = null;
  private note: UiText | null = null;
  private hintLine: UiText | null = null;
  private deckLine: UiText | null = null;
  private status!: UiText;
  private style!: Phaser.Types.GameObjects.Text.TextStyle;
  private overlay!: Phaser.GameObjects.Rectangle;
  private panel!: Phaser.GameObjects.Graphics;
  /** Odliczanie po „Wznów” (krok 130); null = menu pauzy. */
  private countdown: ResumeCountdown | null = null;
  private countdownLayer!: Phaser.GameObjects.Container;
  private countdownText!: UiText;
  /** Chwila zamknięcia okienka czatu — kliknięcie, które je zamknęło, nie może jeszcze wznowić gry. */
  private feedbackClosedAt = -Infinity;

  constructor() {
    super(SceneKey.Pause);
  }

  create(data: PauseSceneData): void {
    this.pauseData = data;
    this.resumed = false;
    this.mobile = currentPlatform() === 'mobile';
    this.options = { canSave: data.onSave !== null, display: !this.mobile, feedback: feedbackUi.available, touch: this.mobile };
    this.pendingPage = null;
    this.countdown = null;
    const { width, height } = this.scale;
    const L = PAUSE_CONFIG.layout;
    this.style = { fontFamily: 'monospace', color: COLORS.item, stroke: '#000000', strokeThickness: 4 };

    this.overlay = this.add.rectangle(width / 2, height / 2, width, height, PAUSE_CONFIG.overlay.color, PAUSE_CONFIG.overlay.alpha);
    const P = L.panel;
    // Krok U7: panel w pikselowej ramce ze złotymi nitami (jak menu i karty).
    this.panel = this.add.graphics();
    drawFrame(this.panel, width / 2 - P.width / 2, P.top, P.width, P.bottom - P.top, { fill: P.color, fillAlpha: P.alpha, edge: P.border, rivets: UI_PALETTE.gold });
    this.pageLayer = this.add.container(0, 0);
    this.status = uiTextFromStyle(this, width / 2, L.statusY, '', { ...this.style, fontSize: '14px', color: COLORS.ok }).setOrigin(0.5);
    this.showPage(PausePage.Main, this.mobile ? null : PauseItem.Resume);
    this.createCountdown(width);

    this.bindKeys(data);
    const unwatch = sound.watch(() => this.refresh());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unwatch);
    const unwatchDisplay = display.watch(() => this.refresh());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unwatchDisplay);
    bindPadMenu(this, (command) => this.onCommand(command));
    const unwatchDevice = lastDevice.watch(() => this.refresh());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unwatchDevice);
    // Kliknięcie obok listy na stronie głównej wznawia grę (podstrony: nic — łatwo chybić przycisku głośności).
    this.input.on(Phaser.Input.Events.POINTER_UP, (_pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (feedbackUi.isOpen || this.nameBox.isOpen || performance.now() - this.feedbackClosedAt < FEEDBACK_CLICK_GUARD_MS) return;
      if (this.countdown) {
        this.skipCountdown(this.countdown);
        return;
      }
      if (over.length === 0 && this.page === PausePage.Main && !this.pendingPage && !this.countdown) this.resume();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      feedbackUi.close();
      this.nameBox.close();
    });
    if (data.openFeedback && this.options.feedback) {
      this.cursor = PauseItem.Feedback;
      this.refresh();
      this.openFeedback(true);
    }
    // Utrata fokusu w trakcie odliczania wraca do pauzy — gra nie może ruszyć, gdy gracz patrzy gdzie indziej.
    const { events } = this.game;
    const onFocusLost = (): void => this.cancelCountdown();
    events.on(Phaser.Core.Events.BLUR, onFocusLost);
    events.on(Phaser.Core.Events.HIDDEN, onFocusLost);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(Phaser.Core.Events.BLUR, onFocusLost);
      events.off(Phaser.Core.Events.HIDDEN, onFocusLost);
    });
  }

  override update(_time: number, delta: number): void {
    if (this.countdown) {
      this.tickCountdown(this.countdown, delta);
      return;
    }
    if (!this.pendingPage) return;
    const { page, cursor } = this.pendingPage;
    this.pendingPage = null;
    this.showPage(page, cursor);
  }

  private bindKeys(data: PauseSceneData): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const once = (name: string, action: () => void): void => {
      keyboard.on(`keydown-${name}`, (event: KeyboardEvent) => {
        if (!event.repeat) action();
      });
    };
    once('P', () => this.resume());
    once('M', () => {
      if (!this.countdown) this.quit();
    });
    once(MUTE_KEY, () => sound.toggleMute());
    if (this.options.display) once(DISPLAY_CONFIG.fillKey, () => this.activate(PauseItem.Fill));
    const onSave = data.onSave;
    if (onSave) for (const slot of this.saves.slots) once(slotKeyName(slot), () => {
      if (!this.countdown) this.save(onSave, slot);
    });
    // Strzałki, WASD, Enter i Esc — jak pad (Esc to „wstecz”, na stronie głównej wznawia).
    const openedAt = performance.now();
    keyboard.on('keydown', (event: KeyboardEvent) => {
      // Krok 161: spacja wybiera bezpieczne pozycje (nie zapis do slotu, nie wyjście) i pomija odliczanie.
      const press = { key: event.key, repeat: event.repeat, sinceOpenMs: performance.now() - openedAt };
      if (spaceConfirms(press, this.countdown !== null || isPauseItemSpaceSafe(this.cursor), SPACE_CONFIRM_CONFIG)) {
        this.onCommand(MenuCommand.Confirm);
        return;
      }
      // Spacja na slocie celowo nie zapisuje (krok 161) — mówimy, że zapis i nadpisanie są pod Enterem.
      if (isSpaceKey(event.key) && !event.repeat && this.cursor !== null && slotOf(this.cursor) !== null && this.pauseData.onSave) {
        this.status.setText(SAVE_TEXT.slotNeedsEnter).setColor(COLORS.item);
        return;
      }
      if (event.repeat && (event.key === 'Escape' || event.key === 'Enter')) return;
      const command = menuCommandFromKey(event.key);
      if (command) this.onCommand(command);
    });
  }

  private onCommand(command: MenuCommand): void {
    // Okienko czatu (krok 133): pad A — wyślij, B / Start — zamknij; reszta czeka. Klawiatura pisze w polu tekstowym.
    if (feedbackUi.isOpen) {
      if (command === MenuCommand.Confirm) feedbackUi.submit();
      else if (command === MenuCommand.Back || command === MenuCommand.Pause) feedbackUi.close();
      return;
    }
    // Okienko imienia (krok U9b) — pad tak samo: A — zapisz, B / Start — anuluj.
    if (this.nameBox.isOpen) {
      if (command === MenuCommand.Confirm) this.nameBox.submit();
      else if (command === MenuCommand.Back || command === MenuCommand.Pause) this.nameBox.close();
      return;
    }
    if (this.pendingPage) return;
    // W trakcie odliczania działa tylko powrót do pauzy.
    if (this.countdown) {
      if (command === MenuCommand.Pause || command === MenuCommand.Back) this.cancelCountdown();
      else if (command === MenuCommand.Confirm) this.skipCountdown(this.countdown);
      return;
    }
    switch (command) {
      case MenuCommand.Pause:
        this.resume();
        break;
      case MenuCommand.Back:
        this.back();
        break;
      case MenuCommand.Alt:
        this.quit();
        break;
      case MenuCommand.Up:
      case MenuCommand.Down:
        this.cursor = movePauseCursor(pauseItems(this.page, this.options), this.cursor, command === MenuCommand.Up ? -1 : 1);
        sound.play(SoundCue.UiMove);
        this.refresh();
        break;
      case MenuCommand.Left:
      case MenuCommand.Right:
        if (this.cursor === PauseItem.Music || this.cursor === PauseItem.Sfx) this.changeVolume(this.cursor, command === MenuCommand.Left ? -1 : 1);
        if (this.cursor === PauseItem.MusicPreset) this.changePreset(command === MenuCommand.Left ? -1 : 1);
        if (this.cursor === PauseItem.Quality) this.changeQuality(command === MenuCommand.Left ? -1 : 1);
        if (this.cursor === PauseItem.PadType) this.changePad(command === MenuCommand.Left ? -1 : 1);
        if (this.cursor === PauseItem.ReduceFlashes) this.toggleReduceFlashes();
        if (this.cursor === PauseItem.OverheadHp || this.cursor === PauseItem.OverheadIcons) this.activate(this.cursor);
        break;
      case MenuCommand.Confirm:
        // Typ pada zmienia ← → (albo klik): przy „Nintendo” zatwierdzający przycisk pada zamienia się z cofającym.
        if (this.cursor !== null && this.cursor !== PauseItem.PadType) this.activate(this.cursor);
        break;
      default:
    }
  }

  /** Krok 262: typ pada — cała strona od nowa, bo napisy o przyciskach zależą od wyboru. */
  private changePad(step: 1 | -1): void {
    padChoice.cycle(step);
    sound.play(SoundCue.UiMove);
    this.pendingPage = { page: PausePage.Controls, cursor: PauseItem.PadType };
  }

  private back(): void {
    const target = pauseBack(this.page);
    if (!target) {
      this.resume();
      return;
    }
    sound.play(SoundCue.UiMove);
    this.pendingPage = target;
  }

  private activate(item: PauseItem): void {
    if (this.resumed || this.countdown) return;
    const page = pageOf(item);
    if (page) {
      sound.play(SoundCue.UiMove);
      this.pendingPage = { page, cursor: this.mobile ? null : (pauseItems(page, this.options)[0] ?? null) };
      return;
    }
    const slot = slotOf(item);
    if (slot !== null) {
      if (this.pauseData.onSave) this.save(this.pauseData.onSave, slot);
      return;
    }
    switch (item) {
      case PauseItem.Resume:
        this.resume();
        break;
      case PauseItem.Quit:
        this.quit();
        break;
      case PauseItem.Back:
        this.back();
        break;
      // Enter na suwaku głośności wycisza, jak przed krokiem 120.
      case PauseItem.Music:
      case PauseItem.Sfx:
      case PauseItem.Mute:
        sound.toggleMute();
        break;
      case PauseItem.MusicPreset:
        this.changePreset(1);
        break;
      case PauseItem.Quality:
        this.changeQuality(1);
        break;
      case PauseItem.ReduceFlashes:
        this.toggleReduceFlashes();
        break;
      case PauseItem.OverheadHp:
      case PauseItem.OverheadIcons:
        sound.play(SoundCue.UiMove);
        display.toggleOverhead(item === PauseItem.OverheadHp ? 'overheadHp' : 'overheadIcons');
        break;
      case PauseItem.Fill:
      case PauseItem.Fullscreen:
        this.useDisplay(item);
        break;
      case PauseItem.Feedback:
        this.openFeedback(false);
        break;
      case PauseItem.AttackMode:
        attackMode.toggle(this.pauseData.hero);
        sound.play(SoundCue.UiMove);
        // Cała strona od nowa — opis sterowania zależy od trybu.
        this.pendingPage = { page: PausePage.Controls, cursor: null };
        break;
      case PauseItem.PadType:
        this.changePad(1);
        break;
      case PauseItem.PlayerName:
        sound.play(SoundCue.UiMove);
        this.nameBox.open(() => {
          // Kliknięcie, które zamknęło okienko, nie może wznowić gry (ta sama straż co przy czacie).
          this.feedbackClosedAt = performance.now();
          if (this.scene.isActive()) this.refresh();
        });
        break;
      default:
    }
  }

  /**
   * Okienko „Napisz do autora” (krok 133). Otwarte Enterem z gry — po zamknięciu od razu wznawia (z odliczaniem),
   * otwarte z menu pauzy — wraca do menu.
   */
  private openFeedback(resumeAfter: boolean): void {
    if (feedbackUi.isOpen) return;
    sound.play(SoundCue.UiMove);
    feedbackUi.open(() => {
      this.feedbackClosedAt = performance.now();
      if (!this.scene.isActive()) return;
      if (resumeAfter) this.resume();
      else this.refresh();
    });
  }

  /** Buduje stronę od nowa: tytuł, pozycje (dla głośności z − i +), ewentualny opis sterowania i podpowiedź. */
  private showPage(page: PausePage, cursor: PauseItem | null): void {
    this.page = page;
    this.cursor = cursor;
    this.pageLayer.removeAll(true);
    this.rows = [];
    this.note = null;
    this.hintLine = null;
    this.deckLine = null;
    this.checks = null;
    this.status.setText('');
    const { width } = this.scale;
    const L = PAUSE_CONFIG.layout;
    const cx = width / 2;
    const add = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.pageLayer.add(object);
      return object;
    };

    if (page === PausePage.Main) {
      add(uiTextFromStyle(this, cx, L.titleY, PAUSE_CONFIG.title, { ...this.style, fontSize: '40px', color: '#f0d27a', strokeThickness: 6 }).setOrigin(0.5));
      add(uiTextFromStyle(this, cx, L.subtitleY, PAUSE_CONFIG.reasonText[this.pauseData.reason], { ...this.style, fontSize: '14px', color: '#d8c0ff' }).setOrigin(0.5));
      const modifier = this.pauseData.floorModifier;
      if (modifier) add(uiTextFromStyle(this, cx, L.modifierY, `${modifier.name}: ${modifier.description}`, { ...this.style, fontSize: '13px', color: '#f0d27a' }).setOrigin(0.5));
    } else {
      add(uiTextFromStyle(this, cx, L.titleY, PAUSE_CONFIG.pageTitles[page], { ...this.style, fontSize: '28px', color: '#f0d27a', strokeThickness: 5 }).setOrigin(0.5));
    }
    if (page === PausePage.Save) {
      const unavailable = !this.pauseData.onSave;
      const subtitle = unavailable ? PAUSE_CONFIG.saveUnavailable : PAUSE_CONFIG.notes.save;
      add(uiTextFromStyle(this, cx, L.subtitleY, subtitle, { ...this.style, fontSize: '14px', color: unavailable ? COLORS.error : '#d8c0ff' }).setOrigin(0.5));
    }
    if (page === PausePage.Controls) {
      const mobileLines = attackMode.autoFor(this.pauseData.hero) ? PAUSE_CONFIG.mobile.controls : PAUSE_CONFIG.mobile.manualControls;
      const lines = this.mobile ? mobileLines : padControlLines(PAUSE_CONFIG.controls);
      add(
        uiTextFromStyle(this, cx, L.controlsY, lines.join('\n'), { ...this.style, fontSize: '13px', color: '#c8c8d8', align: 'center', lineSpacing: 4 })
          .setOrigin(0.5, 0),
      );
    }

    if (page === PausePage.Items) this.drawBuild(add);

    const items = pauseItems(page, this.options);
    // Krok 262: na PC nad „Wróć” jest jeszcze typ pada — obie pozycje o wiersz wyżej, żeby zostało miejsce na podpowiedź.
    const controlsY = items.includes(PauseItem.PadType) ? L.controlsItemsY - L.itemStep : L.controlsItemsY;
    const firstY = page === PausePage.Controls ? controlsY : page === PausePage.Items ? L.controlsItemsY : page === PausePage.Settings ? L.settingsItemsY : L.itemsY;
    items.forEach((item, i) => {
      const step = page === PausePage.Settings ? L.settingsItemStep : L.itemStep;
      const y = firstY + i * step;
      const text = add(
        uiTextFromStyle(this, cx, y, '', { ...this.style, fontSize: `${slotOf(item) === null ? L.itemFontSize : L.slotFontSize}px` })
          .setOrigin(0.5)
          // Telefon (krok U12b): pola dotyku sąsiednich pozycji stykają się, kciuk nie trafia w lukę między wierszami.
          .setHitPadding(16, this.mobile ? Math.max(4, Math.floor((step - L.itemFontSize - 2) / 2)) : 4),
      );
      text.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => this.hover(item));
      text.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.activate(item));
      if (item === PauseItem.Music || item === PauseItem.Sfx) {
        const button = (dx: number, label: string, steps: number): void => {
          add(
            uiTextFromStyle(this, cx + dx, y, label, { ...this.style, fontSize: '22px', color: '#f0d27a' })
              .setOrigin(0.5)
              .setHitPadding(10, 2)
              .on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => this.hover(item))
              .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.changeVolume(item, steps)),
          );
        };
        button(-L.volumeButtonDx, '−', -1);
        button(L.volumeButtonDx, '+', 1);
      }
      this.rows.push({ item, text });
    });
    if (page === PausePage.Settings) this.checks = add(this.add.graphics());
    if (page === PausePage.Main) {
      const noteY = firstY + items.length * L.itemStep + L.noteGap;
      this.note = add(uiTextFromStyle(this, cx, noteY, '', { ...this.style, fontSize: '13px', color: COLORS.hint }).setOrigin(0.5));
    }
    this.hintLine = add(uiTextFromStyle(this, cx, L.hintY, '', { ...this.style, fontSize: '13px', color: COLORS.hint }).setOrigin(0.5));
    this.deckLine = page === PausePage.Main ? add(uiTextFromStyle(this, cx, L.deckHintY, STEAM_DECK.hint, { ...this.style, fontSize: '13px', color: '#f0d27a' }).setOrigin(0.5)) : null;
    this.refresh();
  }

  /** Krok 254: podpowiedź na dole mówi o tym, co gracz trzyma — przełącza się razem z urządzeniem. */
  private refreshHint(): void {
    const texts = this.page === PausePage.Main ? INPUT_HINTS.pauseMain : this.page === PausePage.Settings ? INPUT_HINTS.pauseSettings : INPUT_HINTS.pauseSub;
    this.hintLine?.setText(menuHint(texts));
    this.deckLine?.setVisible(steamDeckHintWanted());
  }

  private hover(item: PauseItem): void {
    if (this.cursor === item || this.pendingPage || this.countdown) return;
    this.cursor = item;
    this.refresh();
  }

  /** Napisy pozycji i kolor wybranej; wołane po każdej zmianie kursora, dźwięku albo obrazu. */
  private refresh(): void {
    for (const row of this.rows) {
      const selected = row.item === this.cursor;
      const label = this.label(row.item);
      row.text.setText(selected && !this.mobile ? `▶ ${label} ◀` : label).setColor(this.color(row.item, selected));
    }
    this.drawChecks();
    this.refreshHint();
    if (this.note) {
      const note = this.cursor === PauseItem.Save ? PAUSE_CONFIG.notes.save : this.cursor === PauseItem.Quit ? this.quitNote : '';
      this.note.setText(note);
    }
  }

  /** Checkboxy „nad postacią” (krok 238): kratka przed napisem, zaznaczona — z ptaszkiem. */
  private drawChecks(): void {
    const g = this.checks;
    if (!g) return;
    g.clear();
    for (const { item, text } of this.rows) {
      if (item !== PauseItem.OverheadHp && item !== PauseItem.OverheadIcons) continue;
      const on = display.settings[item === PauseItem.OverheadHp ? 'overheadHp' : 'overheadIcons'];
      const color = Phaser.Display.Color.HexStringToColor(this.color(item, item === this.cursor)).color;
      const size = 14;
      const x = Math.round(text.x - text.width / 2 - size - 8);
      const y = Math.round(text.y - size / 2);
      g.fillStyle(0x000000, 1).fillRect(x - 2, y - 2, size + 4, size + 4);
      g.fillStyle(color, 1).fillRect(x, y, size, size);
      g.fillStyle(0x14121c, 1).fillRect(x + 2, y + 2, size - 4, size - 4);
      if (!on) continue;
      g.fillStyle(color, 1);
      // Ptaszek z klocków 2×2.
      for (const [dx, dy] of [[3, 6], [5, 8], [7, 6], [9, 4], [11, 2]] as const) g.fillRect(x + dx - 1, y + dy, 2, 4);
    }
  }

  private get quitNote(): string {
    return this.pauseData.saveLocked ? PAUSE_CONFIG.notes.quitBossFight : PAUSE_CONFIG.notes.quit;
  }

  private label(item: PauseItem): string {
    const T = PAUSE_CONFIG.items;
    const slot = slotOf(item);
    if (slot !== null) {
      const record = this.saves.load(slot);
      const summary = record ? saveSummary(record) : null;
      return `${SAVE_TEXT.slotName(slot)}: ${summary ? `${summary.title} · ${summary.details}` : SAVE_TEXT.emptySlot}`;
    }
    const settings = sound.settings;
    switch (item) {
      case PauseItem.Music:
      case PauseItem.Sfx: {
        const channel = item === PauseItem.Music ? 'music' : 'sfx';
        return `${AUDIO_TEXT[channel]} ${volumeLabel(settings[channel])}`;
      }
      case PauseItem.MusicPreset:
        return AUDIO_TEXT.preset(MUSIC_PRESET_NAMES[settings.preset]);
      case PauseItem.Mute:
        return T.mute(settings.muted);
      case PauseItem.Quality: {
        const forced = screenFx.forcedQuality;
        return forced ? RENDER_QUALITY_TEXT.forced(forced) : RENDER_QUALITY_TEXT.quality(display.settings.quality, screenFx.quality);
      }
      case PauseItem.ReduceFlashes:
        return RENDER_QUALITY_TEXT.reduceFlashes(display.settings.reduceFlashes);
      case PauseItem.OverheadHp:
        return DISPLAY_TEXT.overheadHp;
      case PauseItem.OverheadIcons:
        return DISPLAY_TEXT.overheadIcons;
      case PauseItem.Fill:
        return DISPLAY_TEXT.fill(display.settings.fillWindow);
      case PauseItem.Fullscreen:
        return DISPLAY_TEXT.fullscreen(display.fullscreen);
      case PauseItem.PlayerName:
        return NAME_BOX_TEXT.pauseItem(this.playerName.load());
      case PauseItem.AttackMode:
        return PAUSE_CONFIG.mobile.attackMode(attackMode.autoFor(this.pauseData.hero));
      case PauseItem.PadType:
        return PAD_CHOICE_TEXT.pause(padChoiceName());
      default:
        return T[item as keyof typeof T] as string;
    }
  }

  /** Strona „Moje przedmioty” (krok 162): nazwa z kopiami w kolorze przedmiotu, pod nią co robi; co-op — dwie kolumny. */
  private drawBuild(add: <T extends Phaser.GameObjects.GameObject>(object: T) => T): void {
    const B = PAUSE_CONFIG.build;
    const { width } = this.scale;
    // Solo z długą listą — dwie kolumny jednego bohatera (bez tytułów).
    const given = this.pauseData.build ?? [];
    const only = given.length === 1 ? given[0] : undefined;
    const split = only && only.rows.length > B.splitAfter;
    const sections: readonly BuildSection[] = split
      ? [
          { title: only.title, rows: only.rows.slice(0, Math.ceil(only.rows.length / 2)) },
          // Druga kolumna z pustym tytułem — wiersze równo z pierwszą.
          { title: ' ', rows: only.rows.slice(Math.ceil(only.rows.length / 2)) },
        ]
      : given;
    const box = add(this.add.container(0, 0));
    const put = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      box.add(object);
      return object;
    };
    const columnWidth = sections.length > 1 ? B.columnWidth : B.width;
    let bottom: number = B.top;
    sections.forEach((section, column) => {
      const x = sections.length > 1 ? width / 2 + (column === 0 ? -1 : 1) * (B.columnWidth / 2 + B.columnGap / 2) : width / 2;
      const left = x - columnWidth / 2;
      let y: number = B.top;
      if (section.title) {
        put(uiTextFromStyle(this, x, y, section.title, { ...this.style, fontSize: '14px', color: '#d8c0ff', strokeThickness: 3 }).setOrigin(0.5, 0));
        y += B.sectionGap;
      }
      if (section.rows.length === 0) {
        put(uiTextFromStyle(this, x, y, B.empty, { ...this.style, fontSize: '12px', color: COLORS.dim, strokeThickness: 3, align: 'center', wordWrap: { width: columnWidth } }).setOrigin(0.5, 0));
        return;
      }
      for (const row of section.rows) {
        const color = `#${row.color.toString(16).padStart(6, '0')}`;
        put(this.add.image(left + B.iconSize / 2, y + B.iconSize / 2, LOOT_ATLAS.key, itemIconFrame(row.id, row.tier)));
        const title = put(uiTextFromStyle(this, left + B.indent, y, row.title, { ...this.style, fontSize: `${B.titleSize}px`, color: row.evolved ? COLORS.selected : color, strokeThickness: 3 }));
        // Krok 238: ikona statusu (ta sama co nad postacią) i łańcuch „status · kategoria”.
        const status = STATUS_ICONS[ITEM_STATUS[row.id]];
        const category = STATUS_CATEGORIES[status.category];
        const badgeY = Math.round(y + title.height + 3 + STATUS_ICON_VISUAL.size / 2);
        put(this.add.image(left + B.indent, badgeY, statusBadgeTexture(this, ITEM_STATUS[row.id])).setOrigin(0, 0.5));
        put(uiTextFromStyle(this, left + B.indent + STATUS_ICON_VISUAL.size + 4, badgeY, `${status.name} · ${category.name}`, { ...this.style, fontSize: `${B.detailSize}px`, color: `#${category.color.toString(16).padStart(6, '0')}`, strokeThickness: 2 }).setOrigin(0, 0.5));
        const detailY = badgeY + STATUS_ICON_VISUAL.size / 2 + 3;
        const detail = put(
          uiTextFromStyle(this, left + B.indent, detailY, row.detail, {
            ...this.style,
            fontSize: `${B.detailSize}px`,
            color: '#c8c8d8',
            strokeThickness: 2,
            wordWrap: { width: columnWidth - B.indent },
          }),
        );
        y = Math.max(detailY + detail.height, y + B.iconSize) + B.rowGap;
      }
      bottom = Math.max(bottom, y);
    });
    // Za długa lista (co-op, wiele przedmiotów) — zmniejszamy całość, żeby nie weszła na „Wróć”.
    const room = PAUSE_CONFIG.layout.controlsItemsY - B.bottomGap - B.top;
    if (bottom - B.top > room) {
      const scale = room / (bottom - B.top);
      box.setScale(scale).setPosition((width / 2) * (1 - scale), B.top * (1 - scale));
    }
  }

  private color(item: PauseItem, selected: boolean): string {
    if (selected) return COLORS.selected;
    const slot = slotOf(item);
    if (slot !== null) return this.saves.load(slot) ? COLORS.item : COLORS.dim;
    if ((item === PauseItem.Music || item === PauseItem.Sfx || item === PauseItem.MusicPreset) && sound.settings.muted) return COLORS.dim;
    if (item === PauseItem.Mute && sound.settings.muted) return COLORS.error;
    return COLORS.item;
  }

  private quit(): void {
    if (this.resumed || feedbackUi.isOpen) return;
    this.resumed = true;
    this.pauseData.onQuit();
  }

  private save(onSave: (slot: number) => boolean, slot: number): void {
    if (this.resumed) return;
    const ok = onSave(slot);
    this.status.setText(ok ? SAVE_TEXT.savedToast(slot) : SAVE_TEXT.saveFailed).setColor(ok ? COLORS.ok : COLORS.error);
    this.refresh();
  }

  private useDisplay(item: PauseItem.Fill | PauseItem.Fullscreen): void {
    sound.play(SoundCue.UiMove);
    if (item === PauseItem.Fill) {
      display.toggleFillWindow();
      return;
    }
    void display.toggleFullscreen().then((ok) => {
      if (!ok && this.scene.isActive()) this.status.setText(DISPLAY_TEXT.fullscreenFailed).setColor(COLORS.error);
    });
  }

  /** Krok U1: jakość obrazu — od razu (poświata), pyłki od następnego piętra; ekran odświeża `display.watch`. */
  private changeQuality(step: 1 | -1): void {
    sound.play(SoundCue.UiMove);
    display.cycleQuality(step);
  }

  private toggleReduceFlashes(): void {
    sound.play(SoundCue.UiMove);
    display.toggleReduceFlashes();
  }

  /** Zmiana stylu muzyki (krok 139); ekran odświeża się przez `sound.watch`. */
  private changePreset(step: 1 | -1): void {
    sound.play(SoundCue.UiMove);
    sound.cycleMusicPreset(step);
  }

  private changeVolume(item: PauseItem.Music | PauseItem.Sfx, steps: number): void {
    const channel = item === PauseItem.Music ? 'music' : 'sfx';
    sound.stepVolume(channel, steps);
    // Próbka nowej głośności efektów (muzyka słychać od razu).
    if (channel === 'sfx') sound.play(SoundCue.UiMove);
  }

  /** „Wznów”: zamiast od razu oddać sterowanie — odliczanie nad widoczną planszą (krok 130). Drugie wołanie w trakcie wraca do pauzy. */
  private resume(): void {
    if (this.resumed || feedbackUi.isOpen) return;
    if (this.countdown) {
      this.cancelCountdown();
      return;
    }
    this.countdown = new ResumeCountdown(PAUSE_CONFIG.countdown);
    this.setMenuVisible(false);
    this.overlay.setFillStyle(PAUSE_CONFIG.overlay.color, PAUSE_CONFIG.countdown.overlayAlpha);
    this.countdownLayer.setVisible(true);
    this.drawCountdown(this.countdown);
    sound.play(SoundCue.UiMove);
  }

  private tickCountdown(countdown: ResumeCountdown, delta: number): void {
    const changed = countdown.advance(delta);
    if (countdown.done) {
      this.finishResume();
      return;
    }
    if (changed) sound.play(SoundCue.UiMove);
    this.drawCountdown(countdown);
  }

  /** Krok 161: kliknięcie / Enter / A w trakcie odliczania — gra rusza od razu. */
  private skipCountdown(countdown: ResumeCountdown): void {
    if (countdown.skip()) this.finishResume();
  }

  private drawCountdown(countdown: ResumeCountdown): void {
    const C = PAUSE_CONFIG.countdown;
    const t = countdown.stepProgress;
    this.countdownText
      .setText(String(countdown.value))
      .setScale(C.pulseScale - (C.pulseScale - 1) * Math.min(1, t * 4))
      .setAlpha(1 - (1 - C.fadeAlpha) * t);
  }

  /** Powrót z odliczania do menu pauzy (Esc, P, Start, utrata fokusu). */
  private cancelCountdown(): void {
    if (!this.countdown || this.resumed) return;
    this.countdown = null;
    this.countdownLayer.setVisible(false);
    this.overlay.setFillStyle(PAUSE_CONFIG.overlay.color, PAUSE_CONFIG.overlay.alpha);
    this.setMenuVisible(true);
    sound.play(SoundCue.UiBack);
    this.showPage(PausePage.Main, this.mobile ? null : PauseItem.Resume);
  }

  private finishResume(): void {
    if (this.resumed) return;
    this.resumed = true;
    this.countdown = null;
    sound.play(SoundCue.UiConfirm);
    this.scene.stop();
    this.pauseData.onResume();
  }

  private setMenuVisible(visible: boolean): void {
    this.panel.setVisible(visible);
    this.pageLayer.setVisible(visible);
    this.status.setVisible(visible);
  }

  private createCountdown(width: number): void {
    const C = PAUSE_CONFIG.countdown;
    this.countdownText = uiTextFromStyle(this, width / 2, C.y, '', { ...this.style, fontSize: `${C.fontSize}px`, color: C.color, strokeThickness: 10 })
      .setOrigin(0.5);
    const caption = uiTextFromStyle(this, width / 2, C.y + C.captionDy, C.caption, { ...this.style, fontSize: '16px', color: '#d8c0ff' })
      .setOrigin(0.5);
    this.countdownLayer = this.add.container(0, 0, [this.countdownText, caption]).setVisible(false);
  }
}

/** Nazwa klawisza cyfry w zdarzeniach Phasera (`keydown-ONE` …). */
function slotKeyName(slot: number): string {
  return ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'][slot] ?? 'ZERO';
}
