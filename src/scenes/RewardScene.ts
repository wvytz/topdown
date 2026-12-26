import { SoundCue, sound } from '@/audio/SoundBoard';
import { UiText, uiTextFromStyle } from '@/ui/UiText';
import Phaser from 'phaser';
import { ItemKind, type ItemId } from '@/core/lootTypes';
import { SceneKey } from '@/core/types';
import { INPUT_HINTS } from '@/config/inputHintConfig';
import { lastDevice } from '@/input/lastDevice';
import { BOSS_REWARD, ITEM_DEFINITIONS, ITEM_EFFECTS } from '@/config/lootConfig';
import { describeRewardCard } from '@/systems/ItemEvolution';
import { rewardRarity } from '@/systems/RewardRarity';
import { itemIconFrame } from '@/entities/Pickup';
import { itemIconTier } from '@/systems/ItemIconTier';
import { LOOT_ATLAS } from '@/config/spriteConfig';
import { MenuCommand } from '@/systems/gamepadInput';
import { bindPadMenu } from '@/input/PadMenuInput';
import { drawFrame } from '@/ui/UiFrame';
import { CardEvolvePreview } from '@/effects/CardEvolvePreview';
import { screenFx } from '@/effects/ScreenFx';
import { REWARD_CARD, UI_PALETTE } from '@/config/uiConfig';
import { REWARD_SCREEN, REWARD_THEMES, type RewardTheme } from '@/config/rewardScreenConfig';
import { REWARD_TEXTURES, drawCardFrame, drawDivider, drawRule, ensureCleanIcon, ensureRewardTextures } from '@/ui/RewardDecor';
import { FONT_LINE_HEIGHT } from '@/core/pixelFont';
import { padMenuText } from '@/systems/gamepadInput';

/** Romb kropki postępu (7×7 pikseli). */
const PIP_PATTERN = ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'];

/** Kropki postępu do przemiany jako romby z pełnych pikseli: wypełnione = kopie po wzięciu tej karty. */
function drawPips(g: Phaser.GameObjects.Graphics, x: number, y: number, pips: { readonly filled: number; readonly total: number }, evolution: boolean): void {
  // Krok 236: kropki to poziomy +1…+5; ta od przemiany (+3) ma złoty obrys także, gdy jest pusta.
  const evolveAt = ITEM_EFFECTS.evolution.copies - 1;
  const unit = 2;
  const size = PIP_PATTERN.length * unit;
  const gap = size + 8;
  const left = Math.round(x - ((pips.total - 1) * gap) / 2 - size / 2);
  const top = Math.round(y - size / 2);
  const cells = PIP_PATTERN.flatMap((row, py) => [...row].flatMap((c, px) => (c === '#' ? [{ px, py }] : [])));
  for (let i = 0; i < pips.total; i++) {
    const on = i < pips.filled;
    const gold = evolution || (i >= evolveAt && on);
    const color = on ? (gold ? 0xc8aa50 : 0x86b890) : i === evolveAt ? 0x5a4a20 : 0x30303c;
    const ox = left + i * gap;
    g.fillStyle(UI_PALETTE.ink, 1);
    for (const { px, py } of cells) g.fillRect(ox + px * unit - 1, top + py * unit - 1, unit + 2, unit + 2);
    g.fillStyle(color, 1);
    for (const { px, py } of cells) g.fillRect(ox + px * unit, top + py * unit, unit, unit);
    // Blask na górnej ściance pełnego rombu.
    if (on) g.fillStyle(0xe8e0c8, 0.7).fillRect(ox + 3 * unit, top + unit, unit, unit * 2);
  }
}

