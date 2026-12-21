import Phaser from 'phaser';
import { CAMERA_CONFIG } from '@/config/gameConfig';
import { DASH_TRAVEL_CONFIG } from '@/config/dashTravelConfig';
import { settleFromSearch } from '@/systems/DashSettle';
import { DASH_TEST_CONFIG } from '@/config/dashTestConfig';
import { DEFAULT_HERO, HERO_DEFINITIONS, SELECTABLE_HEROES, parseHeroId } from '@/config/heroConfig';
import { createRng } from '@/core/random';
import type { HeroId } from '@/core/heroTypes';
import { SceneKey } from '@/core/types';
import { heroLoadout } from '@/combat/HeroCombat';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { Player } from '@/entities/Player';
import { createPlayerInput } from '@/input/playerInput';
import type { PlayerInput } from '@/input/playerInput';
import { installSmoothPhysics } from '@/world/SmoothPhysics';
import { floorEffectsOf } from '@/systems/FloorModifiers';
import { DashTestSession, describeSummary, historyLines, planTrials, summarize, trialLabel } from '@/systems/DashTest';
import type { DashDir, DashTestHistoryEntry, DashTestPhase } from '@/systems/DashTest';
import { inputProbe } from '@/systems/inputProbe';

export interface DashTestSceneData {
  readonly hero?: HeroId;
}

/** Czy adres prosi o test dasha (`?dashtest=1`). */
export function dashTestWanted(search: string): boolean {
  return new URLSearchParams(search).get('dashtest') === '1';
}

const ARROWS: Readonly<Record<DashDir, string>> = { left: '←', right: '→', up: '↑', down: '↓' };

const KEY_DIRS: Readonly<Record<string, DashDir>> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
};

/**
 * Test dasha (krok 210, `?dashtest=1`): puste pole, znacznik startu i cel w jednym z 8 kierunków w odległości dasha.
 * 20 prób (osie, skosy, „przerzut” klawisza), na końcu wynik w procentach i pikselach oraz podział winy:
 * sprzęt (klawisz nie doszedł do przeglądarki), kolejność palców (klawisz po Spacji) albo gra. Wynik jest porównywalny
 * między klawiaturami i bohaterami; nie trafia na żadną tablicę. Logika w `systems/DashTest.ts`, tu tylko rysunek i wejście.
 */
export class DashTestScene extends Phaser.Scene {
  private hero: HeroId = DEFAULT_HERO;
  private player!: Player;
  private input_!: PlayerInput;
  private session!: DashTestSession;
  private gfx!: Phaser.GameObjects.Graphics;
  private panel!: HTMLDivElement;
  private panelHtml = '';
  private readonly held = new Set<DashDir>();
  private spacePresses = 0;
  private cleanup: Array<() => void> = [];
  private recorded = false;
  private summaryText = '';
  private center = { x: 0, y: 0 };

  constructor() {
    super(SceneKey.DashTest);
  }

  init(data: DashTestSceneData): void {
    this.hero = data.hero ?? parseHeroId(new URLSearchParams(window.location.search).get('hero')) ?? DEFAULT_HERO;
    this.held.clear();
    this.spacePresses = 0;
    this.recorded = false;
    this.panelHtml = '';
    this.summaryText = '';
  }

