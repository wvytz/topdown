import { EliteAffix, EnemyType } from '@/core/combatTypes';
import { ItemId } from '@/core/lootTypes';
import { StatusCategory, StatusId } from '@/core/statusIconTypes';

/**
 * Ikony statusów (krok 238, prośba właściciela: „wszystko ma być ze sobą powiązane — umiejętność > status > kategoria”).
 * Nowa cecha elity albo przedmiot dostaje tu wpis (pilnuje test); ta sama ikona znaczy to samo u potwora i u bohatera.
 */

export const STATUS_CATEGORIES: Readonly<Record<StatusCategory, { readonly name: string; readonly color: number }>> = {
  [StatusCategory.Attack]: { name: 'Atak', color: 0xe0483c },
  [StatusCategory.Control]: { name: 'Kontrola', color: 0xb46ee8 },
  [StatusCategory.Defense]: { name: 'Obrona', color: 0x8fa6c8 },
  [StatusCategory.Movement]: { name: 'Ruch', color: 0x35c6d8 },
  [StatusCategory.Life]: { name: 'Życie', color: 0x4fd06a },
};

export interface StatusIconDefinition {
  readonly name: string;
  readonly category: StatusCategory;
  /** Barwa znaku w środku ikony. */
  readonly color: number;
  /** Znak 9×9: `#` — barwa statusu, `+` — jej cień, `.` — tło. */
  readonly glyph: readonly string[];
}

