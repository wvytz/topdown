import type Phaser from 'phaser';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { FLOOD_CONFIG, FLOOD_VISUAL } from '@/config/floodConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import type { FloodLayout, FloodPlate, FloodState } from '@/systems/Flood';
import { FloodPhase, tileRing } from '@/systems/Flood';

/** O ile ms przed zalaniem kafla woda zaczyna go zalewać (płynne podejście fali). */
const LEAD_MS = 360;

/**
 * Widok Zalewanej komnaty (kroki 198, 204, 207): pokój to wielki lej — tarasy schodzą ku otworowi pośrodku, z którego
 * wypływa woda — a po wygranej ocalała płyta zjeżdża w otwór. Trujące rozlewisko i kamienne płyty wypiętrzone nad posadzką (ściana
 * boczna, cień). Płyta, której pora utonąć, zapowiada się: pęka, drży i zalewa ją zielony nacieg od brzegów; po
 * zatonięciu opada, a pod wodą zostaje jej ciemny obrys. Na płycie startowej stoi ołtarz-czaszka. Wszystko rysowane
 * w kodzie. Tylko rysuje; zasady liczy `systems/Flood`.
 */
export class FloodView {
  private readonly funnel: Phaser.GameObjects.Graphics;
  private readonly pit: Phaser.GameObjects.Graphics;
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly stones: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Graphics;
  private readonly sunkAt = new Map<number, number>();

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata. */
  constructor(
    scene: Phaser.Scene,
    private readonly origin: Vector2,
    private readonly layout: FloodLayout,
  ) {
    this.funnel = scene.add.graphics().setDepth(RENDER_DEPTH.floorHazard + 0.05);
    this.pit = scene.add.graphics().setDepth(RENDER_DEPTH.floorHazard + 0.1);
    this.water = scene.add.graphics().setDepth(RENDER_DEPTH.floorHazard + 0.2);
    this.stones = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.4);
    this.props = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
    this.drawFunnel();
  }

  /** Tarasy leja: kafle ciemnieją ku otworowi, a między pierścieniami leży cień „stopnia” z jasną krawędzią. Rysowane raz. */
  private drawFunnel(): void {
    const { layout } = this;
    const T = layout.tilePx;
    const g = this.funnel.clear();
    const max = Math.max(1, layout.ringCount - 1);
    const sides: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let ty = 0; ty < layout.heightTiles; ty++) {
      for (let tx = 0; tx < layout.widthTiles; tx++) {
        const r = tileRing(layout, tx, ty);
        const depth = 1 - r / max;
        const x = Math.round(this.origin.x + tx * T);
        const y = Math.round(this.origin.y + ty * T);
        g.fillStyle(0x07090d, 0.05 + 0.5 * Math.pow(depth, 1.3)).fillRect(x, y, T, T);
        if (r === 0) g.fillStyle(0x010203, 0.55).fillRect(x, y, T, T);
        for (const [dx, dy] of sides) {
          const nx = tx + dx;
          const ny = ty + dy;
          if (nx < 0 || ny < 0 || nx >= layout.widthTiles || ny >= layout.heightTiles || tileRing(layout, nx, ny) <= r) continue;
          // Ściana stopnia (cień po stronie niższego tarasu) i jasna krawędź na wyższym.
          const riser = r === 0 ? 7 : 4;
          const shade = r === 0 ? 0.7 : 0.38;
          if (dx === 1) g.fillStyle(0x000000, shade).fillRect(x + T - riser, y, riser, T);
          else if (dx === -1) g.fillStyle(0x000000, shade).fillRect(x, y, riser, T);
          else if (dy === 1) g.fillStyle(0x000000, shade).fillRect(x, y + T - riser, T, riser);
          else g.fillStyle(0x000000, shade).fillRect(x, y, T, riser);
          const lip = 0.2 + 0.1 * depth;
          if (dx === 1) g.fillStyle(0xd7dac6, lip).fillRect(x + T, y, 1, T);
          else if (dx === -1) g.fillStyle(0xd7dac6, lip).fillRect(x - 1, y, 1, T);
          else if (dy === 1) g.fillStyle(0xd7dac6, lip).fillRect(x, y + T, T, 1);
          else g.fillStyle(0xd7dac6, lip).fillRect(x, y - 1, T, 1);
        }
      }
    }
  }

  /** Środek pokoju (świat) — tam jest otwór. */
  private get center(): Vector2 {
    return { x: this.origin.x + (this.layout.widthTiles * this.layout.tilePx) / 2, y: this.origin.y + (this.layout.heightTiles * this.layout.tilePx) / 2 };
  }

  /** Otwór przed wodą: ciemna toń z zielonym żarem, który narasta przed uruchomieniem (grzmot) i słabnie, gdy woda wypływa. */
  private drawPit(state: FloodState, now: number): void {
    const g = this.pit.clear();
    if (state.risen || state.phase === FloodPhase.Win) return;
    const c = this.center;
    const windup = state.phase === FloodPhase.Windup;
    const beat = windup ? 0.3 + 0.25 * Math.sin(now / 65) : 0.1 + 0.07 * Math.sin(now / 520);
    const W = FLOOD_VISUAL.water;
    g.fillStyle(W.foam, beat * 0.6).fillEllipse(c.x, c.y, 70, 46);
    g.fillStyle(W.glint, beat).fillEllipse(c.x, c.y, 34, 22);
    if (windup) {
      for (let i = 0; i < 8; i++) {
        const p = (now / 500 + i * 0.173) % 1;
        const a = i * 2.4;
        g.fillStyle(W.foam, 0.7 * (1 - p)).fillRect(Math.round(c.x + Math.cos(a) * 10 * (1 + p)), Math.round(c.y - p * 20 + Math.sin(a) * 4), 2, 2);
      }
    }
  }

  /** Płyta utonęła: opada jeszcze chwilę, potem zostaje po niej obrys pod wodą. */
  sink(plate: number, now: number): void {
    this.sunkAt.set(plate, now);
  }

  draw(state: FloodState, now: number): void {
    const { layout } = this;
    const T = layout.tilePx;
    const W = FLOOD_VISUAL.water;
    const water = this.water.clear();
    const risen = state.phase !== FloodPhase.Idle && state.phase !== FloodPhase.Windup;

    if (risen) {
      const wet = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < layout.widthTiles && ty < layout.heightTiles && state.tileFlooded(tx, ty, now);
      for (let ty = 0; ty < layout.heightTiles; ty++) {
        for (let tx = 0; tx < layout.widthTiles; tx++) {
          const ring = tileRing(layout, tx, ty);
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
          // Pianka na granicy z suchą posadzką.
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
    if (risen) {
      // Gejzer w otworze: przez pierwsze pierścienie woda tryska z środka (bąble i pianka unoszą się z otworu).
      const since = now - state.risesAt;
      const life = FLOOD_CONFIG.timing.ringMs * 3;
      if (since < life) {
        const c = this.center;
        const k = 1 - since / life;
        for (let i = 0; i < 16; i++) {
          const p = (now / 420 + i * 0.137) % 1;
          const a = i * 2.39996;
          const reach = 8 + p * 30 * (0.5 + k);
          water.fillStyle(i % 3 === 0 ? W.glint : W.foam, 0.8 * k * (1 - p)).fillRect(Math.round(c.x + Math.cos(a) * reach), Math.round(c.y + Math.sin(a) * reach * 0.6 - p * 16 * k), 2, 3);
        }
      }
    }
    this.drawPit(state, now);

    this.drawPlates(state, now, risen);
  }

  private drawPlates(state: FloodState, now: number, risen: boolean): void {
    const g = this.stones.clear();
    const p = this.props.clear();
    const water = this.water;
    const R = FLOOD_VISUAL.raise;
    for (const plate of this.layout.plates) {
      const x = Math.round(this.origin.x + plate.x);
      const y = Math.round(this.origin.y + plate.y);
      const sunk = this.sunkAt.get(plate.id);
      if (state.phase === FloodPhase.Win && plate.id === this.layout.survivorId) {
        this.drawDescent(g, x, y, plate, state.descent(now), now);
        continue;
      }
      if (!state.standable(plate.id, now)) {
        // Utonęła: przez chwilę opada pod taflę, potem zostaje ciemny obrys (pod wodą widać, gdzie była).
        const progress = sunk === undefined ? 1 : Math.min(1, (now - sunk) / R.sinkMs);
        if (progress < 1) this.drawSlab(g, x, y + Math.round(progress * R.height * 1.5), plate, 1 - progress * 0.75, 0, 0);
        water.fillStyle(0x0c2616, 0.28 * progress).fillRect(x, y, plate.w, plate.h);
        water.lineStyle(1, FLOOD_VISUAL.water.foam, 0.22 * progress).strokeRect(x + 0.5, y + 0.5, plate.w - 1, plate.h - 1);
        continue;
      }
      const warn = state.warning(plate.id, now);
      // Zapowiadana płyta drży coraz mocniej.
      const shake = warn > 0.5 ? (Math.floor(now / 55) % 2 === 0 ? 1 : -1) * Math.round(warn * 2) : 0;
      this.drawSlab(g, x + shake, y, plate, 1, warn, now);
      if (plate.id === this.layout.startId) this.drawAltar(p, x + plate.w / 2, y + plate.h / 2, now, risen);
    }
    this.drawBridges(g, state, now);
  }

  /**
   * Zjazd ocalałej płyty w otwór (krok 207): wokół płyty rozwiera się ciemny szyb, płyta maleje i ciemnieje, jakby jechała
   * w dół, a na koniec gaśnie w czerni; kamera w tym czasie ciemnieje (scena).
   */
  private drawDescent(g: Phaser.GameObjects.Graphics, x: number, y: number, plate: FloodPlate, p: number, now: number): void {
    const R = FLOOD_VISUAL.raise;
    const grow = Math.min(1, p * 2.5);
    g.fillStyle(0x020304, 0.9 * grow).fillRect(x - 6 * grow, y - 6 * grow, plate.w + 12 * grow, plate.h + 12 * grow + R.height * 0.4);
    g.lineStyle(2, FLOOD_VISUAL.stone.edge, 0.5 * grow).strokeRect(x - 6 * grow, y - 6 * grow, plate.w + 12 * grow, plate.h + 12 * grow + R.height * 0.4);
    const scale = 1 - 0.38 * p;
    const w = plate.w * scale;
    const h = plate.h * scale;
    const fade = 1 - 0.9 * Math.max(0, (p - 0.45) / 0.55);
    const dx = (plate.w - w) / 2;
    const dy = (plate.h - h) / 2 + p * R.height;
    this.drawSlab(g, x + dx, y + dy, { ...plate, w, h }, fade, p * 0.6, now);
    // Poświata szybu: z dołu bije chłodne światło windy.
    g.fillStyle(FLOOD_VISUAL.water.glint, 0.12 * grow * (1 - p * 0.5)).fillRect(x - 3, y - 3, plate.w + 6, plate.h + 6);
  }

  /** Mostki: wąski pas kamienia na poziomie płyt, ze ścianą pod spodem; znikają razem z płytą, którą łączą. */
  private drawBridges(g: Phaser.GameObjects.Graphics, state: FloodState, now: number): void {
    const B = FLOOD_VISUAL.bridge;
    const R = FLOOD_VISUAL.raise;
    for (const bridge of this.layout.bridges) {
      if (!state.bridgeStanding(bridge, now)) continue;
      const x = Math.round(this.origin.x + bridge.x);
      const y = Math.round(this.origin.y + bridge.y);
      const warn = Math.max(state.warning(bridge.a, now), state.warning(bridge.b, now));
      const shade = 1 - warn * 0.2;
      const shadeOf = (color: number): number => (Math.round(((color >> 16) & 255) * shade) << 16) | (Math.round(((color >> 8) & 255) * shade) << 8) | Math.round((color & 255) * shade);
      // Cień na wodzie i ściana boczna (tylko u mostków poziomych widać ją pod pasem).
      g.fillStyle(0x000000, 0.22).fillRect(x - 1, y + 4, bridge.w + 2, bridge.h + 3);
      if (bridge.w > bridge.h) g.fillStyle(FLOOD_VISUAL.stone.sideLow, 1).fillRect(x, y + bridge.h, bridge.w, Math.min(R.height, 6));
      g.fillStyle(shadeOf(B.top), 1).fillRect(x, y, bridge.w, bridge.h);
      g.fillStyle(B.edge, 0.7).fillRect(x, y, bridge.w, 1);
      g.fillStyle(B.rim, 0.5).fillRect(x, y + bridge.h - 1, bridge.w, 1);
      if (warn > 0) g.fillStyle(FLOOD_VISUAL.stone.seep, 0.35 * warn).fillRect(x, y, bridge.w, bridge.h);
    }
  }

  /** Płyta: cień na wodzie, ściana boczna (wypiętrzenie, z linią wody), wierzch ze skosami, spoiny i mech. */
  private drawSlab(g: Phaser.GameObjects.Graphics, x: number, y: number, plate: FloodPlate, alpha: number, warn: number, now: number): void {
    const S = FLOOD_VISUAL.stone;
    const R = FLOOD_VISUAL.raise;
    const W = FLOOD_VISUAL.water;
    const { w, h } = plate;
    const H = R.height;
    const darker = (color: number, k: number): number => (Math.round(((color >> 16) & 255) * k) << 16) | (Math.round(((color >> 8) & 255) * k) << 8) | Math.round((color & 255) * k);
    const k = 1 - warn * 0.15;
    // Cień rzucony na wodę: trzy warstwy, im dalej od płyty, tym słabszy — płyta „wisi” nad taflą.
    g.fillStyle(0x000000, 0.14 * alpha).fillRect(x - 5, y + H - 3, w + 10, h + 8);
    g.fillStyle(0x000000, 0.18 * alpha).fillRect(x - 3, y + H - 1, w + 6, h + 4);
    g.fillStyle(0x000000, 0.24 * alpha).fillRect(x - 1, y + H, w + 2, h + 1);
    // Ściana boczna: górna połowa jaśniejsza, dolna przy wodzie ciemna, zielone odbicie i pianka na linii wody.
    const half = Math.round(H / 2);
    g.fillStyle(darker(S.side, k), alpha).fillRect(x, y + h - 2, w, half + 2);
    g.fillStyle(darker(S.sideLow, k), alpha).fillRect(x, y + h + half, w, H - half);
    g.fillStyle(0x000000, 0.18 * alpha).fillRect(x, y + h + half - 1, w, 1);
    g.fillStyle(W.mid, 0.55 * alpha).fillRect(x, y + h + H - 3, w, 3);
    g.fillStyle(W.foam, 0.55 * alpha).fillRect(x - 1, y + h + H - 1, w + 2, 1);
    for (let i = 0; i < 3; i++) g.fillStyle(0x000000, 0.14 * alpha).fillRect(x + 8 + i * Math.floor(w / 3), y + h, 1, H - 1);
    // Wierzch: jasny kamień ze skosami (światło z lewej-góry) i ciemniejszą krawędzią zwróconą ku wodzie.
    g.fillStyle(darker(S.top, k), alpha).fillRect(x, y, w, h);
    g.fillStyle(S.edge, 0.75 * alpha).fillRect(x, y, w, 2).fillRect(x, y, 2, h);
    g.fillStyle(S.crack, 0.6 * alpha).fillRect(x + w - 2, y, 2, h).fillRect(x, y + h - 2, w, 2);
    // Spoiny płyt (stały wzór na płytę, bez losowania w klatce) i drobne plamy mchu.
    g.fillStyle(S.crack, 0.28 * alpha).fillRect(x + Math.floor(w / 2), y + 3, 1, h - 6).fillRect(x + 3, y + Math.floor(h / 2), w - 6, 1);
    for (let i = 0; i < 4; i++) {
      const mx = x + 4 + ((plate.id * 19 + i * 23) % (w - 10));
      const my = y + 4 + ((plate.id * 11 + i * 29) % (h - 10));
      g.fillStyle(S.mossy, 0.35 * alpha).fillRect(mx, my, 3, 2);
    }
    if (warn <= 0) return;
    // Pęknięcia przybywają z zapowiedzią.
    const n = 2 + Math.floor(warn * 7);
    g.lineStyle(1, S.crack, 0.9 * alpha);
    for (let i = 0; i < n; i++) {
      const sx = x + 5 + ((plate.id * 13 + i * 17) % (w - 10));
      const sy = y + 4 + ((plate.id * 7 + i * 11) % (h - 10));
      g.lineBetween(sx, sy, sx + ((i % 2) * 2 - 1) * (4 + i), sy + 5 + i);
    }
    // Nacieg: zielona woda wlewa się od brzegów ku środkowi i pulsuje, im bliżej zatonięcia.
    const seep = Math.round(warn * Math.min(w, h) * 0.34);
    const pulse = 0.55 + 0.45 * Math.sin(now / (130 - 70 * warn));
    g.fillStyle(S.seep, (0.22 + 0.4 * warn) * pulse * alpha)
      .fillRect(x, y, w, seep)
      .fillRect(x, y + h - seep, w, seep)
      .fillRect(x, y + seep, seep, h - seep * 2)
      .fillRect(x + w - seep, y + seep, seep, h - seep * 2);
    g.lineStyle(2, S.seep, (0.35 + 0.5 * warn) * pulse * alpha).strokeRect(x + 1, y + 1, w - 2, h - 2);
    // Bąble wydobywające się z płyty.
    for (let i = 0; i < 3; i++) {
      const b = (now / 700 + i * 0.37 + plate.id * 0.11) % 1;
      g.fillStyle(FLOOD_VISUAL.water.foam, 0.6 * warn * (1 - b)).fillRect(x + 8 + ((i * 21 + plate.id * 5) % (w - 16)), y + h - 6 - Math.round(b * 20), 2, 2);
    }
  }

  /** Ołtarz-czaszka na płycie startowej (czerwona poświata do uruchomienia, potem tylko kamień). */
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

  clear(): void {
    this.funnel.clear();
    this.pit.clear();
    this.water.clear();
    this.stones.clear();
    this.props.clear();
  }

  /** Koniec próby: woda, płyty i mostki znikają, lej z otworem zostaje jako wystrój pokoju. */
  destroy(): void {
    this.pit.clear();
    this.pit.destroy();
    this.water.destroy();
    this.stones.destroy();
    this.props.destroy();
  }
}
