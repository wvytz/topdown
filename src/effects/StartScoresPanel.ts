import Phaser from 'phaser';
import { MENU_LAYOUT, MENU_PALETTE as P } from '@/config/menuConfig';
import { heroIconTexture } from '@/effects/heroIcon';
import { BOSS_RECORD_CONFIG } from '@/config/bossRecordConfig';
import type { StartBoardLine, StartBoardTone } from '@/systems/startScoreboard';
import { uiText } from '@/ui/UiText';

const TONE_COLOR: Readonly<Record<StartBoardTone, string>> = {
  title: P.title,
  item: P.item,
  own: P.own,
  dim: P.textDim,
  warn: P.warn,
};

type Section = readonly StartBoardLine[];

/**
 * Środek menu (krok 94): sekcje tablic wyników, każdy wiersz w kolorze swojego tonu.
 * Od kroku 247 ma strony: tablice wyników i rekordy bossów przełączają się same (albo po kliknięciu).
 * Bez tła i ramki (krok 94a); czytelność na tle wieży daje cień tekstu.
 * Tytuł i wiersze bez wyniku stoją na środku; wiersze wyników to wyśrodkowany blok z miniaturkami bohaterów (krok 94b).
 */
export class StartScoresPanel {
  private objects: Phaser.GameObjects.GameObject[] = [];

  private pages: ReadonlyArray<readonly Section[]> = [];
  private page = 0;
  private readonly timer: Phaser.Time.TimerEvent;

  constructor(private readonly scene: Phaser.Scene) {
    const { x, y, width, height } = MENU_LAYOUT.scores;
    this.timer = scene.time.addEvent({ delay: BOSS_RECORD_CONFIG.rotateMs, loop: true, callback: () => this.turn() });
    scene.add.zone(x, y, width, height).setOrigin(0).setInteractive().on('pointerdown', () => {
      this.timer.reset({ delay: BOSS_RECORD_CONFIG.rotateMs, loop: true, callback: () => this.turn() });
      this.turn();
    });
  }

  /** Pierwsza strona to sekcje tablic; `extra` — kolejne strony po jednej sekcji (rekordy bossów). */
  show(sections: readonly Section[], extra: readonly Section[] = []): void {
    this.pages = [sections, ...extra.map((section) => [section])];
    this.page %= this.pages.length;
    this.render();
  }

  private turn(): void {
    if (this.pages.length < 2) return;
    this.page = (this.page + 1) % this.pages.length;
    this.render();
  }

  /** Rysuje sekcje bieżącej strony od góry; poprzednie wiersze znikają. */
  private render(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
    const sections = this.pages[this.page] ?? [];
    const L = MENU_LAYOUT.scores;
    const centerX = L.x + L.width / 2;
    const iconSpace = L.icon.sizePx + L.icon.gapPx;
    let y = L.y + L.padY;
    for (const section of sections) {
      const texts = section.map((line, i) => {
        // Krok U7: pikselowy krój z obrysem zamiast cienia; tytuły list w skali 2.
        const text = uiText(this.scene, 0, y + i * L.lineStep - (line.tone === 'title' ? 6 : 2), line.text, { size: line.tone === 'title' ? 2 : 1, color: TONE_COLOR[line.tone] });
        // Za długi wiersz (długie imię i wynik) przycinamy wielokropkiem, zamiast wychodzić poza środek menu.
        const room = L.width - 2 * L.padX - (line.hero === undefined ? 0 : iconSpace);
        while (text.width > room && text.text.length > 2) text.setText(`${text.text.slice(0, -2)}…`);
        this.objects.push(text);
        return text;
      });
      // Blok wierszy wyników: miniaturki w jednej kolumnie przed najszerszym wierszem.
      const widest = Math.max(0, ...texts.filter((_, i) => section[i]?.hero !== undefined).map((t) => t.displayWidth));
      const blockLeft = Math.round(centerX - (iconSpace + widest) / 2);
      section.forEach((line, i) => {
        const text = texts[i]!;
        if (line.hero === undefined) {
          text.setX(Math.round(centerX - text.displayWidth / 2));
          return;
        }
        text.setX(blockLeft + iconSpace);
        if (line.hero === null) return;
        const icon = this.scene.add.image(blockLeft + L.icon.sizePx / 2, text.y + text.height / 2, heroIconTexture(this.scene, line.hero, L.icon));
        this.objects.push(icon);
      });
      y += section.length * L.lineStep + L.sectionGap;
    }
    this.drawPageDots(centerX, y);
  }

  /** Kropki stron pod ostatnim wierszem — znak, że są kolejne. */
  private drawPageDots(centerX: number, y: number): void {
    if (this.pages.length < 2) return;
    const { size, gap } = MENU_LAYOUT.scores.dots;
    const left = Math.round(centerX - ((this.pages.length - 1) * gap) / 2);
    this.pages.forEach((_, i) => {
      const color = i === this.page ? P.own : P.textDim;
      this.objects.push(this.scene.add.rectangle(left + i * gap, y, size, size, Phaser.Display.Color.HexStringToColor(color).color));
    });
  }
}
