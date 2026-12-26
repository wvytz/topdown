import Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { COOP_CONFIG, COOP_RACE_CONFIG } from '@/config/coopConfig';
import { UI_PALETTE } from '@/config/uiConfig';
import { SceneKey } from '@/core/types';
import { bindPadMenu } from '@/input/PadMenuInput';
import type { RaceRow } from '@/systems/CoopScore';
import { raceHeadline } from '@/systems/CoopScore';
import { MenuCommand } from '@/systems/gamepadInput';
import { uiText } from '@/ui/UiText';
import { drawFrame } from '@/ui/UiFrame';
import { padMenuText } from '@/systems/gamepadInput';
import { lastDevice } from '@/input/lastDevice';

export interface CoopRaceData {
  /** Podpisy graczy („P1”, „P2” albo „BOT”). */
  readonly tags: readonly [string, string];
  readonly names: readonly [string, string];
  readonly rows: readonly RaceRow[];
  readonly onClose: () => void;
}

const PANEL = { width: 520, rowHeight: 30, headHeight: 66, padding: 14 } as const;
const GOLD = '#ffe066';
const PLAIN = '#c8c8d8';
const DIM = '#8080a0';

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/**
 * „Kto więcej” po bossie (co-op, krok 248): obrażenia, pokonani, combo, ratunki i upadki obu bohaterów od wejścia na
 * piętro. Nakładka nad wstrzymaną grą; potem idą karty nagrody. Zamyka ją Enter, kliknięcie albo A na padzie —
 * dopiero po chwili, żeby klawisz trzymany w walce jej nie przeskoczył.
 */
export class CoopRaceScene extends Phaser.Scene {
  private armed = false;
  private closed = false;

  constructor() {
    super(SceneKey.CoopRace);
  }

  create(data: CoopRaceData): void {
    this.armed = false;
    this.closed = false;
    const { width, height } = this.scale;
    const panelHeight = PANEL.headHeight + data.rows.length * PANEL.rowHeight + PANEL.padding;
    const left = (width - PANEL.width) / 2;
    const top = (height - panelHeight) / 2;

    this.add.rectangle(width / 2, height / 2, width, height, 0x030305, 0.82);
    uiText(this, width / 2, top - 44, raceHeadline(data.rows, data.tags), { color: GOLD, size: 3 }).setOrigin(0.5);
    const g = this.add.graphics();
    drawFrame(g, left, top, PANEL.width, panelHeight, { fill: UI_PALETTE.panel, fillAlpha: 0.95 });

    // Kolumny graczy w ich barwach (jak znaczniki nad głowami), zwycięzca wiersza na złoto.
    const columns = [left + PANEL.width * 0.62, left + PANEL.width * 0.85] as const;
    const [first, second] = COOP_CONFIG.seatMarker.colors;
    [first, second].forEach((color, seat) => {
      const x = columns[seat] ?? columns[0];
      uiText(this, x, top + 18, data.tags[seat] ?? '', { color: css(color), size: 2 }).setOrigin(0.5);
      uiText(this, x, top + 42, data.names[seat] ?? '', { color: css(color) }).setOrigin(0.5);
    });

    data.rows.forEach((raceRow, i) => {
      const y = top + PANEL.headHeight + i * PANEL.rowHeight + PANEL.rowHeight / 2;
      if (i % 2 === 0) g.fillStyle(0xffffff, 0.05).fillRect(left + 6, y - PANEL.rowHeight / 2, PANEL.width - 12, PANEL.rowHeight);
      uiText(this, left + PANEL.padding + 4, y, raceRow.label, { color: PLAIN }).setOrigin(0, 0.5);
      raceRow.values.forEach((value, seat) => {
        const color = raceRow.winner === seat ? GOLD : raceRow.winner === null ? PLAIN : DIM;
        uiText(this, columns[seat] ?? columns[0], y, String(value), { color, size: 2 }).setOrigin(0.5);
      });
    });

    const hint = uiText(this, width / 2, top + panelHeight + 24, '…', { color: DIM }).setOrigin(0.5);
    this.time.delayedCall(COOP_RACE_CONFIG.armDelayMs, () => {
      this.armed = true;
      hint.setText(padMenuText('ENTER / KLIK / A — DALEJ DO NAGRODY', lastDevice.padLabels)).setColor(PLAIN);
    });

    // Liczy się pełne wciśnięcie po uzbrojeniu — puszczenie klawisza trzymanego z walki nic nie robi.
    let pressed = false;
    this.input.keyboard?.on('keydown-ENTER', () => {
      pressed = this.armed;
    });
    this.input.keyboard?.on('keyup-ENTER', () => {
      if (pressed) this.close(data);
    });
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      pressed = this.armed;
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      if (pressed) this.close(data);
    });
    bindPadMenu(this, (command) => {
      if (command === MenuCommand.Confirm && this.armed) this.close(data);
    });
  }

  private close(data: CoopRaceData): void {
    if (this.closed) return;
    this.closed = true;
    sound.play(SoundCue.ItemPickup);
    this.scene.stop();
    data.onClose();
  }
}
