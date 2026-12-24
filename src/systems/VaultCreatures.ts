import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { RoomKind } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import type { DamageResult, Hit } from '@/core/combatTypes';
import type { Vector2 } from '@/core/types';
import type { MeleeTarget } from '@/systems/MeleeResolver';
import type { IntSpan } from '@/systems/Underwater';

/**
 * Mobki Komnat Pułapek (krok 226, uwaga właściciela: „jakieś mobki do zagęszczenia atmosfery”). Czysta logika:
 * rozstawienie po salach, automat zachowania i trafienia. Od kroku 235 da się je zabić (prośba właściciela: „musimy
 * mieć możliwość atakowania tych skorpionów”); skorpion po chybionym skoku w mur i tak ogłusza się na dłuższą chwilę.
 * Krzywdzą tylko telegrafowanym ciosem (tułów i ślepia świecą na czerwono), samo dotknięcie nie rani. Bez krwi.
 */

export enum CreatureKind {
  /** Mały, szybki: skacze w stronę bohatera po krótkiej zapowiedzi, po chybieniu w mur jest ogłuszony. */
  Scorpion = 'scorpion',
  /** Wolny szkielet-strażnik: człapie za bohaterem i zamierza się kością (łuk przed nim), potem odpoczywa. */
  Sentinel = 'sentinel',
}

export enum CreaturePhase {
  Idle = 'idle',
  Telegraph = 'telegraph',
  Strike = 'strike',
  Recover = 'recover',
  Stunned = 'stunned',
  /** Krok 235: chwila po trafieniu — przerywa zapowiedź i skok. */
  Hurt = 'hurt',
}

export interface CreatureKindConfig {
  readonly walkSpeed: number;
  readonly chaseSpeed: number;
  /** Zasięg, z którego zauważa bohatera (px), i zasięg, z którego zaczyna zapowiedź ataku. */
  readonly sightPx: number;
  readonly attackRangePx: number;
  readonly telegraphMs: number;
  /** Skorpion: długość i prędkość skoku. Strażnik: czas trwania zamachu (okno, w którym rani). */
  readonly strikeMs: number;
  readonly strikeSpeed: number;
  readonly recoverMs: number;
  readonly stunMs: number;
  readonly damage: number;
  readonly knockbackPx: number;
  /** Promień trafienia (px) wokół głowy ciosu. */
  readonly hitRadiusPx: number;
  /** Promień ciała do kolizji z murem (px). */
  readonly halfBody: number;
  /** Krok 235: życie, promień trafienia przez bohatera i czas przerwania po trafieniu (0 = nie przerywa). */
  readonly hp: number;
  readonly radius: number;
  readonly staggerMs: number;
}

export interface CreaturesConfig {
  /** Ile mobków w sali: 1 na tyle kafli powierzchni (zaokrąglone w dół), najwyżej `maxPerRoom`. */
  readonly tilesPerCreature: number;
  readonly maxPerRoom: number;
  readonly maxTotal: number;
  /** Od ilu kafli od startu (odległość euklidesowa) mobki w ogóle się pojawiają. */
  readonly spawnClearTiles: number;
  readonly sentinelShare: number;
  readonly kinds: Readonly<Record<CreatureKind, CreatureKindConfig>>;
  readonly wanderChangeMs: IntSpan;
  /** Powiększenie sprite'ów względem map pikseli (czytelność na tablecie). */
  readonly spriteScale: number;
}

export interface CreatureSpawn {
  readonly id: number;
  readonly kind: CreatureKind;
  readonly roomId: number;
  readonly x: number;
  readonly y: number;
}

/** Rozstawia mobki: nie w sali startowej, nie na zajętych kaflach, z dala od startu i od drogi wprost przy drabinie. */
export function planCreatures(
  floor: DungeonFloor,
  tilePx: number,
  config: CreaturesConfig,
  spawnTile: TilePoint,
  exitTile: TilePoint,
  occupied: ReadonlySet<string>,
  rng: Rng,
): CreatureSpawn[] {
  const out: CreatureSpawn[] = [];
  const rooms = floor.rooms.filter((r) => r.kind !== RoomKind.Start);
  for (const room of rooms) {
    if (out.length >= config.maxTotal) break;
    const area = room.width * room.height;
    let count = Math.min(config.maxPerRoom, Math.floor(area / config.tilesPerCreature));
    if (count > 0 && rng.next() < 0.3) count--;
    for (let k = 0; k < count && out.length < config.maxTotal; k++) {
      const tile = pickTile(floor, room, config, spawnTile, exitTile, occupied, out, tilePx, rng);
      if (!tile) continue;
      const kind = rng.next() < config.sentinelShare ? CreatureKind.Sentinel : CreatureKind.Scorpion;
      out.push({ id: out.length, kind, roomId: room.id, x: (tile.x + 0.5) * tilePx, y: (tile.y + 0.5) * tilePx });
    }
  }
  return out;
}

