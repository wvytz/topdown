import Phaser from 'phaser';
import { UiText, uiText } from '@/ui/UiText';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { MUSIC_BY_BIOME, MUSIC_DUCK, MUTE_KEY } from '@/config/audioConfig';
import type {
  DeathSummary,
  CoopSceneData,
  CoopSelectData,
  FloorSceneData,
  HeroSelectData,
  HudData,
  HudItem,
  HudPartnerData,
  BossPointerData,
  MinimapHudData,
  HudSceneData,
  HudSource,
  HudItemNotice,
  HudToast,
  Vector2,
} from '@/core/types';
import { SceneKey } from '@/core/types';
import { SAVE_CONFIG, SAVE_TEXT } from '@/config/saveConfig';
import { SaveStorage } from '@/persistence/SaveStorage';
import type { SaveData } from '@/systems/SaveGame';
import { BossSaveLock } from '@/systems/SaveGame';
import { openMainMenu } from '@/scenes/BootScene';
import { RunMode } from '@/core/runMode';
import { FLOOR_SELECT_CONFIG, FLOOR_SELECT_TEXT } from '@/config/floorSelectConfig';
import { BossProgress } from '@/persistence/BossProgress';
import { startFloorInfo, unlocksFloor } from '@/systems/FloorSelect';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { TileType } from '@/core/dungeonTypes';
import type { TilesetMeta } from '@/core/tilesetTypes';
import type { ItemDefinition, ItemId, LootDrop, LootTable } from '@/core/lootTypes';
import { ItemKind, PickupKind } from '@/core/lootTypes';
import { itemIconName } from '@/config/spriteConfig';
import { EnemyType } from '@/core/combatTypes';
import type { Rng } from '@/core/random';
import { createRng, deriveSeed } from '@/core/random';
import { BOSS_POINTER_CONFIG, CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH, STAIRS_SIZE, TILE_SIZE, getDungeonConfigForFloor } from '@/config/gameConfig';
import { edgePointer } from '@/systems/OffscreenPointer';
import type { TilesetAsset } from '@/config/tilesetConfig';
import type { BiomeDefinition } from '@/config/biomeConfig';
import { biomeForFloor } from '@/config/biomeConfig';
import { bossForFloor, BOSS_DUETS } from '@/config/bossConfig';
import { carveArenaGalleries } from '@/dungeon/ArenaGalleries';
import type { SecretArea } from '@/dungeon/SecretRoom';
import { disguiseFloor, secretArea } from '@/dungeon/SecretRoom';
import { MINIMAP_CONFIG } from '@/config/minimapConfig';
import { PAUSE_CLOCK_KEY, PAUSE_CONFIG } from '@/config/pauseConfig';
import type { PauseReason } from '@/config/pauseConfig';
import { autoPauseEnabled } from '@/systems/PauseClock';
import type { PauseClock } from '@/systems/PauseClock';
import type { BuildSection, PauseSceneData } from '@/scenes/PauseScene';
import { summarizeBuild } from '@/systems/BuildSummary';
import { roomMarkers } from '@/systems/RoomMarkers';
import { MinimapExplorer } from '@/systems/Minimap';
import { MinimapRoute } from '@/systems/MinimapRoute';
import { SecretRoomManager } from '@/combat/SecretRoomManager';
import { SPIDER_VAULT_DECOR_SALT, SPIDER_VAULT_VISUAL } from '@/config/spiderVaultConfig';
import { TrapManager } from '@/combat/TrapManager';
import { arenaCenter } from '@/dungeon/stairs';
import { parseStartOverrides } from '@/systems/startOverrides';
import { AmbushManager, type AmbushBossLink } from '@/combat/AmbushManager';
import { AMBUSH_CONFIG, AMBUSH_VARIANTS } from '@/config/ambushConfig';
import { planAmbushRoom } from '@/dungeon/AmbushPlanner';
import { hasAmbush } from '@/systems/Ambush';
import { ItemSource } from '@/systems/ItemBudget';
import { itemSourcesForFloor } from '@/systems/ItemSchedule';
import { GATE_WAIT_CONFIG } from '@/config/gateWaitConfig';
import { GateWait } from '@/systems/GateWait';
import type { Enemy } from '@/entities/Enemy';
import { BreakableManager } from '@/combat/BreakableManager';
import { ArenaConditionManager } from '@/combat/ArenaConditionManager';
import type { ArenaLayout } from '@/core/arenaConditionTypes';
import { planArenaLayout, withWallTiles } from '@/dungeon/ArenaConditionPlanner';
import { planBreakables, planDartTraps, planSpikeStrips } from '@/dungeon/TrapPlanner';
import { ENEMY_DEFINITIONS, ENEMY_VARIANTS, getEncounterConfigForFloor } from '@/config/combatConfig';
import { HERO_DEFINITIONS, SELECTABLE_HEROES, parseHeroId } from '@/config/heroConfig';
import { DEFAULT_CURSOR, HERO_CURSOR } from '@/config/cursorConfig';
import { setGameCursor } from '@/input/gameCursor';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { ELITE_VISUAL, RETINUE_MARKER_VISUAL, SECRET_ROOM_VISUAL } from '@/config/spriteConfig';
import { sorceryOf } from '@/core/heroTypes';
import type { HeroId, HeroKit } from '@/core/heroTypes';
import {
  BOSS_LOOT,
  BREAKABLE_LOOT,
  BOSS_REWARD,
  ENEMY_LOOT,
  HIGHSCORE_CONFIG,
  ITEM_DEFINITIONS,
  ITEM_EFFECTS,
  ITEM_POOL,
  ITEM_OVERFLOW_GOLD,
  LOOT_SCALING,
  SHRINE_CONFIG,
  STAT_LIMITS,
} from '@/config/lootConfig';
import { ELITE_CONFIG } from '@/config/eliteConfig';
import { TOWER_CONFIG } from '@/config/towerConfig';
import { eliteAffixCount, runEndsAfterFloor } from '@/systems/TowerLoop';
import { assignTwinShields, availableAffixes, eliteAnnouncement, eliteLoot, isElite, rollElites } from '@/systems/Elites';
import { CURSED_CHEST_CONFIG } from '@/config/cursedChestConfig';
import { planCursedChest } from '@/systems/CursedChest';
import { CursedChestSite } from '@/world/CursedChestSite';
import { CRUSHER_CONFIG } from '@/config/crusherConfig';
import { DEADLY_TRIAL_CONFIG } from '@/config/deadlyTrialConfig';
import { FLOOD_CONFIG } from '@/config/floodConfig';
import { MEMORY_CONFIG } from '@/config/memoryConfig';
import { PENDULUM_CONFIG } from '@/config/pendulumConfig';
import { planDeadlyTrial } from '@/dungeon/DeadlyTrialPlanner';
import { CrusherSite } from '@/world/CrusherSite';
import { FloodSite } from '@/world/FloodSite';
import { MemorySite } from '@/world/MemorySite';
import { LIGHT_TRIAL_CONFIG, LIGHT_TRIAL_SEED_SALT } from '@/config/lightTrialConfig';
import { LightTrialSite } from '@/world/LightTrialSite';
import { PendulumSite } from '@/world/PendulumSite';
import { DeadlyTrialKind } from '@/systems/DeadlyTrials';
import { BossEncounter } from '@/combat/BossEncounter';
import { BossMarkManager } from '@/combat/BossMarkManager';
import { BOSS_RECORD_CONFIG, BOSS_RECORD_ORDER, BOSS_RECORD_TEXT } from '@/config/bossRecordConfig';
import { createBossRecordStore } from '@/persistence/BossRecordStore';
import { BossTimer, findRecord, judgeBossTime, type BossRecord, type BossTimeVerdict } from '@/systems/BossRecords';
import { formatBossTime } from '@/systems/timeFormat';
import { duetForFloor } from '@/systems/BossDuet';
import { CeilingDropManager } from '@/combat/CeilingDropManager';
import { CocoonManager } from '@/combat/CocoonManager';
import { PuffballManager } from '@/combat/PuffballManager';
import { WallDogManager } from '@/combat/WallDogManager';
import { BrazierManager } from '@/combat/BrazierManager';
import { planShrineLocation } from '@/dungeon/ShrinePlanner';
import { EnemyManager } from '@/combat/EnemyManager';
import { PunishManager } from '@/combat/PunishManager';
import { COMBAT_WEIGHT_CONFIG, PUNISH_SEED_SALT } from '@/config/combatWeightConfig';
import { LootManager } from '@/combat/LootManager';
import { PlayerShotManager } from '@/combat/PlayerShotManager';
import { ProjectileManager } from '@/combat/ProjectileManager';
import { HordeManager } from '@/combat/HordeManager';
import { HORDE_CONFIG } from '@/config/hordeConfig';
import { RoomEventManager } from '@/combat/RoomEventManager';
import { ROOM_EVENT_CONFIG } from '@/config/roomEventConfig';
import { planRoomEvents } from '@/systems/RoomEvents';
import { hordeMinionVariant, isInsideRoom, planHordeRooms } from '@/systems/Horde';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { DungeonView } from '@/dungeon/DungeonView';
import { assignLurkers, assignNesters, planEncounters, planJellies } from '@/dungeon/EncounterPlanner';
import { jellyPlacementForFloor } from '@/config/jellyConfig';
import { isStairsTile, runStairsCorner } from '@/dungeon/stairs';
import { dressFloor } from '@/dungeon/FloorDressing';
import type { DressedFloor } from '@/dungeon/FloorDressing';
import { CombatEffects } from '@/effects/CombatEffects';
import type { PlayerInput } from '@/input/playerInput';
import { createPlayerInput } from '@/input/playerInput';
import { FocusRing } from '@/effects/FocusRing';
import { arcadeReach } from '@/systems/arcadeAttack';
import { hasLineOfSight } from '@/dungeon/lineOfSight';
import { BotPartnerInput } from '@/input/BotPartnerInput';
import type { BotTarget } from '@/ai/PartnerBotBrain';
import { botRewardPick, isBotCoop, parseBotParam, withPartnerBot } from '@/systems/PartnerBot';
import { COOP_DEVICES_KEY } from '@/systems/coopResume';
import { PARTNER_BOT_CONFIG } from '@/config/partnerBotConfig';
import { bindPadMenu } from '@/input/PadMenuInput';
import { MenuCommand } from '@/systems/gamepadInput';
import { GAMEPAD_CONFIG } from '@/config/gamepadConfig';
import { AIM_ASSIST_MIN_VISIBILITY } from '@/config/touchConfig';
import type { AimTarget } from '@/systems/touchAim';
import { LarderCocoon } from '@/entities/LarderCocoon';
import { Party } from '@/entities/Party';
import { spotBeside, straysOutside } from '@/systems/Party';
import { ReviveProgress, downedToast, pressuredRevive, reviveHp } from '@/systems/Revive';
import { CoopScore, raceRows } from '@/systems/CoopScore';
import type { HitCredit } from '@/core/combatTypes';
import type { CoopRaceData } from '@/scenes/CoopRaceScene';
import { SOLO_BALANCE, withExtraEnemies } from '@/systems/CoopBalance';
import type { CoopBalanceConfig } from '@/systems/CoopBalance';
import { isDeepInsideRoom } from '@/dungeon/arenaGates';
import { PLAYER_JELLY_EVENT, Player } from '@/entities/Player';
import { relicForFloor, withRelicCard } from '@/systems/Relics';
import { RELIC_CONFIG } from '@/config/relicConfig';
import type { PlayerActions } from '@/entities/Player';
import { rollLoot } from '@/systems/Loot';
import { scaleForFloor } from '@/systems/CombatMath';
import { countItems, describeRewardCard, isItemEvolved, rollRewardChoices } from '@/systems/ItemEvolution';
import { canTakeItem, replacementDrop, takeableByAny, takeableItems, usedSlots } from '@/systems/ItemLevels';
import { itemIconTier } from '@/systems/ItemIconTier';
import { practiceRestart, withBotPracticeItems } from '@/scenes/practiceStart';
import { usefulItemPool } from '@/systems/ItemUsefulness';
import type { RewardSceneData } from '@/scenes/RewardScene';
import type { PlayerLoadout } from '@/systems/PlayerLoadout';
import { NEW_RUN, RunState, newRun } from '@/systems/RunState';
import { runSignature } from '@/systems/runSignature';
import { HighscoreStorage } from '@/persistence/HighscoreStorage';
import { createBoardHighscores } from '@/persistence/highscoreBoards';
import { PlayerName } from '@/persistence/PlayerName';
import type { ScoreEntry } from '@/systems/Highscores';
import { isNameChar, sanitizePlayerName } from '@/systems/Highscores';
import { isNameAllowed } from '@/systems/NameFilter';
import { NAME_FILTER_CONFIG } from '@/config/nameFilterConfig';
import { FEEDBACK_CONFIG } from '@/config/feedbackConfig';
import { feedbackUi } from '@/diagnostics/FeedbackBox';
import type { FloorModifierDefinition, FloorModifierEffects } from '@/core/floorModifierTypes';
import { FLOOR_MODIFIER_CONFIG, FLOOR_MODIFIER_POOL } from '@/config/floorModifierConfig';
import type { HudFloorModifier } from '@/core/types';
import { ChoiceVaultSite } from '@/world/ChoiceVaultSite';
import { UNDERWATER_CONFIG } from '@/config/underwaterConfig';
import type { DiveResult, DiveSceneData } from '@/core/underwaterTypes';
import { TRAP_VAULT_CONFIG } from '@/config/trapVaultConfig';
import type { VaultResult, VaultSceneData } from '@/core/trapVaultTypes';
import { TrapdoorDropView } from '@/effects/TrapdoorDropView';
import { screenFx } from '@/effects/ScreenFx';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { drawBurstRing } from '@/effects/EvolutionEffects';
import { HeroCombat, heroLoadout } from '@/combat/HeroCombat';
import type { HeroStrikeTargets } from '@/combat/HeroCombat';
import { COOP_COMBO_HINT, COOP_CONFIG } from '@/config/coopConfig';
import { BubbleContact, bubblePush } from '@/systems/HeroBubble';
import { drawBubbleRipple } from '@/effects/HeroBubbleEffects';
import { leashPair, leashSpan, partyFocus } from '@/systems/CoopCamera';
import { freshCoop } from '@/systems/Coop';
import { BossHeraldEffects } from '@/effects/BossHerald';
import { MirrorFloor } from '@/effects/MirrorFloor';
import { AmbientLifeView } from '@/effects/AmbientLifeView';
import { BiomeSoundscape } from '@/audio/BiomeSoundscape';
import { SoundscapeEchoes } from '@/effects/SoundscapeEchoes';
import { SOUNDSCAPES, SOUNDSCAPE_CONFIG } from '@/config/soundscapeConfig';
import { planAmbient } from '@/dungeon/AmbientPlanner';
import { AMBIENT_CONFIG } from '@/config/ambientConfig';
import { BossStallDetector, LimitWatch, StuckDetector, floorConnectivityIssues, reachable } from '@/systems/AnomalyDetectors';
import { DIAGNOSTICS } from '@/config/diagnosticsConfig';
import { sanityIssues } from '@/systems/Diagnostics';
import { InputReplay, canReplay } from '@/systems/InputRecorder';
import { BOSS_HERALD, HERALD_RUMBLE } from '@/config/bossHeraldConfig';
import type { LightingOverlay } from '@/effects/LightingOverlay';
import { FloorLighting } from '@/effects/FloorLighting';
import { StairsGlow } from '@/effects/StairsGlow';
import { hexColor } from '@/effects/lightTextures';
import { installSmoothPhysics } from '@/world/SmoothPhysics';
import { cullWhenOffscreen } from '@/effects/OffscreenCull';
import { TORCH_PLACEMENT } from '@/config/lightingConfig';
import { planTorches } from '@/dungeon/LightPlanner';
import type { TorchSpot } from '@/dungeon/LightPlanner';
import { CombatDecals } from '@/effects/CombatDecals';
import { LIGHT_VISIBILITY_KEY } from '@/effects/EnemyVisibility';
import {
  NO_FLOOR_EFFECTS,
  applyFloorToEnemyLoot,
  applyFloorToShrine,
  floorEffectsOf,
  floorModifierFor,
  limitsVision,
} from '@/systems/FloorModifiers';
import { ArenaGates } from '@/world/ArenaGates';
import { PlayerContainment } from '@/systems/PlayerContainment';
import { roomContainsTile } from '@/dungeon/rooms';
import { ShrineSite } from '@/world/ShrineSite';
import { StickyWebField } from '@/world/StickyWebField';
import { BOSS_RUSH_CONFIG, BOSS_RUSH_TEXT } from '@/config/bossRushConfig';
import { BossRushArena, arenaLabel, isBossRush } from '@/systems/BossRush';

/** Sole dla RNG — każdy system losuje ze swojego strumienia, niezależnie od pozostałych. */
/** Sól strumienia RNG komnaty wyboru po cysternie (krok 223). */
const CHOICE_VAULT_SEED_SALT = 0xc401;
const ENCOUNTER_SEED_SALT = 0xe11e;
const LOOT_SEED_SALT = 0x1007;
const SHRINE_SEED_SALT = 0x5419;
const REWARD_SEED_SALT = 0x4e3a;
/** Dekorowanie piętra (czysto wizualne). */
const DRESSING_SEED_SALT = 0xd2e5;
/** Zmienne warunki areny (krok 160): rozmieszczenie rekwizytów i losowanie w walce. */
const ARENA_LAYOUT_SEED_SALT = 0xa7e1;
const ARENA_RUNTIME_SEED_SALT = 0xa7e2;
const TORCH_SEED_SALT = 0x7042;
const CEILING_DROP_SEED_SALT = 0xce11;
const COCOON_SEED_SALT = 0xc0c0;
const STICKY_WEB_SEED_SALT = 0x3eb5;
const PUFFBALL_SEED_SALT = 0x9bff;
const WALL_DOG_SEED_SALT = 0x4d09;
const BRAZIER_SEED_SALT = 0xb4a2;
const ELITE_SEED_SALT = 0xe117;
const TWIN_SHIELD_SEED_SALT = 0x7319;
/** Gniazdownicy (krok 122). */
const NESTER_SEED_SALT = 0x6e57;
/** Czyhacze (krok 123). */
const LURKER_SEED_SALT = 0x1c4e;
const STAIRS_PROMPT = '[E] Wejdź wyżej';
/** Krok 169: schody ostatniego piętra kręgu kończą run. */
const STAIRS_PROMPT_FINAL = '[E] Zdobądź wieżę';
/** Przedmioty do HUD: ikona, licznik kopii, ramka rzadkości. */
function hudItems(counts: readonly { readonly id: ItemId; readonly count: number }[]): HudItem[] {
  return counts.map(({ id, count }) => {
    const evolution = ITEM_EFFECTS.evolution.items[id];
    const evolved = isItemEvolved(id, count, ITEM_EFFECTS.evolution);
    return {
      name: evolved && evolution ? evolution.name : ITEM_DEFINITIONS[id].name,
      count,
      color: ITEM_DEFINITIONS[id].color,
      frame: itemIconName(id, ITEM_DEFINITIONS[id].kind, itemIconTier(id, ITEM_DEFINITIONS[id].kind, count, ITEM_EFFECTS.evolution)),
      rare: ITEM_DEFINITIONS[id].kind === ItemKind.Effect,
      relic: ITEM_DEFINITIONS[id].kind === ItemKind.Relic,
      evolved,
    };
  });
}

/** Co-op: schody czekają, aż drużyna stanie na nogi. */
const STAIRS_PROMPT_REVIVE = 'Najpierw podnieś partnera';
const SECRET_ROOM_SEED_SALT = 0x5ec7;
const SPIKE_SEED_SALT = 0x5b1e;
const AMBUSH_ROOM_SEED_SALT = 0xa3b0;
const AMBUSH_SEED_SALT = 0xa3b1;
/** Zabójcze próby (kroki 193, 195): wybór pokoju i rodzaju oraz układ próby — własne strumienie RNG. */
const CRUSHER_ROOM_SEED_SALT = 0xc7a0;
const CRUSHER_SEED_SALT = 0xc7a1;
const MEMORY_SEED_SALT = 0xc7a2;
const FLOOD_SEED_SALT = 0xc7a3;
const PENDULUM_SEED_SALT = 0xc7b3;
const DART_SEED_SALT = 0xda27;
const BREAKABLE_SEED_SALT = 0xb7ea;
const AMBIENT_SEED_SALT = 0x11fe;
const HORDE_SEED_SALT = 0x40de;
const JELLY_SEED_SALT = 0x3e11;
const ROOM_EVENT_SEED_SALT = 0x0e7e;
const CURSED_CHEST_SEED_SALT = 0xc4e5;
/** Ostatnia fala nawały wybita (krok 175) — etap „zero błąkania”: wiadomo, że można iść dalej. */
const HORDE_CLEARED_TOAST = 'Droga wolna';
const TOAST_DURATION_MS = 2500;
/** Napis nad kartami, gdy boss uciekł windą zamiast zginąć (blond sprzątaczka, krok 125). */
const ESCAPED_HEADLINE = 'SPRZĄTACZKA UCIEKŁA!';
/** Nazwa i efekt zdobytego przedmiotu pod ikonami w HUD (krok 67). */
const ITEM_NOTICE_MS = 3000;
/** Komunikat o modyfikatorze piętra wisi dłużej — to ważna informacja na start piętra. */