export interface RewardSceneData {
  readonly choices: readonly ItemId[];
  /** Ile kopii każdego przedmiotu gracz już ma (do opisu karty). */
  readonly owned: Readonly<Partial<Record<ItemId, number>>>;
  readonly onPick: (itemId: ItemId) => void;
  /** Co-op (etap C4): kto teraz wybiera, np. „P2 — Łucznik wybiera”. */
  readonly picker?: string;
  /** Napis nad kartami zamiast „BOSS POKONANY” (np. sprzątaczka uciekła windą, krok 125). */
  readonly headline?: string;
  /** Krok 150: karta rozwoju — przedmiot, który bohater już zbiera (wstążka na karcie). */
  readonly development?: ItemId | null;
  /** Krok 247: czas walki z bossem pod nagłówkiem; `highlight` — nowy rekord. */
  readonly bossTime?: { readonly text: string; readonly highlight: boolean };
}

const CARD_WIDTH = REWARD_CARD.width;
const CARD_HEIGHT = REWARD_CARD.height;
const CARD_GAP = REWARD_CARD.gap;
const KEY_NAMES = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'] as const;
const LAYOUT = REWARD_SCREEN.layout;
const CARD = REWARD_SCREEN.card;

/** Wysokość widocznego napisu: wiersze × odstęp wierszy, mierzone z tekstu po łamaniu. */
function lineCount(text: UiText, size: number): number {
  return Math.max(1, Math.round(text.height / (FONT_LINE_HEIGHT * size)));
}

/** Widoczny (wersalikowy) blok napisu: cały rząd komórek fontu ma 3 piksele fontu luzu u góry i 2 u dołu. */
function inkHeight(lines: number, size: number): number {
  return 7 * size + (lines - 1) * FONT_LINE_HEIGHT * size;
}

interface CardView {
  readonly box: Phaser.GameObjects.Container;
  readonly baseY: number;
  readonly theme: RewardTheme;
  readonly draw: (hover: boolean) => void;
  /** Krok 229: ruchomy podgląd przemiany (tylko karta przemiany). */
  readonly preview: CardEvolvePreview | null;
  hovered: boolean;
}

/**
 * Nakładka wyboru nagrody za bossa. GameScene jest w tym czasie wstrzymana.
 *
 * Ochrona przed przypadkowym wyborem (gracz zwykle trzyma LPM w walce, gdy boss pada):
 * - przez `armDelayMs` karty są przygaszone i nie reagują;
 * - potem karta wymaga pełnego kliknięcia: wciśnięcia I puszczenia przycisku na tej samej karcie;
 * - klawisz 1–3 musi zostać wciśnięty po uaktywnieniu kart (puszczenie starego wciśnięcia nie liczy się).
 * - pad (krok 95): ← → zaznacza kartę, A wybiera; liczy się tylko A wciśnięte po uaktywnieniu kart.
 *
 * Krok 216/218: oprawa wg rzadkości (`config/rewardScreenConfig.ts`, `ui/RewardDecor.ts`) — surowo, bez świętowania:
 * ciemne tło, matowe ramki, prosty nagłówek, krótkie wejście kart. Barwa rzadkości tylko na obwódkach i akcentach.
 */
export class RewardScene extends Phaser.Scene {
  private picked = false;
  private armed = false;
  /** Karta, na której wciśnięto przycisk po uaktywnieniu (wybór następuje przy puszczeniu na tej samej). */
  private pressedCard: number | null = null;
  /** Klawisze wciśnięte po uaktywnieniu kart. */
  private readonly armedKeys = new Set<number>();
  private hintText!: UiText;
  private cards: CardView[] = [];
  /** Karta zaznaczona padem; null — pad jeszcze nie wybierał. */
  private padCard: number | null = null;

  constructor() {
    super(SceneKey.Reward);
  }

  create(data: RewardSceneData): void {
    this.picked = false;
    this.armed = false;
    this.pressedCard = null;
    this.armedKeys.clear();
    this.cards = [];
    this.padCard = null;
    ensureRewardTextures(this);

    const { width, height } = this.scale;
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'monospace',
      color: '#e8e8f0',
      stroke: '#000000',
      strokeThickness: 4,
    };
    const cardCenterY = LAYOUT.cardCenterY;