function pickTile(
  floor: DungeonFloor,
  room: Room,
  config: CreaturesConfig,
  spawnTile: TilePoint,
  exitTile: TilePoint,
  occupied: ReadonlySet<string>,
  placed: readonly CreatureSpawn[],
  tilePx: number,
  rng: Rng,
): TilePoint | null {
  for (let attempt = 0; attempt < 24; attempt++) {
    const tile = { x: room.x + rng.int(0, room.width - 1), y: room.y + rng.int(0, room.height - 1) };
    if (floor.tiles[tile.y * floor.width + tile.x] === undefined || occupied.has(`${tile.x},${tile.y}`)) continue;
    if (Math.hypot(tile.x - spawnTile.x, tile.y - spawnTile.y) < config.spawnClearTiles) continue;
    if (Math.hypot(tile.x - exitTile.x, tile.y - exitTile.y) < 3) continue;
    if (placed.some((c) => Math.hypot(c.x / tilePx - tile.x - 0.5, c.y / tilePx - tile.y - 0.5) < 2)) continue;
    return tile;
  }
  return null;
}

// ───────────────────────── automat zachowania ─────────────────────────

export interface CreatureBrain {
  readonly kind: CreatureKind;
  x: number;
  y: number;
  readonly homeX: number;
  readonly homeY: number;
  phase: CreaturePhase;
  phaseAt: number;
  /** Kierunek (jednostkowy): zapowiedzi i skoku / zamachu. */
  dirX: number;
  dirY: number;
  wanderX: number;
  wanderY: number;
  wanderUntil: number;
  /** Czy w tej fazie ataku cios już kogoś zranił (raz na atak). */
  hit: boolean;
  /** Krok 235: życie (0 = zabity) i chwila ostatniego trafienia (błysk). */
  hp: number;
  hurtAt: number;
}

export type CreatureEvent = 'crash' | 'strike' | 'windup';

export interface CreatureTarget {
  readonly x: number;
  readonly y: number;
}

export function newBrain(spawn: CreatureSpawn, now: number, cfg: CreaturesConfig): CreatureBrain {
  return { hp: cfg.kinds[spawn.kind].hp, hurtAt: -Infinity, kind: spawn.kind, x: spawn.x, y: spawn.y, homeX: spawn.x, homeY: spawn.y, phase: CreaturePhase.Idle, phaseAt: now, dirX: 0, dirY: 1, wanderX: 0, wanderY: 0, wanderUntil: now, hit: false };
}

function unit(dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy);
  return len < 1e-6 ? [0, 1] : [dx / len, dy / len];
}