export class GameScene extends Phaser.Scene implements HudSource {
  private player!: Player;
  /** Bohaterowie na piętrze (co-op, etap C0): solo — sam `player`. */
  private party!: Party;
  private inputController!: PlayerInput;
  private dungeon!: DungeonFloor;
  private dungeonView!: DungeonView;
  private enemies!: EnemyManager;
  /** Atak kary systemu wag (krok U11a); null — `?wagi=0`. */
  private punish: PunishManager | null = null;
  /** Wrogowie za kratami zasadzki i areny (krok 132). */
  private gateWait!: GateWait<Enemy>;
  private projectiles!: ProjectileManager;
  private playerShots!: PlayerShotManager;
  private bossFight!: BossEncounter;
  /** Znaki na dwoje (krok 249): tylko w co-opie. */
  private bossMarks: BossMarkManager | null = null;
  /**
   * Walka bohaterów (ataki, kieł, ultimate) — po jednym na gracza (co-op, etap C2); pusto przed zbudowaniem sceny,
   * więc szał nie przechodzi na kolejne piętro.
   */
  private heroes: HeroCombat[] = [];
  /** Lokalny co-op (krok 101+): partner i urządzenia graczy; null — gra solo. */
  private coop: CoopSceneData | null = null;
  /** Drugi bohater (co-op); null w grze solo. */
  private partner: Player | null = null;
  private partnerInput: PlayerInput | null = null;
  /** Przedmioty partnera na tym piętrze (decyzja właściciela: każdy zbiera dla siebie; P1 — w `run`). */
  private partnerItems: ItemId[] = [];
  /** Wejście partnera z bieżącej klatki — E przy kapliczce i schodach. */
  private partnerActions: PlayerActions | null = null;
  /** Wskrzeszanie powalonych bohaterów (co-op, etap C4). */
  private readonly revives = new Map<Player, ReviveProgress>();
  /** Krok 248: licznik drużyny na to piętro (combo, „kto więcej”); solo — brak. */
  private coopScore: CoopScore | null = null;
  /** Krok 152: zetknięcia „żelowych” baniek bohaterów (co-op). */
  private readonly bubbleContact = new BubbleContact();
  private reviveGfx: Phaser.GameObjects.Graphics | null = null;
  private lastReviveAt = 0;
  /** Pozycje bohaterów z poprzedniej klatki — smycz cofa tego, kto się oddala. */
  private leashFrom: [Vector2, Vector2] | null = null;
  private herald: BossHeraldEffects | null = null;
  /** Pająki z sufitu — tylko w biomie, który je ma (krok 23c). */
  private ceilingDrops: CeilingDropManager | null = null;
  /** Kokony na podłodze — tylko w biomie, który je ma (krok 23d). */
  private cocoons: CocoonManager | null = null;
  /** Lepkie pajęczyny na podłodze — tylko w biomie, który je ma (krok 23e). */
  private stickyWebs: StickyWebField | null = null;
  /** Purchawki z trującą chmurą — tylko w biomie, który je ma (krok 28c). */
  private puffballs: PuffballManager | null = null;
  private wallDogs: WallDogManager | null = null;
  private secretArea: SecretArea | null = null;
  /** Źródła przedmiotów zaplanowane na piętrze przez budżet (krok 212); null — budżet wyłączony. */
  private itemSources: ReadonlySet<ItemSource> | null = null;
  private minimap: MinimapExplorer | null = null;
  private minimapRoute: MinimapRoute | null = null;
  private gamePaused = false;
  private secretRoom: SecretRoomManager | null = null;
  private focusRing: FocusRing | null = null;
  private ambushRoomId: number | null = null;
  private ambush: AmbushManager | null = null;
  /** Nawała (krok 175): fale stworków w pokojach i tłum świty bossa. */
  private horde: HordeManager | null = null;
  /** Wydarzenia w pokojach (krok U8a). */
  private roomEvents: RoomEventManager | null = null;
  /** Upiory zasadzki: zawsze widoczne (świecą nad mrokiem), bez łupu. */
  private ambushGhosts = new Set<Phaser.GameObjects.Sprite>();
  /** Krok 183 (Uciekinier): przedmiot, który wzmocnił bossa — wypada po walce dodatkowo. */
  private stolenItem: ItemId | null = null;
  /** Kafle kryjówek Czyhaczy (krok 123) — pułapki i urny ruin je omijają. */
  private lurkerDens: TilePoint[] = [];
  private traps: TrapManager | null = null;
  private breakables: BreakableManager | null = null;
  /** Zmienne warunki areny (krok 160); null — biom bez nich. */
  private arenaConditions: ArenaConditionManager | null = null;
  private arenaLayout: ArenaLayout | null = null;
  /** Obraz piętra w kolejnych fazach walącego się muru (krok 160): [0] — z gruzem, [1] — bez wschodniego, [2] — bez gruzu. */
  private rubbleDressings: DressedFloor[] = [];
  private braziers: BrazierManager | null = null;
  private loot!: LootManager;
  private lootRng!: Rng;
  private effects!: CombatEffects;
  private run = new RunState(NEW_RUN);
  private startHp: number | null = null;
  private toast: { text: string; at: number; durationMs: number } | null = null;
  private itemNotice: { itemId: ItemId; at: number; tag: string; copies: number } | null = null;
  private floorModifier: FloorModifierDefinition | null = null;
  private floorEffects: FloorModifierEffects = NO_FLOOR_EFFECTS;
  private lighting!: LightingOverlay;
  /** Biom piętra: arkusz kafli, dekorowanie, warianty wrogów. */
  private biome!: BiomeDefinition;
  private floorLighting!: FloorLighting;
  /** Otwarta klatka schodowa (kroki 186–187): światło u wejścia i pyłki wciągane w mrok spirali. */
  private stairsGlow!: StairsGlow;
  /** Żywe otoczenie biomów 2–5 (kroki 156–157); null — biom bez niego albo areny bossów. */
  private ambient: AmbientLifeView | null = null;
  private combatDecals!: CombatDecals;
  private death: DeathSummary | null = null;
  /**
   * Pad na ekranie śmierci (krok 95): co zrobi A (potwierdzenie), B (wstecz) i Y (dodatkowa), i od kiedy.
   * null — ekran nie czeka na wybór.
   */
  private deathPad: {
    readonly readyAt: number;
    /** Na co czeka ekran: imię (pierwsza śmierć) albo wybór, co dalej. */
    readonly kind: 'name' | 'restart';
    readonly on: (command: MenuCommand) => void;
    /** Tylko przy imieniu: zapis podanego imienia (dotyk — okno przeglądarki); null = bez imienia. */
    readonly submitName?: (name: string | null) => void;
  } | null = null;
  /** Kapliczka piętra; null w arenach bossów (krok 90). */
  private shrine: ShrineSite | null = null;
  /** Przeklęta skrzynia (krok U8b). */
  private cursedChest: CursedChestSite | null = null;
  /** Zabójcza próba piętra (kroki 193, 195): ołtarz zgniatacza albo Memory; null — brak albo areny bossów. */
  private crusher: CrusherSite | null = null;
  private memory: MemorySite | null = null;
  private lightTrial: LightTrialSite | null = null;
  private flood: FloodSite | null = null;
  private pendulums: PendulumSite | null = null;
  private trialRoomId: number | null = null;
  private trialKind: DeadlyTrialKind | null = null;
  /** Zatopiona cysterna (krok 222): ekipa jest pod wodą, ta scena śpi. `diveMark` — chwila zejścia (do wycięcia z osi czasu). */
  private diving = false;
  /** Scena próby pod piętrem, do której zeszła ekipa (piętro wtedy śpi) — ją wstrzymuje pauza (krok 244). */
  private diveScene: SceneKey | null = null;
  /** Którą scenę wstrzymała bieżąca pauza. */
  private pausedScene = '';
  /** Komnata wyboru po wynurzeniu z cysterny (krok 223): każdy bierze jeden z pięciu przedmiotów. */
  private vault: ChoiceVaultSite | null = null;
  private diveMark = 0;
  private arenaGates!: ArenaGates;
  /** Krok 99: cofa gracza przepchniętego przez mur lub kratę (i poza zamkniętą arenę). */
  private containment = new Map<Player, PlayerContainment>();
  /** Wnęki galerii areny (krok 44); pusto, gdy boss piętra ich nie ma. */
  private galleryPosts: readonly TilePoint[] = [];
  /** Wrogowie galerii — zawsze widoczni (za kratą w półmroku byliby niewidzialnym działem). */
  private galleryEnemies = new Set<Phaser.GameObjects.Sprite>();
  private readonly highscores = createBoardHighscores('tower');
  /** Tablica aren bossów (krok 91a): najpierw osiągnięta arena, potem złoto; własny klucz, kolejka i trasa workera. */
  private readonly arenaHighscores = createBoardHighscores('arenas');
  /** Co-op (etap C7): osobna tablica drużyn. */
  private readonly coopHighscores = createBoardHighscores('coop');
  private readonly playerName = new PlayerName(HighscoreStorage.browserStorage());
  /** Rekordy czasów walk z bossami (krok 247). */
  private readonly bossRecords = createBossRecordStore();
  private bossTimer = new BossTimer();
  /** Wynik ostatniej walki pod miejscem paska bossa; `until` w czasie gry. */
  private bossTimeNote: { text: string; highlight: boolean; until: number } | null = null;
  /** Rekord do pobicia — czytany raz na walkę (HUD pyta co klatkę). */
  private bossBest: { record: BossRecord | null } | null = null;
  private runSeed = 0;
  /** Zapis gry (krok 91): autozapis przy wejściu na piętro i ręczne sloty z pauzy. */
  private readonly saves = new SaveStorage(SaveStorage.browserStorage());
  /** Stan z wejścia na to piętro — to on trafia do zapisu; null przy odtwarzaniu nagrania (nie ruszamy zapisów). */
  private checkpoint: SaveData | null = null;
  /** Krok 121: w walce z bossem (w arenach — od wejścia) nie ma zapisu ani autozapisu. */
  private saveLock = new BossSaveLock(false);
  /** Wybór piętra (krok 91): najwyższe piętro z pokonanym bossem; zapisujemy raz na piętro. */
  private readonly bossProgress = new BossProgress(HighscoreStorage.browserStorage());
  private bossProgressSaved = false;
  /** Start w arenie bossa (`?boss=1`). */
  private atBoss = false;
  /**
   * Areny bossów (krok 90): piętro to sama arena — bez wrogów w pokojach, kapliczki, pułapek, zasadzki,
   * ukrytej komnaty i modyfikatora piętra; gracz startuje w arenie, a po walce teleportuje się dalej.
   */
  private bossRushArena: BossRushArena | null = null;
  private floorNumber = 1;
  private stairsUnlocked = false;
  /** Gracz stoi na otwartych schodach (HUD i napis nad schodami). */
  private onStairs = false;
  private stairsPrompt: UiText | null = null;
  private isTransitioning = false;
  private deathHandled = false;
  /** Krok 169: run zakończony zwycięstwem (ekran ZWYCIĘSTWO zamiast POLEGŁEŚ). */
  private victory = false;

  constructor() {
    super(SceneKey.Game);
  }

  init(sceneData: FloorSceneData): void {
    // Ukryty bot-partner (krok 149): `?bot=1` w adresie dokłada P2 sterowanego przez AI (też po menu i ekranie wyboru).
    // Krok U9a: „Graj z botem” z menu prosi o bota w danych sceny (bohater bota — następny po bohaterze gracza).
    const botRequest = sceneData.bot ? { hero: null } : parseBotParam(window.location.search, PARTNER_BOT_CONFIG.urlParam, parseHeroId);
    const withBot = withPartnerBot(sceneData, botRequest, SELECTABLE_HEROES);
    const data = withBotPracticeItems(withBot, !sceneData.coop && isBotCoop(withBot));
    this.replay = data.replay && canReplay(data.replay) ? new InputReplay(data.replay) : null;
    this.replayStart = -1;
    this.runSeed = data.runSeed;
    this.bossProgressSaved = false;
    // Krok U9a: zapis runu z botem pamięta bota (wczytany run wraca z nim, a nie z padem jako P2).
    const savedPartner = data.coop && (isBotCoop(data) ? { ...data.coop.partner, bot: true as const } : data.coop.partner);
    this.checkpoint = this.replay ? null : { runSeed: data.runSeed, floor: data.floor, run: data.run, ...(savedPartner && { coop: savedPartner }) };
    this.atBoss = data.atBoss === true;
    this.bossRushArena = isBossRush(data.run.mode) ? new BossRushArena(BOSS_RUSH_CONFIG.teleportDelayMs) : null;
    this.saveLock = new BossSaveLock(this.bossRushArena !== null);
    this.shrine = null;
    this.cursedChest = null;
    this.crusher = null;
    this.memory = null;
    this.lightTrial = null;
    this.flood = null;
    this.diving = false;
    this.diveScene = null;
    this.vault = null;
    this.pendulums = null;
    this.trialRoomId = null;
    this.trialKind = null;
    this.floorNumber = data.floor;
    this.run = new RunState(data.run);
    this.startHp = data.run.hp;
    this.toast = null;
    this.itemNotice = null;
    this.death = null;
    this.deathPad = null;
    this.stairsUnlocked = false;
    this.onStairs = false;
    this.stairsPrompt = null;
    this.isTransitioning = false;
    this.deathHandled = false;
    this.victory = false;
    this.bossTimer = new BossTimer();
    this.bossTimeNote = null;
    this.bossBest = null;
    this.galleryEnemies = new Set();
    this.secretRoom = null;
    this.minimap = null;
    this.minimapRoute = null;
    this.gamePaused = false;
    this.herald = null;
    this.heroes = [];
    this.coop = data.coop ?? null;
    this.partner = null;
    this.partnerInput = null;
    this.partnerItems = [...(this.coop?.partner.items ?? [])];
    this.partnerActions = null;
    this.revives.clear();
    this.coopScore = this.coop ? new CoopScore() : null;
    this.reviveGfx = null;
    this.lastReviveAt = 0;
    this.leashFrom = null;
    this.ambush = null;
    this.itemSources = null;
    this.roomEvents = null;
    this.ambushGhosts = new Set();
    this.stolenItem = null;
    this.lurkerDens = [];
    this.ambient = null;
    this.traps = null;
    this.breakables = null;
    this.arenaConditions = null;
    this.focusRing = null;
  }

  create(): void {
    const generator = new DungeonGenerator(getDungeonConfigForFloor(this.floorNumber));
    // Krok 187: klatka schodowa w jednym pionie — narożnik areny losowany raz na run.
    const generated = generator.generate(deriveSeed(this.runSeed, this.floorNumber), { stairsCorner: runStairsCorner(this.runSeed) });
    // Galerie za kratami na arenie bossa (krok 44, Strażnik Bram) — przed dekorowaniem, bo zmieniają kafle.
    const galleries = bossForFloor(this.floorNumber).galleries;
    const carved = galleries ? carveArenaGalleries(generated, galleries.sides, galleries.depth) : { floor: generated, posts: [] };
    this.dungeon = carved.floor;
    this.galleryPosts = carved.posts;
    const biome = biomeForFloor(this.floorNumber);
    this.biome = biome;
    const tileset = this.cache.json.get(biome.tileset.jsonKey) as TilesetMeta;
    // Ukryta komnata (krok 46): rysujemy piętro z komnatą w przebraniu muru; prawdziwy obraz czeka na odsłonięcie.
    // Zasadzka (krok 49): co 1–2 piętra jeden zwykły pokój staje się pokojem zasadzki — przed dekorowaniem (kraty).
    this.ambushRoomId = null;
    // Budżet przedmiotów (krok 212): które dodatkowe źródła (kapliczka, zasadzka, skrzynia, próba) są na tym piętrze.
    this.itemSources = itemSourcesForFloor(this.runSeed, this.floorNumber);
    const forcedAmbush = parseStartOverrides(window.location.search).ambush;
    if (!this.bossRush && (forcedAmbush || this.sourceScheduled(ItemSource.Ambush, hasAmbush(this.runSeed, this.floorNumber, AMBUSH_CONFIG)))) {
      const plan = planAmbushRoom(this.dungeon, AMBUSH_CONFIG, createRng(deriveSeed(this.dungeon.seed, AMBUSH_ROOM_SEED_SALT)));
      if (plan) {
        this.dungeon = plan.floor;
        this.ambushRoomId = plan.roomId;
      }
    }
    // Zabójcza próba (kroki 193, 195): najwyżej jedna na piętro — zwykły pokój staje się pustym pokojem z ołtarzem.
    this.trialRoomId = null;
    this.trialKind = null;
    const forcedTrial = parseStartOverrides(window.location.search).trial ?? null;
    if (!this.bossRush && (forcedTrial !== null || this.sourceScheduled(ItemSource.Trial, true))) {
      const trialPlan = planDeadlyTrial(
        this.dungeon,
        this.floorNumber,
        { trial: DEADLY_TRIAL_CONFIG, crusher: CRUSHER_CONFIG, memory: MEMORY_CONFIG, light: LIGHT_TRIAL_CONFIG, flood: FLOOD_CONFIG, pendulums: PENDULUM_CONFIG },
        createRng(deriveSeed(this.dungeon.seed, CRUSHER_ROOM_SEED_SALT)),
        // Budżet przedmiotów (krok 212) sam rzucił szansę próby — planer tylko szuka pokoju (null = stare losowanie).
        forcedTrial ?? (this.itemSources === null ? null : 'any'),
      );
      if (trialPlan) {
        this.dungeon = trialPlan.floor;
        this.trialRoomId = trialPlan.roomId;
        this.trialKind = trialPlan.kind;
      }
    }
    // Zmienne warunki areny (krok 160): rekwizyty i grube mury z gruzu stoją od początku piętra.
    const arenaConfig = biome.arenaConditions ?? null;
    const floorWithoutRubble = this.dungeon;
    this.arenaLayout = arenaConfig
      ? planArenaLayout(this.dungeon, this.dungeon.rooms[this.dungeon.bossRoomId]!, arenaConfig, createRng(deriveSeed(this.dungeon.seed, ARENA_LAYOUT_SEED_SALT)))
      : null;
    const rubble = this.arenaLayout?.rubble ?? [];
    if (rubble.length > 0) this.dungeon = withWallTiles(this.dungeon, rubble);
    this.secretArea = this.bossRush ? null : secretArea(this.dungeon);
    const shown = this.secretArea ? disguiseFloor(this.dungeon, this.secretArea) : this.dungeon;
    // Pochodnie przed dekorowaniem: detale lica muru omijają kafle z uchwytem.
    const torchSpots = planTorches(shown, TORCH_PLACEMENT, deriveSeed(this.dungeon.seed, TORCH_SEED_SALT));
    const dress = (floor: DungeonFloor) =>
      dressFloor(floor, tileset, biome.dressing, deriveSeed(this.dungeon.seed, DRESSING_SEED_SALT), { torches: torchSpots });
    const dressed = dress(shown);
    this.rubbleDressings =
      rubble.length > 0
        ? [dressed, dress(withWallTiles(floorWithoutRubble, rubble.filter((r) => r.phase >= 2))), dress(floorWithoutRubble)]
        : [];
    // Minimapa widzi piętro w przebraniu — ukryta komnata nie wyda się przed odsłonięciem.
    // Na arenach bossów jej nie ma (krok 97a): sama arena, nie ma czego szukać.
    this.minimap = this.bossRush ? null : new MinimapExplorer(shown, MINIMAP_CONFIG.revealRadius);
    // Trasa liczona po piętrze w przebraniu — nie prowadzi przez ukrytą komnatę.
    this.minimapRoute = this.bossRush ? null : new MinimapRoute(shown);
    const secret = this.secretArea ? { dressed: dress(this.dungeon), tiles: this.secretArea.tiles } : null;
    this.dungeonView = new DungeonView(this, this.dungeon, dressed, tileset, biome.tileset, secret);
    this.combatDecals = new CombatDecals(this, this.dungeon, biome.tileset, tileset, biome.dressing.combatDecals);
    // Piętro z mgłą (krok 28a) nie losuje „Mroku” — dwa ograniczenia widoku naraz byłyby nieczytelne. Areny bossów — bez modyfikatora.
    this.floorModifier = this.bossRush
      ? null
      : floorModifierFor(
          this.runSeed,
          this.floorNumber,
          FLOOR_MODIFIER_POOL,
          FLOOR_MODIFIER_CONFIG,
          (floor, modifier) => biomeForFloor(floor).fog === null || !limitsVision(modifier),
        );
    this.floorEffects = floorEffectsOf(this.floorModifier);

    this.physics.world.setBounds(0, 0, this.dungeonView.widthPx, this.dungeonView.heightPx);
    // Krok 114: fizyka krokiem klatki obrazu — bez szarpania na monitorach 120/144 Hz.
    installSmoothPhysics(this);

    const spawn = DungeonView.tileToWorldCenter(
      this.atBoss || this.bossRush ? this.bossStartTile() : this.vaultStartTile() ?? this.dungeon.playerSpawn,
    );
    this.player = new Player(this, spawn.x, spawn.y, this.run.hero, this.currentLoadout(), this.startHp);
    this.physics.add.collider(this.player, this.dungeonView.collisionLayer);
    this.partner = this.coop ? this.spawnPartner(this.coop, spawn) : null;
    this.party = new Party(this.partner ? [this.player, this.partner] : [this.player]);

    this.setupCombat();
    this.setupLoot();
    if (!this.bossRush) {
      this.setupShrine();
      this.setupCursedChest();
      this.setupRuinsProps();
    }
    this.setupSecretRoom();
    this.setupAmbush();
    const beforeTrial = this.children.length;
    this.setupTrial();
    this.cullTrialArt(beforeTrial);
    this.createStairsPrompt();
    this.stairsGlow = new StairsGlow(this, this.dungeon.stairs, tileset.colors.ash.map(hexColor));
    this.inputController = createPlayerInput(this, this.coop?.devices[0]);
    this.partnerInput = this.coop && this.partner ? this.createPartnerInput(this.coop, this.partner) : null;
    // Krok 263: „Kontynuuj” w tej sesji wraca na te same urządzenia (zapis ich nie pamięta).
    if (this.coop && !isBotCoop({ coop: this.coop })) this.registry.set(COOP_DEVICES_KEY, this.coop.devices);
    this.setupCamera();
    this.setupDebugKeys();
    this.setupPause();

    this.setupLighting(biome.tileset, tileset, torchSpots);
    // Lustrzana komnata (krok 124): odbicia postaci i błyski polerowanej posadzki.
    if (biome.mirrorFloor) new MirrorFloor(this, this.dungeon, biome.mirrorFloor);
    this.setupAmbientLife(biome);
    // Krok 158: ciche odgłosy biomu spoza kadru; w walce z bossem milkną.
    // Krok 159: część odgłosów widać — drżenie i pył w Piekle, kurz w ruinach, przelot kruka na Cmentarzysku.
    const echoes = new SoundscapeEchoes(this);
    new BiomeSoundscape(
      this,
      SOUNDSCAPES[biome.id],
      () => SOUNDSCAPE_CONFIG.silentInBossFight && (this.bossFight?.isFighting ?? false),
      (pick, x, y) => echoes.play(pick, x, y),
    );

    if (!this.scene.isActive(SceneKey.Hud)) {
      const hudData: HudSceneData = { source: this };
      this.scene.launch(SceneKey.Hud, hudData);
    } else {
      // Nowy run po śmierci w cysternie: HUD wciąż czytał ze sceny podwodnej.
      (this.scene.get(SceneKey.Hud) as unknown as { useSource(source: HudSource): void }).useSource(this);
    }

    if (this.bossRush) {
      this.showToast(BOSS_RUSH_TEXT.startToast);
    } else if (this.floorModifier) {
      // Krok 251: modyfikator ogłasza karta HUD-u (`HudScene`) — bez drugiego, takiego samego komunikatu.
    } else if (this.run.practice) {
      this.showToast('Run testowy — wynik nie trafi na tablicę');
    } else if (this.run.fromSave) {
      this.showToast(SAVE_TEXT.loadedToast);
    } else if (this.run.mode === RunMode.FloorSelect && !FLOOR_SELECT_CONFIG.ranked) {
      this.showToast(FLOOR_SELECT_TEXT.startToast(startFloorInfo(this.floorNumber).label));
    }
    this.cameras.main.fadeIn(250, 0, 0, 0);
    this.setupDiagnostics();
    this.setupAudio();
    if (!this.replay && this.unrankedReason() === null) void this.bossRecords.sync();
    // `?flooded=1` (krok 222): test Zatopionej cysterny bez próby wody.
    if (parseStartOverrides(window.location.search).flooded && !this.bossRush) this.time.delayedCall(900, () => this.diveUnderwater());
    // `?trapvault=1` (krok 226): od razu klapa i Komnaty Pułapek, bez próby zgniatacza.
    if (parseStartOverrides(window.location.search).trapvault && !this.bossRush) this.time.delayedCall(900, () => this.beginTrapDrop());
    // Autozapis „Kontynuuj” (krok 91): stan z wejścia na piętro; po śmierci znika.
    // Arena bossów to od razu walka (krok 121) — stary autozapis z poprzedniej areny też znika.
    if (this.checkpoint) {
      if (this.saveLock.locked) this.saves.remove('auto');
      else this.saves.save('auto', this.checkpoint, Date.now());
    }
  }

