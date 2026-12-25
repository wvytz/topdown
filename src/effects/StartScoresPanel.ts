import Phaser from 'phaser';
import { MENU_LAYOUT, MENU_PALETTE as P } from '@/config/menuConfig';
import { heroIconTexture } from '@/effects/heroIcon';
import { BOSS_RECORD_CONFIG, BOSS_RECORD_TEXT } from '@/config/bossRecordConfig';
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
 * Dwa widoki (krok 258): wyniki i czasy bossów — przełączają się same co 10 s, po kliknięciu albo na przełączniku u góry.
 * Bez tła i ramki (krok 94a); czytelność na tle wieży daje cień tekstu.
 * Tytuł i wiersze bez wyniku stoją na środku; wiersze wyników to wyśrodkowany blok z miniaturkami bohaterów (krok 94b).
 */
export class StartScoresPanel {
  private objects: Phaser.GameObjects.GameObject[] = [];

  private views: ReadonlyArray<readonly Section[]> = [];
  private view = 0;
  private readonly timer: Phaser.Time.TimerEvent;

  constructor(private readonly scene: Phaser.Scene) {
    const { x, y, width, height } = MENU_LAYOUT.scores;
    this.timer = scene.time.addEvent({ delay: BOSS_RECORD_CONFIG.rotateMs, loop: true, callback: () => this.turn() });
    scene.add.zone(x, y, width, height).setOrigin(0).setInteractive().on('pointerdown', () => {
      this.timer.reset({ delay: BOSS_RECORD_CONFIG.rotateMs, loop: true, callback: () => this.turn() });
      this.turn();
    });
  }

  /** Sekcje obu widoków, w kolejności przełącznika: wyniki i czasy. */
  show(scores: readonly Section[], times: readonly Section[]): void {
    this.views = [scores, times];
    this.render();
  }

  private turn(): void {
    if (this.views.length < 2) return;
    this.view = (this.view + 1) % this.views.length;
    this.render();
  }

  /** Rysuje przełącznik i sekcje bieżącego widoku od góry; poprzednie wiersze znikają. */
  private render(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
    const sections = this.views[this.view] ?? [];
    const L = MENU_LAYOUT.scores;
    const centerX = L.x + L.width / 2;
    const iconSpace = L.icon.sizePx + L.icon.gapPx;
    this.drawTabs(centerX, L.y + L.padY);
    const top = L.y + L.padY + L.tabs.height;
    // Najdłuższy widok (własne wyniki spoza top 3 i ostrzeżenia na wszystkich tablicach) ściska wiersze, zamiast wejść na podpowiedzi.
    const rows = sections.reduce((sum, section) => sum + section.length, 0);
    const lineStep = Math.min(L.lineStep, Math.floor((L.tabs.bottom[this.view === 0 ? 0 : 1] - top - L.sectionGap * (sections.length - 1)) / Math.max(1, rows)));
    let y = top;
    for (const section of sections) {
      const texts = section.map((line, i) => {
        // Krok U7: pikselowy krój z obrysem zamiast cienia; tytuły list w skali 2.
        const text = uiText(this.scene, 0, y + i * lineStep - (line.tone === 'title' ? 6 : 2), line.text, { size: line.tone === 'title' ? 2 : 1, color: TONE_COLOR[line.tone] });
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
      y += section.length * lineStep + L.sectionGap;
    }
  }

  /** Przełącznik widoków w stałym miejscu; wybrany podkreślony. Klik obsługuje strefa całego panelu. */
  private drawTabs(centerX: number, y: number): void {
    const { gap, underline } = MENU_LAYOUT.scores.tabs;
    const tabs = BOSS_RECORD_TEXT.tabs.map((label, i) =>
      uiText(this.scene, 0, y - 6, label, { size: 1, color: i === this.view ? P.own : P.textDim }),
    );
    let x = Math.round(centerX - (tabs.reduce((sum, t) => sum + t.displayWidth, 0) + gap * (tabs.length - 1)) / 2);
    tabs.forEach((tab, i) => {
      tab.setX(x);
      this.objects.push(tab);
      if (i === this.view) {
        const color = Phaser.Display.Color.HexStringToColor(P.own).color;
        this.objects.push(this.scene.add.rectangle(x, tab.y + tab.displayHeight + 1, tab.displayWidth, underline, color).setOrigin(0));
      }
      x = Math.round(x + tab.displayWidth + gap);
    });
  }
}
