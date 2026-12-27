import { SoundCue, sound } from '@/audio/SoundBoard';
import { MUTE_KEY, SPEAKER_BUTTON, GEAR_BUTTON } from '@/config/audioConfig';
import { GearButton } from '@/effects/GearButton';
import { MusicTheme } from '@/core/audioTypes';
import Phaser from 'phaser';
import type { CoopSelectData, FloorSceneData, HeroSelectData } from '@/core/types';
import { currentPlatform } from '@/core/platform';
import { coopFromSave } from '@/systems/PartnerBot';
import { COOP_DEVICES_KEY, resumableDevices } from '@/systems/coopResume';
import { readAllPadSnapshots } from '@/input/padSnapshot';
import type { PlayerDevices } from '@/systems/coopDevices';
import { SceneKey } from '@/core/types';
import { RunMode } from '@/core/runMode';
import { GAME_WIDTH, GAME_HEIGHT } from '@/config/gameConfig';
import { MENU_LABELS, MENU_LAYOUT as L, MENU_PALETTE as P, MENU_TEXT as T } from '@/config/menuConfig';
import { SAVE_CONFIG, SAVE_TEXT } from '@/config/saveConfig';
import { SaveStorage } from '@/persistence/SaveStorage';
import type { SaveSlot } from '@/persistence/SaveStorage';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { MENU_ORDER, MenuEntry, initialEntry, isEntryEnabled, moveCursor } from '@/systems/mainMenu';
import type { MenuAvailability } from '@/systems/mainMenu';
import { loadFromRecord, saveSummary } from '@/systems/SaveGame';
import { BossProgress } from '@/persistence/BossProgress';
import { HighscoreStorage } from '@/persistence/HighscoreStorage';
import { startFloorInfo, stepStartFloor } from '@/systems/FloorSelect';
import { MENU_SCORES, SPACE_CONFIRM_CONFIG } from '@/config/menuConfig';
import { HIGHSCORE_BOARDS } from '@/config/lootConfig';
import type { HighscoreBoardId } from '@/config/lootConfig';
import { BOARD_ORDER, createBoardHighscores } from '@/persistence/highscoreBoards';
import { SeenRankStorage } from '@/persistence/SeenRankStorage';
import { buildStartBoard, startBoardLines } from '@/systems/startScoreboard';
import { createBossRecordStore } from '@/persistence/BossRecordStore';
import { bossRecordSections } from '@/systems/BossRecords';
import type { StartBoardLine } from '@/systems/startScoreboard';
import type { ScoreEntry } from '@/systems/Highscores';
import { StartScoresPanel } from '@/effects/StartScoresPanel';
import { MenuCommand, menuCommandFromKey, padText } from '@/systems/gamepadInput';
import { isMenuEntrySpaceSafe, spaceConfirms } from '@/systems/spaceConfirm';
import { bindPadMenu } from '@/input/PadMenuInput';
import { PAD_CHOICE_TEXT } from '@/config/gamepadConfig';
import { padChoice } from '@/input/padChoice';
import { menuHint, padChoiceName } from '@/input/padHints';
import { UiText, uiText } from '@/ui/UiText';
import { drawFrame } from '@/ui/UiFrame';
import { UI_PALETTE } from '@/config/uiConfig';
import { INPUT_HINTS, STEAM_DECK } from '@/config/inputHintConfig';
import { lastDevice } from '@/input/lastDevice';
import { onSteamDeck, steamDeckHintWanted } from '@/input/steamDeck';

export interface MenuSceneData {
  /** Seed, flaga runu testowego i tryb z adresu (BootScene); seed nowej gry losujemy przy wyborze. */
  readonly start: FloorSceneData;
}

const SCORE_BOARDS: readonly HighscoreBoardId[] = ['tower', 'arenas', 'coop'];

/** Widok menu: lista główna, sloty zapisu albo wybór piętra startowego. */
type View = 'main' | 'slots' | 'floors';

interface Row {
  readonly text: UiText;
  readonly zone: Phaser.GameObjects.Zone;
}

/**
 * Menu główne (krok 91) na tle ekranu startowego (SplashScene trzyma ostatnią klatkę wieży z popiołem).
 * Kontynuuj (autozapis), nowa wspinaczka, co-op i areny bossów, a sterowanie pod zębatką obok głośnika (krok 236).
 * Widoki slotów i wyboru piętra działają, gdy ich pozycje wrócą do `MENU_ORDER`.
 * ↑ ↓ / W S / mysz — wybór; Enter, kliknięcie — OK (spacja nie, krok 130); Esc — wróć.
 */