/** Czy odcinek od (ax, ay) do (bx, by) nie przecina muru (próbkowanie co 6 px). */
function clearLine(blocked: (x: number, y: number) => boolean, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (blocked(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

/** Przesunięcie z osobnym sprawdzeniem osi (ślizg po murze). Zwraca, czy ruch w którejś osi został zatrzymany. */
function moveBy(brain: CreatureBrain, dx: number, dy: number, half: number, blocked: (x: number, y: number) => boolean): boolean {
  let stopped = false;
  const free = (x: number, y: number): boolean => !blocked(x - half, y - half) && !blocked(x + half, y - half) && !blocked(x - half, y + half) && !blocked(x + half, y + half);
  if (dx !== 0) {
    if (free(brain.x + dx, brain.y)) brain.x += dx;
    else stopped = true;
  }
  if (dy !== 0) {
    if (free(brain.x, brain.y + dy)) brain.y += dy;
    else stopped = true;
  }
  return stopped;
}

/** Ułamek odrzutu ciosu (px/s), o jaki mobek od razu się cofa. */
const KNOCKBACK_SHIFT_S = 0.06;

/**
 * Trafienie bohatera (krok 235): obrażenia, lekkie cofnięcie (bez wchodzenia w mur) i przerwanie ataku, jeśli rodzaj
 * na to pozwala. Ogłuszonego po uderzeniu w mur cios nie budzi.
 */
export function hurtCreature(
  brain: CreatureBrain,
  cfg: CreaturesConfig,
  damage: number,
  knockback: Vector2,
  now: number,
  blocked: (x: number, y: number) => boolean,
): DamageResult {
  if (brain.hp <= 0) return { dealt: 0, died: false };
  const k = cfg.kinds[brain.kind];
  const dealt = Math.min(brain.hp, damage);
  brain.hp -= dealt;
  brain.hurtAt = now;
  if (brain.hp <= 0) return { dealt, died: true };
  moveBy(brain, knockback.x * KNOCKBACK_SHIFT_S, knockback.y * KNOCKBACK_SHIFT_S, k.halfBody, blocked);
  if (k.staggerMs > 0 && brain.phase !== CreaturePhase.Stunned) {
    brain.phase = CreaturePhase.Hurt;
    brain.phaseAt = now;
  }
  return { dealt, died: false };
}

/** Mobek jako cel ataków bohatera (krok 235). Stały obiekt na całe życie — Burzowy pęd pamięta trafionych po nim. */
export class CreatureBody implements MeleeTarget {
  constructor(
    readonly brain: CreatureBrain,
    private readonly config: CreaturesConfig,
    private readonly blocked: (x: number, y: number) => boolean,
    private readonly onHit: (body: CreatureBody, result: DamageResult) => void,
  ) {}

  get x(): number {
    return this.brain.x;
  }

  get y(): number {
    return this.brain.y;
  }

  get radius(): number {
    return this.config.kinds[this.brain.kind].radius;
  }

  takeHit(hit: Hit, now: number): DamageResult {
    const result = hurtCreature(this.brain, this.config, hit.damage, hit.knockback, now, this.blocked);
    if (result.dealt > 0) this.onHit(this, result);
    return result;
  }
}

/** Punkt, w którym cios mobka rani (skok: ciało, zamach strażnika: łuk przed nim). */
export function strikeHead(brain: CreatureBrain, cfg: CreatureKindConfig): Vector2 {
  return brain.kind === CreatureKind.Sentinel ? { x: brain.x + brain.dirX * cfg.attackRangePx * 0.8, y: brain.y + brain.dirY * cfg.attackRangePx * 0.8 } : { x: brain.x, y: brain.y };
}

/**
 * Jeden krok automatu. `target` to najbliższy żywy bohater (albo null), `blocked` — czy punkt (px) leży w murze.
 * Zwraca zdarzenia dla dźwięku i efektów; trafienie bohatera sprawdza scena przez `strikeHead` w fazie `Strike`.
 */
export function stepCreature(brain: CreatureBrain, cfg: CreaturesConfig, now: number, dtMs: number, target: CreatureTarget | null, blocked: (x: number, y: number) => boolean, rng: Rng): CreatureEvent[] {
  const k = cfg.kinds[brain.kind];
  const events: CreatureEvent[] = [];
  if (brain.hp <= 0) return events;
  const dt = dtMs / 1000;
  const elapsed = now - brain.phaseAt;
  const dist = target ? Math.hypot(target.x - brain.x, target.y - brain.y) : Infinity;
  const sees = target !== null && dist <= k.sightPx && clearLine(blocked, brain.x, brain.y, target.x, target.y);

  switch (brain.phase) {
    case CreaturePhase.Idle: {
      if (sees && target && dist <= k.attackRangePx) {
        [brain.dirX, brain.dirY] = unit(target.x - brain.x, target.y - brain.y);
        brain.phase = CreaturePhase.Telegraph;
        brain.phaseAt = now;
        events.push('windup');
        break;
      }
      if (sees && target && brain.kind === CreatureKind.Sentinel) {
        // Strażnik człapie za bohaterem.
        const [ux, uy] = unit(target.x - brain.x, target.y - brain.y);
        brain.dirX = ux;
        brain.dirY = uy;
        moveBy(brain, ux * k.chaseSpeed * dt, uy * k.chaseSpeed * dt, k.halfBody, blocked);
        break;
      }
      // Błądzenie w pobliżu gniazda: krótkie odcinki w losowym kierunku, powrót, gdy zbyt daleko.
      if (now >= brain.wanderUntil) {
        const away = Math.hypot(brain.x - brain.homeX, brain.y - brain.homeY) > 56;
        const angle = away ? Math.atan2(brain.homeY - brain.y, brain.homeX - brain.x) : rng.next() * Math.PI * 2;
        const idle = rng.next() < 0.35;
        brain.wanderX = idle ? 0 : Math.cos(angle);
        brain.wanderY = idle ? 0 : Math.sin(angle);
        brain.wanderUntil = now + rng.int(cfg.wanderChangeMs.min, cfg.wanderChangeMs.max);
      }
      if (brain.wanderX !== 0 || brain.wanderY !== 0) {
        if (moveBy(brain, brain.wanderX * k.walkSpeed * dt, brain.wanderY * k.walkSpeed * dt, k.halfBody, blocked)) brain.wanderUntil = now;
        brain.dirX = brain.wanderX;
        brain.dirY = brain.wanderY;
      }
      break;
    }
    case CreaturePhase.Telegraph: {
      if (elapsed >= k.telegraphMs) {
        brain.phase = CreaturePhase.Strike;
        brain.phaseAt = now;
        brain.hit = false;
        events.push('strike');
      }
      break;
    }
    case CreaturePhase.Strike: {
      if (brain.kind === CreatureKind.Scorpion) {
        const crashed = moveBy(brain, brain.dirX * k.strikeSpeed * dt, brain.dirY * k.strikeSpeed * dt, k.halfBody, blocked);
        if (crashed) {
          brain.phase = CreaturePhase.Stunned;
          brain.phaseAt = now;
          events.push('crash');
          break;
        }
      }
      if (elapsed >= k.strikeMs) {
        brain.phase = CreaturePhase.Recover;
        brain.phaseAt = now;
      }
      break;
    }
    case CreaturePhase.Recover: {
      if (elapsed >= k.recoverMs) {
        brain.phase = CreaturePhase.Idle;
        brain.phaseAt = now;
        brain.wanderUntil = now;
      }
      break;
    }
    case CreaturePhase.Hurt:
    case CreaturePhase.Stunned: {
      if (elapsed >= (brain.phase === CreaturePhase.Hurt ? k.staggerMs : k.stunMs)) {
        brain.phase = CreaturePhase.Idle;
        brain.phaseAt = now;
        brain.wanderUntil = now;
      }
      break;
    }
  }
  return events;
}
