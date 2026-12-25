import Phaser from 'phaser';
import { uiText } from '@/ui/UiText';
import { EliteAffix } from '@/core/combatTypes';
import { COOP_CONFIG, TWIN_SHIELD_VISUAL } from '@/config/coopConfig';
import { ELITE_CONFIG } from '@/config/eliteConfig';
import { ELITE_VISUAL, SHIELD_ARC_VISUAL } from '@/config/spriteConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { eliteTitle } from '@/systems/Elites';
import type { EnemyStatusRow } from '@/systems/StatusIcons';
import { iconRowOffsets } from '@/systems/StatusIcons';
import { STATUS_ICON_VISUAL } from '@/config/statusIconConfig';
import { statusBadgeTexture } from '@/effects/statusBadges';
import { pixelEllipse } from '@/systems/lighting';
import { LIGHT_VISIBILITY_KEY } from '@/effects/EnemyVisibility';

export interface EliteMarkerOwner extends Phaser.GameObjects.Sprite {
  readonly radius: number;
  /** Kąt tarczy (radiany) albo null, gdy elita jej nie ma. */
  readonly shieldAngle: number | null;
  /** Para tarcz (krok 249): kto ją trzyma; null — nie ma jej albo rozbita. */
  twinShield(now: number): { readonly hold: { readonly seat: number; readonly angle: number } | null } | null;
}

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Pierścień z pikseli (obwódka elipsy o grubości `thickness`), biały — barwi go tint. */
function ringTexture(scene: Phaser.Scene, size: number, thickness: number): string {
  const key = `tex-elite-ring-${size}-${thickness}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, size, size);
  const ctx = texture?.getContext();
  if (!texture || !ctx) throw new Error('EliteMarker: nie udało się utworzyć tekstury pierścienia.');
  const outer = pixelEllipse(size, size);
  const innerSize = size - thickness * 2;
  const inner = pixelEllipse(innerSize, innerSize);
  const image = ctx.createImageData(size, size);
  outer.forEach((inside, i) => {
    const x = i % size;
    const y = Math.floor(i / size);
    const ix = x - thickness;
    const iy = y - thickness;
    const inInner = ix >= 0 && iy >= 0 && ix < innerSize && iy < innerSize && inner[iy * innerSize + ix] === 1;
    const on = inside === 1 && !inInner;
    image.data.set([255, 255, 255, on ? 255 : 0], i * 4);
  });
  ctx.putImageData(image, 0, 0);
  texture.refresh();
  return key;
}

/**
 * Para tarcz (krok 249): dwie połówki naprzeciw siebie. Wolne krążą; trzymane stają — ta od strony trzymającego
 * świeci jego barwą, a po drugiej stronie mruga strzałka w barwie partnera („uderz tu”).
 */
function drawTwinShields(g: Phaser.GameObjects.Graphics, owner: EliteMarkerOwner, alpha: number, now: number): void {
  const state = owner.twinShield(now);
  if (!state || alpha <= 0) return;
  const v = TWIN_SHIELD_VISUAL;
  const r = owner.radius + v.gap;
  const half = (v.arcDeg * Math.PI) / 360;
  const hold = state.hold;
  const base = hold ? hold.angle : (now / 1000) * ((v.spinDegPerSec * Math.PI) / 180);
  const colors = COOP_CONFIG.seatMarker.colors;
  const shield = (angle: number, color: number, a: number): void => {
    // Ciemny obrys pod spodem — tarcza czytelna na jasnym piaskowcu.
    for (const [width, tint, mult] of [[v.width + 2, 0x1b1a22, 0.8], [v.width, color, 1]] as const) {
      g.lineStyle(width, tint, a * mult * alpha).beginPath();
      g.arc(owner.x, owner.y, r, angle - half, angle + half);
      g.strokePath();
    }
  };
  if (!hold) {
    shield(base, v.idleColor, 1);
    shield(base + Math.PI, v.idleColor, 1);
    return;
  }
  const holder = colors[hold.seat] ?? v.idleColor;
  const partner = colors[1 - hold.seat] ?? v.idleColor;
  shield(base, holder, 1);
  shield(base + Math.PI, v.idleColor, 0.35);
  if (Math.floor(now / v.blinkMs) % 2 === 0) return;
  // Strzałka po przeciwnej stronie, grotem do elity.
  const out = base + Math.PI;
  const dx = Math.cos(out);
  const dy = Math.sin(out);
  const tip = { x: owner.x + dx * (r + 4), y: owner.y + dy * (r + 4) };
  const back = { x: owner.x + dx * (r + 13), y: owner.y + dy * (r + 13) };
  g.fillStyle(partner, alpha).lineStyle(1, 0x1b1a22, alpha);
  const points = [
    { x: tip.x, y: tip.y },
    { x: back.x - dy * 7, y: back.y + dx * 7 },
    { x: back.x + dy * 7, y: back.y - dx * 7 },
  ];
  g.fillPoints(points, true);
  g.strokePoints(points, true);
}

/**
 * Oznaczenie elity (krok 42): pulsujący pierścień w kolorze cechy pod stopami, nazwa cech nad głową
 * i łuk tarczy u Tarczownika. Krok 238: nad nazwą rząd ikon statusów (najpierw cechy z napisu, potem reszta
 * umiejętności). Wszystko gaśnie razem z wrogiem w mroku (alfa widoczności z kroku 30).
 */
export function attachEliteMarker(owner: EliteMarkerOwner, affixes: readonly EliteAffix[], statuses: EnemyStatusRow): void {
  const scene = owner.scene;
  const { ringGap, ringThickness, ringAlpha, pulseMs, labelOffset } = ELITE_VISUAL;
  const colors = affixes.map((a) => ELITE_CONFIG.affixes[a].color);
  const size = (owner.radius + ringGap) * 2;
  const ring = scene.add
    .image(owner.x, owner.y, ringTexture(scene, size, ringThickness))
    .setDepth(RENDER_DEPTH.groundFlash)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(colors[0]!);
  const label = uiText(scene, owner.x, owner.y, eliteTitle(affixes, ELITE_CONFIG), { color: hex(colors[0]!) })
    .setOrigin(0.5, 1)
    .setDepth(RENDER_DEPTH.worldText);
  const { size: iconSize, gap, groupGap } = STATUS_ICON_VISUAL;
  const ids = [...statuses.traits, ...statuses.innate];
  const offsets = iconRowOffsets(ids.length, iconSize, gap, statuses.traits.length, groupGap);
  const icons = ids.map((id) => scene.add.image(owner.x, owner.y, statusBadgeTexture(scene, id)).setOrigin(0.5, 1).setDepth(RENDER_DEPTH.worldText));
  const arc = owner.shieldAngle !== null ? scene.add.graphics().setDepth(RENDER_DEPTH.telegraph) : null;
  const twin = affixes.includes(EliteAffix.TwinShield) ? scene.add.graphics().setDepth(RENDER_DEPTH.telegraph) : null;

  const sync = () => {
    const now = scene.time.now;
    const visibility = (owner.getData(LIGHT_VISIBILITY_KEY) as number | undefined) ?? 1;
    const alpha = owner.visible ? visibility : 0;
    // Kilka cech: pierścień zmienia kolor co puls (skokowo, bez mieszania barw).
    const pulse = Math.floor(now / pulseMs);
    ring.setTint(colors[pulse % colors.length]!);
    const breath = 0.75 + 0.25 * Math.sin((now / pulseMs) * Math.PI);
    ring.setPosition(Math.round(owner.x), Math.round(owner.y + owner.radius * 0.4)).setAlpha(alpha * ringAlpha * breath);
    const labelBottom = Math.round(owner.y - owner.radius - labelOffset);
    label.setPosition(Math.round(owner.x), labelBottom).setAlpha(alpha);
    const iconBottom = labelBottom - Math.ceil(label.height) - gap;
    // Lewa krawędź z całych pikseli — ikony o nieparzystej szerokości nie rozmywają się.
    icons.forEach((icon, i) => icon.setPosition(Math.round(owner.x + offsets[i]! - iconSize / 2) + iconSize / 2, iconBottom).setAlpha(alpha));
    if (arc) {
      arc.clear();
      const angle = owner.shieldAngle;
      if (angle !== null && alpha > 0) {
        const half = (ELITE_CONFIG.shield.arcDeg * Math.PI) / 360;
        arc.lineStyle(SHIELD_ARC_VISUAL.width, ELITE_CONFIG.affixes.shielded.color, SHIELD_ARC_VISUAL.alpha * 1.4 * alpha).beginPath();
        arc.arc(owner.x, owner.y, owner.radius + SHIELD_ARC_VISUAL.gap, angle - half, angle + half);
        arc.strokePath();
      }
    }
    if (twin) drawTwinShields(twin.clear(), owner, alpha, now);
  };
  sync();
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, sync);
  owner.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, sync);
    ring.destroy();
    label.destroy();
    for (const icon of icons) icon.destroy();
    arc?.destroy();
    twin?.destroy();
  });
}