    this.buildBackdrop(width, height);
    this.buildHeading(width, data.headline ?? 'BOSS POKONANY', style);
    this.hintText = uiTextFromStyle(this, width / 2, LAYOUT.hintY, '…', { ...style, fontSize: '14px', color: '#8080a0' }).setOrigin(0.5);
    if (data.picker) uiTextFromStyle(this, width / 2, LAYOUT.pickerY, data.picker, { ...style, fontSize: '16px', color: '#8affa0' }).setOrigin(0.5);
    if (data.bossTime) {
      const y = data.picker ? LAYOUT.pickerY + LAYOUT.bossTimeGap : LAYOUT.pickerY;
      uiTextFromStyle(this, width / 2, y, data.bossTime.text, { ...style, fontSize: '14px', color: data.bossTime.highlight ? '#e7b140' : '#b8ab90' }).setOrigin(0.5);
    }
    const used = Object.keys(data.owned).filter((id) => ITEM_DEFINITIONS[id as ItemId].kind !== ItemKind.Relic).length;
    this.buildLegend(width, cardCenterY + CARD_HEIGHT / 2 + LAYOUT.legendGap, style, used);

    const total = data.choices.length * CARD_WIDTH + (data.choices.length - 1) * CARD_GAP;
    const left = (width - total) / 2 + CARD_WIDTH / 2;
    data.choices.forEach((itemId, index) => {
      this.createCard(left + index * (CARD_WIDTH + CARD_GAP), cardCenterY, itemId, index, data, style);
      const keyName = KEY_NAMES[index];
      if (!keyName) return;
      this.input.keyboard?.on(`keydown-${keyName}`, () => {
        if (this.armed) this.armedKeys.add(index);
      });
      this.input.keyboard?.on(`keyup-${keyName}`, () => {
        if (this.armedKeys.has(index)) this.pick(itemId, data);
      });
    });

    bindPadMenu(this, (command) => this.onPadCommand(command, data));

