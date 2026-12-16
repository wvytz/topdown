import type Phaser from 'phaser';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { FLOOD_CONFIG, FLOOD_VISUAL } from '@/config/floodConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import type { FloodIsland, FloodLayout, FloodState } from '@/systems/Flood';
import { FloodPhase, FloodRole, islandRect } from '@/systems/Flood';

/** Jak długo zawalona wyspa jeszcze tonie na ekranie (ms). */
const SINK_MS = 420;
/** O ile ms przed zalaniem kafla woda zaczyna go zalewać (płynne podejście fali). */
const LEAD_MS = 360;

/**
 * Widok Zalewanej komnaty (krok 197): trujące rozlewisko, kamienne wyspy z pęknięciami, ołtarz-czaszka na wyspie startowej
 * i przełącznik (dźwignia) w narożniku naprzeciwko. Wszystko rysowane w kodzie (jak ołtarz zgniatacza i Memory).
 * Tylko rysuje; zasady liczy `systems/Flood`.
 */
export class FloodView {
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly stones: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Graphics;
  private readonly sinking = new Map<number, number>();

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata. */
  constructor(
    scene: Phaser.Scene,
    private readonly origin: Vector2,
    private readonly layout: FloodLayout,
  ) {
    this.water = scene.add.graphics().setDepth(RENDER_DEPTH.floorHazard + 0.2);
    this.stones = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.4);
    this.props = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
  }

  /** Wyspa się zawaliła: tonie jeszcze chwilę (kamień opada w wodę). */
  crumble(island: number, now: number): void {
    this.sinking.set(island, now);
  }

  draw(state: FloodState, now: number): void {
    const { layout } = this;
    const T = layout.tilePx;
    const W = FLOOD_VISUAL.water;
    const water = this.water.clear();
    const risen = state.phase !== FloodPhase.Idle && state.phase !== FloodPhase.Windup;
    const surface = state.phase === FloodPhase.Windup;
    const standing = new Set(layout.islands.filter((i) => state.standable(i.id, now) && (i.role !== FloodRole.Switch || !risen || state.phase !== FloodPhase.Rising)).map((i) => i.id));
    const covered = (tx: number, ty: number): boolean => layout.islands.some((i) => standing.has(i.id) && tx >= i.tx && tx < i.tx + i.w && ty >= i.ty && ty < i.ty + i.h);

    if (risen) {
      const wet = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < layout.widthTiles && ty < layout.heightTiles && !covered(tx, ty) && state.tileFlooded(tx, ty, now);
      for (let ty = 0; ty < layout.heightTiles; ty++) {
        for (let tx = 0; tx < layout.widthTiles; tx++) {
          if (covered(tx, ty)) continue;
          const ring = Math.min(tx, ty, layout.widthTiles - 1 - tx, layout.heightTiles - 1 - ty);
          const floodAt = state.risesAt + ring * FLOOD_CONFIG.timing.ringMs;
          // Podejście fali: zanim pierścień zostanie zalany, woda już wsiąka w posadzkę (alfa rośnie).
          const level = Math.max(0, Math.min(1, (now - (floodAt - LEAD_MS)) / LEAD_MS));
          if (level <= 0) continue;
          const x = Math.round(this.origin.x + tx * T);
          const y = Math.round(this.origin.y + ty * T);
          const phase = now / 520 + tx * 1.3 + ty * 0.9;
          water.fillStyle(W.deep, W.alpha * level).fillRect(x, y, T, T);
          // Pas jaśniejszej wody na całej szerokości kafla (bez szwów); przesunięcie liczone ze współrzędnych świata,
          // więc sąsiednie kafle układają się w ciągłą falę.
          const wave = Math.round(Math.sin((x + y * 0.5) / 38 + now / 520) * 3);
          water.fillStyle(W.mid, 0.55 * level).fillRect(x, y + 5 + wave, T, T - 13);
          // Fala: jasna kreska i bąbel przesuwające się po tafli.
          const ripple = Math.round(((Math.sin(phase * 0.9) + 1) / 2) * (T - 12));
          water.fillStyle(W.glint, 0.28 * level).fillRect(x + 4 + ripple, y + 8 + ((tx + ty) % 3) * 6, 8, 1);
          if ((tx * 7 + ty * 3) % 4 === 0) {
            const bubble = (now / 900 + tx * 0.37 + ty * 0.21) % 1;
            water.fillStyle(W.foam, 0.45 * level * (1 - bubble)).fillRect(x + 6 + ((tx * 11) % 16), y + T - 6 - Math.round(bubble * 14), 2, 2);
          }
          // Pianka na granicy z suchą posadzką i z wyspami.
          if (level >= 1) {
            const foam = water.fillStyle(W.foam, 0.5);
            if (!wet(tx, ty - 1) && ty > 0) foam.fillRect(x, y, T, 2);
            if (!wet(tx, ty + 1) && ty < layout.heightTiles - 1) foam.fillRect(x, y + T - 2, T, 2);
            if (!wet(tx - 1, ty) && tx > 0) foam.fillRect(x, y, 2, T);
            if (!wet(tx + 1, ty) && tx < layout.widthTiles - 1) foam.fillRect(x + T - 2, y, 2, T);
          }
        }
      }
    }
    if (surface) {
      // Zapowiedź w oknie przygotowania: sam obwód pokoju lekko lśni zielenią (tam woda zacznie przybierać).
      const pulse = 0.12 + 0.1 * Math.sin(now / 160);
      const x = this.origin.x;
      const y = this.origin.y;
      const w = layout.widthTiles * T;
      const h = layout.heightTiles * T;
      water.fillStyle(W.foam, pulse).fillRect(x, y, w, 3).fillRect(x, y + h - 3, w, 3).fillRect(x, y, 3, h).fillRect(x + w - 3, y, 3, h);
    }

    this.drawStones(state, now, standing, risen);
  }

  private drawStones(state: FloodState, now: number, standing: ReadonlySet<number>, risen: boolean): void {
    const g = this.stones.clear();
    const p = this.props.clear();
    for (const island of this.layout.islands) {
      const r = islandRect(this.layout, island);
      const x = Math.round(this.origin.x + r.x);
      const y = Math.round(this.origin.y + r.y);
      const sunkAt = this.sinking.get(island.id);
      if (!standing.has(island.id)) {
        if (sunkAt !== undefined && now - sunkAt < SINK_MS) this.drawSlab(g, x, y, r.w, r.h, 1 - (now - sunkAt) / SINK_MS, 1, island, 0);
        else if (island.role === FloodRole.Switch) this.drawSubmergedSwitch(p, x, y, r.w, r.h, now, state.emergeAt - now);
        continue;
      }
      const crack = state.crack(island.id, now);
      // Pękająca wyspa drży coraz mocniej i ciemnieje.
      const shake = crack > 0.45 ? (Math.floor(now / 55) % 2 === 0 ? 1 : -1) * Math.round(crack * 2) : 0;
      const emerge = island.role === FloodRole.Switch && risen ? Math.min(1, (now - state.emergeAt) / 380) : 1;
      this.drawSlab(g, x + shake, y, r.w, r.h, emerge, 1 - crack * 0.35, island, crack);
      if (island.role === FloodRole.Start) this.drawAltar(p, x + r.w / 2, y + r.h / 2, now, risen);
      else if (island.role === FloodRole.Switch) this.drawSwitch(p, x + r.w / 2, y + r.h / 2, now, state.phase === FloodPhase.Win);
    }
  }

  /** Płyta wyspy: cień, ściana boczna, wierzch, spoiny i pęknięcia (`scale` < 1 — tonie albo się wynurza). */
  private drawSlab(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, scale: number, shade: number, island: FloodIsland, crack: number): void {
    const S = FLOOD_VISUAL.stone;
    const dy = Math.round((1 - scale) * 10);
    const darker = (color: number): number => {
      const k = Math.max(0.4, shade);
      return (Math.round(((color >> 16) & 255) * k) << 16) | (Math.round(((color >> 8) & 255) * k) << 8) | Math.round((color & 255) * k);
    };
    const alpha = Math.max(0, Math.min(1, scale * 1.4));
    g.fillStyle(0x000000, 0.3 * alpha).fillRect(x - 1, y + 4 + dy, w + 2, h);
    g.fillStyle(darker(S.side), alpha).fillRect(x, y + 6 + dy, w, h - 2);
    g.fillStyle(darker(S.top), alpha).fillRect(x, y + dy, w, h - 3);
    g.fillStyle(S.edge, 0.55 * alpha).fillRect(x, y + dy, w, 2).fillRect(x, y + dy, 2, h - 3);
    // Spoiny płyt (stały wzór na wyspę, bez losowania w klatce).
    g.fillStyle(S.crack, 0.28 * alpha).fillRect(x + Math.floor(w / 2), y + 2 + dy, 1, h - 7).fillRect(x + 2, y + Math.floor((h - 3) / 2) + dy, w - 4, 1);
    if (crack > 0) {
      const n = 2 + Math.floor(crack * 6);
      g.lineStyle(1, S.crack, 0.9);
      for (let i = 0; i < n; i++) {
        const sx = x + 4 + ((island.id * 13 + i * 17) % (w - 8));
        const sy = y + 3 + ((island.id * 7 + i * 11) % (h - 10));
        g.lineBetween(sx, sy, sx + ((i % 2) * 2 - 1) * (3 + i), sy + 4 + i);
      }
    }
  }

  /** Ołtarz-czaszka na wyspie startowej (jak w Memory: czerwona poświata do uruchomienia, potem tylko kamień). */
  private drawAltar(p: Phaser.GameObjects.Graphics, cx: number, cy: number, now: number, started: boolean): void {
    const A = DEADLY_TRIAL_VISUAL;
    const x = Math.round(cx);
    const y = Math.round(cy);
    p.fillStyle(0x000000, 0.3).fillEllipse(x, y + 9, 26, 8);
    p.fillStyle(FLOOD_VISUAL.stone.side, 1).fillRect(x - 11, y + 2, 22, 7);
    p.fillStyle(0x77766b, 1).fillRect(x - 8, y - 9, 16, 12);
    p.fillStyle(FLOOD_VISUAL.stone.edge, 1).fillRect(x - 10, y - 12, 20, 4);
    if (started) return;
    const alert = 0.35 + 0.25 * Math.sin(now / 260);
    p.fillStyle(A.glow, alert * 0.5).fillEllipse(x, y + 4, 36, 14);
    p.fillStyle(A.skull, 1).fillRect(x - 3, y - 21, 6, 5).fillRect(x - 2, y - 16, 4, 2);
    p.fillStyle(A.skullEye, 1).fillRect(x - 2, y - 20, 1, 2).fillRect(x + 1, y - 20, 1, 2);
  }

  /** Przełącznik: podstawa i dźwignia; po wygranej dźwignia jest przełożona. */
  private drawSwitch(p: Phaser.GameObjects.Graphics, cx: number, cy: number, now: number, pulled: boolean): void {
    const L = FLOOD_VISUAL.lever;
    const x = Math.round(cx);
    const y = Math.round(cy);
    const glow = 0.3 + 0.2 * Math.sin(now / 200);
    if (!pulled) p.fillStyle(L.glow, glow).fillEllipse(x, y + 3, 40, 18);
    p.fillStyle(0x000000, 0.3).fillEllipse(x, y + 8, 24, 7);
    p.fillStyle(L.base, 1).fillRect(x - 9, y + 1, 18, 7);
    p.fillStyle(0x6b6a60, 1).fillRect(x - 7, y - 1, 14, 3);
    const tipX = pulled ? x + 9 : x - 9;
    p.lineStyle(3, L.handle, 1).lineBetween(x, y, tipX, y - 12);
    p.fillStyle(pulled ? 0x7dffb0 : L.knob, 1).fillRect(tipX - 2, y - 15, 5, 5);
  }

  /** Przełącznik pod wodą: pulsujący kontur dna — widać, gdzie wynurzy się dźwignia. */
  private drawSubmergedSwitch(p: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, now: number, untilMs: number): void {
    const L = FLOOD_VISUAL.lever;
    const beat = untilMs < 900 ? 0.55 + 0.4 * Math.sin(now / 55) : 0.3 + 0.2 * Math.sin(now / 240);
    p.lineStyle(2, L.glow, beat).strokeRect(x + 2, y + 2, w - 4, h - 4);
    p.fillStyle(L.glow, beat * 0.25).fillRect(x + 4, y + 4, w - 8, h - 8);
    p.fillStyle(L.knob, beat).fillRect(x + w / 2 - 2, y + h / 2 - 2, 4, 4);
  }

  clear(): void {
    this.water.clear();
    this.stones.clear();
    this.props.clear();
  }

  destroy(): void {
    this.water.destroy();
    this.stones.destroy();
    this.props.destroy();
  }
}