  /** Dziennik diagnostyczny (krok 55): okruch „nowe piętro” i stan gry do pulsu (po twardym wyrzuceniu to ostatni ślad). */
  private setupDiagnostics(): void {
    diag.startRecording(
      {
        runSeed: this.runSeed,
        floor: this.floorNumber,
        hero: this.run.hero,
        gold: this.run.gold,
        items: [...this.run.items],
        hp: this.startHp,
        practice: this.run.practice,
        startedAt: Date.now(),
      },
      this.time.now,
    );
    this.stuck = new StuckDetector();
    this.bossStall = new BossStallDetector();
    this.lastStairsUnlocked = false;
    this.lastBossFighting = false;
    this.nextProbeAt = 0;
    for (const issue of floorConnectivityIssues(this.dungeon)) diag.note('floor-disconnected', { floor: this.floorNumber, seed: this.runSeed }, 'error', issue);
    diag.note('floor-start', { floor: this.floorNumber, seed: this.runSeed, hero: this.run.hero, biome: this.biome.id, practice: this.run.practice, mode: this.run.mode, gold: this.run.gold });
    diag.setState(() => {
      const tile = DungeonView.worldToTile(this.player.x, this.player.y);
      return {
        scene: 'game',
        floor: this.floorNumber,
        seed: this.runSeed,
        hero: this.run.hero,
        hp: Math.round(this.player.health.value),
        maxHp: Math.round(this.player.health.max),
        gold: this.run.gold,
        items: this.run.items.length,
        tile: `${tile.x},${tile.y}`,
        bossFight: this.bossFight.isFighting,
        bossDefeated: this.bossFight.isDefeated,
        stairsUnlocked: this.stairsUnlocked,
        dead: this.player.isDead,
        transition: this.isTransitioning,
      };
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => diag.setState(null));
    // Kursor-broń bohatera w trakcie gry (krok 178); poza sceną gry (menu, wyniki) wraca celownik.
    setGameCursor(HERO_CURSOR[this.run.hero]);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setGameCursor(DEFAULT_CURSOR));
  }

  private replay: InputReplay | null = null;
  private replayStart = -1;
  private lastBossFighting = false;
  /** Muzyka gra w trybie walki z bossem (krok 116). */
  private musicIntense = false;
  private nextSanityAt = 0;
  private nextProbeAt = 0;
  private lastStairsUnlocked = false;
  private stuck = new StuckDetector();
  private bossStall = new BossStallDetector();
  private displayLimit = new LimitWatch('obiekty na scenie', DIAGNOSTICS.anomalies.limits.displayObjects);
  private enemyLimit = new LimitWatch('żywi wrogowie', DIAGNOSTICS.anomalies.limits.enemies);
  private moveHeld = false;

  /** Co sekundę: zmiany walki z bossem (okruchy) i kontrola poprawności stanu gracza (NaN, poza mapą, HP poza zakresem). */
  private diagnosticsTick(time: number): void {
    if (this.bossFight.isFighting !== this.lastBossFighting) {
      this.lastBossFighting = this.bossFight.isFighting;
      diag.note(this.lastBossFighting ? 'boss-fight-start' : 'boss-fight-end', { floor: this.floorNumber, defeated: this.bossFight.isDefeated });
    }
    if (this.stairsUnlocked && !this.lastStairsUnlocked) {
      this.lastStairsUnlocked = true;
      const tile = DungeonView.worldToTile(this.player.x, this.player.y);
      if (!reachable(this.dungeon, tile, this.dungeon.stairs)) diag.note('stairs-unreachable', { floor: this.floorNumber, tile: `${tile.x},${tile.y}` }, 'error', 'Schody odblokowane, ale nieosiągalne z miejsca gracza');
    }
    if (time >= this.nextProbeAt) {
      this.nextProbeAt = time + DIAGNOSTICS.anomalies.sampleMs;
      const found = [
        this.stuck.update(time, { moveHeld: this.moveHeld, exempt: this.player.isDead || this.player.isParalyzed(time) || this.player.isDashing(time), x: this.player.x, y: this.player.y }),
        this.bossStall.update(time, this.bossFight.getStatus()?.hp ?? null),
        this.displayLimit.check(time, this.children.length),
        this.enemyLimit.check(time, this.enemies.aliveCount),
      ];
      for (const anomaly of found) if (anomaly) diag.note(anomaly.kind, { floor: this.floorNumber, ...anomaly.data }, 'warn', anomaly.message);
    }
    if (time < this.nextSanityAt) return;
    this.nextSanityAt = time + 1000;
    const issues = sanityIssues(
      { x: this.player.x, y: this.player.y, hp: this.player.health.value, maxHp: this.player.health.max },
      { width: this.dungeon.width * TILE_SIZE, height: this.dungeon.height * TILE_SIZE },
    );
    for (const issue of issues) diag.note('insane-state', { floor: this.floorNumber }, 'error', issue);
  }

  /** Wejście z klawiatury, myszy i pada albo (tryb dev) z odtwarzanego nagrania; prawdziwe wejście trafia do nagrywarki (krok 56). */
  private nextActions(time: number): PlayerActions {
    if (this.replay) {
      if (this.replayStart < 0) {
        this.replayStart = time;
        diag.note('replay-start', { floor: this.floorNumber, seed: this.runSeed, durationS: Math.round(this.replay.durationMs / 1000) });
      }
      const actions = this.replay.actionsAt(time - this.replayStart);
      if (this.replay.finished && time - this.replayStart > this.replay.durationMs) {
        diag.note('replay-finished', { floor: this.floorNumber });
        this.replay = null;
      }
      return actions;
    }
    const actions = this.inputController.getActions({
      origin: { x: this.player.x, y: this.player.y },
      targets: () => this.aimTargets(),
      // Krok 227, telefon: bez celowania przez ściany; tryb arcade rozbija urny i atakuje sam w zasięgu broni.
      canSee: (point) => hasLineOfSight(this.dungeon, this.player, point, TILE_SIZE),
      breakables: () => [...(this.breakables?.targets() ?? []), ...(this.secretRoom?.targets() ?? [])],
      attackRange: arcadeReach(this.heroKit, this.player.combatConfig.meleeRange),
      hero: this.run.hero,
    });
    diag.recordInput(actions, time);
    return actions;
  }

  override update(time: number, delta: number): void {
    if (this.isTransitioning) return;
    // Krok 247: czas runu i walki z bossem liczy tylko klatki gry — pauza i karty nie wywołują tej pętli.
    if (!this.deathHandled) {
      this.run.addTime(delta);
      this.bossTimer.update(delta, { fighting: this.bossFight.isFighting, defeated: false });
    }
    this.diagnosticsTick(time);
    this.updateMusic();
    this.trackBossProgress();

    const actions = this.nextActions(time);
    this.moveHeld = actions.move.x !== 0 || actions.move.y !== 0;
    this.heroes[0]?.tick(actions, time);
    // Krok 227: pierścień wokół celu, który bohater ma na oku (telefon).
    if (this.inputController.focus) (this.focusRing ??= new FocusRing(this)).draw(this.player.isDead ? null : this.inputController.focus());
    // Co-op (etap C2): partner ze swojego urządzenia.
    const partnerHero = this.heroes[1];
    if (partnerHero && this.partnerInput) {
      const partner = partnerHero.player;
      this.partnerActions = this.partnerInput.getActions({ origin: { x: partner.x, y: partner.y }, targets: () => this.aimTargets() });
      partnerHero.tick(this.partnerActions, time);
      this.updateHeroBubble(this.player, partner, time);
    }
    const interactOf = (hero: Player) => (hero === this.player ? actions.interact : (this.partnerActions?.interact ?? false));
    this.enemies.update(time);
    this.punish?.update(time);
    this.horde?.update(time);
    this.roomEvents?.update(time);
    this.ceilingDrops?.update(time);
    this.cocoons?.update(time);
    this.stickyWebs?.update(time);
    this.puffballs?.update(time);
    this.wallDogs?.update(time);
    this.secretRoom?.update(time);
    this.ambush?.update(time);
    this.traps?.update(time);
    this.breakables?.update();
    this.braziers?.update(time);
    this.bossFight.update(time);
    this.bossMarks?.update(time);
    this.arenaConditions?.update(time);
    this.updateSaveLock();
    this.herald?.update(time);
    this.arenaGates.update();
    this.keepPlayerContained();
    this.projectiles.update(time);
    this.playerShots.update(
      time,
      (shot, owner) => {
        // Co-op: trafienie liczy się strzelcowi (kieł, rozprysk, nietykalność bossa spoza areny).
        const shooter = this.heroes.find((hero) => hero.player === owner) ?? this.heroes[0];
        const attacker = shooter?.player;
        // Krok 93: kieł leczy tylko za trafienie wroga lub bossa, nie kokonu (też spiżarni), purchawki czy urny.
        // Krok U11b: na Passie III strzał jest ciężki — przerywa zamach trafionego wroga.
        const signed = this.signed(shot, attacker);
        // Krok 249: znak bossa zatrzymuje pocisk swojego gracza, zanim trafi w cokolwiek za nim.
        const mark = this.bossMarks?.resolvePlayerShot(signed) ?? null;
        const creature = mark ? null : (this.enemies.resolvePlayerShot(signed, attacker?.weights.isHeavy ?? false) ?? this.bossFight.resolvePlayerShot(signed, attacker));
        const target =
          mark ?? creature ?? this.cocoons?.resolvePlayerShot(shot) ?? this.puffballs?.resolvePlayerShot(shot) ?? this.secretRoom?.resolvePlayerShot(shot) ?? this.breakables?.resolvePlayerShot(shot) ?? this.arenaConditions?.resolvePlayerShot(shot) ?? null;
        if (target) shooter?.afterShotHit(shot, target, creature !== null && !(creature instanceof LarderCocoon), time);
        return target;
      },
      () => this.aimTargets(),
    );
    this.loot.update(time);
    this.shrine?.update(interactOf);
    this.cursedChest?.update(time, interactOf);
    this.crusher?.update(time, interactOf);
    this.memory?.update(time, interactOf);
    this.lightTrial?.update(time, interactOf);
    this.flood?.update(time, interactOf);
    this.pendulums?.update(time, interactOf);
    this.vault?.update(time, interactOf);
    this.updateRevives(time);

    // Co-op: run trwa, dopóki stoi choć jeden bohater (powalonego wskrzesza partner).
    if (this.party.isDown) this.handlePlayerDeath();
    else this.checkStairs(interactOf);
    this.updateBossRush(time);
  }

  getHudData(): HudData {
    // HUD może odpytać scenę zanim create() zbuduje gracza (np. w trakcie restartu).
    const ready = Boolean(this.player?.active);
    return {
      floor: this.floorNumber,
      hero: this.run.hero,
      arenaLabel: this.bossRush ? arenaLabel(this.floorNumber, this.bossFight.name, TOWER_CONFIG) : null,
      floorModifier: this.hudFloorModifier(),
      hp: ready ? this.player.health.value : 0,
      maxHp: ready ? this.player.health.max : this.hero.stats.maxHp,
      dashReadiness: ready ? this.player.dashReadiness(this.time.now) : 1,
      ranged: ready
        ? this.player.rangedStatus(this.time.now)
        : { charges: this.heroCharges, maxCharges: this.heroCharges, rechargeProgress: 1 },
      beam: ready ? this.player.beamStatus(this.time.now) : null,
      ultimate: ready ? { ...this.player.ultimateStatus(this.time.now), name: this.hero.ultimate.name } : null,
      enemiesAlive: ready ? this.enemies.aliveCount : 0,
      stairsUnlocked: this.stairsUnlocked,
      onStairs: this.onStairs,
      canInteract: ready && !this.player.isDead && (this.onStairs || (this.shrine?.canOffer ?? false) || (this.cursedChest?.canOpen ?? false) || (this.crusher?.canActivate ?? false) || (this.memory?.canActivate ?? false) || (this.lightTrial?.canActivate ?? false) || (this.flood?.canActivate ?? false) || (this.pendulums?.canActivate ?? false) || (this.vault?.canTake ?? false)),
      isPlayerDead: ready && this.party.isDown,
      minimap: ready ? this.minimapData() : null,
      boss: ready ? this.bossFight.getStatus() : null,
      bossTimer: ready ? this.bossTimerHud() : null,
      bossPointers: ready ? this.bossPointers() : [],
      gold: this.run.gold,
      practice: this.run.practice,
      bossRush: this.bossRush,
      items: hudItems(this.run.itemCounts()),
      toast: this.currentToast(),
      itemNotice: this.currentItemNotice(),
      death: this.death,
      playerLabel: ready && this.partner ? `P1 · ${this.hero.name}` : '',
      partner: ready ? this.partnerHud() : null,
    };
  }

  /** Strzałki do walczących bossów poza kadrem (krok 136) — w pikselach ekranu HUD. */
  private bossPointers(): BossPointerData[] {
    const cam = this.cameras.main;
    const view = cam.worldView;
    const { marginPx, visibleInsetPx } = BOSS_POINTER_CONFIG;
    return this.bossFight.fightingPositions.flatMap((at) => {
      const screen = { x: (at.x - view.x) * cam.zoom, y: (at.y - view.y) * cam.zoom };
      const pointer = edgePointer(screen, GAME_WIDTH, GAME_HEIGHT, marginPx, visibleInsetPx);
      return pointer ? [pointer] : [];
    });
  }

  /** Panel P2 w HUD (co-op, etap C5). */
  private partnerHud(): HudPartnerData | null {
    const partner = this.partner;
    if (!partner) return null;
    const now = this.time.now;
    const counts = new Map<ItemId, number>();
    for (const id of this.partnerItems) counts.set(id, (counts.get(id) ?? 0) + 1);
    const hero = HERO_DEFINITIONS[this.heroIdOf(partner)];
    return {
      label: `${this.playerTag(partner)} · ${hero.name}`,
      hero: this.heroIdOf(partner),
      hp: Math.round(partner.health.value),
      maxHp: Math.round(partner.health.max),
      dashReadiness: partner.dashReadiness(now),
      ultimate: { ...partner.ultimateStatus(now), name: hero.ultimate.name },
      downed: partner.isDead && !this.party.isDown,
      reviveProgress: this.revives.get(partner)?.progress ?? 0,
      items: hudItems([...counts].map(([id, count]) => ({ id, count }))),
    };
  }