export class MenuScene extends Phaser.Scene {
  private startData!: FloorSceneData;
  private readonly saves = new SaveStorage(SaveStorage.browserStorage());
  private readonly bossProgress = new BossProgress(HighscoreStorage.browserStorage());
  /** Wybór piętra: zaznaczony wiersz (0 = piętro, 1 = wróć) i wybrane piętro. */
  private floorCursor = 0;
  private startFloor = 1;
  private view: View = 'main';
  private cursor = 0;
  private slotCursor = 0;
  private pendingDelete: number | null = null;
  private leaving = false;
  private rows: Row[] = [];
  private infoTitle!: UiText;
  private infoBody!: UiText;
  private hint!: UiText;
  /** Krok 254: „przytrzymaj ≡” na Steam Decku w trybie pulpitu. */
  private deckHint!: UiText;
  private gear!: GearButton;
  private padButton!: UiText;
  private fade!: Phaser.GameObjects.Rectangle;
  private scoresPanel!: StartScoresPanel;
  /** Dotyk (krok U9c): strzałki zmiany piętra po bokach pierwszego wiersza i przycisk usuwania zapisu. */
  private floorArrows: Phaser.GameObjects.Zone[] = [];
  private deleteButton!: UiText;
  /** Numer wejścia do menu — odpowiedź sieci z poprzedniego wejścia nie rysuje się w nowym. */
  private scoresRequest = 0;

  constructor() {
    super(SceneKey.Menu);
  }

  init(data: MenuSceneData): void {
    this.startData = data.start;
    this.view = 'main';
    this.rows = [];
    this.pendingDelete = null;
    this.leaving = false;
    const preferred = data.start.run.mode === RunMode.BossRush ? MenuEntry.BossRush : null;
    this.cursor = initialEntry(MENU_ORDER, this.availability(), preferred);
  }