    // Karty wjeżdżają po kolei (przygaszone), a gdy minie czas ochronny, rozjaśniają się i stają aktywne.
    this.time.delayedCall(BOSS_REWARD.armDelayMs, () => this.arm());
  }

  override update(_time: number, delta: number): void {
    for (const card of this.cards) card.preview?.update(delta);
  }

  private arm(): void {
    this.armed = true;
    // Także przy klawiaturze napis wspomina pada — nazwy przycisków jak na obudowie (krok 262).
    this.hintText.setText(padMenuText(INPUT_HINTS.reward[lastDevice.current], lastDevice.padLabels)).setColor('#c8c8d8');
    for (const card of this.cards) {
      this.tweens.add({ targets: card.box, alpha: 1, duration: 200, ease: 'Quad.easeOut' });
    }
  }

  /** Tło: przyciemnienie i winieta — nic się nie rusza. */
  private buildBackdrop(width: number, height: number): void {
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x030305, 0.94).setAlpha(0);
    const vignette = this.add.image(width / 2, height / 2, REWARD_TEXTURES.vignette).setScale(width / 480).setAlpha(0);
    this.tweens.add({ targets: [dim, vignette], alpha: 1, duration: REWARD_SCREEN.intro.backdropMs, ease: 'Quad.easeOut' });
  }

  /** Nagłówek: zwykły kostny napis i cienka linia z krzyżem pod nim, bez ozdób; wchodzi krótkim wyblaknięciem. */
  private buildHeading(width: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle): void {
    const intro = REWARD_SCREEN.intro;
    const label = uiTextFromStyle(this, 0, 0, text, { ...style, fontSize: '40px', color: REWARD_SCREEN.heading.text }).setOrigin(0.5);
    if (label.width > 640) label.setFontSize(3);
    const g = this.add.graphics();
    drawRule(g, 0, 36, Math.max(130, Math.round(label.width / 2)));
    const box = this.add.container(width / 2, LAYOUT.headingY - 6, [label, g]).setAlpha(0);
    this.tweens.add({ targets: box, alpha: 1, y: LAYOUT.headingY, duration: intro.headingMs, delay: intro.headingDelayMs, ease: 'Quad.easeOut' });
  }

  /** Legenda pod kartami: małe kwadraciki w barwach rzadkości z jednozdaniowym wyjaśnieniem. */
  private buildLegend(width: number, y: number, style: Phaser.Types.GameObjects.Text.TextStyle, usedSlots: number): void {
    const entries: { readonly color: number; readonly text: string }[] = [
      { color: REWARD_THEMES.evolution.accent, text: `+${ITEM_EFFECTS.evolution.copies} = przemiana, maks. +${ITEM_EFFECTS.evolution.maxLevel} · miejsca ${usedSlots}/${ITEM_EFFECTS.evolution.slots}` },
      { color: REWARD_THEMES.development.accent, text: 'karta rozwoju = przedmiot, który już masz' },
      { color: REWARD_THEMES.relic.accent, text: 'relikwia = dar bossa' },
    ];
    const texts = entries.map((entry) => uiTextFromStyle(this, 0, 0, entry.text, { ...style, fontSize: '12px', color: '#9c8f74' }).setOrigin(0, 0.5));
    const markSpace = 12;
    const gap = 22;
    const total = texts.reduce((sum, t) => sum + t.width + markSpace, 0) + gap * (texts.length - 1);
    const g = this.add.graphics();
    let x = Math.round((width - total) / 2);
    const items: Phaser.GameObjects.GameObject[] = [g];
    texts.forEach((t, i) => {
      g.fillStyle(UI_PALETTE.ink, 1).fillRect(x - 1, y - 4, 7, 7);
      g.fillStyle(entries[i]?.color ?? 0xffffff, 1).fillRect(x, y - 3, 5, 5);
      t.setPosition(x + markSpace, y);
      items.push(t);
      x += t.width + markSpace + gap;
    });
    const legend = this.add.container(0, 0, items).setAlpha(0);
    this.tweens.add({ targets: legend, alpha: 1, duration: 300, delay: REWARD_SCREEN.intro.cardDelayMs + 200 });
  }

  private createCard(
    x: number,
    y: number,
    itemId: ItemId,
    index: number,
    data: RewardSceneData,
    style: Phaser.Types.GameObjects.Text.TextStyle,
  ): void {
    const item = ITEM_DEFINITIONS[itemId];
    const owned = data.owned[itemId] ?? 0;
    // Krok 150: karta mówi poziom, co da ta kopia i ile brakuje do przemiany; karta przemiany opisuje nową mechanikę.
    const info = describeRewardCard(item, owned, ITEM_EFFECTS.evolution);
    const rarity = rewardRarity(info.kind, item.kind, data.development === itemId);
    const theme = REWARD_THEMES[rarity];
    const evolution = rarity === 'evolution';
    const intro = REWARD_SCREEN.intro;

    // Współrzędne lokalne: środek karty to (0, 0), więc kontener można unosić i powiększać wokół środka.
    const left = -CARD_WIDTH / 2;
    const top = -CARD_HEIGHT / 2;
    const innerWidth = CARD_WIDTH - CARD.textMargin;
    const textStyle = (size: number, color: string, wrap = innerWidth): Phaser.Types.GameObjects.Text.TextStyle => ({
      ...style,
      fontSize: `${size}px`,
      color,
      align: 'center',
      wordWrap: { width: wrap },
    });

    // Nazwa: duży napis, jeśli mieści się w jednym wierszu; dłuższa łamie się na dwa wiersze mniejszej czcionki.
    let titleSize = 3;
    let title = uiTextFromStyle(this, 0, top + CARD.titleTop, info.title, { ...style, fontSize: '30px', color: theme.title, align: 'center' }).setOrigin(0.5, 0);
    if (title.width > innerWidth) {
      title.destroy();
      titleSize = 2;
      title = uiTextFromStyle(this, 0, top + CARD.titleTop, info.title, textStyle(17, theme.title)).setOrigin(0.5, 0);
    }
    const titleLines = lineCount(title, titleSize);
    const titleInk = inkHeight(titleLines, titleSize);
    // Napis ma 3 piksele fontu luzu nad wersalikami — układ liczymy od widocznych liter.
    const plateTop = top + CARD.titleTop + 3 * titleSize - 5;
    const plateHeight = titleInk + 10;
    let cursor = plateTop + plateHeight + CARD.gap + 1;

    const subtitle = uiTextFromStyle(this, 0, cursor - 3, info.subtitle, textStyle(12, theme.subtitle)).setOrigin(0.5, 0);
    cursor += inkHeight(lineCount(subtitle, 1), 1) + 9;
    const pipsY = cursor + CARD.pipsHeight / 2;
    cursor += CARD.pipsHeight + 8;
    const effect = uiTextFromStyle(this, 0, cursor - 3, info.effect, textStyle(13, '#eadfc4')).setOrigin(0.5, 0);

    const footerTop = top + CARD_HEIGHT - CARD.footerHeight - 2;
    const progress = uiTextFromStyle(this, 0, 0, info.progress, textStyle(11, evolution ? theme.subtitle : '#b8ab90')).setOrigin(0.5, 0);
    const progressInk = inkHeight(lineCount(progress, 1), 1);
    const progressTop = footerTop - 10 - progressInk;
    progress.setY(progressTop - 3);
    const dividerY = progressTop - 8;

    const g = this.add.graphics();
    const draw = (hover: boolean): void => {
      g.clear();
      drawCardFrame(g, left, top, CARD_WIDTH, CARD_HEIGHT, theme, { hover });
      // Klawisz wyboru w ramce w lewym górnym rogu.
      drawFrame(g, left + 9, top + 11, 19, 19, { fill: 0x0b0a12, fillAlpha: 1, edge: hover ? theme.accent : UI_PALETTE.edge, bevel: null, rivets: null });
      // Cokół pod ikoną.
      const half = CARD.iconFrameSize / 2;
      drawFrame(g, -half, top + CARD.iconFrameTop, CARD.iconFrameSize, CARD.iconFrameSize, { fill: UI_PALETTE.void, fillAlpha: 0.7, edge: hover ? theme.accent : UI_PALETTE.edge, bevel: null, rivets: null });
      if (info.pips.total > 0) drawPips(g, 0, pipsY, info.pips, evolution);
      else drawDivider(g, 0, pipsY, 48, UI_PALETTE.edge, 0.8);
      drawDivider(g, 0, dividerY, 78, UI_PALETTE.edge, 0.8);
    };
    draw(false);

    const iconY = top + CARD.iconCenterY;

    // Krok 220: ikona pokazuje formę, jaką przedmiot dostanie po wzięciu karty (kopie po wyborze = owned + 1).
    const iconTier = itemIconTier(itemId, item.kind, owned + 1, ITEM_EFFECTS.evolution);
    const iconFrame = itemIconFrame(itemId, iconTier);
    // Ikona przemiany bez iskier (kasynowy wygląd) — kopia klatki, atlas bez zmian.
    const cleanKey = iconTier === 3 ? ensureCleanIcon(this, LOOT_ATLAS.key, iconFrame) : null;
    const after = cleanKey ? { texture: cleanKey } : { texture: LOOT_ATLAS.key, frame: iconFrame };
    // Krok 229: karta przemiany nie pokazuje samej ikony, tylko wirujący podgląd „stara → nowa forma”.
    const preview = evolution
      ? new CardEvolvePreview(this, {
          before: { texture: LOOT_ATLAS.key, frame: itemIconFrame(itemId, itemIconTier(itemId, item.kind, owned, ITEM_EFFECTS.evolution)) },
          after,
          x: 0,
          y: iconY,
          scale: REWARD_CARD.iconScale,
          color: theme.accent,
          calm: !screenFx.profile.screenFlash,
        })
      : null;
    const iconParts = preview ? preview.parts : [this.add.image(0, iconY, LOOT_ATLAS.key, iconFrame).setScale(REWARD_CARD.iconScale)];
    const keyLabel = uiTextFromStyle(this, left + 18, top + 20, `${index + 1}`, textStyle(13, theme.subtitle)).setOrigin(0.5);
    const footer = uiTextFromStyle(this, 0, footerTop + 5, theme.footerText, textStyle(11, theme.footer)).setOrigin(0.5, 0);
    const ribbonText = theme.ribbon ? uiTextFromStyle(this, 0, top + 9, theme.ribbon, { ...style, fontSize: '12px', color: theme.subtitle }).setOrigin(0.5, 0) : null;

    const parts: Phaser.GameObjects.GameObject[] = [g, ...iconParts, keyLabel, title, subtitle, effect, progress, footer, ...(ribbonText ? [ribbonText] : [])];
    const box = this.add.container(x, y + intro.risePx, parts).setAlpha(0);
    const view: CardView = { box, baseY: y, theme, draw, preview, hovered: false };
    this.cards.push(view);

    // Wjazd: karta unosi się z dołu i pojawia się przygaszona; rozjaśni ją dopiero uaktywnienie.
    const delay = intro.cardDelayMs + index * intro.cardStaggerMs;
    this.tweens.add({ targets: box, y, duration: intro.cardRiseMs, delay, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: box, alpha: intro.dimmedAlpha, duration: intro.cardRiseMs * 0.7, delay });


    const hit = this.add.rectangle(x, y, CARD_WIDTH, CARD_HEIGHT, 0x000000, 0).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_OVER, () => {
      if (this.armed) this.highlight(index, true);
    });
    hit.on(Phaser.Input.Events.POINTER_OUT, () => {
      this.highlight(index, false);
      if (this.pressedCard === index) this.pressedCard = null;
    });
    hit.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.armed) this.pressedCard = index;
    });
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.pressedCard === index) this.pick(itemId, data);
    });
  }

  private highlight(index: number, on: boolean): void {
    const card = this.cards[index];
    if (!card || card.hovered === on) return;
    card.hovered = on;
    card.draw(on);
    this.tweens.killTweensOf(card.box);
    this.tweens.add({ targets: card.box, y: card.baseY - (on ? CARD.hoverLift : 0), duration: 90, ease: 'Quad.easeOut' });
  }

  /** Pad: zaznaczanie działa dopiero na aktywnych kartach, a A wybiera zaznaczoną. */
  private onPadCommand(command: MenuCommand, data: RewardSceneData): void {
    if (!this.armed || this.picked) return;
    const count = data.choices.length;
    if (command === MenuCommand.Left || command === MenuCommand.Right) {
      const step = command === MenuCommand.Left ? -1 : 1;
      const next = this.padCard === null ? (step > 0 ? 0 : count - 1) : (this.padCard + step + count) % count;
      if (this.padCard !== null) this.highlight(this.padCard, false);
      this.padCard = next;
      this.highlight(next, true);
      sound.play(SoundCue.UiMove);
      return;
    }
    if (command === MenuCommand.Confirm && this.padCard !== null) {
      const itemId = data.choices[this.padCard];
      if (itemId) this.pick(itemId, data);
    }
  }

  private pick(itemId: ItemId, data: RewardSceneData): void {
    if (this.picked || !this.armed) return;
    this.picked = true;
    const index = data.choices.indexOf(itemId);
    const chosen = this.cards[index];
    const finish = (): void => {
      this.scene.stop();
      data.onPick(itemId);
    };
    this.tweens.killTweensOf(this.cards.map((c) => c.box));
    const preview = chosen?.preview;
    if (!preview) sound.play(SoundCue.ItemPickup);
    if (!chosen) {
      finish();
      return;
    }
    // Wybrana karta zostaje, reszta gaśnie; potem gra rusza.
    const pick = REWARD_SCREEN.pick;
    this.cards.forEach((card, i) => {
      this.tweens.add({ targets: card.box, alpha: i === index ? 1 : pick.othersAlpha, duration: 120 });
    });
    // Karta przemiany: ostatni obrót na karcie, nowa forma zostaje i dopiero wtedy wraca gra.
    const hold = preview ? preview.commit(() => sound.play(SoundCue.ItemPickup)) + REWARD_SCREEN.previewLook.commitHoldMs : pick.holdMs;
    this.time.delayedCall(hold, finish);
  }
}
