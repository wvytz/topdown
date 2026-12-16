import type Phaser from 'phaser';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { PENDULUM_CONFIG, PENDULUM_VISUAL } from '@/config/pendulumConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import type { PendulumConfig, PendulumLayout } from '@/systems/Pendulums';
import { PendulumPhase, uvToLocal } from '@/systems/Pendulums';

export interface PendulumLaneFrame {
  /** Środek belki w osi poprzecznej. */
  readonly barV: number;
  readonly held: boolean;
  /** Szybkość belki 0..1 (puls pasa). */
  readonly speed: number;
  /** Czas ostatniego „tyku” (skrajne wychylenie), do błysku pasa; -Infinity — jeszcze nie było. */
  readonly beatAt: number;
}

export interface PendulumPlateFrame {
  readonly charge: number;
  readonly locked: boolean;
  readonly occupied: boolean;
}

export interface PendulumFrame {
  readonly now: number;
  readonly phase: PendulumPhase;
  /** Rozkręcenie belek we wstępie 0..1 (1 poza nim). */
  readonly windup: number;
  readonly lanes: readonly PendulumLaneFrame[];
  readonly plates: readonly PendulumPlateFrame[];
}

/**
 * Widok próby Wahadeł (krok 199): szyny pod sufitem, belki i kosy na pasach, czerwone strefy na podłodze i pulsujące
 * pasy w rytmie, ołtarz startowy i meta, płytki wstrzymania w co-opie. Wszystko rysowane w kodzie. Układ próby
 * (u, v) jest zamieniany na piksele pokoju (`uvToLocal`), więc ten sam rysunek obsługuje obie osie i odwrócenie.
 */
