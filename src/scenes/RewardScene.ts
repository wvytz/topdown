import { SoundCue, sound } from '@/audio/SoundBoard';
import { UiText, uiTextFromStyle } from '@/ui/UiText';
import Phaser from 'phaser';
import type { ItemId } from '@/core/lootTypes';
import { RenderQuality } from '@/core/displayTypes';
import { SceneKey } from '@/core/types';
import { BOSS_REWARD, ITEM_DEFINITIONS, ITEM_EFFECTS } from '@/config/lootConfig';
import { describeRewardCard } from '@/systems/ItemEvolution';
import { rewardRarity } from '@/systems/RewardRarity';
import { itemIconFrame } from '@/entities/Pickup';
import { LOOT_ATLAS } from '@/config/spriteConfig';
import { MenuCommand } from '@/systems/gamepadInput';
import { bindPadMenu } from '@/input/PadMenuInput';
import { drawFrame } from '@/ui/UiFrame';
import { REWARD_CARD, UI_PALETTE } from '@/config/uiConfig';
import { REWARD_SCREEN, REWARD_THEMES, type RewardRarity, type RewardTheme } from '@/config/rewardScreenConfig';
import { screenFx } from '@/effects/ScreenFx';
import {
  REWARD_TEXTURES,
  drawCardFrame,
  drawDivider,
  drawFlourish,
  drawHeadingPlate,
  drawPlate,
  drawRibbon,
  drawShine,
  ensureRewardTextures,
  pixelDiamond,
  pixelDisc,
} from '@/ui/RewardDecor';
import { FONT_LINE_HEIGHT } from '@/core/pixelFont';

/** Romb kropki postępu (7×7 pikseli). */
const PIP_PATTERN = ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'];