  /** Odkrywa mgłę wokół gracza i oddaje dane minimapy (null na arenie); arena bossa znika ze znaczników po jego pokonaniu. */
  private minimapData(): MinimapHudData | null {
    if (!this.minimap) return null;
    const player = DungeonView.worldToTile(this.player.x, this.player.y);
    // Co-op: mgłę minimapy odkrywają obaj bohaterowie.
    for (const member of this.party.living) this.minimap.reveal(DungeonView.worldToTile(member.x, member.y));
    this.minimap.reveal(player);
    const arena = this.dungeon.rooms[this.dungeon.bossRoomId];
    // Na arenie mapa chowa się zawsze, także we wspinaczce (krok 147, decyzja właściciela) — tu nie ma czego szukać.
    if (arena && player.x >= arena.x && player.y >= arena.y && player.x < arena.x + arena.width && player.y < arena.y + arena.height) {
      return null;
    }
    const boss = arena && !this.bossFight.isDefeated ? { x: arena.x + Math.floor(arena.width / 2), y: arena.y + Math.floor(arena.height / 2) } : null;
    // Podpowiedź drogi: do areny, a po bossie do schodów.
    const route = this.minimapRoute ? this.minimapRoute.route(player, boss ?? this.dungeon.stairs, MINIMAP_CONFIG.route.maxTiles) : [];
    return {
      explorer: this.minimap,
      player,
      partner: this.partner ? DungeonView.worldToTile(this.partner.x, this.partner.y) : null,
      stairs: this.dungeon.stairs,
      boss,
      route,
      markers: roomMarkers({
        rooms: this.dungeon.rooms,
        shrine: this.shrine?.markerTile ?? null,
        ambushRoomId: this.ambush && !this.ambush.cleared ? this.ambushRoomId : null,
        trialRoomId: this.crusher?.markerPending || this.memory?.markerPending || this.lightTrial?.markerPending || this.flood?.markerPending || this.pendulums?.markerPending ? this.trialRoomId : null,
        elites: [...this.enemies.living].filter((e) => isElite(e.definition)).map((e) => DungeonView.worldToTile(e.x, e.y)),
      }),
    };
  }

  /** Loadout pierwszego gracza (przedmioty runu); partner liczy swój w `HeroCombat`. */
  private currentLoadout(): PlayerLoadout {
    return heroLoadout(this.run.hero, this.run.items, this.floorEffects, this.heroes[0]?.ultimates.isRaging(this.time.now) ?? false);
  }

  /**
   * Drugi bohater (co-op, etap C2): obok pierwszego, gdy jest tam podłoga, inaczej na tym samym miejscu
   * (kolizja ciał ich rozsunie). Własne przedmioty i HP z poprzedniego piętra.
   */
  /** Sterowanie P2: urządzenie drugiego gracza albo bot-partner (krok 149). */
  private createPartnerInput(coop: CoopSceneData, partner: Player): PlayerInput {
    if (!isBotCoop({ coop })) return createPlayerInput(this, coop.devices[1]);
    return new BotPartnerInput(this, {
      self: () => partner,
      leader: () => this.player,
      kit: HERO_DEFINITIONS[coop.partner.hero].kit.kind,
      floor: () => this.dungeon,
      warp: (to) => this.warpBot(partner, to),
      // Krok U11b: bot zna czerwień — odskakuje z pasa ataku kary.
      threats: () => this.punish?.threats() ?? [],
      // Kroki 193, 195: gdy ściany ołtarza zgniatacza jadą, bot chowa się w najbliższej luce; w próbie Memory idzie
      // po kaflach omijających płytki do swojej płytki albo stoi.
      refuge: (from) => this.crusher?.refugeFor(from) ?? this.memory?.refugeFor(from) ?? this.lightTrial?.refugeFor(from, this.time.now) ?? this.flood?.refugeFor(from, this.time.now) ?? this.pendulums?.refugeFor(from) ?? null,
      // Krok U9a: bossa bot goni po całej arenie.
      bosses: () => this.bossFight.fightingPositions,
      // Krok 249: swój znak bossa bije, cudzy zostawia; elitę z parą tarcz zachodzi od drugiej strony.
      adjustTargets: (targets) => this.botTargets(targets),
    });
  }