export const STATUS_ICONS: Readonly<Record<StatusId, StatusIconDefinition>> = {
  [StatusId.Melee]: {
    name: 'Cios z bliska',
    category: StatusCategory.Attack,
    color: 0xf0e0d0,
    glyph: ['......##.', '...##..#+', '..##..##.', '.##..##..', '##..##..#', '#..##..##', '..##..##.', '..#..##..', '....##...'],
  },
  [StatusId.Ranged]: {
    name: 'Strzał z dystansu',
    category: StatusCategory.Attack,
    color: 0xf0e0d0,
    glyph: ['....#####', '......###', '.....#.##', '....#...#', '...#....#', '+.#......', '.#+......', '#+++.....', '+..+.....'],
  },
  [StatusId.Brood]: {
    name: 'Przywołuje stworki',
    category: StatusCategory.Attack,
    color: 0xe8d8a8,
    glyph: ['...##....', '..####...', '..####...', '..+##+...', '...++....', '.##...##.', '####.####', '####.####', '+##+.+##+'],
  },
  [StatusId.Power]: {
    name: 'Mocniejsze ciosy',
    category: StatusCategory.Attack,
    color: 0xe8ecf8,
    glyph: ['.......##', '......###', '.....###.', '....###..', '+..###...', '++###....', '.+++.....', '+++++....', '++..+....'],
  },
  [StatusId.Tempo]: {
    name: 'Szybsze ataki',
    category: StatusCategory.Attack,
    color: 0xf0a040,
    glyph: ['.........', '.#.#.#.#.', '.#.#.#.#.', '.#######.', '########.', '########.', '.######..', '..++++...', '..++++...'],
  },
  [StatusId.Pierce]: {
    name: 'Przebicie',
    category: StatusCategory.Attack,
    color: 0xc8d0e0,
    glyph: ['....+....', '....+....', '....+.#..', '....+.##.', '#########', '....+.##.', '....+.#..', '....+....', '....+....'],
  },
  [StatusId.Ammo]: {
    name: 'Więcej ładunków',
    category: StatusCategory.Attack,
    color: 0xe0a860,
    glyph: ['.#..#..#.', '###.#.###', '.#.###.#.', '.#..#..#.', '.#..#..#.', '.#..#..#.', '.+..+..+.', '+++.+.+++', '+.+...+.+'],
  },
  [StatusId.Fire]: {
    name: 'Ogień',
    category: StatusCategory.Attack,
    color: 0xff7a30,
    glyph: ['....#....', '...##....', '...###.#.', '.#.###.#.', '.#####.##', '##.######', '##..##.##', '.#+..+##.', '..++++#..'],
  },
  [StatusId.Poison]: {
    name: 'Trucizna',
    category: StatusCategory.Attack,
    color: 0x8cff6a,
    glyph: ['....#....', '...###...', '...###...', '..#####..', '.#######.', '.##.#.##.', '.#######.', '..+#+#+..', '...+++...'],
  },
  [StatusId.Explosion]: {
    name: 'Wybuch',
    category: StatusCategory.Attack,
    color: 0xffd23c,
    glyph: ['....#....', '.#..#..#.', '..#+#+#..', '...###...', '###+.+###', '...###...', '..#+#+#..', '.#..#..#.', '....#....'],
  },
  [StatusId.Execute]: {
    name: 'Dobija słabych',
    category: StatusCategory.Attack,
    color: 0xf0ece0,
    glyph: ['..#####..', '.#######.', '#########', '#..###..#', '#..###..#', '####.####', '.#######.', '..#+#+#..', '..+.+.+..'],
  },
  [StatusId.DashStrike]: {
    name: 'Zryw rani',
    category: StatusCategory.Attack,
    color: 0xb8a8ff,
    glyph: ['.....###.', '....###..', '++..##...', '...#####.', '+++..###.', '....##...', '++..#....', '...#.....', '.........'],
  },
  [StatusId.Charge]: {
    name: 'Szybsza moc (R)',
    category: StatusCategory.Attack,
    color: 0xffe07a,
    glyph: ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..##+##..', '.##...##.', '.#.....#.'],
  },
  [StatusId.Lightning]: {
    name: 'Porażenie',
    category: StatusCategory.Control,
    color: 0xfff06a,
    glyph: ['.....###.', '....###..', '...###...', '..######.', '.....##..', '....##...', '...##....', '...#.....', '..#......'],
  },
  [StatusId.Slow]: {
    name: 'Spowolnienie',
    category: StatusCategory.Control,
    color: 0x8ad8ff,
    glyph: ['....#....', '.#.###.#.', '..#.#.#..', '.#.###.#.', '####+####', '.#.###.#.', '..#.#.#..', '.#.###.#.', '....#....'],
  },
  [StatusId.Root]: {
    name: 'Unieruchomienie',
    category: StatusCategory.Control,
    color: 0xd4f0a8,
    glyph: ['#...#...#', '.#+++++#.', '.+#.#.#+.', '.+.###.+.', '####+####', '.+.###.+.', '.+#.#.#+.', '.#+++++#.', '#...#...#'],
  },
  [StatusId.Shield]: {
    name: 'Tarcza',
    category: StatusCategory.Defense,
    color: 0xc9d8f0,
    glyph: ['#########', '####+++##', '####+++##', '####+++##', '.###+++#.', '.###+++#.', '..##++#..', '...#+#...', '....#....'],
  },
  [StatusId.Phase]: {
    name: 'Przenika',
    category: StatusCategory.Defense,
    color: 0xb8f0e8,
    glyph: ['..#####..', '.#######.', '##..#..##', '##..#..##', '#########', '#########', '####+####', '##.###.##', '+...+...+'],
  },
  [StatusId.Vitality]: {
    name: 'Więcej zdrowia',
    category: StatusCategory.Life,
    color: 0xff5a7a,
    glyph: ['.........', '.##...##.', '####.####', '##.######', '#########', '.#######.', '..##+##..', '...#+#...', '....+....'],
  },
  [StatusId.Drain]: {
    name: 'Wysysa życie',
    category: StatusCategory.Life,
    color: 0xff4a5c,
    glyph: ['#########', '.###.###.', '.###.###.', '..#...#..', '..#...#..', '.........', '....+....', '...+++...', '....+....'],
  },
  [StatusId.Haste]: {
    name: 'Pośpiech',
    category: StatusCategory.Movement,
    color: 0x5fd4ff,
    glyph: ['.........', '##..##...', '.##..##..', '..##..##.', '...##..##', '..##..##.', '.##..##..', '##..##...', '.........'],
  },
  [StatusId.Leap]: {
    name: 'Skacze',
    category: StatusCategory.Movement,
    color: 0xe8f0ff,
    glyph: ['.........', '..###....', '.#...#...', '#.....#..', '#.....#..', '....#####', '.....###.', '+.....#..', '++.......'],
  },
  [StatusId.Ambush]: {
    name: 'Czai się w zasadzce',
    category: StatusCategory.Movement,
    color: 0xffd23c,
    glyph: ['.........', '.........', '..#####..', '.##.+.##.', '##.+#+.##', '.##.+.##.', '..#####..', '.........', '.........'],
  },
  [StatusId.Dash]: {
    name: 'Dodatkowy zryw',
    category: StatusCategory.Movement,
    color: 0x7fe0f0,
    glyph: ['.........', '.....#...', '++...##..', '...#####.', '+++#####+', '...#####.', '++...##..', '.....#...', '.........'],
  },
  [StatusId.Cooldown]: {
    name: 'Szybsze odnowienie zrywu',
    category: StatusCategory.Movement,
    color: 0x9ad8ff,
    glyph: ['#########', '.#+++++#.', '..#+++#..', '...#+#...', '....#....', '...#.#...', '..#.+.#..', '.#+++++#.', '#########'],
  },
  [StatusId.Slip]: {
    name: 'Poślizg',
    category: StatusCategory.Movement,
    color: 0x6ab8ff,
    glyph: ['...#.....', '..###....', '.#####...', '.##+##...', '..###....', '.........', '##...##..', '..###..##', '.........'],
  },
};

