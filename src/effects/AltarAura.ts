import type Phaser from 'phaser';
import { ALTAR_AURA_CONFIG, ALTAR_AURA_VISUAL } from '@/config/altarAuraConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import { altarAuraFrame } from '@/systems/AltarAura';

/** Jak długo po `finish` obwódka jeszcze gaśnie (ms) i jak mocny jest wybuch pożegnalny względem zwykłego. */
const FADE_MS = 900;
const FINAL_BURST_SCALE = 1.35;
/** Phaser.BlendModes.ADD (import typu nie niesie wartości). */
const BLEND_ADD = 1;

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Aura ołtarza zabójczej próby (krok 204): ciemna obwódka wokół ołtarza, z której unosi się chłodna, fioletowa energia.
 * Co kilka sekund energia się zbiera (obwódka się zwęża i jaśnieje), po czym wybucha pierścieniem, promieniami i
 * iskrami — „mityczna” energia, która nikogo nie rani (czysta ozdoba; barwa celowo inna niż czerwień kary).
 * Rysowana w kodzie jak reszta oprawy prób; stan to tylko czas, rysunek liczy `systems/AltarAura`.
 */
export class AltarAura {
  private readonly rim: Phaser.GameObjects.Graphics;
  private readonly energy: Phaser.GameObjects.Graphics;
  private finishedAt: number | null = null;

  /** `at` — środek ołtarza (świat); `phaseMs` przesuwa cykl, żeby ołtarze nie wybuchały równo. */
  constructor(
    scene: Phaser.Scene,
    private readonly at: Vector2,
    private readonly phaseMs = 0,
    depth = RENDER_DEPTH.crusher - 0.3,
  ) {
    this.rim = scene.add.graphics().setDepth(depth);
    this.energy = scene.add.graphics().setDepth(depth + 0.2).setBlendMode(BLEND_ADD);
  }

  /** Ołtarz uruchomiony: ostatni, większy wybuch, potem obwódka gaśnie. */
  finish(now: number): void {
    if (this.finishedAt === null) this.finishedAt = now;
  }

  update(now: number): void {
    const V = ALTAR_AURA_VISUAL;
    const C = ALTAR_AURA_CONFIG;
    const rim = this.rim.clear();
    const energy = this.energy.clear();
    const x = Math.round(this.at.x);
    const y = Math.round(this.at.y) + 6;

    let fade = 1;
    let charge = 0;
    let burst = -1;
    let burstScale = 1;
    if (this.finishedAt !== null) {
      const since = now - this.finishedAt;
      fade = Math.max(0, 1 - since / FADE_MS);
      burst = since < C.burstMs ? since / C.burstMs : -1;
      burstScale = FINAL_BURST_SCALE;
      if (fade <= 0 && burst < 0) return;
    } else {
      const frame = altarAuraFrame(now, C, this.phaseMs);
      charge = frame.charge;
      burst = frame.burst;
    }

    // Obwódka: ciemny pierścień z fioletową krawędzią i ząbkami; w ładowaniu kurczy się i jaśnieje.
    const squeeze = 1 - 0.2 * charge;
    const rx = V.rim.rx * squeeze;
    const ry = V.rim.ry * squeeze;
    rim.fillStyle(V.rim.dark, 0.35 * fade).fillEllipse(x, y, rx * 2, ry * 2);
    rim.lineStyle(V.rim.thickness, V.rim.dark, 0.85 * fade).strokeEllipse(x, y, rx * 2, ry * 2);
    rim.lineStyle(1, charge > 0 ? V.energy.violet : V.rim.edge, (0.55 + 0.4 * charge) * fade).strokeEllipse(x, y, rx * 2 + 3, ry * 2 + 3);
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const flicker = 0.5 + 0.5 * Math.sin(now / 170 + i * 1.9);
      const len = 2 + flicker * 3 + charge * 2;
      const px = x + Math.cos(angle) * (rx + 3);
      const py = y + Math.sin(angle) * (ry + 3);
      rim.lineStyle(1, V.rim.dark, 0.8 * fade).lineBetween(px, py, px + Math.cos(angle) * len, py + Math.sin(angle) * len * 0.5);
    }

