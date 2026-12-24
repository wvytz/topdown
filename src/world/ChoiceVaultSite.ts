import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { CHOICE_VAULT_CONFIG as C, CHOICE_VAULT_VISUAL as V } from '@/config/choiceVaultConfig';
import { ITEM_DEFINITIONS } from '@/config/lootConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { LOOT_ATLAS, LOOT_FRAMES, itemFrames } from '@/config/spriteConfig';
import type { ItemDefinition, ItemId } from '@/core/lootTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import { diag } from '@/diagnostics/DiagnosticsHub';
import type { Party } from '@/entities/Party';
import type { Player } from '@/entities/Player';
import { ChoiceVaultState, pickVaultItems } from '@/systems/ChoiceVault';
import { UiText, uiText } from '@/ui/UiText';

export interface ChoiceVaultDeps {
  readonly scene: Phaser.Scene;
  /** Środek rzędu piedestałów (świat, px). */
  readonly center: Vector2;
  readonly party: Party;
  /** Wspólna pula kandydatów (w co-opie np. suma przydatnych obu bohaterom). */
  readonly pool: readonly ItemDefinition[];
  readonly rng: Rng;
  /** Bohater wziął przedmiot — scena piętra dodaje go do jego zestawu. */
  readonly grantItem: (hero: Player, itemId: ItemId) => void;
  /** Krok 236: czy bohater ma na przedmiot miejsce albo poziom. */
  readonly canTake: (hero: Player, itemId: ItemId) => boolean;
  /** Wszyscy żywi wzięli po jednym; reszta przedmiotów zniknęła. */
  readonly onDone?: () => void;
  /** Bohater prowadzony przez AI (bot-partner): sam bierze losowy wolny przedmiot po chwili, bo nie naciska [E]. */
  readonly isBot?: (hero: Player) => boolean;
  /** Najwyżej tyle px szerokości rzędu (domyślnie z configu). */
  readonly maxWidthPx?: number;
}

interface Pedestal {
  readonly at: Vector2;
  readonly icon: Phaser.GameObjects.Image;
  readonly base: Phaser.GameObjects.Graphics;
  readonly column: Phaser.GameObjects.Image;
  readonly label: UiText;
}

/**
 * Komnata wyboru (krok 223, współdzielony składnik): rząd pięciu piedestałów z różnymi przedmiotami. Każdy bohater
 * bierze dokładnie jeden — stoi przy piedestale i naciska [E]; wzięty piedestał gaśnie i dostaje znacznik P1/P2. Gdy
 * wszyscy żywi wzięli (solo: jeden), reszta znika. Używa jej Zatopiona cysterna po wynurzeniu i biom pułapek.
 * Logika wyboru: `systems/ChoiceVault.ts`; tu tylko rysunek, zasięg i [E].
 */
export class ChoiceVaultSite {
  private readonly state: ChoiceVaultState;
  private readonly pedestals: Pedestal[] = [];
  private readonly title: UiText;
  private readonly prompt: UiText;
  private finished = false;
  private nearIndex: number | null = null;
  private startedAt: number | null = null;

  constructor(private readonly deps: ChoiceVaultDeps) {
    const { scene, center, rng, pool } = deps;
    this.state = new ChoiceVaultState(pickVaultItems(pool, C.count, rng));
    const count = this.state.items.length;
    const width = deps.maxWidthPx ?? C.maxWidthPx;
    const spacing = count > 1 ? Math.min(C.spacingPx, width / (count - 1)) : 0;
    this.title = uiText(scene, center.x, center.y - 44, V.title, { color: V.colors.title, align: 'center' }).setOrigin(0.5, 1).setDepth(RENDER_DEPTH.worldText);
    this.prompt = uiText(scene, center.x, center.y + 34, '', { color: V.colors.prompt, align: 'center' }).setOrigin(0.5, 0).setDepth(RENDER_DEPTH.worldText).setVisible(false);
    this.state.items.forEach((id, i) => {
      const at = { x: center.x + (i - (count - 1) / 2) * spacing, y: center.y };
      const def = ITEM_DEFINITIONS[id];
      const base = scene.add.graphics().setDepth(RENDER_DEPTH.shrine - 0.01);
      const column = scene.add.image(at.x, at.y + V.columnBottomPx, LOOT_ATLAS.key, LOOT_FRAMES.column[0]).setOrigin(0.5, 1).setDepth(RENDER_DEPTH.shrine);
      const icon = scene.add.image(at.x, at.y - V.iconLiftPx, LOOT_ATLAS.key, itemFrames(id, def.kind)[0]).setScale(C.iconScale).setDepth(RENDER_DEPTH.item);
      const label = uiText(scene, at.x, at.y + 16, '', { color: V.colors.taken, align: 'center' }).setOrigin(0.5, 0).setDepth(RENDER_DEPTH.worldText).setVisible(false);
      this.pedestals.push({ at, icon, column, base, label });
      this.drawBase(i, 0);
    });
    diag.note('choice-vault', { items: this.state.items.join(','), heroes: deps.party.members.length });
  }