  create(): void {
    const { halfWidth, halfHeight } = DASH_TEST_CONFIG.arena;
    this.center = { x: 640, y: 480 };
    const { x: cx, y: cy } = this.center;
    this.physics.world.setBounds(cx - halfWidth, cy - halfHeight, halfWidth * 2, halfHeight * 2);
    installSmoothPhysics(this);

    const floor = this.add.graphics().setDepth(0);
    floor.fillStyle(0x1b1d24, 1).fillRect(cx - halfWidth, cy - halfHeight, halfWidth * 2, halfHeight * 2);
    floor.lineStyle(1, 0x2b2f3b, 1);
    for (let x = cx - halfWidth; x <= cx + halfWidth; x += 32) floor.lineBetween(x, cy - halfHeight, x, cy + halfHeight);
    for (let y = cy - halfHeight; y <= cy + halfHeight; y += 32) floor.lineBetween(cx - halfWidth, y, cx + halfWidth, y);
    floor.lineStyle(2, 0x5a6074, 1).strokeRect(cx - halfWidth, cy - halfHeight, halfWidth * 2, halfHeight * 2);
    this.gfx = this.add.graphics().setDepth(2);

    this.player = new Player(this, cx, cy, this.hero, heroLoadout(this.hero, [], floorEffectsOf(null), false), null);
    this.player.setCollideWorldBounds(true);
    // Bez wrogów nic nie rani, ale na wszelki wypadek bohater jest nietykalny.
    this.player.health.takeDamage = () => ({ dealt: 0, died: false });
    this.input_ = createPlayerInput(this);

    const rng = createRng(Date.now() >>> 0);
    this.session = new DashTestSession(planTrials(rng), { x: cx, y: cy }, this.player.dashDistancePx, rng);

    const cam = this.cameras.main;
    cam.setZoom(CAMERA_CONFIG.zoom);
    cam.centerOn(cx, cy);
    cam.setBackgroundColor(0x0f1014);

    this.panel = document.createElement('div');
    Object.assign(this.panel.style, {
      position: 'fixed', left: '50%', top: '8px', transform: 'translateX(-50%)', zIndex: '60', maxWidth: '92vw', padding: '10px 16px',
      background: 'rgba(8,10,16,0.88)', color: '#e8ecf5', font: '16px/1.45 system-ui, sans-serif', textAlign: 'center', pointerEvents: 'none', borderRadius: '8px', whiteSpace: 'pre-line',
    });
    document.body.appendChild(this.panel);

    this.bindRawKeys();
    this.cleanup.push(() => this.panel.remove());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const fn of this.cleanup) fn();
      this.cleanup = [];
    });
    diag.note('dashtest-start', { hero: this.hero });
  }

  /** Surowe klawisze z przeglądarki (kody fizyczne) — to, co dostaje strona, zanim cokolwiek zrobi z tym gra. */
  private bindRawKeys(): void {
    const options: AddEventListenerOptions = { capture: true, passive: true };
    const onDown = (e: KeyboardEvent): void => {
      const dir = KEY_DIRS[e.code];
      if (dir) this.held.add(dir);
      if (e.code === 'Space' && !e.repeat) this.spacePresses++;
      if (e.repeat) return;
      const phase = this.session.phase;
      if (e.code === 'KeyH' && (phase === 'intro' || phase === 'done')) this.restartWith(this.nextHero());
      if (e.code === 'KeyR' && phase === 'done') this.restartWith(this.hero);
      if (e.code === 'KeyC' && phase === 'done') void navigator.clipboard?.writeText(this.summaryText).catch(() => undefined);
    };
    const onUp = (e: KeyboardEvent): void => {
      const dir = KEY_DIRS[e.code];
      if (dir) this.held.delete(dir);
    };
    const onBlur = (): void => this.held.clear();
    window.addEventListener('keydown', onDown, options);
    window.addEventListener('keyup', onUp, options);
    window.addEventListener('blur', onBlur, options);
    this.cleanup.push(() => {
      window.removeEventListener('keydown', onDown, options);
      window.removeEventListener('keyup', onUp, options);
      window.removeEventListener('blur', onBlur, options);
    });
  }

  private nextHero(): HeroId {
    const i = SELECTABLE_HEROES.indexOf(this.hero);
    return SELECTABLE_HEROES[(i + 1) % SELECTABLE_HEROES.length] ?? this.hero;
  }

  private restartWith(hero: HeroId): void {
    const data: DashTestSceneData = { hero };
    this.scene.restart(data);
  }

  override update(time: number): void {
    const { player, session } = this;
    // Przed krokiem gracza: do dasha bohater zawsze stoi na znaczniku — liczy się sam skok, nie dojście do celu.
    if (session.pinned && !player.isDashing(time)) (player.body as Phaser.Physics.Arcade.Body).reset(session.marker.x, session.marker.y);

    const actions = this.input_.getActions({ origin: { x: player.x, y: player.y }, targets: () => [] });
    player.tick({ ...actions, attack: false, shoot: false, interact: false, ultimate: false }, time);

    session.update({
      now: time,
      hero: { x: player.x, y: player.y },
      dashing: player.isDashing(time),
      dashReady: player.dashReadiness(time) >= 1,
      dashesStarted: inputProbe.dashesStarted,
      spacePresses: this.spacePresses,
      acceptedPresses: inputProbe.dashPresses,
      held: this.held,
      understood: inputProbe.move,
    });
    this.draw(session.phase);
    this.renderPanel(session.phase);
  }

  private draw(phase: DashTestPhase): void {
    const g = this.gfx;
    const { session } = this;
    g.clear();
    const m = session.marker;
    g.lineStyle(2, 0xffffff, 0.8).lineBetween(m.x - 8, m.y, m.x + 8, m.y).lineBetween(m.x, m.y - 8, m.x, m.y + 8);
    g.lineStyle(1, 0xffffff, 0.5).strokeCircle(m.x, m.y, 5);
    const target = session.target;
    if (!target || phase === 'intro' || phase === 'done') return;
    const r = DASH_TEST_CONFIG.hitRadiusPx;
    const last = phase === 'result' ? session.lastResult : null;
    const color = last ? (last.hit ? 0x58e07a : 0xe05858) : phase === 'rest' ? 0xc8b45a : 0x58e07a;
    g.lineStyle(1, color, 0.35).lineBetween(m.x, m.y, target.x, target.y);
    g.fillStyle(color, phase === 'go' ? 0.35 : 0.12).fillCircle(target.x, target.y, r);
    g.lineStyle(2, color, 1).strokeCircle(target.x, target.y, r);
    if (last) {
      const p = last.landing;
      g.fillStyle(color, 1).fillCircle(p.x, p.y, 3);
      g.lineStyle(1, color, 0.9).lineBetween(target.x, target.y, p.x, p.y);
    }
  }

  private renderPanel(phase: DashTestPhase): void {
    const { session } = this;
    const heroName = HERO_DEFINITIONS[this.hero].name;
    let html = '';
    const trial = session.trial;
    const counter = `Próba ${Math.min(session.index + 1, session.total)} z ${session.total} — ${heroName}`;
    if (phase === 'intro') {
      html =
        `<b style="font-size:22px">TEST DASHA — ${heroName}</b>\n` +
        `${session.total} prób. Gdy cel zaświeci się na zielono, wciśnij wskazane klawisze i Spację (strzałki albo WASD).\n` +
        `Chodzi o to, by wylądować w kółku. Postać stoi na krzyżyku, więc liczy się tylko skok.\n` +
        `<b>Naciśnij Spację, aby zacząć</b>   ·   H — inny bohater`;
    } else if (phase === 'rest' && trial) {
      html = `${counter}\n<span style="opacity:.7">Czekaj na sygnał…</span>`;
    } else if (phase === 'go' && trial) {
      html = `${counter}\n<b style="font-size:26px;color:#7ff09a">TERAZ: ${trialLabel(trial)}</b>`;
    } else if (phase === 'flight') {
      html = `${counter}\n…`;
    } else if (phase === 'result' && session.lastResult) {
      const r = session.lastResult;
      const detail = [
        r.skipped ? 'Nie było dasha w czasie próby.' : '',
        r.missingKeys.length > 0 ? `Przeglądarka nie dostała klawisza ${r.missingKeys.map((k) => ARROWS[k]).join(' ')}.` : '',
        r.lateKeyMs !== null ? `Drugi klawisz doszedł ${r.lateKeyMs} ms po Spacji.` : '',
        r.rawNotAccepted ? 'Spacja była w przeglądarce, ale gra jej nie przyjęła.' : '',
        r.freezes > 0 ? 'Gra uznała „stój” mimo wciśniętego kierunku.' : '',
      ].filter(Boolean).join(' ');
      html = `${counter}\n<b style="font-size:24px;color:${r.hit ? '#7ff09a' : '#ff8a8a'}">${r.hit ? 'TRAFIONE' : 'PUDŁO'} — ${Math.round(r.errorPx)} px od środka</b>\n<span style="opacity:.75">${detail}</span>`;
    } else if (phase === 'done') {
      const summary = summarize(session.results);
      const { numbers, verdict } = describeSummary(summary, this.player.dashDistancePx, settleFromSearch(window.location.search, DASH_TRAVEL_CONFIG.directionSettleMs));
      if (!this.recorded) this.record(summary, numbers, verdict);
      html =
        `<b style="font-size:22px">WYNIK — ${heroName}</b>\n${numbers.join('\n')}\n\n<b>Co z tego wynika</b>\n${verdict.join('\n')}\n\n` +
        `<span style="opacity:.8">Ostatnie wyniki:\n${historyLines(this.history()).join('\n')}</span>\n\n` +
        `R — powtórz   ·   H — inny bohater   ·   C — skopiuj wynik`;
    }
    if (html !== this.panelHtml) {
      this.panelHtml = html;
      this.panel.innerHTML = html;
    }
  }

  private history(): DashTestHistoryEntry[] {
    try {
      const raw = JSON.parse(window.localStorage.getItem(DASH_TEST_CONFIG.storageKey) ?? '[]') as DashTestHistoryEntry[];
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  private record(summary: ReturnType<typeof summarize>, numbers: string[], verdict: string[]): void {
    this.recorded = true;
    const entry: DashTestHistoryEntry = {
      at: Date.now(),
      hero: HERO_DEFINITIONS[this.hero].name,
      hitPct: summary.hitPct,
      avgErrorPx: summary.avgErrorPx,
      missingTrials: summary.missingTrials,
      lostSpace: summary.lostSpace,
      freezes: summary.freezes,
      settleMs: settleFromSearch(window.location.search, DASH_TRAVEL_CONFIG.directionSettleMs),
    };
    const history = [entry, ...this.history()].slice(0, DASH_TEST_CONFIG.historySize);
    try {
      window.localStorage.setItem(DASH_TEST_CONFIG.storageKey, JSON.stringify(history));
    } catch {
      // Pamięć przeglądarki zablokowana — wynik i tak jest na ekranie.
    }
    this.summaryText = `TEST DASHA — ${entry.hero}\n${numbers.join('\n')}\n${verdict.join('\n')}`;
    (window as unknown as { __dashTestResult: unknown }).__dashTestResult = { summary, results: this.session.results };
    diag.note('dashtest-done', { hero: this.hero, hitPct: summary.hitPct, avgErrorPx: Math.round(summary.avgErrorPx), missing: summary.missingTrials, lost: summary.lostSpace, freezes: summary.freezes });
  }
}