    const colors = [V.energy.violet, V.energy.cyan, V.energy.gold];
    // Smugi energii: unoszą się z obwódki ku górze i lekko do środka, gasną na szczycie.
    for (let i = 0; i < V.wisps.count; i++) {
      const p = (now / V.wisps.lifeMs + hash(i) * 3) % 1;
      const angle = hash(i + 40) * Math.PI * 2;
      const wx = x + Math.cos(angle) * rx * (1 - p * 0.35);
      const wy = y + Math.sin(angle) * ry * (1 - p * 0.35) - p * V.wisps.rise;
      const alpha = Math.sin(Math.PI * p) * (0.55 + 0.35 * charge) * fade;
      energy.fillStyle(colors[i % 3]!, alpha).fillRect(Math.round(wx), Math.round(wy), p < 0.5 ? 2 : 1, p < 0.5 ? 3 : 2);
    }

    if (charge > 0) {
      // Zbieranie: rdzeń rośnie, a drobiny lecą do środka.
      energy.fillStyle(V.energy.violet, 0.3 * charge * fade).fillEllipse(x, y - 3, 26 * charge + 6, 12 * charge + 3);
      energy.fillStyle(V.energy.core, 0.5 * charge * fade).fillEllipse(x, y - 3, 10 * charge, 5 * charge);
      for (let i = 0; i < 8; i++) {
        const angle = hash(i + 7) * Math.PI * 2;
        const r = (1 - charge) * (V.burst.radius * 0.55) + 6;
        energy.fillStyle(colors[i % 3]!, 0.8 * charge * fade).fillRect(Math.round(x + Math.cos(angle) * r), Math.round(y - 3 + Math.sin(angle) * r * 0.5), 2, 2);
      }
    }

    if (burst >= 0) {
      const R = V.burst.radius * burstScale;
      const eased = 1 - (1 - burst) * (1 - burst);
      const radius = R * eased;
      const alpha = Math.pow(1 - burst, 1.4);
      // Jasny błysk w centrum, pierścień fali i promienie.
      if (burst < 0.25) energy.fillStyle(V.energy.core, (1 - burst / 0.25) * 0.7).fillEllipse(x, y - 3, 36 * burstScale, 16 * burstScale);
      energy.lineStyle(3, V.energy.violet, alpha * 0.8).strokeEllipse(x, y - 3, radius * 2, radius * 0.9);
      energy.lineStyle(1, V.energy.cyan, alpha).strokeEllipse(x, y - 3, radius * 1.7, radius * 0.75);
      for (let i = 0; i < V.burst.rays; i++) {
        const angle = (i / V.burst.rays) * Math.PI * 2 + hash(i) * 0.2;
        const inner = radius * 0.55;
        energy
          .lineStyle(1, i % 2 === 0 ? V.energy.gold : V.energy.core, alpha * 0.85)
          .lineBetween(x + Math.cos(angle) * inner, y - 3 + Math.sin(angle) * inner * 0.45, x + Math.cos(angle) * radius, y - 3 + Math.sin(angle) * radius * 0.45);
      }
      for (let i = 0; i < V.burst.sparks; i++) {
        const angle = hash(i + 90) * Math.PI * 2;
        const reach = radius * (0.5 + 0.5 * hash(i + 130));
        const lift = burst * 14 * hash(i + 170);
        energy
          .fillStyle(i % 2 === 0 ? V.energy.gold : V.energy.core, alpha)
          .fillRect(Math.round(x + Math.cos(angle) * reach), Math.round(y - 3 + Math.sin(angle) * reach * 0.45 - lift), 2, 2);
      }
    }
  }

  destroy(): void {
    this.rim.destroy();
    this.energy.destroy();
  }
}