  create(): void {
    const { menu, info } = L;
    // Krok U7: panele w pikselowych ramkach (jak HUD i pauza), napisy w pikselowym kroju.
    const frames = this.add.graphics();
    drawFrame(frames, menu.x, menu.y, menu.width, menu.height, { fill: P.panel, fillAlpha: P.panelAlpha, edge: P.border, rivets: UI_PALETTE.gold });
    drawFrame(frames, info.x, info.y, info.width, info.height, { fill: P.panel, fillAlpha: P.panelAlpha, edge: P.border, rivets: UI_PALETTE.gold });
    // Pozycje menu (stała liczba wierszy — widok slotów używa pierwszych slotCount + 1).
    const rowCount = Math.max(MENU_ORDER.length, SAVE_CONFIG.slotCount + 1);
    for (let i = 0; i < rowCount; i++) {
      const y = menu.y + menu.firstItemY + i * menu.step;
      const text = uiText(this, menu.x + menu.padX, y - 6, '', { size: 2, color: P.text });
      const zone = this.add.zone(menu.x, y - menu.step / 4, menu.width, menu.step).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.hover(i));
      zone.on('pointerdown', () => {
        this.hover(i);
        this.confirm();
      });
      this.rows.push({ text, zone });
    }
    // Krok 236: „Sterowanie” to zębatka obok głośnika — ta sama pozycja kursora (klawiatura, pad, mysz, dotyk).
    const controlsIndex = MENU_ORDER.indexOf(MenuEntry.Controls);
    this.gear = new GearButton(
      this,
      this.scale.width - SPEAKER_BUTTON.marginX - GEAR_BUTTON.offsetX,
      SPEAKER_BUTTON.marginY,
      () => this.hover(controlsIndex),
      () => {
        if (this.view !== 'main') this.openMain();
        this.hover(controlsIndex);
        // Klik w zębatkę tylko pokazuje opis — typ pada zmienia przycisk pod opisem (krok 262).
        sound.play(SoundCue.UiConfirm);
      },
    );
    // Krok U9c: wybór piętra dotykiem — lewa i prawa część wiersza piętra zmieniają piętro, środek zatwierdza.
    const arrowWidth = menu.width / 3;
    this.floorArrows = [-1, 1].map((delta) => {
      const y = menu.y + menu.firstItemY;
      const x = delta < 0 ? menu.x : menu.x + menu.width - arrowWidth;
      const zone = this.add.zone(x, y - menu.step / 4, arrowWidth, menu.step).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        this.floorCursor = 0;
        this.stepFloor(delta);
      });
      return zone;
    });
    this.infoTitle = uiText(this, info.x + info.padX, info.y + info.padY - 4, '', {
      size: 2,
      color: P.title,
      lineSpacing: 1,
      wrap: info.width - 2 * info.padX,
    });
    // Krok U9c: usuwanie zapisu bez klawiatury (telefon, mysz) — przycisk na dole panelu opisu, dwa stuknięcia.
    this.deleteButton = uiText(this, info.x + info.padX, info.y + info.height - info.padY - 8, `✕ ${INPUT_HINTS.deleteButton}`, { color: P.warn });
    this.deleteButton.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.deleteSlot());
    // Krok 262: wybór typu pada pod opisem sterowania (mysz); klawiatura i pad — zatwierdzenie na zębatce.
    this.padButton = uiText(this, info.x + info.padX, info.y + info.height - info.padY - 8, '', { color: P.title });
    this.padButton.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changePad(1));
    this.infoBody = uiText(this, info.x + info.padX, info.y + info.padY + 26, '', {
      color: P.text,
      lineSpacing: info.lineSpacing,
      wrap: info.width - 2 * info.padX,
    });
    this.hint = uiText(this, GAME_WIDTH / 2, L.hint.y, '', { color: P.textDim, align: 'center' }).setOrigin(0.5);
    this.deckHint = uiText(this, GAME_WIDTH / 2, L.deckHint.y, STEAM_DECK.hint, { color: P.title, align: 'center' }).setOrigin(0.5);
    this.scoresPanel = new StartScoresPanel(this);
    void this.showScores();
    // Wiersze tablicy dochodzą później (sieć) — wygaszenie musi zostać nad nimi.
    this.fade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, P.fade).setOrigin(0).setAlpha(1).setDepth(1);
    this.tweens.add({ targets: this.fade, alpha: 0, duration: L.fadeInMs });

    const openedAt = performance.now();
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      // Krok 161: spacja wybiera tylko tam, gdzie nie zastąpi autozapisu (zob. systems/spaceConfirm.ts).
      const press = { key: event.key, repeat: event.repeat, sinceOpenMs: performance.now() - openedAt };
      if (spaceConfirms(press, this.spaceSafe(), SPACE_CONFIRM_CONFIG)) {
        this.onCommand(MenuCommand.Confirm);
        return;
      }
      const command = menuCommandFromKey(event.key);
      if (command) this.onCommand(command);
    });
    this.input.keyboard?.on(`keydown-${MUTE_KEY}`, (event: KeyboardEvent) => {
      if (!event.repeat) sound.toggleMute();
    });
    bindPadMenu(this, (command) => this.onCommand(command));
    // Krok U9c: podpowiedzi dla urządzenia, którego gracz użył ostatnio.
    const unwatchDevice = lastDevice.watch(() => this.refresh());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unwatchDevice);
    // Menu gra muzykę wieży (krok 116); ruszy po pierwszym klawiszu lub kliknięciu (blokada przeglądarki).
    sound.setMusic(MusicTheme.Tower);
    sound.setMusicIntense(false);
    sound.setMusicDuck(1);
    this.refresh();
  }

  /** Czy spacja może teraz zatwierdzić zaznaczoną pozycję (krok 161). */
  private spaceSafe(): boolean {
    const { hasAutosave } = this.availability();
    if (this.view === 'floors') return this.floorCursor === 1 || !hasAutosave;
    if (this.view === 'slots') return this.slotCursor === SAVE_CONFIG.slotCount || !hasAutosave;
    return isMenuEntrySpaceSafe(MENU_ORDER[this.cursor], hasAutosave);
  }

  private availability(): MenuAvailability {
    return {
      hasAutosave: this.saves.load('auto') !== null,
      hasSlots: this.saves.slots.some((slot) => this.saves.load(slot) !== null),
      bestBossFloor: this.bossProgress.load(),
      coop: currentPlatform() !== 'mobile',
    };
  }

  /**
   * Tablice na środku (krok 94): od razu lista lokalna, potem wspólna z workera z oznaczeniem własnych wyników
   * i ostrzeżeniem, że ktoś pobił rekord od ostatniego wejścia do menu.
   */
  private async showScores(): Promise<void> {
    const request = ++this.scoresRequest;
    const boards = SCORE_BOARDS.map((id) => ({ id, scores: createBoardHighscores(id) }));
    const lines = (id: HighscoreBoardId, entries: readonly ScoreEntry[], own: readonly ScoreEntry[], title: string): StartBoardLine[] => {
      const seen = own.length > 0 ? new SeenRankStorage(HighscoreStorage.browserStorage(), HIGHSCORE_BOARDS[id].seenKey) : null;
      const view = buildStartBoard(entries, own, MENU_SCORES.topCount, BOARD_ORDER[id], seen?.load() ?? null);
      if (seen && view.seen) seen.save(view.seen);
      if (view.overtaken) diag.note('highscore-overtaken', { board: id, from: view.overtaken.from, to: view.overtaken.to });
      return startBoardLines(view, title, id === 'arenas', MENU_SCORES.text);
    };
    const titles = MENU_SCORES.titles;
    const records = createBossRecordStore();
    this.scoresPanel.show(
      boards.map(({ id, scores }) => lines(id, scores.localEntries(), [], scores.hasRemote ? titles[id].pending : titles[id].local)),
      bossRecordSections(records.shared(), records.own()),
    );
    if (!boards.some(({ scores }) => scores.hasRemote)) return;
    const [shared] = await Promise.all([Promise.all(boards.map(({ scores }) => scores.fetchShared())), records.sync()]);
    // Menu mogło już zniknąć (start gry) — wtedy nie rysujemy.
    if (request !== this.scoresRequest || !this.sys.isActive()) return;
    this.scoresPanel.show(
      boards.map(({ id, scores }, i) => {
        const remote = shared[i];
        const local = scores.localEntries();
        return remote ? lines(id, remote, local, titles[id].shared) : lines(id, local, [], titles[id].local);
      }),
      bossRecordSections(records.shared(), records.own()),
    );
  }

  /** Klawiatura (strzałki/WASD, Enter, Esc, X) i pad (krzyżak/gałka, A, B, Y) — te same komendy (krok 95). */
  private onCommand(command: MenuCommand): void {
    if (this.leaving) return;
    switch (command) {
      case MenuCommand.Up:
        this.move(-1);
        break;
      case MenuCommand.Down:
        this.move(1);
        break;
      case MenuCommand.Confirm:
        this.confirm();
        break;
      case MenuCommand.Left:
        if (this.view === 'floors') this.stepFloor(-1);
        if (this.onControls()) this.changePad(-1);
        break;
      case MenuCommand.Right:
        if (this.view === 'floors') this.stepFloor(1);
        if (this.onControls()) this.changePad(1);
        break;
      case MenuCommand.Back:
        if (this.view !== 'main') {
          sound.play(SoundCue.UiBack);
          this.openMain();
        }
        break;
      case MenuCommand.Alt:
        if (this.view === 'slots') this.deleteSlot();
        break;
      default:
    }
  }

  private move(delta: number): void {
    this.pendingDelete = null;
    if (this.view === 'main') {
      const availability = this.availability();
      this.cursor = moveCursor(MENU_ORDER.map((entry) => isEntryEnabled(entry, availability)), this.cursor, delta);
    } else if (this.view === 'floors') {
      this.floorCursor = this.floorCursor === 0 ? 1 : 0;
    } else {
      const count = SAVE_CONFIG.slotCount + 1;
      this.slotCursor = (((this.slotCursor + delta) % count) + count) % count;
    }
    sound.play(SoundCue.UiMove);
    this.refresh();
  }

  private hover(row: number): void {
    if (this.leaving) return;
    if (this.view === 'main') {
      const entry = MENU_ORDER[row];
      if (entry === undefined || !isEntryEnabled(entry, this.availability()) || row === this.cursor) return;
      this.cursor = row;
    } else if (this.view === 'floors') {
      if (row > 1 || row === this.floorCursor) return;
      this.floorCursor = row;
    } else {
      if (row > SAVE_CONFIG.slotCount || row === this.slotCursor) return;
      this.slotCursor = row;
      this.pendingDelete = null;
    }
    sound.play(SoundCue.UiMove);
    this.refresh();
  }

  private confirm(): void {
    if (this.leaving) return;
    sound.play(SoundCue.UiConfirm);
    if (this.view === 'floors') {
      if (this.floorCursor === 1) this.openMain();
      else this.newRun(RunMode.FloorSelect, this.startFloor);
      return;
    }
    if (this.view === 'slots') {
      if (this.slotCursor === SAVE_CONFIG.slotCount) this.openMain();
      else this.loadSlot(this.slotCursor + 1);
      return;
    }
    const entry = MENU_ORDER[this.cursor];
    if (entry === undefined || !isEntryEnabled(entry, this.availability())) return;
    switch (entry) {
      case MenuEntry.Continue:
        this.loadSlot('auto');
        break;
      case MenuEntry.NewTower:
        this.newRun(RunMode.Tower);
        break;
      case MenuEntry.Coop: {
        const coop: CoopSelectData = { runSeed: this.startData.runSeed, practice: this.startData.run.practice ?? false };
        this.leave(() => this.scene.start(SceneKey.CoopSelect, coop));
        break;
      }
      case MenuEntry.BotCoop:
        this.newRun(RunMode.Tower, this.startData.floor, true);
        break;
      case MenuEntry.BossRush:
        this.newRun(RunMode.BossRush);
        break;
      case MenuEntry.Load:
        this.view = 'slots';
        this.slotCursor = Math.max(0, this.saves.slots.findIndex((slot) => this.saves.load(slot) !== null));
        this.refresh();
        break;
      case MenuEntry.FloorSelect:
        this.view = 'floors';
        this.floorCursor = 0;
        this.startFloor = Math.max(1, this.bossProgress.load());
        this.refresh();
        break;
      default:
      // Sterowanie nie ma akcji — opis widać w prawym panelu; typ pada zmienia ← → (krok 262).
    }
  }

  /** Kursor na zębatce („Sterowanie”). */
  private onControls(): boolean {
    return this.view === 'main' && MENU_ORDER[this.cursor] === MenuEntry.Controls;
  }

  /**
   * Krok 262: typ pada. Zmienia go ← → (albo klik), nie zatwierdzenie — przy „Nintendo” przycisk zatwierdzający
   * zamienia się z cofającym, więc ten sam przycisk nie mógłby przełączać dalej.
   */
  private changePad(step: 1 | -1): void {
    if (currentPlatform() === 'mobile') return;
    padChoice.cycle(step);
    sound.play(SoundCue.UiMove);
    this.refresh();
  }

  private openMain(): void {
    this.view = 'main';
    this.pendingDelete = null;
    // Po usunięciu ostatniego slotu „Wczytaj” mogło zgasnąć — kursor wraca na aktywną pozycję.
    const availability = this.availability();
    if (!isEntryEnabled(MENU_ORDER[this.cursor]!, availability)) this.cursor = initialEntry(MENU_ORDER, availability, null);
    this.refresh();
  }

  private stepFloor(delta: number): void {
    this.startFloor = stepStartFloor(this.startFloor, delta, this.bossProgress.load());
    this.floorCursor = 0;
    sound.play(SoundCue.UiMove);
    this.refresh();
  }

  private newRun(mode: RunMode, floor = this.startData.floor, bot = false): void {
    const select: HeroSelectData = {
      ...(bot && { bot: true }),
      runSeed: this.startData.runSeed,
      floor,
      practice: this.startData.run.practice ?? false,
      ...(mode === RunMode.Tower ? {} : { mode }),
      ...(mode === RunMode.Tower && this.startData.atBoss ? { atBoss: true } : {}),
    };
    this.leave(() => this.scene.start(SceneKey.Select, select));
  }

  private loadSlot(slot: SaveSlot): void {
    const record = this.saves.load(slot);
    if (!record) return;
    const data = loadFromRecord(record, slot === 'auto' ? 'auto' : 'slot', SAVE_CONFIG.manualLoadRanked);
    diag.note('save-loaded', { slot, floor: data.floor, hero: data.run.hero, mode: data.run.mode ?? null, fromSave: data.run.fromSave ?? false });
    // Co-op (etap C7): zapis pamięta partnera. Krok U9a: run z botem wraca z botem.
    const { coop, ...solo } = data;
    // Krok 263: urządzenia z ostatniej gry w tej sesji; gdy ich nie znamy, gracze dołączają od nowa.
    const pads = readAllPadSnapshots().map((pad) => pad.index);
    const devices = resumableDevices(this.registry.get(COOP_DEVICES_KEY) as readonly PlayerDevices[] | undefined, pads);
    if (coop && !coop.bot && !devices) {
      const select: CoopSelectData = { runSeed: data.runSeed, practice: data.run.practice ?? false, resume: { floor: solo, partner: coop } };
      this.leave(() => this.scene.start(SceneKey.CoopSelect, select));
      return;
    }
    const start: FloorSceneData = { ...solo, ...(coop && { coop: coopFromSave(coop, devices ?? undefined) }) };
    this.leave(() => this.scene.start(SceneKey.Game, start));
  }

  private deleteSlot(): void {
    const slot = this.slotCursor + 1;
    if (slot > SAVE_CONFIG.slotCount || !this.saves.load(slot)) return;
    if (this.pendingDelete !== slot) {
      this.pendingDelete = slot;
    } else {
      this.saves.remove(slot);
      this.pendingDelete = null;
      diag.note('save-deleted', { slot });
    }
    this.refresh();
  }

  /** Wygaszenie do czerni, potem koniec ekranu startowego i przejście dalej. */
  private leave(next: () => void): void {
    this.leaving = true;
    this.tweens.add({
      targets: this.fade,
      alpha: 1,
      duration: L.fadeOutMs,
      onComplete: () => {
        this.scene.stop(SceneKey.Splash);
        next();
      },
    });
  }

  private refresh(): void {
    for (const zone of this.floorArrows) if (zone.input) zone.input.enabled = this.view === 'floors';
    this.deleteButton.setVisible(this.view === 'slots' && this.slotCursor < SAVE_CONFIG.slotCount && this.saves.load(this.slotCursor + 1) !== null);
    // Kolor ostrzeżenia z potwierdzania usunięcia nie może zostać na następnym opisie.
    this.infoBody.setColor(P.text);
    if (this.view === 'main') this.refreshMain();
    else if (this.view === 'floors') this.refreshFloors();
    else this.refreshSlots();
    this.gear.setSelected(this.onControls());
    this.padButton.setVisible(this.onControls() && currentPlatform() !== 'mobile').setText(PAD_CHOICE_TEXT.menu(padChoiceName()));
    this.deckHint.setVisible(steamDeckHintWanted());
  }

  private refreshMain(): void {
    const availability = this.availability();
    this.rows.forEach((row, i) => {
      const entry = MENU_ORDER[i];
      // Pusty wiersz (i „Sterowanie”, które ma zębatkę) nie reaguje na mysz ani dotyk.
      const hidden = entry === undefined || entry === MenuEntry.Controls;
      if (row.zone.input) row.zone.input.enabled = !hidden;
      if (hidden) {
        row.text.setText('');
        return;
      }
      const enabled = isEntryEnabled(entry, availability);
      const active = i === this.cursor;
      const accent = entry === MenuEntry.BossRush ? P.arenaMode : P.itemSelected;
      row.text.setText(`${active ? '▸ ' : '  '}${MENU_LABELS[entry]}`).setColor(!enabled ? P.itemDisabled : active ? accent : P.item);
    });
    this.hint.setText(menuHint(INPUT_HINTS.menuMain));
    this.describe(MENU_ORDER[this.cursor] ?? MenuEntry.NewTower);
  }

  /** Opis sterowania (zębatka): telefon — dotyk, PC — pad, gdy gracz go używa albo gra na Steam Decku. */
  private controlsLines(): readonly string[] {
    if (currentPlatform() === 'mobile') return T.controlsTouch;
    const pad = lastDevice.current === 'pad' || onSteamDeck();
    return pad ? T.controlsPad.map((line) => padText(line, lastDevice.padLabels)) : T.controls;
  }

  private describe(entry: MenuEntry): void {
    this.infoBody.setColor(P.text);
    switch (entry) {
      case MenuEntry.Continue: {
        const record = this.saves.load('auto');
        if (!record) {
          this.setInfo(T.continueTitle, T.continueEmpty);
          break;
        }
        const summary = saveSummary(record);
        this.setInfo(T.continueTitle, `${summary.title}\n${summary.details}\n\n${T.continueNote}`);
        break;
      }
      case MenuEntry.NewTower:
        this.setInfo(T.newTowerTitle, T.newTower);
        break;
      case MenuEntry.Coop:
        this.setInfo(T.coopTitle, this.availability().coop === false ? T.coopMobile : T.coop);
        break;
      case MenuEntry.BotCoop:
        this.setInfo(T.botCoopTitle, this.availability().coop === false ? T.botCoopMobile : T.botCoop);
        break;
      case MenuEntry.BossRush:
        this.setInfo(T.bossRushTitle, T.bossRush);
        break;
      case MenuEntry.FloorSelect: {
        const best = this.bossProgress.load();
        this.setInfo(T.floorSelectTitle, best >= 1 ? T.floorSelect(startFloorInfo(best).label) : T.floorSelectLocked);
        break;
      }
      case MenuEntry.Load:
        this.setInfo(T.loadTitle, this.availability().hasSlots ? T.load : this.emptyLoadText);
        break;
      case MenuEntry.Controls:
        this.setInfo(T.controlsTitle, this.controlsLines().join('\n'));
        break;
    }
  }

  private get emptyLoadText(): string {
    return currentPlatform() === 'mobile' ? T.loadEmptyTouch : T.loadEmpty;
  }

  private refreshSlots(): void {
    this.rows.forEach((row, i) => {
      if (row.zone.input) row.zone.input.enabled = true;
      const active = i === this.slotCursor;
      const marker = active ? '▸ ' : '  ';
      if (i < SAVE_CONFIG.slotCount) {
        const record = this.saves.load(i + 1);
        const label = `${SAVE_TEXT.slotName(i + 1)}${record ? '' : `  ${SAVE_TEXT.emptySlot}`}`;
        row.text.setText(`${marker}${label}`).setColor(active ? P.itemSelected : record ? P.item : P.itemDisabled);
      } else if (i === SAVE_CONFIG.slotCount) {
        row.text.setText(`${marker}${T.slotBack}`).setColor(active ? P.itemSelected : P.item);
      } else {
        row.text.setText('');
      }
    });
    this.hint.setText(menuHint(INPUT_HINTS.menuSub));
    if (this.slotCursor === SAVE_CONFIG.slotCount) {
      this.setInfo(T.loadTitle, T.load);
      return;
    }
    const slot = this.slotCursor + 1;
    const record = this.saves.load(slot);
    if (!record) {
      this.setInfo(SAVE_TEXT.slotName(slot), `${SAVE_TEXT.emptySlot}\n\n${this.emptyLoadText}`);
      return;
    }
    const summary = saveSummary(record);
    const notes = [SAVE_TEXT.checkpointNote, ...(SAVE_CONFIG.manualLoadRanked ? [] : [SAVE_TEXT.unrankedNote])];
    const deleteLine = menuHint(this.pendingDelete === slot ? INPUT_HINTS.slotDeleteConfirm : INPUT_HINTS.slotDelete);
    this.setInfo(SAVE_TEXT.slotName(slot), `${summary.title}\n${summary.details}\n\n${notes.join('\n')}\n\n${deleteLine}`);
    if (this.pendingDelete === slot) this.infoBody.setColor(P.warn);
  }

  private refreshFloors(): void {
    const info = startFloorInfo(this.startFloor);
    const best = this.bossProgress.load();
    const left = this.startFloor > 1 ? '◂' : ' ';
    const right = this.startFloor < best ? '▸' : ' ';
    const labels = [`${left} ${info.label.toUpperCase()} ${right}`, T.floorBack];
    this.rows.forEach((row, i) => {
      if (row.zone.input) row.zone.input.enabled = true;
      const label = labels[i];
      const active = i === this.floorCursor;
      row.text.setText(label === undefined ? '' : `${active ? '▸ ' : '  '}${label}`).setColor(active ? P.itemSelected : P.item);
    });
    this.hint.setText(menuHint(INPUT_HINTS.menuFloor));
    this.setInfo(info.label, `${info.biome}\nBoss: ${info.boss}\n\n${T.floorSelectNote}`);
  }

  private setInfo(title: string, body: string): void {
    this.infoTitle.setText(title);
    this.infoBody.setText(body);
    const { bodyTop, titleGap } = L.info;
    this.infoBody.setY(this.infoTitle.y + Math.max(bodyTop, Math.ceil(this.infoTitle.height) + titleGap));
  }
}