/** Kropki postępu do przemiany jako romby z pełnych pikseli: wypełnione = kopie po wzięciu tej karty. */
function drawPips(g: Phaser.GameObjects.Graphics, x: number, y: number, pips: { readonly filled: number; readonly total: number }, theme: RewardTheme, evolution: boolean): void {
  const unit = 2;
  const size = PIP_PATTERN.length * unit;
  const gap = size + 8;
  const left = Math.round(x - ((pips.total - 1) * gap) / 2 - size / 2);
  const top = Math.round(y - size / 2);
  const cells = PIP_PATTERN.flatMap((row, py) => [...row].flatMap((c, px) => (c === '#' ? [{ px, py }] : [])));
  for (let i = 0; i < pips.total; i++) {
    const on = i < pips.filled;
    const color = on ? (evolution ? 0xf5c542 : 0x9fe0a0) : 0x30303c;
    const ox = left + i * gap;
    if (on) {
      // Miękka poświata pod pełnym rombem.
      g.fillStyle(theme.glow, 0.16);
      pixelDisc(g, ox + size / 2, top + size / 2, 11);
    }
    g.fillStyle(UI_PALETTE.ink, 1);
    for (const { px, py } of cells) g.fillRect(ox + px * unit - 1, top + py * unit - 1, unit + 2, unit + 2);
    g.fillStyle(color, 1);
    for (const { px, py } of cells) g.fillRect(ox + px * unit, top + py * unit, unit, unit);
    // Blask na górnej ściance pełnego rombu.
    if (on) g.fillStyle(0xf8f0d0, 0.9).fillRect(ox + 3 * unit, top + unit, unit, unit * 2);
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
  readonly glow: Phaser.GameObjects.Graphics;
  readonly shine: Phaser.GameObjects.Graphics | null;
  hovered: boolean;
  shining: boolean;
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
 * Krok 214: oprawa wg rzadkości (`config/rewardScreenConfig.ts`, `ui/RewardDecor.ts`) — tło z promieniami i iskrami,
 * nagłówek na tabliczce, karty wjeżdżają po kolei, przemiana i relikwia mają błysk i migoczące gwiazdki.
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
  private rays: Phaser.GameObjects.Image[] = [];

  constructor() {
    super(SceneKey.Reward);
  }

  /** Czy wolno mrugać i błyskać (ustawienie „mniej błysków”) oraz czy jakość obrazu pozwala na ozdoby. */
  private get calm(): boolean {
    return !screenFx.profile.lightFlicker;
  }

  private get lowQuality(): boolean {
    return screenFx.quality === RenderQuality.Low;
  }

  create(data: RewardSceneData): void {
    this.picked = false;
    this.armed = false;
    this.pressedCard = null;
    this.armedKeys.clear();
    this.cards = [];
    this.padCard = null;
    this.rays = [];
    ensureRewardTextures(this);

    const { width, height } = this.scale;
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'monospace',
      color: '#e8e8f0',
      stroke: '#000000',
      strokeThickness: 4,
    };
    const rarities = data.choices.map((id) => this.rarityOf(id, data));
    const cardCenterY = LAYOUT.cardCenterY;

    this.buildBackdrop(width, height, cardCenterY, rarities);
    this.buildHeading(width, data.headline ?? 'BOSS POKONANY', style);
    this.hintText = uiTextFromStyle(this, width / 2, LAYOUT.hintY, '…', { ...style, fontSize: '14px', color: '#8080a0' }).setOrigin(0.5);
    if (data.picker) uiTextFromStyle(this, width / 2, LAYOUT.pickerY, data.picker, { ...style, fontSize: '16px', color: '#8affa0' }).setOrigin(0.5);
    this.buildLegend(width, cardCenterY + CARD_HEIGHT / 2 + LAYOUT.legendGap, style);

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
    this.buildParticles(width, height, rarities);

    bindPadMenu(this, (command) => this.onPadCommand(command, data));

    // Karty wjeżdżają po kolei (przygaszone), a gdy minie czas ochronny, rozjaśniają się i stają aktywne.
    this.time.delayedCall(BOSS_REWARD.armDelayMs, () => this.arm());
  }

  override update(time: number): void {
    if (this.calm) return;
    const shine = REWARD_SCREEN.shine;
    this.cards.forEach((card, index) => {
      if (!card.shine) return;
      const phase = (time + index * 900) % shine.everyMs;
      if (phase < shine.sweepMs) {
        card.shine.clear();
        drawShine(card.shine, -CARD_WIDTH / 2, -CARD_HEIGHT / 2, CARD_WIDTH, CARD_HEIGHT, phase / shine.sweepMs, card.theme.light);
        card.shining = true;
      } else if (card.shining) {
        card.shine.clear();
        card.shining = false;
      }
    });
    if (this.rays.length > 0) {
      const step = (REWARD_SCREEN.rays.degPerSec * this.game.loop.delta) / 1000;
      this.rays.forEach((ray, i) => ray.setAngle(ray.angle + (i === 0 ? step : -step * 0.7)));
    }
  }

  private rarityOf(itemId: ItemId, data: RewardSceneData): RewardRarity {
    const item = ITEM_DEFINITIONS[itemId];
    const info = describeRewardCard(item, data.owned[itemId] ?? 0, ITEM_EFFECTS.evolution);
    return rewardRarity(info.kind, item.kind, data.development === itemId);
  }

  private arm(): void {
    this.armed = true;
    this.hintText.setText('Wybierz nagrodę — kliknij kartę albo naciśnij 1–3 (pad: ← → i A)').setColor('#c8c8d8');
    for (const card of this.cards) {
      this.tweens.add({ targets: card.box, alpha: 1, duration: 200, ease: 'Quad.easeOut' });
    }
  }

  /** Tło: przyciemnienie, winieta, wolno obracające się promienie światła. */
  private buildBackdrop(width: number, height: number, cardCenterY: number, rarities: readonly RewardRarity[]): void {
    const intro = REWARD_SCREEN.intro;
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x05050a, 0.8).setAlpha(0);
    const vignette = this.add.image(width / 2, height / 2, REWARD_TEXTURES.vignette).setScale(width / 480).setAlpha(0);
    this.tweens.add({ targets: [dim, vignette], alpha: 1, duration: intro.backdropMs, ease: 'Quad.easeOut' });
    if (this.lowQuality) return;
    const cfg = REWARD_SCREEN.rays;
    const makeRay = (tint: number, angle: number): Phaser.GameObjects.Image =>
      this.add
        .image(width / 2, cardCenterY - 20, REWARD_TEXTURES.rays)
        .setScale(cfg.scale)
        .setTint(tint)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setAngle(angle);
    const gold = makeRay(REWARD_SCREEN.heading.gold, 0);
    this.rays.push(gold);
    this.tweens.add({ targets: gold, alpha: cfg.alpha, duration: 900, delay: 200 });
    if (rarities.includes('relic')) {
      const red = makeRay(REWARD_THEMES.relic.glow, 11);
      this.rays.push(red);
      this.tweens.add({ targets: red, alpha: cfg.alpha * 0.7, duration: 900, delay: 300 });
    }
  }

  /** Nagłówek: złota tabliczka z zawijasami, wjeżdża z powiększenia; na rogu napisu błyska gwiazdka. */
  private buildHeading(width: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle): void {
    const intro = REWARD_SCREEN.intro;
    const head = REWARD_SCREEN.heading;
    const label = uiTextFromStyle(this, 0, 0, text, { ...style, fontSize: '40px', color: head.text }).setOrigin(0.5);
    if (label.width > 560) label.setFontSize(3);
    const plateW = Math.round(label.width + 96);
    const plateH = 54;
    const g = this.add.graphics();
    drawHeadingPlate(g, 0, 0, plateW, plateH);
    drawFlourish(g, -plateW / 2 - 6, 0, -1);
    drawFlourish(g, plateW / 2 + 6, 0, 1);
    const box = this.add.container(width / 2, LAYOUT.headingY, [g, label]).setAlpha(0).setScale(intro.headingStartScale);
    this.tweens.add({ targets: box, alpha: 1, scale: 1, duration: intro.headingMs, delay: intro.headingDelayMs, ease: 'Back.easeOut' });
    if (this.calm || this.lowQuality) return;
    const glint = this.add
      .image(width / 2 + label.width / 2 - 14, LAYOUT.headingY - 14, REWARD_TEXTURES.star)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xfff0b0)
      .setScale(0)
      .setAlpha(0);
    this.tweens.add({
      targets: glint,
      scale: { from: 0, to: 1.6 },
      alpha: { from: 0, to: 1 },
      angle: { from: -30, to: 30 },
      duration: 420,
      yoyo: true,
      repeat: -1,
      repeatDelay: 2600,
      delay: intro.headingDelayMs + intro.headingMs + 200,
      ease: 'Sine.easeInOut',
    });
  }

  /** Legenda pod kartami: trzy romby w barwach rzadkości z jednozdaniowym wyjaśnieniem. */
  private buildLegend(width: number, y: number, style: Phaser.Types.GameObjects.Text.TextStyle): void {
    const entries: { readonly color: number; readonly text: string }[] = [
      { color: REWARD_THEMES.evolution.accent, text: `${ITEM_EFFECTS.evolution.copies} kopie = przemiana w nową mechanikę` },
      { color: REWARD_THEMES.development.accent, text: 'karta rozwoju = przedmiot, który już masz' },
      { color: REWARD_THEMES.relic.accent, text: 'relikwia = dar bossa' },
    ];
    const texts = entries.map((entry) => uiTextFromStyle(this, 0, 0, entry.text, { ...style, fontSize: '12px', color: '#b8b8c8' }).setOrigin(0, 0.5));
    const pipSpace = 14;
    const gap = 22;
    const total = texts.reduce((sum, t) => sum + t.width + pipSpace, 0) + gap * (texts.length - 1);
    const g = this.add.graphics();
    let x = Math.round((width - total) / 2);
    const items: Phaser.GameObjects.GameObject[] = [g];
    texts.forEach((t, i) => {
      pixelDiamond(g, x + 4, y, 4, UI_PALETTE.ink);
      pixelDiamond(g, x + 4, y, 3, entries[i]?.color ?? 0xffffff);
      t.setPosition(x + pipSpace, y);
      items.push(t);
      x += t.width + pipSpace + gap;
    });
    const legend = this.add.container(0, 0, items).setAlpha(0);
    this.tweens.add({ targets: legend, alpha: 1, duration: 400, delay: REWARD_SCREEN.intro.cardDelayMs + 400 });
  }

  /** Iskry wznoszące się zza kart; barwa zależy od kart na ekranie. Mniej na Niskiej, wcale przy „mniej błysków”. */
  private buildParticles(width: number, height: number, rarities: readonly RewardRarity[]): void {
    if (this.calm) return;
    const cfg = REWARD_SCREEN.particles;
    const slow = this.lowQuality ? 2.2 : 1;
    const colors: number[] = [0xf5c542, 0xffe08a];
    if (rarities.includes('relic')) colors.push(REWARD_THEMES.relic.glow);
    if (rarities.includes('development')) colors.push(REWARD_THEMES.development.glow);
    colors.forEach((tint, i) => {
      const gold = i < 2;
      const emitter = this.add.particles(0, height + 8, REWARD_TEXTURES.pixel, {
        x: { min: 0, max: width },
        lifespan: { min: cfg.emberLifeMs[0], max: cfg.emberLifeMs[1] },
        speedY: { min: -70, max: -30 },
        speedX: { min: -14, max: 14 },
        scale: { start: gold ? 1 : 1.3, end: 0.4 },
        alpha: { start: gold ? 0.8 : 0.9, end: 0 },
        tint,
        blendMode: Phaser.BlendModes.ADD,
        frequency: ((gold ? cfg.emberEveryMs * 1.6 : cfg.emberEveryMs * 2.4) * slow) | 0,
        quantity: 1,
      });
      emitter.setAlpha(0);
      this.tweens.add({ targets: emitter, alpha: 1, duration: 700, delay: 200 });
    });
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
    // Napis ma 3 piksele fontu luzu nad wersalikami — tabliczka obejmuje tylko widoczne litery.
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
      drawFrame(g, left + 9, top + 11, 19, 19, { fill: 0x0b0a12, fillAlpha: 1, edge: hover ? theme.light : theme.dark, bevel: null });
      // Cokół pod ikoną.
      const half = CARD.iconFrameSize / 2;
      drawFrame(g, -half, top + CARD.iconFrameTop, CARD.iconFrameSize, CARD.iconFrameSize, { fill: UI_PALETTE.void, fillAlpha: 0.7, edge: hover ? theme.light : theme.dark, bevel: null });
      drawPlate(g, 0, plateTop, CARD_WIDTH - 22, plateHeight, theme);
      if (info.pips.total > 0) drawPips(g, 0, pipsY, info.pips, theme, evolution);
      else drawDivider(g, 0, pipsY, 56, theme.accent, 0.55);
      drawDivider(g, 0, dividerY, 78, theme.dark, 0.9);
      if (theme.ribbon) drawRibbon(g, 0, top, 136, theme);
    };
    draw(false);

    // Poświata za ikoną: trzy współśrodkowe dyski w trybie dodawania; pulsuje.
    const glow = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    const iconY = top + CARD.iconCenterY;
    for (const [radius, alpha] of [[48, 0.06], [40, 0.08], [33, 0.1]] as const) {
      glow.fillStyle(theme.glow, alpha * (theme.richness + 1));
      pixelDisc(glow, 0, iconY, radius);
    }
    const shine = theme.shine ? this.add.graphics() : null;

    const icon = this.add.image(0, iconY, LOOT_ATLAS.key, itemIconFrame(itemId)).setScale(REWARD_CARD.iconScale);
    const keyLabel = uiTextFromStyle(this, left + 18, top + 20, `${index + 1}`, textStyle(13, theme.subtitle)).setOrigin(0.5);
    const footer = uiTextFromStyle(this, 0, footerTop + 5, theme.footerText, textStyle(11, theme.footer)).setOrigin(0.5, 0);
    const ribbonText = theme.ribbon ? uiTextFromStyle(this, 0, top + 1, theme.ribbon, { ...style, fontSize: '12px', color: theme.subtitle }).setOrigin(0.5) : null;

    const parts: Phaser.GameObjects.GameObject[] = [g, glow, ...(shine ? [shine] : []), icon, keyLabel, title, subtitle, effect, progress, footer, ...(ribbonText ? [ribbonText] : [])];
    const box = this.add.container(x, y + intro.risePx, parts).setAlpha(0);
    const view: CardView = { box, baseY: y, theme, draw, glow, shine, hovered: false, shining: false };
    this.cards.push(view);

    // Wjazd: karta unosi się z dołu i pojawia się przygaszona; rozjaśni ją dopiero uaktywnienie.
    const delay = intro.cardDelayMs + index * intro.cardStaggerMs;
    this.tweens.add({ targets: box, y, duration: intro.cardRiseMs, delay, ease: 'Back.easeOut' });
    this.tweens.add({ targets: box, alpha: intro.dimmedAlpha, duration: intro.cardRiseMs * 0.7, delay });

    if (!this.calm) {
      this.tweens.add({ targets: glow, alpha: { from: 0.55, to: 1 }, duration: REWARD_SCREEN.particles.glowPulseMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: index * 250 });
    }
    // Ikona unosi się o 3 piksele w górę i z powrotem (kroki całkowite, bez rozmycia pikseli).
    const bob = { v: 0 };
    this.tweens.add({
      targets: bob,
      v: 3,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
      delay: index * 180,
      onUpdate: () => icon.setY(iconY - Math.round(bob.v)),
    });
    if (theme.richness >= 2 && !this.calm && !this.lowQuality) this.startTwinkles(view, x);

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

  /** Migoczące gwiazdki wokół karty przemiany i relikwii (nad kartą, bez klikania). */
  private startTwinkles(view: CardView, x: number): void {
    const y = view.baseY;
    this.time.addEvent({
      delay: REWARD_SCREEN.particles.twinkleEveryMs,
      loop: true,
      startAt: Phaser.Math.Between(0, 200),
      callback: () => {
        if (!this.armed && this.time.now < 600) return;
        // Punkt przy krawędzi karty albo przy ikonie.
        const nearIcon = Math.random() < 0.4;
        const px = nearIcon ? x + Phaser.Math.Between(-44, 44) : x + (Math.random() < 0.5 ? -1 : 1) * (CARD_WIDTH / 2 + Phaser.Math.Between(-4, 8));
        const py = nearIcon ? y - CARD_HEIGHT / 2 + CARD.iconCenterY + Phaser.Math.Between(-40, 40) : y + Phaser.Math.Between(-CARD_HEIGHT / 2 + 8, CARD_HEIGHT / 2 - 8);
        const star = this.add
          .image(Math.round(px), Math.round(py + view.box.y - view.baseY), REWARD_TEXTURES.star)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(Math.random() < 0.5 ? view.theme.light : view.theme.accent)
          .setScale(0)
          .setAlpha(0);
        this.tweens.add({
          targets: star,
          scale: Phaser.Math.FloatBetween(0.7, 1.3),
          alpha: 1,
          duration: Phaser.Math.Between(260, 420),
          yoyo: true,
          ease: 'Sine.easeInOut',
          onComplete: () => star.destroy(),
        });
      },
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
    sound.play(SoundCue.ItemPickup);
    const index = data.choices.indexOf(itemId);
    const chosen = this.cards[index];
    const finish = (): void => {
      this.scene.stop();
      data.onPick(itemId);
    };
    if (!chosen) {
      finish();
      return;
    }
    // Krótka oprawa wyboru: wybrana karta urasta i rozsypuje iskry, reszta gaśnie; potem gra rusza.
    const pick = REWARD_SCREEN.pick;
    this.tweens.killTweensOf(this.cards.map((c) => c.box));
    this.cards.forEach((card, i) => {
      if (i === index) this.tweens.add({ targets: card.box, scale: pick.popScale, y: card.baseY - CARD.hoverLift, alpha: 1, duration: 120, ease: 'Quad.easeOut' });
      else this.tweens.add({ targets: card.box, alpha: pick.othersAlpha, duration: 160 });
    });
    if (!this.calm) {
      const burst = this.add.particles(0, 0, REWARD_TEXTURES.pixel, {
        emitting: false,
        lifespan: { min: 350, max: 700 },
        speed: { min: 70, max: 240 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.8, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [chosen.theme.light, chosen.theme.accent],
        blendMode: Phaser.BlendModes.ADD,
        gravityY: 90,
      });
      burst.explode(this.lowQuality ? 14 : 34, chosen.box.x, chosen.baseY);
    }
    this.time.delayedCall(pick.holdMs, finish);
  }
}