export class PendulumView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly altars: Phaser.GameObjects.Graphics;

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata. */
  constructor(
    scene: Phaser.Scene,
    private readonly origin: Vector2,
    private readonly layout: PendulumLayout,
    private readonly config: PendulumConfig = PENDULUM_CONFIG,
  ) {
    this.floor = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.4);
    this.altars = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.3);
    this.bars = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
  }

  /** Prostokąt w układzie próby jako prostokąt świata (oś i odwrócenie uwzględnione). */
  private rect(g: Phaser.GameObjects.Graphics, u0: number, v0: number, u1: number, v1: number): void {
    const a = uvToLocal(this.layout, u0, v0);
    const b = uvToLocal(this.layout, u1, v1);
    const x = this.origin.x + Math.min(a.x, b.x);
    const y = this.origin.y + Math.min(a.y, b.y);
    g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(Math.abs(b.x - a.x))), Math.max(1, Math.round(Math.abs(b.y - a.y))));
  }

  /** Punkt świata dla (u, v). */
  worldAt(u: number, v: number): Vector2 {
    const p = uvToLocal(this.layout, u, v);
    return { x: this.origin.x + p.x, y: this.origin.y + p.y };
  }

  /** Ołtarze: startowy (czaszka, czerwień) i meta (zielona); po próbie ruina. */
  drawAltars(now: number, ruin: boolean): void {
    const g = this.altars.clear();
    const A = DEADLY_TRIAL_VISUAL;
    const V = PENDULUM_VISUAL;
    const start = this.worldAt(this.layout.startAltar.u, this.layout.startAltar.v);
    const finish = this.worldAt(this.layout.finishAltar.u, this.layout.finishAltar.v);
    const x = Math.round(start.x);
    const y = Math.round(start.y);
    g.fillStyle(0x000000, 0.3).fillEllipse(x, y + 9, 26, 8);
    g.fillStyle(V.plate.stone, 1).fillRect(x - 11, y + 2, 22, 7).fillRect(x - 8, y - 9, 16, 12);
    g.fillStyle(V.plate.top, 1).fillRect(x - 10, y - 12, 20, 4);
    if (!ruin) {
      const alert = 0.35 + 0.25 * Math.sin(now / 260);
      g.fillStyle(A.glow, alert * 0.5).fillEllipse(x, y + 4, 36, 14);
      g.fillStyle(A.skull, 1).fillRect(x - 3, y - 21, 6, 5).fillRect(x - 2, y - 16, 4, 2);
      g.fillStyle(A.skullEye, 1).fillRect(x - 2, y - 20, 1, 2).fillRect(x + 1, y - 20, 1, 2);
    }
    // Meta: kamienny cokół z zieloną poświatą (po próbie gaśnie).
    const fx = Math.round(finish.x);
    const fy = Math.round(finish.y);
    g.fillStyle(0x000000, 0.28).fillEllipse(fx, fy + 8, 24, 7);
    g.fillStyle(V.goal.stone, 1).fillRect(fx - 9, fy - 4, 18, 10);
    if (!ruin) g.fillStyle(V.goal.color, 0.25 + 0.15 * Math.sin(now / 320)).fillEllipse(fx, fy + 2, 34, 16);
  }

  /** Pasy, belki i płytki. */
  draw(frame: PendulumFrame): void {
    const { layout, config } = this;
    const V = PENDULUM_VISUAL;
    const f = this.floor.clear();
    const b = this.bars.clear();
    const armed = frame.phase !== PendulumPhase.Idle;
    const band = config.blade.halfU + config.heroRadius;
    layout.lanes.forEach((lane, i) => {
      const lf = frame.lanes[i];
      if (!lf) return;
      const beatAge = frame.now - lf.beatAt;
      const flash = beatAge >= 0 && beatAge < V.danger.beatFlashMs ? 1 - beatAge / V.danger.beatFlashMs : 0;
      // Pas na podłodze: puls od prędkości belki + błysk przy „tyku”.
      const stripAlpha = armed ? V.danger.stripBase + V.danger.stripPulse * lf.speed * frame.windup + 0.18 * flash : 0.05;
      f.fillStyle(V.danger.color, stripAlpha);
      this.rect(f, lane.u - band, 0, lane.u + band, layout.acrossPx);
      // Szyna: ciemna linia wzdłuż pasa i uchwyty przy obu ścianach.
      f.fillStyle(V.rail.fill, 1);
      this.rect(f, lane.u - 1, 0, lane.u + 1, layout.acrossPx);
      f.fillStyle(V.rail.edge, 1);
      this.rect(f, lane.u - 4, 0, lane.u + 4, 5);
      this.rect(f, lane.u - 4, layout.acrossPx - 5, lane.u + 4, layout.acrossPx);
      if (!armed) return;
      const grow = frame.windup;
      const half = lane.halfLen * grow;
      const centerV = layout.acrossPx / 2 + (lf.barV - layout.acrossPx / 2) * grow;
      // Strefa śmierci pod belką.
      f.fillStyle(V.danger.color, V.danger.zoneAlpha * grow);
      this.rect(f, lane.u - band, centerV - half - config.heroRadius, lane.u + band, centerV + half + config.heroRadius);
      // Belka: cień, stal, krawędź ostrza, uchwyty; kosa ma hak na końcu w kierunku ruchu.
      const hu = config.blade.halfU;
      b.fillStyle(0x000000, 0.3);
      this.rect(b, lane.u - hu + 2, centerV - half + 3, lane.u + hu + 2, centerV + half + 3);
      b.fillStyle(lf.held ? V.plate.held : V.blade.steel, 1);
      this.rect(b, lane.u - hu, centerV - half, lane.u + hu, centerV + half);
      b.fillStyle(V.blade.edge, 1);
      this.rect(b, lane.u - 1, centerV - half, lane.u + 1, centerV + half);
      b.fillStyle(V.blade.dark, 1);
      this.rect(b, lane.u - hu, centerV - half, lane.u + hu, centerV - half + 3);
      this.rect(b, lane.u - hu, centerV + half - 3, lane.u + hu, centerV + half);
      if (lane.kind === 'scythe') {
        b.fillStyle(V.blade.hook, 1);
        this.rect(b, lane.u - hu - 4, centerV - half, lane.u - hu, centerV - half + 6);
        this.rect(b, lane.u - hu - 4, centerV + half - 6, lane.u - hu, centerV + half);
      } else {
        b.fillStyle(V.blade.handle, 1);
        this.rect(b, lane.u - 3, centerV - 4, lane.u + 3, centerV + 4);
      }
      if (lf.held) {
        b.fillStyle(V.plate.held, 0.35);
        this.rect(b, lane.u - hu - 2, centerV - half - 2, lane.u + hu + 2, centerV + half + 2);
      }
    });
    // Płytki wstrzymania (co-op).
    layout.plates.forEach((plate, i) => {
      const pf = frame.plates[i];
      if (!pf) return;
      const c = this.worldAt(plate.u, plate.v);
      const x = Math.round(c.x);
      const y = Math.round(c.y);
      const r = config.plate.radius;
      f.fillStyle(0x000000, 0.28).fillCircle(x, y + 2, r);
      f.fillStyle(V.plate.stone, 1).fillCircle(x, y, r);
      const color = pf.locked ? V.plate.locked : pf.occupied ? V.plate.held : V.plate.ready;
      f.fillStyle(color, pf.occupied && !pf.locked ? 0.85 : 0.5).fillCircle(x, y, r - 3);
      // Ładunek: łuk wokół płytki.
      f.lineStyle(2, pf.locked ? V.plate.locked : V.plate.ready, 0.95);
      f.beginPath();
      f.arc(x, y, r + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, pf.charge), false);
      f.strokePath();
    });
  }

  clear(): void {
    this.floor.clear();
    this.bars.clear();
  }

  destroy(): void {
    this.floor.destroy();
    this.bars.destroy();
    this.altars.destroy();
  }
}
