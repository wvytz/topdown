import Phaser from 'phaser';
import type { ItemId } from '@/core/lootTypes';
import type { StatusId } from '@/core/statusIconTypes';
import { STATUS_ICON_VISUAL } from '@/config/statusIconConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { display } from '@/input/DisplayControls';
import { statusBadgeTexture } from '@/effects/statusBadges';
import { heroEffectStatuses, iconRowOffsets, itemStatuses, type HeroAfflictions } from '@/systems/StatusIcons';

export interface HeroOverheadOwner extends Phaser.GameObjects.Sprite {
  readonly health: { readonly value: number; readonly max: number };
  readonly shieldHp: number;
  readonly isDead: boolean;
  readonly heldItems: readonly ItemId[];
  /** Co-op: nad głową jest trójkąt gracza — pasek i ikony stoją nad nim. */
  readonly seatMarked: boolean;
  afflictions(now: number): HeroAfflictions;
}

/**
 * Nad bohaterem (krok 238): pasek zdrowia, nad nim pulsujące efekty, które właśnie na niego działają, a wyżej
 * powiększone, przygaszone ikony statusów z przedmiotów od +3 (krok 239) — od kroku 240 wyłączone (`showItems`).
 * Pasek i ikony wyłącza się w pauzie → „Dźwięk i obraz” (dwa checkboxy).
 */
export function attachHeroOverhead(owner: HeroOverheadOwner): void {
  const scene = owner.scene;
  const { size, gap, hero: H } = STATUS_ICON_VISUAL;
  const bar = scene.add.graphics().setDepth(RENDER_DEPTH.worldText - 0.5);
  const pool: Phaser.GameObjects.Image[] = [];
  let itemsSeen: readonly ItemId[] | null = null;
  let itemIds: readonly StatusId[] = [];

  const sync = () => {
    if (!owner.active) return;
    const now = scene.time.now;
    const { overheadHp, overheadIcons } = display.settings;
    const shown = owner.visible && !owner.isDead;
    const x = Math.round(owner.x);
    let bottom = Math.round(owner.y) - (owner.seatMarked ? H.seatBarAbove : H.barAbove);

    bar.clear();
    if (shown && overheadHp) {
      const left = x - H.barWidth / 2;
      const top = bottom - H.barHeight;
      const ratio = owner.health.max > 0 ? Math.max(0, owner.health.value / owner.health.max) : 0;
      bar.fillStyle(H.barBack, 0.9).fillRect(left - 1, top - 1, H.barWidth + 2, H.barHeight + 2);
      const color = ratio <= H.lowHp ? H.lowHpColor : H.hpColor;
      if (ratio > 0) bar.fillStyle(color, 1).fillRect(left, top, Math.max(1, Math.round(H.barWidth * ratio)), H.barHeight);
      // Krwawa tarcza: błękitna kreska na wierzchu paska.
      const shield = owner.health.max > 0 ? Math.min(1, owner.shieldHp / owner.health.max) : 0;
      if (shield > 0) bar.fillStyle(H.shieldColor, 1).fillRect(left, top, Math.max(1, Math.round(H.barWidth * shield)), 1);
      bottom = top - 2;
    }

    let used = 0;
    const row = (ids: readonly StatusId[], active: boolean, alpha: number, scale: number): void => {
      const side = size * scale;
      for (let start = 0; start < ids.length; start += H.perRow) {
        const part = ids.slice(start, start + H.perRow);
        const offsets = iconRowOffsets(part.length, side, gap);
        part.forEach((id, i) => {
          const key = statusBadgeTexture(scene, id, active);
          const icon = (pool[used] ??= scene.add.image(0, 0, key).setOrigin(0.5, 1).setDepth(RENDER_DEPTH.worldText - 0.5));
          used += 1;
          const left = Math.round(x + offsets[i]! - side / 2);
          icon.setTexture(key).setScale(scale).setPosition(left + side / 2, bottom).setAlpha(alpha).setVisible(true);
        });
        bottom -= side + gap;
      }
    };
    if (shown && overheadIcons) {
      const pulse = H.pulseMin + (1 - H.pulseMin) * Math.abs(Math.sin((now / H.pulseMs) * Math.PI));
      row(heroEffectStatuses(owner.afflictions(now)), true, pulse, 1);
      if (owner.heldItems !== itemsSeen) {
        itemsSeen = owner.heldItems;
        itemIds = itemStatuses(itemsSeen, H.itemMinLevel);
      }
      if (H.showItems) row(itemIds, false, H.itemAlpha, H.itemScale);
    }
    for (let i = used; i < pool.length; i += 1) pool[i]!.setVisible(false);
  };

  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, sync);
  const cleanup = () => {
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, sync);
    bar.destroy();
    for (const icon of pool) icon.destroy();
  };
  owner.once(Phaser.GameObjects.Events.DESTROY, cleanup);
}