  /** Bot utknął albo został w tyle — staje obok gracza (krok 149). */
  private warpBot(bot: Player, near: Vector2): void {
    if (bot.isDead) return;
    const isWalkable = (at: Vector2) => {
      const tile = DungeonView.worldToTile(at.x, at.y);
      return this.dungeon.tiles[tile.y * this.dungeon.width + tile.x] === TileType.Floor;
    };
    const to = spotBeside(near, COOP_CONFIG.partnerSpawnOffsetPx, isWalkable);
    this.effects.impact(bot.x, bot.y, TILE_SIZE * 0.5);
    bot.setPosition(to.x, to.y);
    (bot.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
    this.effects.impact(to.x, to.y, TILE_SIZE * 0.5);
    this.leashFrom = null;
    diag.note('bot-warp', { floor: this.floorNumber });
  }

  /** P2 to bot-partner (krok 149). */
  private get botPartner(): boolean {
    return this.coop !== null && isBotCoop({ coop: this.coop });
  }

  /**
   * Krok 152 (pomysł właściciela): bohaterowie jak bańki żelu — mogą lekko na siebie najść, sprężyna ich rozpycha
   * (dodatek do chodu w następnej klatce, więc mury dalej trzymają). Nowe zetknięcie „plumka” i puszcza kółko.
   */
  private updateHeroBubble(a: Player, b: Player, now: number): void {
    const config = COOP_CONFIG.bubble;
    const { push, overlap } = a.isDead || b.isDead ? { push: { x: 0, y: 0 }, overlap: 0 } : bubblePush(a, b, config);
    a.setBubblePush(push);
    b.setBubblePush({ x: -push.x, y: -push.y });
    if (this.bubbleContact.update(overlap, now, config)) {
      const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      drawBubbleRipple(this, at);
      sound.play(SoundCue.HeroBubble, at);
    }
  }

  private spawnPartner(coop: CoopSceneData, at: Vector2): Player {
    const { partner } = coop;
    const offset = COOP_CONFIG.partnerSpawnOffsetPx;
    const walls = this.dungeonView.collisionLayer;
    const side = [offset, -offset].map((dx) => ({ x: at.x + dx, y: at.y })).find((p) => !(walls.getTileAtWorldXY(p.x, p.y)?.collides ?? false)) ?? at;
    const player = new Player(this, side.x, side.y, partner.hero, heroLoadout(partner.hero, partner.items, this.floorEffects, false), partner.hp);
    this.physics.add.collider(player, walls);
    // Krok 152: bez twardej kolizji między bohaterami — odpycha ich „żelowa” bańka (`updateHeroBubble`).
    return player;
  }

  private get hero() {
    return HERO_DEFINITIONS[this.run.hero];
  }

  /** Segmenty HUD przed zbudowaniem gracza: kule Czarodziejki albo ładunki strzału. */
  private get heroCharges(): number {
    return sorceryOf(this.hero.kit)?.orbs.maxOrbs ?? this.hero.combat.ranged.maxCharges;
  }

  /** Wywoływane po pokonaniu bossa — zamyka pętlę piętra. */
  private unlockStairs(): void {
    if (this.stairsUnlocked) return;
    this.stairsUnlocked = true;
    this.dungeonView.openStairs();
    this.stairsGlow.open();
  }

  /** Wabik: pierwszy stojący totem łucznika (każdy bohater ma własne ultimate). */
  private aggroTarget(): Vector2 | null {
    for (const hero of this.heroes) {
      const lure = hero.ultimates.aggroTarget;
      if (lure) return lure;
    }
    return null;
  }

  /** Cele ataków bohaterów na piętrze — kolejność trafień jak przed co-opem. */
  private heroStrikes(): HeroStrikeTargets {
    return {
      melee: (hit, attacker) => {
        const swing = this.signed(hit, attacker);
        // Krok U11b: na Passie III cios jest ciężki — przerywa zamach trafionych wrogów.
        const creatureHits = this.enemies.resolvePlayerMelee(swing, attacker.weights.isHeavy) + this.bossFight.resolvePlayerMelee(swing, attacker);
        this.bossMarks?.resolvePlayerMelee(swing);
        this.cocoons?.resolvePlayerMelee(swing);
        this.puffballs?.resolvePlayerMelee(swing);
        this.secretRoom?.resolvePlayerMelee(swing);
        this.breakables?.resolvePlayerMelee(swing);
        this.arenaConditions?.resolvePlayerMelee(swing);
        return creatureHits;
      },
      beam: (hit, attacker) => {
        const beam = this.signed(hit, attacker);
        const creatureHits = this.enemies.resolvePlayerBeam(beam, attacker.weights.isHeavy) + this.bossFight.resolvePlayerBeam(beam, attacker);
        this.bossMarks?.resolvePlayerBeam(beam);
        this.cocoons?.resolvePlayerBeam(beam);
        this.puffballs?.resolvePlayerBeam(beam);
        this.secretRoom?.resolvePlayerBeam(beam);
        this.breakables?.resolvePlayerBeam(beam);
        this.arenaConditions?.resolvePlayerBeam(beam);
        return creatureHits;
      },
      splash: (hit, attacker) => {
        const strike = this.signed(hit, attacker);
        this.enemies.resolveSplash(strike);
        this.bossFight.resolveSplash(strike, attacker);
        this.bossMarks?.resolveSplash(strike);
      },
      clearShots: (center, radius) => this.projectiles.clearInRadius(center, radius),
      dash: (hit, alreadyHit, attacker) => {
        const sweep = this.signed(hit, attacker);
        this.enemies.resolveDashSweep(sweep, alreadyHit);
        this.bossFight.resolveDashSweep(sweep, alreadyHit, attacker);
        this.bossMarks?.resolveDashSweep(sweep, alreadyHit);
        this.cocoons?.resolveDashSweep(sweep, alreadyHit);
        this.puffballs?.resolveDashSweep(sweep, alreadyHit);
        this.secretRoom?.resolveDashSweep(sweep, alreadyHit);
        this.breakables?.resolveDashSweep(sweep, alreadyHit);
        this.arenaConditions?.resolveDashSweep(sweep, alreadyHit);
      },
    };
  }

  /** Krok 248: w co-opie cios niesie autora (combo i licznik); solo — bez zmian. */
  private signed<T extends object>(strike: T, attacker: Player | undefined): T & { readonly credit?: HitCredit } {
    if (!this.coopScore || !attacker) return strike;
    return { ...strike, credit: this.coopScore.credit(this.seatOf(attacker)) };
  }

  private seatOf(hero: Player): number {
    return hero === this.player ? 0 : 1;
  }

  /** Co-op (krok 249): jedna elita na piętro dostaje parę tarcz (`?tarcze=1` — wszystkie). */
  private withTwinShields(spawns: Parameters<typeof assignTwinShields>[0], elites: ReturnType<typeof rollElites>): ReturnType<typeof rollElites> {
    const rng = createRng(deriveSeed(this.dungeon.seed, TWIN_SHIELD_SEED_SALT));
    const all = parseStartOverrides(window.location.search).twinShields ?? false;
    return assignTwinShields(spawns, elites, rng, COOP_CONFIG.twinShieldsPerFloor, all);
  }

  /** Co-op (krok 249): znaki na dwoje na arenie bossa. */
  private createBossMarks(): BossMarkManager {
    const tile = arenaCenter(this.dungeon.rooms[this.dungeon.bossRoomId]!);
    const walls = this.dungeonView.collisionLayer;
    const { width, tiles } = this.dungeon;
    return new BossMarkManager({
      scene: this,
      encounter: this.bossFight,
      effects: this.effects,
      center: { x: tile.x * TILE_SIZE, y: tile.y * TILE_SIZE },
      isFree: (at) =>
        tiles[Math.floor(at.y / TILE_SIZE) * width + Math.floor(at.x / TILE_SIZE)] !== TileType.Wall &&
        !(walls.getTileAtWorldXY(at.x, at.y)?.collides ?? false),
      partnerDown: () => this.party.living.length < this.party.members.length,
    });
  }

  /** Cele bota-partnera (krok 249): bez cudzego znaku bossa, a przy parze tarcz — z miejscem po przeciwnej stronie. */
  private botTargets(targets: readonly BotTarget[]): BotTarget[] {
    const marks = this.bossMarks?.aimTargets ?? [];
    const same = (a: Vector2, b: Vector2): boolean => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
    const out: BotTarget[] = [];
    for (const target of targets) {
      const mark = marks.find((m) => same(m, target));
      if (mark) {
        if (mark.seat === 1 && this.bossMarks!.botShouldHit(1)) out.push({ ...target, boss: true });
        continue;
      }
      const elite = this.enemies.living.find((e) => same(e, target));
      const twin = elite?.twinShield(this.time.now);
      if (!twin) {
        out.push(target);
        continue;
      }
      // Gracz trzyma tarczę — stań po drugiej stronie niż jego cios; inaczej po drugiej stronie niż on sam.
      const hold = twin.hold?.seat === 0 ? twin.hold : null;
      const angle = hold ? hold.angle : Math.atan2(this.player.y - target.y, this.player.x - target.x);
      out.push({ ...target, flankDir: { x: -Math.cos(angle), y: -Math.sin(angle) } });
    }
    return out;
  }

  private setupCombat(): void {
    this.effects = new CombatEffects(this);
    // Krok 170: Korona Szlamu zbiła trafienie.
    this.events.off(PLAYER_JELLY_EVENT);
    this.events.on(PLAYER_JELLY_EVENT, (hero: Player) => this.effects.floatingText(hero.x, hero.y - 22, 'galareta', '#c49aff'));
    // Płomienie ognia walki stają tylko na podłodze (krok 144) — pas bocianów sięga za mury areny.
    const { width, height, tiles } = this.dungeon;
    this.effects.fire.setFloorCheck((x, y) => {
      const tx = Math.floor(x / TILE_SIZE);
      const ty = Math.floor(y / TILE_SIZE);
      return tx >= 0 && ty >= 0 && tx < width && ty < height && tiles[ty * width + tx] !== TileType.Wall;
    });
    const onPlayerHit = (): void => this.effects.playerHit();

    this.projectiles = new ProjectileManager(this, this.dungeonView.collisionLayer, this.party, onPlayerHit, this.combatDecals);
    this.playerShots = new PlayerShotManager(this, this.dungeonView.collisionLayer);
    this.gateWait = new GateWait<Enemy>(GATE_WAIT_CONFIG, this.dungeon, TILE_SIZE);
    this.enemies = new EnemyManager({
      scene: this,
      floor: this.dungeon,
      floorNumber: this.floorNumber,
      floorEffects: this.floorEffects,
      hpMultiplier: this.balance.enemyHpMultiplier,
      enemyVariants: this.biome.enemyVariants,
      walls: this.dungeonView.collisionLayer,
      party: this.party,
      projectiles: this.projectiles,
      effects: this.effects,
      decals: this.combatDecals,
      onPlayerHit,
      onEnemyKilled: (enemy) => {
        // Czerwie Gniazdownika (krok 122): bez łupu i bez ładowania ultimate — gniazda nie da się farmić.
        if (this.enemies.isBroodling(enemy)) return;
        // Upiory zasadzki rozwiewają się bez łupu — nagrodą jest przynęta.
        this.player.addUltimateKill(this.time.now);
        if (this.ambushGhosts.has(enemy)) return;
        this.devourerHeal();
        const table = applyFloorToEnemyLoot(ENEMY_LOOT[enemy.definition.type], this.floorEffects);
        this.dropLoot({ x: enemy.x, y: enemy.y }, isElite(enemy.definition) ? eliteLoot(table, ELITE_CONFIG) : table);
      },
      aggroTarget: () => this.aggroTarget(),
      gateWait: this.gateWait,
      ignoresGates: (enemy) => this.galleryEnemies.has(enemy),
      onEliteSpotted: (enemy) => {
        if (ELITE_VISUAL.announceSpotted) this.showToast(eliteAnnouncement(enemy.definition.affixes ?? [], ELITE_CONFIG), ELITE_VISUAL.toastMs);
      },
    });
    // Krok U11a: przy Odsłonięciu III wróg dostaje okno na atak kary (dash ratuje zawsze).
    this.punish = this.player.weights.enabled
      ? new PunishManager({
          scene: this,
          floor: this.dungeon,
          party: this.party,
          walls: this.dungeonView.collisionLayer,
          enemies: this.enemies,
          config: COMBAT_WEIGHT_CONFIG,
          rng: createRng(deriveSeed(this.dungeon.seed, PUNISH_SEED_SALT)),
          onPlayerHit,
        })
      : null;

    // Areny bossów (krok 90): bez wrogów w pokojach i bez zagrożeń biomu poza areną — tylko boss i jego pomocnicy.
    if (!this.bossRush) {
      const rng = createRng(deriveSeed(this.dungeon.seed, ENCOUNTER_SEED_SALT));
      const encounters = withExtraEnemies(getEncounterConfigForFloor(this.floorNumber), this.balance.extraEnemiesPerRoom);
      // Gniazdownicy (krok 122): własny strumień RNG — reszta rozmieszczenia jak dotąd.
      const nesterRng = createRng(deriveSeed(this.dungeon.seed, NESTER_SEED_SALT));
      const nested = assignNesters(this.dungeon, planEncounters(this.dungeon, encounters, rng), encounters.nester, nesterRng);
      // Czyhacze (krok 123): po gniazdach, własny strumień RNG — pokój z gniazdem nie dostaje Czyhacza.
      const spawns = assignLurkers(this.dungeon, nested, encounters.lurker, createRng(deriveSeed(this.dungeon.seed, LURKER_SEED_SALT)));
      this.lurkerDens = spawns.filter((s) => s.type === EnemyType.Lurker).map((s) => s.tile);
      // Elity (krok 42): własny strumień RNG — nie zmienia rozmieszczenia wrogów.
      const eliteRng = createRng(deriveSeed(this.dungeon.seed, ELITE_SEED_SALT));
      const elites = rollElites(spawns, ELITE_CONFIG, this.floorNumber, eliteAffixCount(this.floorNumber, TOWER_CONFIG), eliteRng);
      this.enemies.spawnAll(spawns, this.coop ? this.withTwinShields(spawns, elites) : elites);
      // Galarety (krok 246): po elitach (nie bywają elitami), własny strumień RNG — reszta piętra jak dotąd.
      const jellyRng = createRng(deriveSeed(this.dungeon.seed, JELLY_SEED_SALT));
      this.enemies.spawnAll(planJellies(this.dungeon, jellyPlacementForFloor(this.floorNumber, this.coop !== null), spawns.map((s) => s.tile), jellyRng));
    }
    this.horde = this.createHorde();
    this.roomEvents = this.createRoomEvents();
    const biome = this.bossRush ? null : this.biome;

    const drops = biome?.ceilingDrops;
    this.ceilingDrops = drops
      ? new CeilingDropManager({
          scene: this,
          floor: this.dungeon,
          floorNumber: this.floorNumber,
          config: drops,
          rng: createRng(deriveSeed(this.dungeon.seed, CEILING_DROP_SEED_SALT)),
          party: this.party,
          enemies: this.enemies,
          effects: this.effects,
          onPlayerHit,
        })
      : null;

    const cocoons = biome?.cocoons;
    this.cocoons = cocoons
      ? new CocoonManager({
          scene: this,
          floor: this.dungeon,
          floorNumber: this.floorNumber,
          config: cocoons,
          rng: createRng(deriveSeed(this.dungeon.seed, COCOON_SEED_SALT)),
          walls: this.dungeonView.collisionLayer,
          party: this.party,
          effects: this.effects,
          decals: this.combatDecals,
          onPlayerHit,
        })
      : null;

    const webs = biome?.stickyWebs;
    this.stickyWebs = webs
      ? new StickyWebField({
          scene: this,
          floor: this.dungeon,
          config: webs,
          rng: createRng(deriveSeed(this.dungeon.seed, STICKY_WEB_SEED_SALT)),
          party: this.party,
          avoid: this.cocoons?.tiles ?? [],
        })
      : null;

    const puffballs = biome?.puffballs;
    this.puffballs = puffballs
      ? new PuffballManager({
          scene: this,
          floor: this.dungeon,
          config: puffballs,
          rng: createRng(deriveSeed(this.dungeon.seed, PUFFBALL_SEED_SALT)),
          party: this.party,
        })
      : null;

    // Psy w ścianach palarni (krok 84): pies to zwykły Rusher biomu (wielki czarny dog).
    const wallDogs = biome?.wallDogs;
    this.wallDogs = wallDogs
      ? new WallDogManager({
          scene: this,
          floor: this.dungeon,
          config: wallDogs,
          rng: createRng(deriveSeed(this.dungeon.seed, WALL_DOG_SEED_SALT)),
          party: this.party,
          effects: this.effects,
          spawnDog: (at) => {
            this.enemies.spawnAt(EnemyType.Rusher, at);
          },
        })
      : null;

    // Paleniska Piekła (krok 41b): nie w pokoju kapliczki — jej miejsce liczymy tym samym ziarnem co ShrineSite.
    const braziers = biome?.braziers;
    const shrineTile = planShrineLocation(this.dungeon, createRng(deriveSeed(this.dungeon.seed, SHRINE_SEED_SALT)));
    this.braziers = braziers
      ? new BrazierManager({
          scene: this,
          floor: this.dungeon,
          floorNumber: this.floorNumber,
          config: braziers,
          rng: createRng(deriveSeed(this.dungeon.seed, BRAZIER_SEED_SALT)),
          party: this.party,
          avoid: shrineTile ? [shrineTile] : [],
          onPlayerHit,
        })
      : null;

    // Zmienne warunki areny (krok 160) — przed walką: lustra i słupy stają, zanim boss wybierze miejsce startu.
    const arenaConfig = this.biome.arenaConditions ?? null;
    this.arenaConditions =
      arenaConfig && this.arenaLayout
        ? new ArenaConditionManager({
            scene: this,
            floor: this.dungeon,
            arena: this.dungeon.rooms[this.dungeon.bossRoomId]!,
            view: this.dungeonView,
            config: arenaConfig,
            layout: this.arenaLayout,
            party: this.party,
            encounter: () => this.bossFight,
            effects: this.effects,
            rubbleDressings: this.rubbleDressings,
            rng: createRng(deriveSeed(this.dungeon.seed, ARENA_RUNTIME_SEED_SALT)),
            onPlayerHit,
          })
        : null;
    const arenaConditions = this.arenaConditions;
    this.playerShots.setTileHook(arenaConditions ? (shot, tile) => arenaConditions.onPlayerShotTile(shot, tile) : null);
    this.projectiles.setReflector(arenaConditions ? (shot, tile) => arenaConditions.reflectsEnemyShot(shot, tile) : null);

    // Duet bossów (krok 114; od kroku 127 także we wspinaczce): pająki w Grzybni, sprzątaczki na piętrze brunetki.
    const duet = duetForFloor(this.floorNumber, BOSS_DUETS, TOWER_CONFIG);
    this.bossFight = new BossEncounter({
      scene: this,
      floor: this.dungeon,
      floorNumber: this.floorNumber,
      walls: this.dungeonView.collisionLayer,
      party: this.party,
      bossHpMultiplier: this.balance.bossHpMultiplier,
      projectiles: this.projectiles,
      effects: this.effects,
      decals: this.combatDecals,
      onPlayerHit,
      // Krok U11b: przy pęknięciach III najbliższy atak obszarowy bossa jest przebijający (wspólna przerwa z wrogami).
      punishGate: (now) => this.punish?.claimBossWindow(now) ?? false,
      spawnRusher: (at) => {
        this.enemies.spawnAt(EnemyType.Rusher, at);
      },
      // Świta (krok 80): wróg biomu wynurza się (chwilę nietykalny i niegroźny), zanim ruszy.
      spawnHelper: (type, at) => this.enemies.spawnAt(type, at, [], { riseMs: RETINUE_MARKER_VISUAL.riseMs }),
      spawnSwarm: (at, count) => this.horde?.spawnAround(at, count),
      onDefeated: (position) => {
        this.dropLoot(position, BOSS_LOOT);
        this.dropStolenReward(position);
        this.finishBossTime();
        // Areny bossów: nagrodę i teleport prowadzi `updateBossRush` (najpierw arena musi być pusta).
        if (this.bossRush) return;
        this.unlockStairs();
        // Animacja śmierci bossa trwa chwilę — gracz mógł w tym czasie zginąć (np. od pocisku w locie).
        if (!this.party.isDown) this.offerBossReward();
      },
      aggroTarget: () => this.aggroTarget(),
      ...(arenaConditions && {
        arenaHooks: { adjustPlan: (plan) => arenaConditions.adjustPlan(plan), onStrikeImpact: (strike) => arenaConditions.onStrikeImpact(strike) },
      }),
    }, duet);
    this.bossMarks = this.coop ? this.createBossMarks() : null;

    // Walka bohaterów (ataki, kieł, ultimate R z kroku 98) — po jednym na gracza.
    this.heroes = this.party.members.map(
      (player) =>
        new HeroCombat({
          scene: this,
          player,
          hero: this.heroIdOf(player),
          // Każdy zbiera dla siebie (decyzja właściciela): P1 — przedmioty runu, partner — własne.
          items: player === this.player ? () => this.run.items : () => this.partnerItems,
          floorEffects: this.floorEffects,
          floorNumber: this.floorNumber,
          effects: this.effects,
          playerShots: this.playerShots,
          walls: this.dungeonView.collisionLayer,
          floor: this.dungeon,
          strikes: this.heroStrikes(),
          aimTargets: () => this.aimTargets(),
          ...(this.coop && { coopMark: COOP_CONFIG.combo.mark }),
        }),
    );
    if (this.coop && this.floorNumber === 1) this.showToast(COOP_COMBO_HINT, TOAST_DURATION_MS * 2);

    // Zapowiedź bossa (krok 54): odcień światła, drżenie i iskry ku arenie; milknie w walce i po niej.
    // W arenach bossów gracz już stoi na arenie — zapowiedź nie ma sensu.
    this.herald = this.bossRush ? null : new BossHeraldEffects({
      scene: this,
      arena: this.dungeon.rooms[this.dungeon.bossRoomId]!,
      config: BOSS_HERALD[this.biome.id],
      rumble: HERALD_RUMBLE,
      player: this.player,
      isSilenced: () => this.bossFight.isFighting || this.bossFight.isDefeated,
    });

    this.arenaGates = new ArenaGates({
      scene: this,
      floor: this.dungeon,
      view: this.dungeonView,
      party: this.party,
      effects: this.effects,
      isBossFighting: () => this.bossFight.isFighting,
      isBossDefeated: () => this.bossFight.isDefeated,
      onSealed: () => {
        diag.note('arena-sealed', { floor: this.floorNumber });
        this.showToast('Kraty opadły — nie ma odwrotu!');
        this.manGalleries();
      },
      gather: (anchor, room) => this.gatherParty(anchor, room),
      gateWait: this.gateWait,
    });

    const arena = this.dungeon.rooms[this.dungeon.bossRoomId]!;
    const isAllowed = (tile: TilePoint) =>
      !this.dungeonView.collisionLayer.hasTileAt(tile.x, tile.y) && (!this.arenaGates.sealed || roomContainsTile(arena, tile));
    // Co-op: każdy bohater ma własny bezpiecznik (osobne „ostatnie dozwolone miejsce”).
    this.containment = new Map(this.party.members.map((hero) => [hero, new PlayerContainment(TILE_SIZE, isAllowed)]));
  }

  /** Bezpiecznik kroku 99: bohater przepchnięty przez kolizję wraca na ostatnie dozwolone miejsce. */
  private keepPlayerContained(): void {
    for (const [hero, containment] of this.containment) {
      const body = hero.body as Phaser.Physics.Arcade.Body;
      const back = containment.update(body.center);
      if (!back) continue;
      diag.note('player-unstuck', { floor: this.floorNumber, sealed: this.arenaGates.sealed, player: this.playerTag(hero) }, 'warn', 'Gracz przepchnięty przez kolizję — cofnięty');
      body.reset(back.x, back.y);
    }
  }

  /** Kraty opadły: w galeriach areny stają wrogowie (krok 44); wyjdą, gdy kraty się podniosą. */
  private manGalleries(): void {
    const galleries = bossForFloor(this.floorNumber).galleries;
    if (!galleries) return;
    for (const post of this.galleryPosts) {
      const at = DungeonView.tileToWorldCenter(post);
      this.galleryEnemies.add(this.enemies.spawnAt(galleries.enemy, at));
      this.effects.impact(at.x, at.y, TILE_SIZE * 0.5);
    }
  }

  /** Ukryta komnata za areną (krok 46): odsłania się z bliska, kokony skarbu — w jednym przedmiot. */
  private setupSecretRoom(): void {
    this.secretRoom = this.secretArea
      ? new SecretRoomManager({
          scene: this,
          floor: this.dungeon,
          area: this.secretArea,
          view: this.dungeonView,
          party: this.party,
          effects: this.effects,
          rng: createRng(deriveSeed(this.dungeon.seed, SECRET_ROOM_SEED_SALT)),
          decorRng: createRng(deriveSeed(this.dungeon.seed, SPIDER_VAULT_DECOR_SALT)),
          dropLoot: (at, drops) => this.loot.spawn(at, drops),
          onRevealed: () => this.showToast(SPIDER_VAULT_VISUAL.toast, SECRET_ROOM_VISUAL.toastMs),
        })
      : null;
  }

  /** Pokój zasadzki (krok 49): przynęta, kraty, mrok i fale upiorów. */
  private setupAmbush(): void {
    const room = this.ambushRoomId === null ? undefined : this.dungeon.rooms[this.ambushRoomId];
    if (!room) return;
    this.ambush = new AmbushManager({
      scene: this,
      floor: this.dungeon,
      room,
      config: AMBUSH_CONFIG,
      view: this.dungeonView,
      lighting: () => this.lighting ?? null,
      party: this.party,
      enemies: this.enemies,
      effects: this.effects,
      rng: createRng(deriveSeed(this.dungeon.seed, AMBUSH_SEED_SALT)),
      itemPool: this.dropPool(),
      spawnLoot: (at, drops) => this.loot.spawn(at, drops),
      onGhost: (ghost) => this.ambushGhosts.add(ghost),
      toast: (text) => this.showToast(text),
      gather: (anchor, room) => this.gatherParty(anchor, room),
      gateWait: this.gateWait,
      floorNumber: this.floorNumber,
      hurt: (player, hit) => {
        if (player.takeHit(hit, this.time.now)) this.effects.playerHit();
      },
      boss: this.bossRush ? null : this.ambushBossLink(),
      ...(parseStartOverrides(window.location.search).ambush && { forceVariant: parseStartOverrides(window.location.search).ambush }),
      onStolen: (item) => {
        this.stolenItem = item;
      },
    });
  }

  /** Zabójcza próba piętra (kroki 193, 195): pokój z ołtarzem, kraty i mechanika wybranej próby. */
  /** Krok 233: wszystko, co komnata próby dodała do sceny, rysujemy tylko, gdy komnata jest blisko kadru. */
  private cullTrialArt(before: number): void {
    const room = this.trialRoomId === null ? undefined : this.dungeon.rooms[this.trialRoomId];
    const added = this.children.list.slice(before);
    if (!room || added.length === 0) return;
    cullWhenOffscreen(this, added, { x: room.x * TILE_SIZE, y: room.y * TILE_SIZE, width: room.width * TILE_SIZE, height: room.height * TILE_SIZE });
  }

  private setupTrial(): void {
    const room = this.trialRoomId === null ? undefined : this.dungeon.rooms[this.trialRoomId];
    if (!room || this.trialKind === null) return;
    const common = {
      scene: this,
      floor: this.dungeon,
      floorNumber: this.floorNumber,
      room,
      trial: DEADLY_TRIAL_CONFIG,
      view: this.dungeonView,
      party: this.party,
      effects: this.effects,
      gather: (anchor: Player, gatherRoom: Room) => this.gatherParty(anchor, gatherRoom),
      poolFor: (hero: Player) => this.usefulPoolFor(hero),
      dropLoot: (at: Vector2, drops: readonly LootDrop[]) => this.loot.spawn(at, drops),
      onPlayerHit: () => this.effects.playerHit(),
    };
    if (this.trialKind === DeadlyTrialKind.Flood) {
      this.flood = new FloodSite({ ...common, isBot: (hero: Player) => this.botPartner && hero === this.partner, config: FLOOD_CONFIG, rng: createRng(deriveSeed(this.dungeon.seed, FLOOD_SEED_SALT)), onSink: () => this.diveUnderwater() });
      return;
    }
    if (this.trialKind === DeadlyTrialKind.Pendulums) {
      this.pendulums = new PendulumSite({ ...common, config: PENDULUM_CONFIG, rng: createRng(deriveSeed(this.dungeon.seed, PENDULUM_SEED_SALT)) });
      return;
    }
    if (this.trialKind === DeadlyTrialKind.Memory) {
      this.memory = new MemorySite({ ...common, config: MEMORY_CONFIG, rng: createRng(deriveSeed(this.dungeon.seed, MEMORY_SEED_SALT)) });
      return;
    }
    if (this.trialKind === DeadlyTrialKind.Torches) {
      this.lightTrial = new LightTrialSite({ ...common, config: LIGHT_TRIAL_CONFIG, rng: createRng(deriveSeed(this.dungeon.seed, LIGHT_TRIAL_SEED_SALT)) });
      return;
    }
    this.crusher = new CrusherSite({
      ...common,
      config: CRUSHER_CONFIG,
      axis: this.trialKind === DeadlyTrialKind.CrusherVertical ? 'y' : 'x',
      rng: createRng(deriveSeed(this.dungeon.seed, CRUSHER_SEED_SALT)),
      // Krok 226: po zaliczeniu próby ściany pod ekipą otwiera się klapa do Komnat Pułapek.
      onSurvived: () => this.beginTrapDrop(),
    });
  }

  /** Arena bossa dla Uciekiniera (krok 183): cel lotu i wzmocnienie. */
  private ambushBossLink(): AmbushBossLink | null {
    const arena = this.dungeon.rooms[this.dungeon.bossRoomId];
    if (!arena) return null;
    const center = arenaCenter(arena);
    return {
      arenaTile: { x: Math.floor(center.x), y: Math.floor(center.y) },
      name: () => this.bossFight?.name ?? 'Boss',
      target: () => this.bossFight?.empowerTarget ?? null,
      defeated: () => this.bossFight?.isDefeated ?? true,
      empower: (boon) => this.bossFight?.empower(boon),
    };
  }

  /** Krok 183: nagroda za bossa wzmocnionego Uciekinierem — jego przedmiot i garść złota. */
  private dropStolenReward(position: Vector2): void {
    const item = this.stolenItem;
    if (!item) return;
    this.stolenItem = null;
    const coins = 3;
    const amount = Math.round(AMBUSH_VARIANTS.flight.rewardGold / coins);
    this.loot.spawn(position, [{ kind: PickupKind.Item, itemId: item }, ...Array.from({ length: coins }, () => ({ kind: PickupKind.Gold, amount }) as const)]);
    this.showToast('Uciekinier wraca do ciebie — z odsetkami!');
  }

  /**
   * Co-op (etap C3): kraty opadają, gdy jeden bohater wszedł w głąb pokoju — partnera spoza pokoju
   * przenosimy obok niego, by nikt nie został odcięty od walki (solo nic nie robi).
   */
  private gatherParty(anchor: Player, room: Room): void {
    const walls = this.dungeonView.collisionLayer;
    const isWalkable = (at: Vector2) => !(walls.getTileAtWorldXY(at.x, at.y)?.collides ?? true);
    const inside = (at: Vector2) => isDeepInsideRoom(room, DungeonView.worldToTile(at.x, at.y), COOP_CONFIG.gatherMarginTiles);
    const strays = straysOutside(this.party.members, anchor, inside);
    if (strays.length === 0) return;
    for (const hero of strays) {
      const to = spotBeside(anchor, COOP_CONFIG.partnerSpawnOffsetPx, isWalkable);
      this.effects.impact(hero.x, hero.y, TILE_SIZE * 0.5);
      hero.setPosition(to.x, to.y);
      (hero.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
      this.effects.impact(to.x, to.y, TILE_SIZE * 0.5);
    }
    this.leashFrom = null;
    diag.note('coop-gather', { floor: this.floorNumber, room: room.id });
  }

  /**
   * Pułapki i urny ruin (krok 48): pas kolców, strzałki z murów, urny i skrzynie do rozbicia. Każdy planer ma
   * własny strumień RNG; kolejne omijają kafle poprzednich i kapliczkę.
   */
  private setupRuinsProps(): void {
    const { traps, breakables } = this.biome;
    const seed = this.dungeon.seed;
    const shrine = planShrineLocation(this.dungeon, createRng(deriveSeed(seed, SHRINE_SEED_SALT)));
    const avoid: TilePoint[] = [...(shrine ? [shrine] : []), ...this.lurkerDens];
    const plates = traps?.spikes ? planSpikeStrips(this.dungeon, traps.spikes, createRng(deriveSeed(seed, SPIKE_SEED_SALT)), avoid) : [];
    avoid.push(...plates.map((p) => p.tile));
    const darts = traps?.darts ? planDartTraps(this.dungeon, traps.darts, createRng(deriveSeed(seed, DART_SEED_SALT)), avoid) : [];
    for (const dart of darts) avoid.push(...dart.line);
    if (traps) {
      this.traps = new TrapManager({
        scene: this,
        floorNumber: this.floorNumber,
        spikes: traps.spikes ? { config: traps.spikes, plates } : null,
        darts: traps.darts ? { config: traps.darts, traps: darts } : null,
        party: this.party,
        enemies: () => this.enemies.living,
        projectiles: this.projectiles,
        onPlayerHit: () => this.effects.playerHit(),
      });
    }
    if (breakables) {
      this.breakables = new BreakableManager({
        scene: this,
        spots: planBreakables(this.dungeon, breakables, createRng(deriveSeed(seed, BREAKABLE_SEED_SALT)), avoid),
        radius: breakables.radius,
        effects: this.effects,
        onBroken: (at) => this.dropLoot(at, BREAKABLE_LOOT),
      });
    }
  }

  private setupLoot(): void {
    this.lootRng = createRng(deriveSeed(this.dungeon.seed, LOOT_SEED_SALT));
    this.loot = new LootManager({
      scene: this,
      walls: this.dungeonView.collisionLayer,
      party: this.party,
      // Mikstury zostają na ziemi, dopóki gracz ma pełne HP — można po nie wrócić.
      // Krok 236: przedmiot bierze tylko ten, kto ma na niego miejsce albo poziom (w co-opie drugi zostawia go partnerowi).
      canCollect: (drop, collector) =>
        (drop.kind !== PickupKind.Health || !collector.health.isFull) &&
        (drop.kind !== PickupKind.Item || canTakeItem(this.itemsOf(collector), drop.itemId, ITEM_DEFINITIONS, ITEM_EFFECTS.evolution)) &&
        (this.ambush?.canCollect(drop) ?? true),
      // Zamknięta przynęta zasadzki czeka na koniec walki, więc jej nie zamieniamy.
      substitute: (drop) =>
        this.ambush?.canCollect(drop) === false
          ? drop
          : replacementDrop(drop, {
              pool: ITEM_POOL,
              heroes: this.party.members.map((hero) => this.itemsOf(hero)),
              definitions: ITEM_DEFINITIONS,
              rules: ITEM_EFFECTS.evolution,
              rng: this.lootRng,
              gold: scaleForFloor(ITEM_OVERFLOW_GOLD, this.floorNumber, LOOT_SCALING.goldPerFloor),
            }),
      // Co-op (etap C4): złoto do wspólnej sakiewki runu, mikstura i przedmiot dla tego, kto podniósł.
      onCollect: (drop, position, collector) => this.collect(drop, position, collector),
    });
  }

  /** Czy dodatkowe źródło przedmiotów jest na piętrze: z budżetu albo (gdy wyłączony) ze swojej dawnej szansy `legacy`. */
  private sourceScheduled(source: ItemSource, legacy: boolean): boolean {
    return this.itemSources === null ? legacy : this.itemSources.has(source);
  }

  private setupShrine(): void {
    // Krok 212: kapliczka tylko na części pięter (budżet przedmiotów).
    if (!this.sourceScheduled(ItemSource.Shrine, true)) return;
    this.shrine = new ShrineSite({
      scene: this,
      floor: this.dungeon,
      floorNumber: this.floorNumber,
      party: this.party,
      run: this.run,
      rng: createRng(deriveSeed(this.dungeon.seed, SHRINE_SEED_SALT)),
      config: applyFloorToShrine(SHRINE_CONFIG, this.floorEffects),
      poolFor: (hero) => this.usefulPoolFor(hero),
      onBlessing: (itemId, cost, hero) => {
        diag.note('shrine-offering', { floor: this.floorNumber, item: itemId, cost });
        this.effects.floatingText(hero.x, hero.y, `-${cost}`, '#f5c542');
        sound.play(SoundCue.Shrine, hero);
        this.grantItem(itemId, hero);
      },
    });
  }

  /** Przeklęta skrzynia (krok U8b): z dala od kapliczki i kryjówek Czyhaczy, własny strumień RNG; `?chest=1` — zawsze. */
  private setupCursedChest(): void {
    const rng = createRng(deriveSeed(this.dungeon.seed, CURSED_CHEST_SEED_SALT));
    const shrineTile = planShrineLocation(this.dungeon, createRng(deriveSeed(this.dungeon.seed, SHRINE_SEED_SALT)));
    const avoid = [...(shrineTile ? [shrineTile] : []), ...this.lurkerDens];
    const forced = parseStartOverrides(window.location.search).cursedChest ?? false;
    // Budżet przedmiotów (krok 212) sam rzucił szansę skrzyni; nie zaplanowana — pomijamy bez losowania.
    if (!forced && !this.sourceScheduled(ItemSource.Chest, true)) return;
    const plan = planCursedChest(this.dungeon, this.floorNumber, CURSED_CHEST_CONFIG, rng, avoid, forced || this.itemSources !== null);
    if (!plan) return;
    this.cursedChest = new CursedChestSite({
      scene: this,
      floor: this.dungeon,
      floorNumber: this.floorNumber,
      plan,
      config: CURSED_CHEST_CONFIG,
      party: this.party,
      rng,
      spawnElite: (type, at, affixes, riseMs) => this.enemies.spawnAt(type, at, affixes, { riseMs }),
      affixPool: (type) => availableAffixes(ELITE_CONFIG, type, this.floorNumber),
      affixCount: eliteAffixCount(this.floorNumber, TOWER_CONFIG),
      poolFor: (hero) => this.usefulPoolFor(hero),
      dropLoot: (at, drops) => this.loot.spawn(at, drops),
      effects: this.effects,
    });
  }

  private dropLoot(position: Vector2, table: LootTable): void {
    this.loot.spawn(position, rollLoot(table, this.floorNumber, LOOT_SCALING, this.dropPool(), this.lootRng));
  }

  /** Krok 236: z wrogów i urn wypada tylko to, co ktoś z drużyny może wziąć. */
  private dropPool(): ItemDefinition[] {
    return takeableByAny(ITEM_POOL, this.party.members.map((hero) => this.itemsOf(hero)), ITEM_DEFINITIONS, ITEM_EFFECTS.evolution);
  }

  private collect(drop: LootDrop, position: Vector2, collector: Player = this.player): void {
    switch (drop.kind) {
      case PickupKind.Gold:
        this.run.addGold(drop.amount);
        this.effects.floatingText(position.x, position.y, `+${drop.amount}`, '#f5c542');
        sound.play(SoundCue.Coin, position);
        break;
      case PickupKind.Health:
        collector.heal(drop.amount);
        this.effects.floatingText(position.x, position.y, `+${drop.amount} HP`, '#ff6b8a');
        sound.play(SoundCue.Heal, position);
        break;
      case PickupKind.Item:
        sound.play(SoundCue.ItemPickup, position);
        this.grantItem(drop.itemId, collector);
        break;
    }
  }

  /** Przedmiot dla bohatera (co-op: dla tego, kto go podniósł albo wybrał). */
  private grantItem(itemId: ItemId, hero: Player = this.player): void {
    if (hero === this.player) this.run.addItem(itemId);
    else this.partnerItems.push(itemId);
    const combat = this.heroes.find((h) => h.player === hero);
    hero.applyLoadout(combat ? combat.loadout() : this.currentLoadout());
    this.showItemNotice(itemId, hero);
    // Krok 150: przemiana — błysk wokół bohatera i dźwięk nagrody.
    const evolution = ITEM_EFFECTS.evolution;
    if ((countItems(this.itemsOf(hero)).get(itemId) ?? 0) === evolution.copies) {
      drawBurstRing(this, hero, 26, 0xf5c542);
      sound.play(SoundCue.ItemPickup, hero);
      diag.note('item-evolved', { item: itemId, floor: this.floorNumber });
    }
  }

  /** Balans co-opu (etap C6); solo — bez zmian. */
  private get balance(): CoopBalanceConfig {
    return this.coop ? COOP_CONFIG.balance : SOLO_BALANCE;
  }

  private heroIdOf(hero: Player): HeroId {
    return hero === this.player ? this.run.hero : (this.coop?.partner.hero ?? this.run.hero);
  }

  /** Numer gracza do napisów w co-opie („P2”); solo — pusto. */
  private playerTag(hero: Player): string {
    if (!this.partner) return '';
    return hero === this.player ? 'P1' : this.botPartner ? PARTNER_BOT_CONFIG.tag : 'P2';
  }

  /**
   * Powaleni bohaterowie (co-op, etap C4): partner stoi obok — pasek rośnie, po pełnym bohater wstaje
   * (`COOP_CONFIG.revive`). Nad powalonym krąg zasięgu i pasek postępu.
   */
  private updateRevives(now: number): void {
    if (!this.partner) return;
    const dtMs = this.lastReviveAt === 0 ? 0 : now - this.lastReviveAt;
    this.lastReviveAt = now;
    const gfx = (this.reviveGfx ??= this.add.graphics().setDepth(RENDER_DEPTH.worldText));
    gfx.clear();
    if (this.party.isDown) return;
    this.drawSeatMarkers(gfx, now);
    const config = COOP_CONFIG.revive;
    const helpers = this.party.living;
    for (const hero of this.party.members) {
      if (!hero.isDead) continue;
      let progress = this.revives.get(hero);
      if (!progress) {
        // Krok 248: każde kolejne powalenie na piętrze trwa dłużej i daje mniej HP.
        const downsBefore = this.coopScore?.downed(this.seatOf(hero)) ?? 0;
        const rules = pressuredRevive(config, COOP_CONFIG.revivePenalty, downsBefore);
        progress = new ReviveProgress(rules);
        this.revives.set(hero, progress);
        diag.note('coop-downed', { floor: this.floorNumber, player: this.playerTag(hero), times: downsBefore + 1 });
        this.showToast(downedToast(this.playerTag(hero), downsBefore, rules));
      }
      if (progress.update({ downed: hero, helpers, dtMs })) {
        hero.revive(reviveHp(hero.health.max, progress.config), COOP_CONFIG.reviveInvulnerabilityMs, now);
        for (const helper of helpers) if (Math.hypot(helper.x - hero.x, helper.y - hero.y) <= config.radiusPx) this.coopScore?.revived(this.seatOf(helper));
        this.revives.delete(hero);
        this.effects.impact(hero.x, hero.y, TILE_SIZE);
        this.effects.floatingText(hero.x, hero.y - 12, 'Wstaje!', '#8affa0');
        sound.play(SoundCue.HeroRevive, hero);
        diag.note('coop-revived', { floor: this.floorNumber, player: this.playerTag(hero) });
        continue;
      }
      const helped = progress.isHelped({ downed: hero, helpers });
      gfx.lineStyle(1, helped ? 0x8affa0 : 0xffffff, helped ? 0.9 : 0.35 + 0.25 * Math.sin(now / 200));
      gfx.strokeCircle(hero.x, hero.y, config.radiusPx);
      if (progress.progress > 0) {
        const w = 24;
        gfx.fillStyle(0x000000, 0.7).fillRect(hero.x - w / 2 - 1, hero.y - 21, w + 2, 5);
        gfx.fillStyle(0x8affa0, 1).fillRect(hero.x - w / 2, hero.y - 20, w * progress.progress, 3);
      }
    }
  }

  /** Krok U5d: trójkąt w barwie gracza nad każdym żywym bohaterem co-opu (P1, P2 / bot), jak kolory w HUD. */
  private drawSeatMarkers(gfx: Phaser.GameObjects.Graphics, now: number): void {
    const m = COOP_CONFIG.seatMarker;
    const bob = Math.floor(now / m.bobMs) % 2;
    [this.player, this.partner].forEach((hero, seat) => {
      if (!hero || hero.isDead) return;
      hero.seatMarked = true;
      const x = Math.round(hero.x);
      const y = Math.round(hero.y) - m.offsetY - bob;
      gfx.fillStyle(m.outline, 1).fillTriangle(x - m.halfWidth - 1, y - 1, x + m.halfWidth + 1, y - 1, x, y + m.height + 1);
      gfx.fillStyle(m.colors[seat] ?? m.colors[0], 1).fillTriangle(x - m.halfWidth, y, x + m.halfWidth, y, x, y + m.height);
    });
  }

  /** Nagroda za bossa: gra staje, gracz wybiera 1 z kart. Po wyborze gra rusza dalej. */
  /** Pauza (krok 70): Esc / P zawsze; auto-pauza po utracie fokusu albo ukryciu karty. */
  /**
   * Dźwięk piętra (krok 116): klimat muzyki z biomu, słuch w środku kamery (w co-opie — między bohaterami),
   * N — wyciszenie. Bez ekranu śmierci: tam klawiatura wpisuje imię.
   */
  private setupAudio(): void {
    const camera = this.cameras.main;
    sound.setListener(() => ({ x: camera.midPoint.x, y: camera.midPoint.y }));
    sound.setMusic(MUSIC_BY_BIOME[this.biome.id]);
    this.musicIntense = false;
    sound.setMusicIntense(false);
    sound.setMusicDuck(1);
    this.input.keyboard?.on(`keydown-${MUTE_KEY}`, (event: KeyboardEvent) => {
      if (!event.repeat && !this.death) sound.toggleMute();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => sound.setListener(null));
  }

  /** Walka z bossem — muzyka z bębnem; po walce wraca spokój. */
  private updateMusic(): void {
    const intense = this.bossFight.isFighting;
    if (intense === this.musicIntense) return;
    this.musicIntense = intense;
    sound.setMusicIntense(intense);
    if (intense) sound.play(SoundCue.BossRoar);
  }

  private setupPause(): void {
    for (const key of PAUSE_CONFIG.keys) {
      this.input.keyboard?.on(`keydown-${key}`, (event: KeyboardEvent) => {
        if (!event.repeat) this.pauseGame('manual');
      });
    }
    // Krok 133: T w grze — pauza z okienkiem „Napisz do autora” (gdy gra zna adres workera).
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== FEEDBACK_CONFIG.key || event.repeat || !feedbackUi.available) return;
      // Bez tego litera „t” wpadłaby od razu do otwieranego pola.
      event.preventDefault();
      this.pauseGame('manual', true);
    });
    // Pad (krok 95): Start — pauza; na ekranie śmierci A / Y / B jak R / C / M.
    bindPadMenu(this, (command) => {
      if (command === MenuCommand.Pause) this.pauseGame('manual');
      else if (this.deathPad && this.time.now >= this.deathPad.readyAt) this.deathPad.on(command);
    });
    const onFocusLost = () => {
      const enabled = autoPauseEnabled(
        { search: window.location.search, dev: import.meta.env.DEV, webdriver: navigator.webdriver === true },
        PAUSE_CONFIG.autoPauseParam,
      );
      if (enabled) this.pauseGame('focus');
    };
    const { events } = this.game;
    events.on(Phaser.Core.Events.BLUR, onFocusLost);
    events.on(Phaser.Core.Events.HIDDEN, onFocusLost);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(Phaser.Core.Events.BLUR, onFocusLost);
      events.off(Phaser.Core.Events.HIDDEN, onFocusLost);
    });
  }

  /** Scena, w którą gracz teraz gra: piętro albo próba pod nim (cysterna, Komnaty Pułapek), gdy piętro śpi (krok 244). */
  private playedScene(): string {
    return (this.scene.isSleeping() && this.diveScene) || this.scene.key;
  }

  /** Wstrzymuje grę i pokazuje nakładkę; nic nie robi na ekranie śmierci, przy przejściu między piętrami i podczas wyboru nagrody. */
  private pauseGame(reason: PauseReason, openFeedback = false): void {
    if (this.gamePaused || this.isTransitioning || this.death || !this.player?.active || this.party.isDown) return;
    const played = this.playedScene();
    if (this.scene.isPaused(played) || this.scene.isActive(SceneKey.Pause)) return;
    this.gamePaused = true;
    this.pausedScene = played;
    (this.registry.get(PAUSE_CLOCK_KEY) as PauseClock | undefined)?.begin();
    diag.note('pause', { floor: this.floorNumber, reason });
    const data: PauseSceneData = {
      reason,
      onResume: () => this.resumeGame(),
      onSave: SAVE_CONFIG.manualSlots && this.checkpoint && !this.saveLock.locked ? (slot) => this.saveToSlot(slot) : null,
      ...(this.checkpoint && this.saveLock.locked && { saveLocked: true }),
      onQuit: () => this.quitToMenu(),
      ...(openFeedback && { openFeedback: true }),
      build: this.buildSections(),
      floorModifier: this.hudFloorModifier(),
      hero: this.run.hero,
    };
    this.scene.pause(played);
    this.scene.launch(SceneKey.Pause, data);
    sound.setMusicDuck(MUSIC_DUCK.pause);
  }

  /** Modyfikator piętra w postaci dla HUD-u i pauzy. */
  private hudFloorModifier(): HudFloorModifier | null {
    if (!this.floorModifier) return null;
    const { id, name, description, short } = this.floorModifier;
    return { id, name, description, short };
  }

  /** Krok 162: przedmioty bohaterów do strony „Moje przedmioty” w pauzie (co-op — osobno P1 i P2). */
  private buildSections(): BuildSection[] {
    const heroes: { hero: Player; items: readonly ItemId[] }[] = [{ hero: this.player, items: this.run.items }];
    if (this.partner) heroes.push({ hero: this.partner, items: this.partnerItems });
    return heroes.map(({ hero, items }) => {
      const tag = this.playerTag(hero);
      const name = HERO_DEFINITIONS[this.heroIdOf(hero)].name;
      const slots = `miejsca ${usedSlots(items, ITEM_DEFINITIONS)}/${ITEM_EFFECTS.evolution.slots}`;
      return { title: tag ? `${tag} — ${name} · ${slots}` : `${name} · ${slots}`, rows: summarizeBuild(items, ITEM_DEFINITIONS, ITEM_EFFECTS.evolution) };
    });
  }

  /** Run nie trafia na tablice (wyników ani czasów): testowy z adresu, ze slotu albo od wybranego piętra. */
  private unrankedReason(): 'practice' | 'fromSave' | 'floorSelect' | null {
    if (this.run.practice) return 'practice';
    if (this.run.fromSave) return 'fromSave';
    return this.run.mode === RunMode.FloorSelect && !FLOOR_SELECT_CONFIG.ranked ? 'floorSelect' : null;
  }

  /** Krok 247: boss padł — czas walki trafia do rekordów (poza runami spoza tablic i śmiercią drużyny). */
  private finishBossTime(): void {
    const time = this.bossTimer.update(0, { fighting: false, defeated: true });
    if (time === null || this.party.isDown) return;
    const boss = bossForFloor(this.floorNumber).id;
    const coop = this.coop !== null;
    const label = BOSS_RECORD_ORDER.find((entry) => entry.id === boss)?.label ?? this.bossFight.name;
    let verdict: BossTimeVerdict = 'none';
    if (!this.replay && this.unrankedReason() === null) {
      verdict = judgeBossTime(time, findRecord(this.bossRecords.own(), boss, coop), this.bossRecords.best(boss, coop));
      const loaded = this.playerName.load();
      const name = loaded && isNameAllowed(loaded, NAME_FILTER_CONFIG) ? loaded : undefined;
      this.bossRecords.record({ boss, coop, time, hero: this.run.hero, ...(this.coop && { partner: this.coop.partner.hero }), ...(name && { name }) });
      void this.bossRecords.sync();
    }
    diag.note('boss-time', { floor: this.floorNumber, boss, time, verdict });
    this.bossTimeNote = { text: BOSS_RECORD_TEXT.defeated(label, formatBossTime(time), verdict), highlight: verdict !== 'none', until: this.time.now + BOSS_RECORD_CONFIG.toastMs };
  }

  private bossTimerHud(): { text: string; highlight: boolean } | null {
    const elapsed = this.bossTimer.elapsed;
    if (elapsed !== null && this.bossFight.isFighting) {
      this.bossBest ??= { record: this.bossRecords.best(bossForFloor(this.floorNumber).id, this.coop !== null) };
      const best = this.bossBest.record;
      const record = best && formatBossTime(best.time);
      return { text: BOSS_RECORD_TEXT.timer(formatBossTime(elapsed), record, best?.name ?? null), highlight: false };
    }
    return this.bossTimeNote && this.time.now < this.bossTimeNote.until ? this.bossTimeNote : null;
  }

  /** Czas spędzony pod piętrem (scena piętra śpi) też należy do runu. */
  private countDiveTime(): void {
    const clock = this.registry.get(PAUSE_CLOCK_KEY) as PauseClock | undefined;
    if (clock) this.run.addTime(clock.mark() - this.diveMark);
    clock?.skipSince(this.diveMark);
  }

  /** Pokonany boss odblokowuje start od tego piętra w trybie wyboru piętra (krok 91). Nie przy nagraniu i runie testowym. */
  private trackBossProgress(): void {
    if (this.bossProgressSaved || !this.bossFight.isDefeated) return;
    this.bossProgressSaved = true;
    if (!this.replay && unlocksFloor(this.run.mode, this.run.practice)) {
      const best = this.bossProgress.record(this.floorNumber);
      diag.note('boss-progress', { floor: this.floorNumber, best });
    }
  }

  /**
   * Krok 121: przebudzony boss zdejmuje autozapis (zamknięcie gry w walce nie daje powtórki od wejścia),
   * zwycięstwo zapisuje go z powrotem.
   */
  private updateSaveLock(): void {
    const step = this.saveLock.update({ bossFighting: this.bossFight.isFighting, bossDefeated: this.bossFight.isDefeated });
    if (!step || !this.checkpoint || this.deathHandled) return;
    if (step === 'lock') this.saves.remove('auto');
    else this.saves.save('auto', this.checkpoint, Date.now());
    diag.note('save-lock', { floor: this.floorNumber, step });
  }

  /** Ręczny zapis (krok 91) — stan z wejścia na piętro, nie bieżąca chwila. */
  private saveToSlot(slot: number): boolean {
    if (!this.checkpoint) return false;
    const ok = this.saves.save(slot, this.checkpoint, Date.now());
    diag.note('save-slot', { slot, floor: this.floorNumber, ok });
    return ok;
  }

  /** Wyjście do menu głównego z pauzy albo ekranu śmierci; autozapis zostaje (Kontynuuj), chyba że trwa walka z bossem (krok 121). */
  private quitToMenu(): void {
    if (this.gamePaused) {
      this.gamePaused = false;
      (this.registry.get(PAUSE_CLOCK_KEY) as PauseClock | undefined)?.end();
    }
    diag.note('quit-to-menu', { floor: this.floorNumber });
    this.scene.stop(SceneKey.Pause);
    this.scene.stop(SceneKey.Hud);
    // Wyjście z pauzy w próbie pod piętrem: jej scenę trzeba zamknąć razem ze śpiącym piętrem.
    if (this.diveScene) this.scene.stop(this.diveScene);
    const start: FloorSceneData = { runSeed: (Date.now() ^ this.runSeed) >>> 0, floor: 1, run: newRun(this.run.hero, false, this.run.mode) };
    openMainMenu(this, start);
  }

  private resumeGame(): void {
    if (!this.gamePaused) return;
    this.gamePaused = false;
    (this.registry.get(PAUSE_CLOCK_KEY) as PauseClock | undefined)?.end();
    // Tylko scena, którą pauza wstrzymała: `resume` na śpiącym piętrze budził je w tle pod próbą (krok 244).
    this.scene.resume(this.pausedScene);
    sound.setMusicDuck(1);
    // Klawisze puszczone w czasie pauzy nie dotarły do wstrzymanej sceny — bez resetu bohater szedłby sam.
    this.scene.get(this.pausedScene).input.keyboard?.resetKeys();
  }

  /** Krok 170, Ząb Pożeracza: zabity wróg leczy każdego żywego bohatera z relikwią (zabójcy nie śledzimy). */
  private devourerHeal(): void {
    for (const hero of this.party.members) {
      const heal = hero.effects.relics.killHeal;
      if (heal <= 0 || hero.isDead) continue;
      if (hero.health.value >= hero.health.max) continue;
      hero.heal(heal);
      this.effects.floatingText(hero.x, hero.y - 14, `+${heal}`, '#9fe07a');
    }
  }

  private offerBossReward(onPicked?: () => void): void {
    const rng = createRng(deriveSeed(this.dungeon.seed, REWARD_SEED_SALT));
    // Co-op (etap C4): każdy bohater wybiera swoją kartę, po kolei P1, potem P2 (także powalony — wstaje z nagrodą później).
    const pickers = [...this.party.members];
    const offerNext = (): void => {
      const hero = pickers.shift();
      if (!hero) {
        onPicked?.();
        return;
      }
      // Krok 150: karta rozwoju — gdy bohater ma przedmiot w trakcie budowy (1–2 kopie), jedna karta to on.
      const roll = rollRewardChoices(this.usefulPoolFor(hero), BOSS_REWARD.choices, rng, this.itemsOf(hero), ITEM_EFFECTS.evolution);
      // Krok 170 (decyzja właściciela 4a): jedna z kart to zawsze relikwia tego bossa, póki bohater jej nie ma.
      const relic = relicForFloor(this.floorNumber, TOWER_CONFIG.floorsPerLoop, RELIC_CONFIG, this.bossRush);
      const choices = withRelicCard(roll.choices, relic, this.itemsOf(hero), roll.development);
      this.offerRewardTo(hero, choices, offerNext, roll.development);
    };
    this.showCoopRace(offerNext);
  }

  /** Krok 248: po bossie w co-opie ekran „kto więcej” (obrażenia, combo, ratunki), potem karty. */
  private showCoopRace(onClose: () => void): void {
    const { coopScore, partner } = this;
    if (!coopScore || !partner || this.bossRush) {
      onClose();
      return;
    }
    const names = [this.player, partner].map((hero) => HERO_DEFINITIONS[this.heroIdOf(hero)].name);
    const data: CoopRaceData = {
      tags: [this.playerTag(this.player), this.playerTag(partner)],
      names: [names[0] ?? '', names[1] ?? ''],
      rows: raceRows(coopScore.tally(0), coopScore.tally(1)),
      onClose: () => {
        this.scene.resume(SceneKey.Game);
        onClose();
      },
    };
    this.scene.pause();
    this.scene.launch(SceneKey.CoopRace, data);
  }

  /** Krok 117: pula bez przedmiotów, które temu bohaterowi już nic nie dadzą (karty za bossa, kapliczka). */
  private itemsOf(hero: Player): readonly ItemId[] {
    return hero === this.player ? this.run.items : this.partnerItems;
  }

  private usefulPoolFor(hero: Player): readonly ItemDefinition[] {
    const items = this.itemsOf(hero);
    return usefulItemPool(ITEM_POOL, HERO_DEFINITIONS[this.heroIdOf(hero)], items, ITEM_DEFINITIONS, STAT_LIMITS, ITEM_EFFECTS);
  }

  private offerRewardTo(hero: Player, choices: readonly ItemId[], onPicked: () => void, development: ItemId | null = null): void {
    if (choices.length === 0) {
      onPicked();
      return;
    }
    // Bot-partner (krok 149) bierze kartę od razu; od kroku U9a — przemianę, relikwię albo rozwój przed nowym przedmiotem.
    const botPick = hero === this.partner && this.botPartner ? botRewardPick(choices, this.itemsOf(hero), ITEM_DEFINITIONS, ITEM_EFFECTS.evolution) : undefined;
    if (botPick) {
      this.grantItem(botPick, hero);
      onPicked();
      return;
    }

    const owned: Partial<Record<ItemId, number>> = {};
    const items = hero === this.player ? this.run.items : this.partnerItems;
    for (const id of items) owned[id] = (owned[id] ?? 0) + 1;

    const tag = this.playerTag(hero);
    const data: RewardSceneData = {
      choices,
      owned,
      development,
      ...(tag && { picker: `${tag} — ${HERO_DEFINITIONS[this.heroIdOf(hero)].name} wybiera` }),
      ...(this.bossFight.escaped && { headline: ESCAPED_HEADLINE }),
      ...(this.bossTimeNote && { bossTime: this.bossTimeNote }),
      onPick: (itemId) => {
        this.scene.resume(SceneKey.Game);
        this.grantItem(itemId, hero);
        onPicked();
      },
    };
    diag.note('boss-reward-offered', { floor: this.floorNumber, choices: choices.length });
    this.scene.pause();
    this.scene.launch(SceneKey.Reward, data);
  }

  /**
   * Nawała (krok 175): we wspinaczce fale w zwykłych pokojach; w arenach bossów tylko tłum świty. Własny strumień RNG
   * (planowanie i miejsca wyjścia) — rozmieszczenie reszty piętra bez zmian.
   */
  private hordePlans: ReturnType<typeof planHordeRooms> = [];

  private createHorde(): HordeManager {
    const rng = createRng(deriveSeed(this.dungeon.seed, HORDE_SEED_SALT));
    const plans = this.bossRush ? [] : planHordeRooms(this.dungeon, this.floorNumber, HORDE_CONFIG, this.coop !== null, rng);
    this.hordePlans = plans;
    return new HordeManager({
      scene: this,
      floor: this.dungeon,
      party: this.party,
      enemies: this.enemies,
      effects: this.effects,
      config: HORDE_CONFIG,
      plans,
      minion: hordeMinionVariant(this.biome.enemyVariants, ENEMY_VARIANTS, ENEMY_DEFINITIONS[EnemyType.Nester].attack),
      rng,
      onRoomCleared: (room) => {
        const inRoom = this.enemies.living.some((e) => !e.isDormant && isInsideRoom(room, { x: Math.floor(e.x / TILE_SIZE), y: Math.floor(e.y / TILE_SIZE) }, 0));
        if (!inRoom) this.showToast(HORDE_CLEARED_TOAST);
      },
    });
  }

  /** Wydarzenia w pokojach (krok U8a): tylko w pokojach z nawałą (biom ze stworkiem), własny strumień RNG. */
  private createRoomEvents(): RoomEventManager | null {
    const horde = this.horde;
    if (!horde || this.bossRush || !hordeMinionVariant(this.biome.enemyVariants, ENEMY_VARIANTS, ENEMY_DEFINITIONS[EnemyType.Nester].attack)) return null;
    const rng = createRng(deriveSeed(this.dungeon.seed, ROOM_EVENT_SEED_SALT));
    const forced = parseStartOverrides(window.location.search).roomEvent ?? null;
    const plans = planRoomEvents(this.hordePlans, this.floorNumber, ROOM_EVENT_CONFIG, rng, forced);
    if (plans.length === 0) return null;
    return new RoomEventManager({
      scene: this,
      floor: this.dungeon,
      floorNumber: this.floorNumber,
      party: this.party,
      plans,
      config: ROOM_EVENT_CONFIG,
      hordePhase: (roomId) => horde.roomPhase(roomId),
      // Śpiąca galareta nie blokuje wygranej wydarzenia (krok 246).
      enemies: () => this.enemies.living.filter((e) => !e.isDormant),
      effects: this.effects,
      dropLoot: (at, drops) => this.loot.spawn(at, drops),
      lighting: () => this.lighting ?? null,
      darkProfile: AMBUSH_CONFIG.dread.profile,
      tileset: this.biome.tileset,
      rng,
    });
  }

  private showToast(text: string, durationMs = TOAST_DURATION_MS): void {
    this.toast = { text, at: this.time.now, durationMs };
  }

  private showItemNotice(itemId: ItemId, hero: Player = this.player): void {
    this.itemNotice = { itemId, at: this.time.now, tag: this.playerTag(hero), copies: countItems(this.itemsOf(hero)).get(itemId) ?? 1 };
  }

  private currentItemNotice(): HudItemNotice | null {
    if (!this.itemNotice) return null;
    const remainingMs = ITEM_NOTICE_MS - (this.time.now - this.itemNotice.at);
    const item = ITEM_DEFINITIONS[this.itemNotice.itemId];
    // Krok 150/234: napis jak karta nagrody — nazwa z poziomem, przy przemianie w co się zmienił.
    const card = describeRewardCard(item, this.itemNotice.copies - 1, ITEM_EFFECTS.evolution);
    const title = card.kind === 'evolution' ? `PRZEMIANA: ${card.title}` : card.kind === 'relic' ? card.title : `${card.title} +${this.itemNotice.copies}`;
    const text = { name: title, effect: card.effect };
    const name = this.itemNotice.tag ? `${this.itemNotice.tag}: ${text.name}` : text.name;
    return remainingMs > 0 ? { name, effect: text.effect, remainingMs } : null;
  }

  private currentToast(): HudToast | null {
    if (!this.toast) return null;
    const remainingMs = this.toast.durationMs - (this.time.now - this.toast.at);
    return remainingMs > 0 ? { text: this.toast.text, remainingMs } : null;
  }

  /** Krok 169: zwycięstwo — ten sam przebieg co śmierć (wynik = złoto, tablica, R/C/M), ale ekran ZWYCIĘSTWO. */
  private finishRunVictory(): void {
    if (this.deathHandled) return;
    this.isTransitioning = true;
    for (const member of this.party.members) member.setVelocity(0, 0);
    sound.play(SoundCue.Stairs);
    this.handlePlayerDeath(true);
  }

  private handlePlayerDeath(victory = false): void {
    if (this.deathHandled) return;
    this.deathHandled = true;
    // Śmierć drużyny: muzyka cichnie (zabrzmiał już krzyk bohatera).
    sound.setMusic(null);
    diag.note(victory ? 'run-victory' : 'player-death', { floor: this.floorNumber, gold: this.run.gold, hero: this.run.hero, bossFight: this.bossFight.isFighting });
    this.victory = victory;
    // Śmierć kończy run — „Kontynuuj” znika (ręczne sloty zostają).
    if (this.checkpoint) this.saves.remove('auto');

    // Złoto w chwili śmierci to wynik runu.
    const base: ScoreEntry = {
      score: this.run.gold,
      floor: this.floorNumber,
      timestamp: Date.now(),
      hero: this.run.hero,
      ...(this.coop && { partner: this.coop.partner.hero }),
      ...(this.run.timeMs !== null && { time: this.run.timeMs }),
    };
    // Bez zapisu i bez pytania o imię: run testowy z adresu (krok 41g), run ze slotu i od wybranego piętra (krok 91).
    // Areny bossów (krok 91a) mają własną tablicę — wynik idzie na nią, a nie na tablicę wspinaczki.
    const unranked = this.unrankedReason();
    if (unranked) {
      this.death = { score: base.score, floor: base.floor, rank: 0, board: { top: [], current: null }, source: unranked, nameEntry: null, ...this.arenaFlag(), ...this.victoryFlag(), ...this.timeField(base), ...this.runEndExtras() };
      this.awaitNewRun();
      return;
    }
    // Krok U9b: imię z filtrem wulgaryzmów — także zapamiętane sprzed filtra.
    const loaded = this.playerName.load();
    const remembered = loaded && isNameAllowed(loaded, NAME_FILTER_CONFIG) ? loaded : null;
    if (remembered) {
      this.recordDeath({ ...base, name: remembered });
      return;
    }

    // Pierwsza śmierć bez imienia: panel czeka na wpisanie imienia (Enter zapisuje, Esc pomija).
    const maxLength = HIGHSCORE_CONFIG.nameMaxLength;
    let typed = '';
    this.death = { score: base.score, floor: base.floor, rank: 0, board: { top: [], current: null }, source: 'local', nameEntry: '', ...this.arenaFlag(), ...this.victoryFlag(), ...this.timeField(base), ...this.runEndExtras() };
    const finish = (raw: string | null): void => {
      this.input.keyboard?.off('keydown', onKey);
      this.deathPad = null;
      const clean = raw ? sanitizePlayerName(raw, maxLength) : '';
      const name = isNameAllowed(clean, NAME_FILTER_CONFIG) ? clean : '';
      if (name) this.playerName.save(name);
      this.recordDeath(name ? { ...base, name } : base);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        finish(event.key === 'Enter' ? typed : null);
        return;
      }
      if (event.key === 'Backspace') typed = [...typed].slice(0, -1).join('');
      else if (isNameChar(event.key) && [...typed].length < maxLength) typed += event.key;
      if (this.death) this.death = { ...this.death, nameEntry: typed };
    };
    this.input.keyboard?.on('keydown', onKey);
    // Pad nie wpisze imienia: A zapisuje to, co wpisano z klawiatury (puste = bez imienia), B pomija.
    this.deathPad = {
      readyAt: this.time.now + GAMEPAD_CONFIG.deathInputDelayMs,
      kind: 'name',
      on: (command) => {
        if (command === MenuCommand.Confirm || command === MenuCommand.Back) finish(command === MenuCommand.Confirm ? typed : null);
      },
      submitName: finish,
    };
  }

  /** Krok U7: podpis runu i zebrane przedmioty na ekranie końca. */
  private runEndExtras(): { signature: string; items: HudItem[] } {
    const items = hudItems(this.run.itemCounts());
    const heroes = [HERO_DEFINITIONS[this.run.hero].name, ...(this.coop ? [HERO_DEFINITIONS[this.coop.partner.hero].name] : [])];
    const signature = runSignature({
      heroes,
      mode: this.run.mode,
      seed: this.runSeed,
      startFloor: this.run.startFloor,
      practice: this.run.practice,
      fromSave: this.run.fromSave,
      itemCount: this.run.items.length,
      evolvedCount: items.filter((item) => item.evolved).length,
    });
    return { signature, items };
  }

  private timeField(entry: ScoreEntry): { time?: number } {
    return entry.time === undefined ? {} : { time: entry.time };
  }

  private victoryFlag(): { victory?: true } {
    return this.victory ? { victory: true } : {};
  }

  /** Znacznik tablicy aren na panelu śmierci (krok 91a). */
  private arenaFlag(): { arenas?: true; coop?: true } {
    return this.bossRush ? { arenas: true } : this.coop ? { coop: true } : {};
  }

  /** Zapis wyniku (lokalnie od razu, wspólnie w tle) i czekanie na R. Areny bossów — na własnej tablicy (krok 91a). */
  private recordDeath(entry: ScoreEntry): void {
    const highscores = this.bossRush ? this.arenaHighscores : this.coop ? this.coopHighscores : this.highscores;
    const { rank, board } = highscores.record(entry);
    const death: DeathSummary = { score: entry.score, floor: entry.floor, rank, board, source: 'local', nameEntry: null, ...this.arenaFlag(), ...this.victoryFlag(), ...this.timeField(entry), ...this.runEndExtras() };
    this.death = death;
    if (highscores.hasRemote) {
      this.death = { ...death, source: 'pending' };
      void highscores.recordShared(entry).then((shared) => {
        // Scena mogła już ruszyć z nową wspinaczką — podmieniamy tylko panel tej śmierci.
        if (this.death?.board !== board) return;
        this.death = shared ? { ...death, rank: shared.rank, board: shared.board, source: 'shared' } : death;
      });
    }

    this.awaitNewRun();
  }

  /** Po śmierci: R — nowa wspinaczka (nowy seed, piętro 1, pusty, zwykły run), C — zmiana bohatera, M — menu. Pad: A / Y / B. */
  private awaitNewRun(): void {
    const freshSeed = (Date.now() ^ this.runSeed) >>> 0;
    let chosen = false;
    const once = (action: () => void) => (): void => {
      if (chosen) return;
      chosen = true;
      this.deathPad = null;
      this.scene.stop(SceneKey.Underwater); // tło POLEGŁEŚ po utonięciu (krok 224)
      action();
    };
    const restart = once(() => {
      // Ten sam bohater i tryb co w zakończonym runie.
      // Wybór piętra (krok 91): R zaczyna od tego samego piętra startowego.
      const floor = this.run.mode === RunMode.FloorSelect ? (this.run.startFloor ?? 1) : 1;
      // Co-op: nowy run z tym samym partnerem (bez przedmiotów); run testowy do czasu tablicy co-op (etap C7).
      const coop = this.coop ? freshCoop(this.coop.partner.hero, this.coop.devices) : null;
      const fresh: FloorSceneData = {
        runSeed: freshSeed,
        floor,
        run: newRun(this.run.hero, coop !== null, this.run.mode, floor),
        ...(coop && { coop }),
      };
      // Run testowy z `?floor=` (krok 148): R wraca na to samo piętro / arenę z nowym zestawem.
      this.scene.restart(this.run.mode === RunMode.Tower ? practiceRestart(fresh, this.run.practice) : fresh);
    });
    // C — zmiana bohatera (krok 38): ekran wyboru z zaznaczonym bohaterem zakończonego runu; HUD wróci z grą.
    const changeHero = once(() => {
      const floor = this.run.mode === RunMode.FloorSelect ? (this.run.startFloor ?? 1) : 1;
      this.scene.stop(SceneKey.Hud);
      // Co-op (etap C5): zmiana bohaterów na ekranie co-opu — obaj dołączają i wybierają od nowa.
      // Bot-partner (krok 149): zwykły ekran wyboru — bot wraca sam z adresu.
      if (this.coop && !this.botPartner) {
        const coop: CoopSelectData = { runSeed: freshSeed, practice: this.run.practice };
        this.scene.start(SceneKey.CoopSelect, coop);
        return;
      }
      const select: HeroSelectData = { runSeed: freshSeed, floor, preselect: this.run.hero, mode: this.run.mode, ...(this.botPartner && { bot: true as const }) };
      this.scene.start(SceneKey.Select, select);
    });
    // M — menu główne (krok 91).
    const toMenu = once(() => this.quitToMenu());
    this.input.keyboard?.once('keydown-R', restart);
    this.input.keyboard?.once('keydown-C', changeHero);
    this.input.keyboard?.once('keydown-M', toMenu);
    // Krok 254: Enter i Esc jak A i B na padzie (Steam Deck w trybie pulpitu nie ma R ani M), z tym samym opóźnieniem.
    const readyAt = this.time.now + GAMEPAD_CONFIG.deathInputDelayMs;
    const afterDelay = (action: () => void) => (event: KeyboardEvent): void => {
      if (!event.repeat && this.time.now >= readyAt) action();
    };
    this.input.keyboard?.on('keydown-ENTER', afterDelay(restart));
    this.input.keyboard?.on('keydown-ESC', afterDelay(toMenu));
    const padActions: Partial<Record<MenuCommand, () => void>> = {
      [MenuCommand.Confirm]: restart,
      [MenuCommand.Alt]: changeHero,
      [MenuCommand.Back]: toMenu,
    };
    this.deathPad = { readyAt, kind: 'restart', on: (command) => padActions[command]?.() };
  }

  /** Na co czeka ekran śmierci (krok 96 — przyciski dotykowe); null, gdy bohater żyje albo wybór już padł. */
  get deathChoice(): 'name' | 'restart' | null {
    return this.deathPad?.kind ?? null;
  }

  /** Wybór na ekranie śmierci jak z klawiatury lub pada: Confirm — nowa wspinaczka, Alt — bohater, Back — menu. */
  deathCommand(command: MenuCommand): void {
    this.deathPad?.on(command);
  }

  /** Imię na tablicę z dotyku (okno przeglądarki); null = bez imienia. */
  submitPlayerName(name: string | null): void {
    this.deathPad?.submitName?.(name);
  }

  /** Broń bohatera — przycisk strzału na dotyku nazywa się STRZAŁ, PROMIEŃ albo SALWA (krok 96). */
  get heroKit(): HeroKit['kind'] {
    return this.hero.kit.kind;
  }

  /** Postać gracza — atak automatyczny na dotyku włącza się osobno dla każdej (krok 231). */
  get heroId(): HeroId {
    return this.run.hero;
  }

  /** Pauza z przycisku na ekranie (krok 96, dotyk) — jak Esc. */
  requestPause(): void {
    this.pauseGame('manual');
  }

  /** Cele automatycznego celowania na dotyku: żywi wrogowie widoczni w świetle (Mrok i mgła ich nie zdradzają) i boss z pomocnikami. */
  private *aimTargets(): Iterable<AimTarget> {
    // Śpiące galarety (krok 246) są celem dopiero, gdy nie ma nic innego — atak auto na telefonie nie budzi ich w walce.
    const dormant: AimTarget[] = [];
    let found = false;
    for (const enemy of this.enemies.living) {
      // Czyhacz w kryjówce (krok 123): celowanie go nie zdradza.
      if (!enemy.active || enemy.isDead || enemy.isLurking) continue;
      const visibility = (enemy.getData(LIGHT_VISIBILITY_KEY) as number | undefined) ?? 1;
      if (visibility < AIM_ASSIST_MIN_VISIBILITY) continue;
      const target = { x: enemy.x, y: enemy.y, radius: enemy.radius };
      if (enemy.isDormant) dormant.push(target);
      else {
        found = true;
        yield target;
      }
    }
    for (const target of this.bossFight.aimTargets) {
      found = true;
      yield target;
    }
    for (const target of this.bossMarks?.aimTargets ?? []) {
      found = true;
      yield target;
    }
    if (!found) yield* dormant;
  }

  /**
   * Schody (krok 47, zgłoszenie właściciela): samo wejście na nie nie przenosi wyżej — gracz zbyt często wpadał
   * na nie przypadkiem i tracił łupy i ukrytą komnatę. Trzeba stanąć na schodach i nacisnąć E (jak przy kapliczce).
   */
  /** Schody: wchodzi żywy bohater, który na nich stoi; w co-opie najpierw trzeba podnieść powalonego partnera. */
  private checkStairs(interactPressed: (hero: Player) => boolean): void {
    const climber = this.party.living.find((hero) => isStairsTile(this.dungeon, DungeonView.worldToTile(hero.x, hero.y)));
    this.onStairs = this.stairsUnlocked && climber !== undefined;
    const waiting = this.party.members.some((hero) => hero.isDead);
    this.stairsPrompt?.setText(waiting ? STAIRS_PROMPT_REVIVE : runEndsAfterFloor(this.floorNumber, this.bossRush, TOWER_CONFIG) ? STAIRS_PROMPT_FINAL : STAIRS_PROMPT).setVisible(this.onStairs);
    if (this.onStairs && climber && !waiting && interactPressed(climber)) {
      this.stairsPrompt?.setVisible(false);
      this.goToNextFloor();
    }
  }

  /** Napis nad schodami, widoczny, gdy gracz na nich stoi. */
  private createStairsPrompt(): void {
    const { x, y } = DungeonView.tileToWorldCenter(this.dungeon.stairs);
    this.stairsPrompt = uiText(this, x + (STAIRS_SIZE - 1) * (TILE_SIZE / 2), y - TILE_SIZE, STAIRS_PROMPT, { color: '#ffe08a', align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
  }

  /**
   * Zatopiona cysterna (krok 222): po porażce w próbie wody ekipa spada pod wodę. Ta scena zasypia (stan piętra zostaje
   * nietknięty, jej czas gry jest wycinany po powrocie), a scena podwodna zwraca wynik w `surfaceFromDive`.
   */
  private diveUnderwater(): void {
    if (this.diving || this.isTransitioning || this.deathHandled || !UNDERWATER_CONFIG.enabled) return;
    this.diving = true;
    const cam = this.cameras.main;
    cam.fadeOut(450, 0, 20, 30);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const clock = this.registry.get(PAUSE_CLOCK_KEY) as PauseClock | undefined;
      this.diveMark = clock?.mark() ?? 0;
      const living = this.party.members;
      const data: DiveSceneData = {
        runSeed: this.runSeed,
        floorNumber: this.floorNumber,
        heroes: living.map((hero) => ({ hero: this.heroIdOf(hero), items: this.itemsOf(hero), hp: Math.max(1, hero.health.value) })),
        devices: this.coop ? this.coop.devices : null,
        botPartner: this.botPartner,
        baseHud: () => this.getHudData(),
        onSurface: (result) => this.surfaceFromDive(result),
        onPause: () => this.pauseGame('manual'),
      };
      diag.note('dive-from-floor', { floor: this.floorNumber, heroes: living.length });
      this.diveScene = SceneKey.Underwater;
      this.scene.sleep();
      this.scene.launch(SceneKey.Underwater, data);
    });
  }

  /** Powrót z cysterny: scena piętra się budzi dokładnie taka, jaką ją zostawiono; zmieniają się tylko HP, złoto i miejsce ekipy. */
  private surfaceFromDive(result: DiveResult): void {
    if (!this.diving) return;
    const defeat = result.outcome === 'defeat';
    // Porażka: scena podwodna zostaje na ekranie jako tło POLEGŁEŚ (krok 224) — piętro budzi się pod nią tylko po to,
    // by przeprowadzić zwykły koniec runu (wynik, tablica, R/C/M). Ekran śmierci HUD czyta przez scenę podwodną.
    if (!defeat) this.scene.stop(SceneKey.Underwater);
    this.countDiveTime();
    this.scene.wake();
    this.diveScene = null;
    screenFx.cancelHitstop();
    if (!defeat) (this.scene.get(SceneKey.Hud) as unknown as { useSource(source: HudSource): void }).useSource(this);
    this.input.keyboard?.resetKeys();
    this.diving = false;
    const now = this.time.now;
    const cam = this.cameras.main;
    cam.resetFX();
    if (!defeat) cam.fadeIn(600, 0, 20, 30);
    // HP z cysterny (utonięcie zabiera, leczenia pod wodą nie ma); poległy pod wodą wraca jako powalony.
    this.party.members.forEach((hero, i) => {
      const hp = result.hp[i];
      if (hp === undefined) return;
      const lost = hero.health.value - hp;
      if (lost > 0 || hp <= 0) hero.applyTrialPenalty(Math.max(lost, hp <= 0 ? hero.health.value : 0), now);
      hero.setVelocity(0, 0);
    });
    this.run.addGold(result.gold);
    if (defeat) {
      diag.note('dive-return', { floor: this.floorNumber, outcome: result.outcome, gold: result.gold });
      this.party.members.forEach((hero) => hero.applyTrialPenalty(hero.health.value, now));
      return;
    }
    // Wynurzenie: w środku osuszonej komnaty (albo przy starcie piętra, gdy zeszliśmy testem `?flooded=1`).
    const at = this.flood?.rescue() ?? DungeonView.tileToWorldCenter(this.dungeon.playerSpawn);
    if (!this.flood) {
      this.party.members.forEach((hero, i) => (hero.body as Phaser.Physics.Arcade.Body).reset(at.x + i * 20, at.y));
    }
    this.leashFrom = null;
    sound.play(SoundCue.Splash, at);
    this.openChoiceVault();
    diag.note('dive-return', { floor: this.floorNumber, outcome: result.outcome, gold: result.gold });
  }

  /**
   * Komnaty Pułapek (krok 226): po zaliczeniu zgniatacza pod ekipą pęka posadzka i otwiera się klapa. Jak przy cysternie
   * ta scena zasypia (stan piętra zostaje, czas gry wycinany po powrocie), a scena `TrapVaultScene` oddaje wynik w `climbFromVault`.
   */
  private beginTrapDrop(): void {
    if (this.diving || this.isTransitioning || this.deathHandled || !TRAP_VAULT_CONFIG.enabled) return;
    this.diving = true;
    this.time.delayedCall(TRAP_VAULT_CONFIG.dropDelayMs, () => {
      if (this.isTransitioning || this.deathHandled) {
        this.diving = false;
        return;
      }
      const hatch = new TrapdoorDropView(this, () => this.party.living.map((hero) => ({ x: hero.x, y: hero.y + 4 })));
      sound.play(SoundCue.AmbRumble, this.player);
      screenFx.shake(this.cameras.main, 650, 0.004, { force: true });
      hatch.play(
        () => {
          sound.play(SoundCue.GatesSlam, this.player);
          screenFx.shake(this.cameras.main, 420, 0.008, { force: true });
          this.showToast('KLAPA!');
        },
        () => {
          hatch.destroy();
          this.dropToTrapVault();
        },
      );
    });
  }

  private dropToTrapVault(): void {
    const cam = this.cameras.main;
    cam.fadeOut(350, 10, 5, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const clock = this.registry.get(PAUSE_CLOCK_KEY) as PauseClock | undefined;
      this.diveMark = clock?.mark() ?? 0;
      const living = this.party.members;
      const data: VaultSceneData = {
        runSeed: this.runSeed,
        floorNumber: this.floorNumber,
        heroes: living.map((hero) => ({ hero: this.heroIdOf(hero), items: this.itemsOf(hero), hp: Math.max(1, hero.health.value) })),
        devices: this.coop ? this.coop.devices : null,
        botPartner: this.botPartner,
        baseHud: () => this.getHudData(),
        artifactPool: (slot) => {
          const hero = living[slot];
          return hero ? takeableItems(this.usefulPoolFor(hero), this.itemsOf(hero), ITEM_DEFINITIONS, ITEM_EFFECTS.evolution) : [];
        },
        onClimb: (result) => this.climbFromVault(result),
        onPause: () => this.pauseGame('manual'),
      };
      diag.note('vault-from-floor', { floor: this.floorNumber, heroes: living.length });
      this.diveScene = SceneKey.TrapVault;
      this.scene.sleep();
      this.scene.launch(SceneKey.TrapVault, data);
    });
  }

  /** Powrót drabiną: piętro budzi się dokładnie takie, jakie zostawiono; zmieniają się tylko HP, złoto i miejsce ekipy (przy ołtarzu). */
  private climbFromVault(result: VaultResult): void {
    if (!this.diving) return;
    // Porażka w komnatach (decyzja właściciela 21.12): POLEGŁEŚ ma się pokazać na tle biomu, a nie na piętrze —
    // scena komnat zostaje zamrożona i widoczna, piętro budzi się ukryte tylko po to, by poprowadzić ekran śmierci.
    const lost = result.outcome === 'defeat';
    if (!lost) this.scene.stop(SceneKey.TrapVault);
    this.countDiveTime();
    this.scene.wake();
    this.diveScene = null;
    screenFx.cancelHitstop();
    if (lost) {
      this.scene.setVisible(false, SceneKey.Game);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scene.stop(SceneKey.TrapVault));
    }
    (this.scene.get(SceneKey.Hud) as unknown as { useSource(source: HudSource): void }).useSource(this);
    this.input.keyboard?.resetKeys();
    this.diving = false;
    const now = this.time.now;
    const cam = this.cameras.main;
    cam.resetFX();
    if (!lost) cam.fadeIn(600, 10, 5, 0);
    // HP z komnat (pułapki ranią, leczenia tam nie ma); poległy w komnatach wraca jako powalony.
    this.party.members.forEach((hero, i) => {
      const hp = result.hp[i];
      if (hp === undefined) return;
      const lost = hero.health.value - hp;
      if (lost > 0 || hp <= 0) hero.applyTrialPenalty(Math.max(lost, hp <= 0 ? hero.health.value : 0), now);
      hero.setVelocity(0, 0);
    });
    this.run.addGold(result.gold);
    const at = this.crusher?.surfacePoint() ?? DungeonView.tileToWorldCenter(this.dungeon.playerSpawn);
    this.party.members.forEach((hero, i) => (hero.body as Phaser.Physics.Arcade.Body).reset(at.x + (i === 0 ? -14 : 14), at.y));
    this.leashFrom = null;
    if (!lost) sound.play(SoundCue.Elevator, at);
    // Artefakt z gabinetu (krok 243) najpierw, żeby komnata wyboru liczyła już z nim.
    const finder = result.artifact ? this.party.members[result.artifact.slot] : undefined;
    if (result.outcome === 'climbed' && result.artifact && finder) this.grantItem(result.artifact.itemId, finder);
    // Komnata wyboru z pięcioma przedmiotami (decyzja właściciela 21.12): każdy bohater bierze jeden, rząd pod północnym murem pokoju ołtarza.
    if (result.outcome === 'climbed') this.openChoiceVault();
    diag.note('vault-return', { floor: this.floorNumber, outcome: result.outcome, gold: result.gold });
    if (result.outcome === 'defeat' && !this.party.isDown) this.party.members.forEach((hero) => hero.applyTrialPenalty(hero.health.value, now));
  }

  /**
   * Komnata wyboru (krok 223, decyzja właściciela): po wynurzeniu z cysterny pięć przedmiotów, każdy bohater bierze jeden.
   * Pula to suma przydatnych obu bohaterom; rząd stoi pod północnym murem osuszonej komnaty.
   */
  private openChoiceVault(): void {
    const seen = new Map<ItemId, ItemDefinition>();
    for (const hero of this.party.members) for (const def of this.usefulPoolFor(hero)) seen.set(def.id, def);
    const row = this.flood?.vaultRow() ?? this.crusher?.vaultRow() ?? { center: { x: DungeonView.tileToWorldCenter(this.dungeon.playerSpawn).x, y: DungeonView.tileToWorldCenter(this.dungeon.playerSpawn).y - 72 }, maxWidthPx: 200 };
    this.vault = new ChoiceVaultSite({
      scene: this,
      center: row.center,
      maxWidthPx: row.maxWidthPx,
      party: this.party,
      pool: [...seen.values()],
      rng: createRng(deriveSeed(this.dungeon.seed, CHOICE_VAULT_SEED_SALT)),
      grantItem: (hero, itemId) => this.grantItem(itemId, hero),
      canTake: (hero, itemId) => canTakeItem(this.itemsOf(hero), itemId, ITEM_DEFINITIONS, ITEM_EFFECTS.evolution),
      isBot: (hero) => this.botPartner && hero === this.partner,
    });
  }

  private goToNextFloor(): void {
    // Krok 169: po bossie ostatniego piętra kręgu schody kończą run zwycięstwem.
    if (runEndsAfterFloor(this.floorNumber, this.bossRush, TOWER_CONFIG)) {
      this.finishRunVictory();
      return;
    }
    diag.note('stairs-up', { from: this.floorNumber });
    sound.play(SoundCue.Stairs);
    this.isTransitioning = true;
    this.player.setVelocity(0, 0);
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const next: FloorSceneData = {
        runSeed: this.runSeed,
        floor: this.floorNumber + 1,
        run: this.run.snapshot(this.player.health.value),
        ...this.coopForNextFloor(),
      };
      this.scene.restart(next);
    });
  }

  /** Co-op na kolejne piętro: partner z obecnym HP (powalony wstaje z minimum — zasady wskrzeszania w etapie C4). */
  private coopForNextFloor(): { coop?: CoopSceneData } {
    const { coop, partner } = this;
    if (!coop || !partner) return {};
    return { coop: { ...coop, partner: { ...coop.partner, items: [...this.partnerItems], hp: partner.isDead ? 1 : partner.health.value } } };
  }

  private get bossRush(): boolean {
    return this.bossRushArena !== null;
  }

  /** Areny bossów (krok 90): po bossie i pomocnikach — karty nagrody, potem odliczanie i teleport na kolejną arenę. */
  private updateBossRush(now: number): void {
    const arena = this.bossRushArena;
    if (!arena) return;
    const step = arena.update({
      bossDefeated: this.bossFight.isDefeated,
      enemiesAlive: this.enemies.aliveCount,
      playerDead: this.player.isDead,
      now,
    });
    if (step === 'announce-clear') this.showToast(BOSS_RUSH_TEXT.clearToast);
    else if (step === 'offer-reward') {
      diag.note('boss-rush-cleared', { arena: this.floorNumber });
      this.offerBossReward(() => {
        arena.rewardTaken();
        this.showToast(BOSS_RUSH_TEXT.teleportToast, BOSS_RUSH_CONFIG.teleportDelayMs);
      });
    } else if (step === 'teleport') this.teleportToNextArena();
  }

  private teleportToNextArena(): void {
    diag.note('boss-rush-teleport', { from: this.floorNumber });
    this.isTransitioning = true;
    // Łup, którego gracz nie zdążył zebrać, nie przepada.
    this.loot.collectAll();
    this.player.setVelocity(0, 0);
    this.effects.impact(this.player.x, this.player.y, TILE_SIZE);
    const { r, g, b } = BOSS_RUSH_CONFIG.teleportFadeColor;
    this.cameras.main.fadeOut(BOSS_RUSH_CONFIG.teleportFadeMs, r, g, b);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const next: FloorSceneData = { runSeed: this.runSeed, floor: this.floorNumber + 1, run: this.run.snapshot(this.player.health.value) };
      this.scene.restart(next);
    });
  }

  /** `?boss=1`: kafel w arenie, dwa kafle od lewej ściany — dość głęboko, by kraty opadły, i daleko od bossa w środku. */
  private bossStartTile(): { x: number; y: number } {
    const arena = this.dungeon.rooms[this.dungeon.bossRoomId]!;
    return { x: arena.x + 2, y: arena.y + Math.floor(arena.height / 2) };
  }

  /** `?vault=1` (krok U4f, run testowy): start w środku skarbca pająków, gdy piętro go ma. */
  private vaultStartTile(): { x: number; y: number } | null {
    if (!this.secretArea || !parseStartOverrides(window.location.search).atVault) return null;
    const room = this.secretArea.room;
    return { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
  }

  private setupDebugKeys(): void {
    if (!import.meta.env.DEV) return;
    this.input.keyboard?.on('keydown-B', () => this.bossFight.debugDefeat());
  }

  /** Światło piętra — mrok, pochodnie, pyłki, mgła i ukrywanie wrogów (`effects/FloorLighting.ts`, wydzielone w kroku U1). */
  private setupLighting(asset: TilesetAsset, tileset: TilesetMeta, torchSpots: readonly TorchSpot[]): void {
    this.floorLighting = new FloorLighting(this, {
      asset,
      tileset,
      torchSpots,
      visionRadius: this.floorEffects.visionRadius,
      fog: this.biome.fog,
      bearers: () => this.lightBearers(),
      extraLights: (withAmbient) => [...(this.braziers?.lights ?? []), ...this.stairsGlow.lights, ...(this.secretRoom?.lights ?? []), ...(this.roomEvents?.lights ?? []), ...(withAmbient ? (this.ambient?.lights ?? []) : [])],
      flares: () => this.effects?.fire.activeLights() ?? [],
      hideable: () => this.hideableEnemies(),
      ambientRevealsEnemies: AMBIENT_CONFIG.revealsEnemies,
      floor: this.floorNumber,
    });
    this.lighting = this.floorLighting.overlay;
  }

  /**
   * Bohaterowie z własnym kręgiem światła i w kadrze kamery: wszyscy, także powaleni (co-op, etap C4 — partner
   * musi widzieć, kogo podnieść); gdy padną obaj — pierwszy gracz (jak solo).
   */
  private lightBearers(): readonly Player[] {
    return this.party.isDown ? [this.player] : this.party.members;
  }

  /**
   * Żywe otoczenie (krok 156): kępy grzybów, lampy i ćmy w Grzybni; znicze, ogniki i kruki na Cmentarzysku. Własny
   * strumień RNG; omija kapliczkę i kryjówki Czyhaczy. W arenach bossów — bez niego (jak inne rekwizyty biomu).
   */
  private setupAmbientLife(biome: BiomeDefinition): void {
    if (this.bossRush || !biome.ambient) return;
    const shrine = planShrineLocation(this.dungeon, createRng(deriveSeed(this.dungeon.seed, SHRINE_SEED_SALT)));
    const avoid = [...this.lurkerDens, ...(shrine ? [shrine] : [])];
    const spots = planAmbient(this.dungeon, biome.ambient, createRng(deriveSeed(this.dungeon.seed, AMBIENT_SEED_SALT)), avoid);
    this.ambient = new AmbientLifeView(this, this.dungeon, spots, biome.ambient, () =>
      this.party.living.map((hero) => ({ x: hero.x, y: hero.y, dashing: hero.isDashing(this.time.now) })),
      this.floorEffects.visionRadius === null,
    );
  }

  /** Wrogowie ukrywani poza światłem: zwykli wrogowie i wszystkie pajączki (bez bossa). */
  private *hideableEnemies(): Iterable<Phaser.GameObjects.Sprite> {
    if (this.enemies) {
      for (const enemy of this.enemies.living) if (!this.galleryEnemies.has(enemy) && !this.ambushGhosts.has(enemy)) yield enemy;
    }
    if (this.cocoons) yield* this.cocoons.spiderlings;
    if (this.bossFight) yield* this.bossFight.minions;
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.dungeonView.widthPx, this.dungeonView.heightPx);
    cam.setZoom(CAMERA_CONFIG.zoom);
    // Co-op (etap C2): kamera idzie za środkiem między bohaterami, smycz trzyma obu w kadrze.
    const follow = this.partner ? this.setupCoopCamera() : this.player;
    cam.startFollow(follow, true, CAMERA_CONFIG.lerp, CAMERA_CONFIG.lerp);
    cam.setDeadzone(CAMERA_CONFIG.deadzoneWidth, CAMERA_CONFIG.deadzoneHeight);
    cam.roundPixels = true;
  }

  /** Punkt kamery i smycz co-opu: po fizyce, zanim kamera i światło policzą kadr. */
  private setupCoopCamera(): Phaser.GameObjects.Zone {
    const focus = this.add.zone(this.player.x, this.player.y, 1, 1);
    const span = leashSpan(
      { x: GAME_WIDTH / CAMERA_CONFIG.zoom, y: GAME_HEIGHT / CAMERA_CONFIG.zoom },
      COOP_CONFIG.leashMarginPx,
    );
    const step = (): void => {
      this.applyLeash(span);
      const center = partyFocus(this.lightBearers());
      if (center) focus.setPosition(center.x, center.y);
    };
    step();
    // Przed oświetleniem (też POST_UPDATE): kolejność rejestracji — kamera ustawia się w tej samej klatce.
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, step);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.POST_UPDATE, step));
    return focus;
  }

  /** Smycz (decyzja właściciela): żywi bohaterowie nie rozejdą się poza kadr — cofa się ten, kto się oddala. */
  private applyLeash(span: Vector2): void {
    const [a, b] = this.party.members;
    // Powalony stoi w miejscu, więc smycz trzyma żywego przy nim (etap C4) i nigdy nie ciągnie ciała; po śmierci obu — bez smyczy.
    if (!a || !b || this.party.isDown) {
      this.leashFrom = null;
      return;
    }
    const now: [Vector2, Vector2] = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
    const anchored = a.isDead ? 0 : b.isDead ? 1 : null;
    const [na, nb] = leashPair(this.leashFrom ?? now, now, span, anchored);
    for (const [hero, to] of [[a, na], [b, nb]] as const) {
      if (to.x === hero.x && to.y === hero.y) continue;
      hero.setPosition(to.x, to.y);
      (hero.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
    }
    this.leashFrom = [na, nb];
  }
}