/** Cecha elity → status (kolejność ikon jak słów w napisie nad elitą). */
export const AFFIX_STATUS: Readonly<Record<EliteAffix, StatusId>> = {
  [EliteAffix.Swift]: StatusId.Haste,
  [EliteAffix.Shielded]: StatusId.Shield,
  [EliteAffix.Vampiric]: StatusId.Drain,
  [EliteAffix.Volatile]: StatusId.Explosion,
  [EliteAffix.Fiery]: StatusId.Fire,
  [EliteAffix.TwinShield]: StatusId.Shield,
};

/** Kategoria potwora (archetyp) → status: jak walczy. */
export const ENEMY_TYPE_STATUS: Readonly<Record<EnemyType, StatusId>> = {
  [EnemyType.Rusher]: StatusId.Melee,
  [EnemyType.Kiter]: StatusId.Ranged,
  [EnemyType.Nester]: StatusId.Brood,
  [EnemyType.Lurker]: StatusId.Ambush,
  [EnemyType.Jelly]: StatusId.Slow,
};

/** Przedmiot (i relikwia) → status nad postacią. */
export const ITEM_STATUS: Readonly<Record<ItemId, StatusId>> = {
  [ItemId.Blade]: StatusId.Power,
  [ItemId.Heart]: StatusId.Vitality,
  [ItemId.Boots]: StatusId.Haste,
  [ItemId.Gloves]: StatusId.Tempo,
  [ItemId.Hourglass]: StatusId.Cooldown,
  [ItemId.Shuriken]: StatusId.Pierce,
  [ItemId.ElectricArrow]: StatusId.Lightning,
  [ItemId.FireFist]: StatusId.Fire,
  [ItemId.Quiver]: StatusId.Ammo,
  [ItemId.VampireFang]: StatusId.Drain,
  [ItemId.StormDash]: StatusId.DashStrike,
  [ItemId.FrostShard]: StatusId.Slow,
  [ItemId.SlimeCrown]: StatusId.Shield,
  [ItemId.SpiderSilk]: StatusId.Slow,
  [ItemId.DevourerTooth]: StatusId.Drain,
  [ItemId.HeadsmanAxe]: StatusId.Execute,
  [ItemId.BaronPipe]: StatusId.Charge,
  [ItemId.WetMop]: StatusId.Dash,
  [ItemId.StorkFeather]: StatusId.Haste,
};

/** Wygląd i układ (px świata). */
export const STATUS_ICON_VISUAL = {
  /** Ikona: ramka w barwie kategorii, 1 px tła, znak 9×9. */
  size: 13,
  glyph: 9,
  gap: 1,
  /** Odstęp między cechami z napisu a resztą umiejętności potwora. */
  groupGap: 4,
  background: 0x14121c,
  /** Cień znaku (`+`) — ułamek jasności barwy statusu. */
  shade: 0.6,
  /** O tyle wyżej stoi „!” ciężkiego zamachu nad elitą (nad jej rzędem ikon). */
  eliteRowPx: 15,
  hero: {
    /** Dół paska zdrowia tyle px nad środkiem bohatera. */
    barAbove: 17,
    /** Co-op: pasek nad trójkątem gracza (krok U5d). */
    seatBarAbove: 26,
    barWidth: 22,
    barHeight: 3,
    /** Ikon w rzędzie; więcej — następny rząd wyżej. */
    perRow: 5,
    /** Krok 240 (decyzja właściciela): na razie bez ikon przedmiotów nad postacią; efekty i pasek HP zostają. */
    showItems: false,
    /** Ikony z przedmiotów (krok 239): powiększone i przygaszone — widać, że są, ale nie wychodzą na pierwszy plan. */
    itemScale: 1.5,
    itemAlpha: 0.4,
    /** Nad postacią tylko przedmioty od tego poziomu (kopie tego samego); niższe zostają w HUD i w pauzie. */
    itemMinLevel: 3,
    /** Efekt działający na bohatera (trucizna, spowolnienie…) pulsuje: okres i najsłabsza alfa. */
    pulseMs: 600,
    pulseMin: 0.55,
    /** Od tego ułamka HP pasek robi się czerwony (jak w HUD). */
    lowHp: 0.3,
    hpColor: 0x3ddc84,
    lowHpColor: 0xe0484a,
    shieldColor: 0x9fe8ff,
    barBack: 0x0a0810,
  },
} as const;