  /** Ktoś stoi przy wolnym piedestale i może wziąć przedmiot ([E]) — do flagi „można interakcję” w HUD. */
  get canTake(): boolean {
    return !this.finished && this.nearIndex !== null;
  }

  get done(): boolean {
    return this.finished;
  }

  private slotOf(hero: Player): number {
    return this.deps.party.members.indexOf(hero);
  }

  /** Wolne piedestały, z których ten bohater może coś wziąć. */
  private freeFor(hero: Player): number[] {
    return this.state.items.map((_, i) => i).filter((i) => this.state.ownerOf(i) === null && this.deps.canTake(hero, this.state.items[i]!));
  }

  /** Poświata wokół nagrody; po wzięciu gaśnie, a kolumna ciemnieje. */
  private drawBase(index: number, now: number): void {
    const { at, base, column } = this.pedestals[index]!;
    const taken = this.state.ownerOf(index) !== null;
    base.clear();
    if (taken) {
      column.setTint(V.takenTint);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(now / 380 + index);
    base.fillStyle(V.glow, 0.1 + 0.1 * pulse).fillCircle(at.x, at.y - V.iconLiftPx, 15);
  }

  update(now: number, interactPressed: (hero: Player) => boolean): void {
    if (this.finished) return;
    const { party } = this.deps;
    const living = party.living;
    this.nearIndex = null;
    this.startedAt ??= now;
    // Bot-partner nie naciska [E]: po chwili bierze losowy wolny piedestał (jak człowiek, który się rozgląda).
    for (const hero of living) {
      if (!this.deps.isBot?.(hero) || this.state.hasClaimed(this.slotOf(hero)) || now - this.startedAt < C.botDelayMs) continue;
      const free = this.freeFor(hero);
      const pick = free[this.deps.rng.int(0, free.length - 1)];
      if (pick !== undefined && this.state.claim(pick, this.slotOf(hero)) === 'ok') this.take(pick, hero);
    }
    let promptFor: Player | null = null;
    for (const hero of living) {
      if (this.state.hasClaimed(this.slotOf(hero)) || this.deps.isBot?.(hero)) continue;
      let best = -1;
      let bestDist: number = C.takeRadiusPx;
      this.pedestals.forEach((p, i) => {
        if (this.state.ownerOf(i) !== null) return;
        const d = Math.hypot(hero.x - p.at.x, hero.y - (p.at.y + 6));
        if (d <= bestDist) {
          bestDist = d;
          best = i;
        }
      });
      if (best < 0) continue;
      this.nearIndex = best;
      promptFor = hero;
      if (interactPressed(hero) && this.deps.canTake(hero, this.state.items[best]!) && this.state.claim(best, this.slotOf(hero)) === 'ok') this.take(best, hero);
    }
    if (this.finished) return;
    if (this.nearIndex !== null && promptFor) {
      const id = this.state.items[this.nearIndex]!;
      const def = ITEM_DEFINITIONS[id];
      const p = this.pedestals[this.nearIndex]!;
      const text = this.deps.canTake(promptFor, id) ? V.prompt(def.name, def.effect) : V.noRoom(def.name);
      this.prompt.setText(text).setPosition(p.at.x, p.at.y + 34).setVisible(true);
    } else {
      this.prompt.setVisible(false);
    }
    this.pedestals.forEach((_, i) => this.drawBase(i, now));
    // Bohaterowie, którzy wzięli, nie blokują reszty: koniec, gdy wszyscy żywi mają swój przedmiot.
    // Kto nie ma na żaden wolny przedmiot miejsca, nie trzyma komnaty otwartej.
    if (this.state.isDone(living.filter((h) => this.freeFor(h).length > 0).map((h) => this.slotOf(h)))) this.finish();
  }

  private take(index: number, hero: Player): void {
    const p = this.pedestals[index]!;
    const slot = this.slotOf(hero);
    this.deps.grantItem(hero, this.state.items[index]!);
    sound.play(SoundCue.ItemPickup, hero);
    p.icon.setAlpha(0.35);
    p.label.setText(V.taken(`P${slot + 1}`)).setVisible(this.deps.party.members.length > 1);
    this.drawBase(index, 0);
    diag.note('choice-vault-take', { item: this.state.items[index]!, slot });
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.prompt.setVisible(false);
    const { scene } = this.deps;
    this.pedestals.forEach((p, i) => {
      const keep = this.state.ownerOf(i) !== null;
      // Reszta przedmiotów rozwiewa się; wzięte gasną razem z podpisem.
      scene.tweens.add({ targets: [p.icon, p.label], alpha: 0, duration: keep ? 500 : 700, onComplete: () => { p.icon.destroy(); p.label.destroy(); } });
      scene.tweens.add({ targets: [p.base, p.column], alpha: 0, duration: 800, onComplete: () => { p.base.destroy(); p.column.destroy(); } });
    });
    scene.tweens.add({ targets: this.title, alpha: 0, duration: 800, onComplete: () => { this.title.destroy(); this.prompt.destroy(); } });
    this.deps.onDone?.();
  }
}
