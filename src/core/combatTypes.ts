/** Typy domenowe walki — czyste dane, bez zależności od Phasera. */
import type { Vector2 } from '@/core/types';

export enum EnemyType {
  Rusher = 'rusher',
  Kiter = 'kiter',
  /** Gniazdownik (krok 122): trzyma dystans i co kilka sekund wypuszcza kruche stworki (przywoływacz). */
  Nester = 'nester',
  /** Czyhacz (krok 123): czeka w kryjówce przy ścianie (trumna, mur, kokon…), wyskakuje doskokiem i tnie seriami. */
  Lurker = 'lurker',
  /** Galareta (krok 246): leży płasko na posadzce; budzi ją wejście w nią albo cios. Spowalnia tych w środku i bije wręcz. */
  Jelly = 'jelly',
}

/** Rytm przenikania upiora: tyle ms cielesny, potem tyle bezcielesny (w pętli). */
export interface PhasingDefinition {
  readonly solidMs: number;
  readonly phasedMs: number;
}

/** Cecha elity (krok 42): zwykły wróg z jedną albo kilkoma cechami jest elitą. */
export enum EliteAffix {
  /** Zostawia za sobą smugę żaru, po śmierci płonącą kałużę. */
  Fiery = 'fiery',
  /** Tarcza od frontu: z przodu przyjmuje tylko część obrażeń; obraca się powoli. */
  Shielded = 'shielded',
  /** Szybszy chód, krótszy zamach i przerwa między atakami. */
  Swift = 'swift',
  /** Trafienie gracza leczy elitę. */
  Vampiric = 'vampiric',
  /** Po śmierci wybucha (zapowiedziana strefa). */
  Volatile = 'volatile',
  /** Krok 249 (co-op): dwie tarcze — zdejmuje je dopiero cios drugiego bohatera z przeciwnej strony. */
  TwinShield = 'twin-shield',
}

/**
 * Wariant archetypu w biomie (krok 23b): wygląd, kolor i ewentualnie inny atak, ta sama logika AI.
 * Ruiny: Trashcan Man (Rusher), Demon Mage (Kiter). Pajęcze leże: pająk jaskiniowy, nietoperz.
 */
export enum EnemyVariant {
  TrashcanMan = 'trashcan-man',
  DemonMage = 'demon-mage',
  CaveSpider = 'cave-spider',
  Bat = 'bat',
  /** Grzybnia (krok 28b): pająk porośnięty grzybem (Rusher), ugryzienie zatruwa. */
  InfectedSpider = 'infected-spider',
  /** Grzybnia (krok 28b): grzybiec plujący kulą zarodników (Kiter), trafienie zatruwa. */
  Fungoid = 'fungoid',
  /** Cmentarzysko (krok 32b): zarażony człowiek zmieniający się w grzybowe zombie (Rusher), drapnięcie zatruwa. */
  Zombie = 'zombie',
  /** Cmentarzysko (krok 32b): siewca — zombie z kapeluszem grzyba zamiast głowy (Kiter), pluje kulą zarodników. */
  Sower = 'sower',
  /** Piekło (krok 41d): piekielny ogar (Rusher) — skok-szarża po prostej, zostawia smugę żaru. */
  Hellhound = 'hellhound',
  /** Piekło (krok 41d): kultysta popiołu (Kiter) — rzuca łukiem bombę smolną, po wybuchu płonie kałuża. */
  Cultist = 'cultist',
  /** Zadymiona palarnia (krok 84): wielki czarny dog (Rusher) — biegnie i gryzie; wypada też ze ściany pokoju. */
  BlackDog = 'black-dog',
  /** Zasadzki (krok 49): upiór (Rusher) — przenika (chwilami bezcielesny i nietykalny), dotyk mrozi i spowalnia. */
  Ghost = 'ghost',
  /** Zaduch (krok 183): wielki duch zasadzki — napęczniały upiór ze smogu szybu w pękniętej masce gazowej. */
  GreatGhost = 'great-ghost',
  /** Gniazdownik ruin (krok 122): pełzający worek z jajami, wypluwa czerwie. */
  BroodSac = 'brood-sac',
  /** Czerw (krok 122, Rusher): stworek z gniazda — kruchy, szybki, słabo gryzie; ginie razem z gniazdem. */
  Grub = 'grub',
  /** Gniazdownik leża (krok 122a): pajęczyca z jedwabnym kokonem jaj; pajęczak spowalnia ugryzieniem. */
  SilkMother = 'silk-mother',
  Hatchling = 'hatchling',
  /** Gniazdownik Grzybni (krok 122a): purchawa na korzeniach; grzybek-zarodnik lekko zatruwa. */
  Puffcap = 'puffcap',
  Sporeling = 'sporeling',
  /** Gniazdownik Cmentarzyska (krok 122a): nekromanta z kosturem; pełzająca dłoń lekko zatruwa. */
  Necromancer = 'necromancer',
  CrawlingHand = 'crawling-hand',
  /** Gniazdownik Piekła (krok 122a): rozdęta czarcica z żarem w brzuchu; chochlik. */
  ImpMother = 'imp-mother',
  Imp = 'imp',
  /** Gniazdownik palarni (krok 122a): żywa fajka wodna na mosiężnych nóżkach; dymek. */
  Hookah = 'hookah',
  SmokeWisp = 'smoke-wisp',
  /** Czyhacze biomów (krok 123): kamienny z muru ruin, z kokonu leża, z kopca Grzybni, z trumny, z żaru szczeliny, z beczki palarni. */
  StoneLurker = 'stone-lurker',
  SilkLurker = 'silk-lurker',
  MoundLurker = 'mound-lurker',
  CoffinLurker = 'coffin-lurker',
  CinderLurker = 'cinder-lurker',
  BarrelLurker = 'barrel-lurker',
  /** Lustrzana komnata (krok U8g): żywa polerka (Rusher) — ślizga się po posadzce na wprost; chybiona długo hamuje. */
  Polisher = 'polisher',
  /** Lustrzana komnata (krok U8g): butla ze środkiem do mycia (Kiter) — psika kroplą chloru, która spowalnia. */
  Sprayer = 'sprayer',
  /** Gniazdownik Lustrzanej komnaty (krok U8g): wiadro z pianą na mopowych nóżkach; bańka mydlana lekko spowalnia. */
  FoamBucket = 'foam-bucket',
  Bubble = 'bubble',
  /** Czyhacz Lustrzanej komnaty (krok U8g): Odbicie wyskakujące z lustra opartego o mur. */
  GlassLurker = 'glass-lurker',
  /** Bociani Ogród (krok U8g): strach na wróble (Rusher) — wolniejszy, ale tnie sierpem daleko i mocno. */
  Scarecrow = 'scarecrow',
  /** Bociani Ogród (krok U8g): sowa (Kiter) — szybkie, krótkie rzuty piórem. */
  Owl = 'owl',
  /** Gniazdownik Bocianiego Ogrodu (krok U8g): ropucha z ikrą na grzbiecie; żabka. */
  Toad = 'toad',
  Froglet = 'froglet',
  /** Czyhacz Bocianiego Ogrodu (krok U8g): Cierniak z żywopłotu pod murem. */
  ThornLurker = 'thorn-lurker',
  /** Galarety biomów (krok 246): ta sama galareta, na każdym piętrze w innym kolorze. */
  GreenJelly = 'green-jelly',
  PaleJelly = 'pale-jelly',
  PinkJelly = 'pink-jelly',
  VioletJelly = 'violet-jelly',
  EmberJelly = 'ember-jelly',
  AmberJelly = 'amber-jelly',
  BlueJelly = 'blue-jelly',
  RedJelly = 'red-jelly',
}

/** Stany maszyny stanów AI (wg GDD: IDLE, CHASE, ATTACK). */
export enum EnemyState {
  Idle = 'idle',
  Chase = 'chase',
  Attack = 'attack',
}

/** Faza cyklu ataku: zamach (telegraf) → odnowienie → gotowość. */
export enum AttackPhase {
  Ready = 'ready',
  Windup = 'windup',
  Recovery = 'recovery',
}

export enum EnemyAttackKind {
  Melee = 'melee',
  Projectile = 'projectile',
  /** Skok-szarża po prostej w miejsce gracza z chwili zamachu (ogar, krok 41d). */
  Pounce = 'pounce',
  /** Rzut łukiem w miejsce gracza z chwili rzutu; strefa upadku widoczna w locie (kultysta, krok 41d). */
  Lob = 'lob',
  /** Wylęg (Gniazdownik, krok 122): po zamachu wypluwa stworki obok siebie. */
  Brood = 'brood',
}

/** Podpalenie: obrażenia co `tickMs` przez `durationMs`. Ponowne podpalenie odświeża czas. */
export interface BurnEffect {
  readonly tickDamage: number;
  readonly tickMs: number;
  readonly durationMs: number;
  /** Krok 150, Pożoga (Ognista pięść ×3): wróg, który płonie w chwili śmierci, wybucha ogniem. */
  readonly pyre?: PyreEffect;
}

/** Wybuch płonącego wroga przy śmierci (Pożoga): rani i podpala tylko wrogów w promieniu. */
export interface PyreEffect {
  readonly radius: number;
  readonly damage: number;
}

/**
 * Zamrożenie (krok 150, Lodowy odłamek ×3): trafienie celu, który już jest spowolniony, zamraża go na `durationMs`
 * (jak ogłuszenie, z tą samą odpornością); zamrożony pęka przy śmierci i spowalnia sąsiadów.
 */
export interface FreezeEffect {
  readonly durationMs: number;
  readonly shatterRadius: number;
  readonly shatterSlow: { readonly pct: number; readonly durationMs: number };
}

/** Spowolnienie: prędkość ruchu × (1 − pct). */
export interface SlowEffect {
  readonly pct: number;
  readonly durationMs: number;
  /** Krok 150: Zamrożenie z Lodowego odłamka. */
  readonly freeze?: FreezeEffect;
}

/** Ogłuszenie: cel stoi i nie atakuje. Czas skraca odporność celu (boss). */
export interface StunEffect {
  readonly durationMs: number;
}

/** Paraliż (krok 29, Król Pająków): cel nie chodzi, nie atakuje, nie strzela i nie robi dasha. */
export interface ParalysisEffect {
  readonly durationMs: number;
}

/**
 * Poślizg na mokrej posadzce (krok 125, sprzątaczki): bohater zachowuje pęd i skręca z bezwładnością — prędkość
 * dąży do zamierzonej z siłą `traction` (1/s; im mniej, tym dłużej sunie). Odnawiany co klatkę w kałuży,
 * trzyma jeszcze `durationMs` po wyjściu (mokre buty).
 */
export interface SlipEffect {
  readonly durationMs: number;
  readonly traction: number;
}

/** Trucizna (krok 27, Matka Pająków): obrażenia co `tickMs` przez `durationMs` — mechanika jak podpalenie. */
export type PoisonEffect = BurnEffect;

/** Efekty statusu nakładane trafieniem (z przedmiotów gracza, trucizna z ciosu Matki Pająków). */
export interface StatusApplication {
  readonly burn?: BurnEffect;
  readonly poison?: PoisonEffect;
  readonly paralysis?: ParalysisEffect;
  readonly slow?: SlowEffect;
  readonly stun?: StunEffect;
  /** Krok 170, Topór Kata: zwykły wróg, któremu po trafieniu zostaje mniej niż `belowPct` HP, ginie. */
  readonly execute?: { readonly belowPct: number };
}

/** Jak cel znosi efekty statusu — boss jest odporniejszy niż zwykli wrogowie. */
export interface StatusResistance {
  /** Mnożnik czasu ogłuszenia (0.4 = 40% czasu). */
  readonly stunMultiplier: number;
  /** Po ogłuszeniu cel jest na nie odporny przez ten czas (chroni przed zablokowaniem serią). */
  readonly stunImmunityMs: number;
  /** Mnożnik siły spowolnienia. */
  readonly slowMultiplier: number;
  /** Po paraliżu cel jest na niego odporny przez ten czas (krok 29: Król nie zamknie gracza serią). */
  readonly paralysisImmunityMs?: number;
  /** Krok 93: mnożnik obrażeń tyknięcia podpalenia (domyślnie 1; boss 0,5). */
  readonly burnMultiplier?: number;
}

/** Pojedyncze trafienie: ile obrażeń i jaki odrzut (px/s) otrzymuje cel. */
/** Co zrobiło jedno trafienie bohatera (co-op, krok 248: licznik „kto więcej”). */
export interface HitReport {
  readonly damage: number;
  readonly killed: boolean;
  /** Trafienie było combo: cel naznaczony przez partnera dostał pomnożone obrażenia. */
  readonly combo: boolean;
}

/** Autor trafienia w co-opie: miejsce w drużynie (0 = P1) i zapis do licznika. W grze solo nie ma go wcale. */
export interface HitCredit {
  readonly seat: number;
  record(report: HitReport): void;
}

export interface Hit {
  /** Krok 248: kto trafił (tylko co-op) — do łączonych ataków i licznika. */
  readonly credit?: HitCredit;
  readonly damage: number;
  readonly knockback: Vector2;
  readonly status?: StatusApplication;
  /** Magia Czarodziejki (krok 49b): trafia zawsze — także bezcielesnego albo wynurzającego się upiora. */
  readonly magic?: boolean;
  /** Wybuch spadający z góry (bomba, krok 99): tarcza Tarczownika go nie zatrzymuje. */
  readonly unblockable?: boolean;
}

/** Efekty broni gracza wynikające z przedmiotów (zero/puste = brak przedmiotu). */
export interface WeaponEffects {
  /** Ilu dodatkowych wrogów przebija strzał. */
  readonly shotPierce: number;
  /** Statusy nakładane strzałem (ogłuszenie, spowolnienie). */
  readonly shotStatus: StatusApplication;
  /** Statusy nakładane ciosem wręcz (podpalenie). */
  readonly meleeStatus: StatusApplication;
  /** Leczenie za cios wręcz, który trafił co najmniej jeden cel. */
  readonly meleeHeal: number;
  /** Minimalny odstęp między leczeniami za cios (ms). */
  readonly meleeHealCooldownMs: number;
  /** Krok 93: sufit leczenia kła w HP na sekundę (0, gdy brak kła); od kroku 117 liczony od bazowego HP bohatera. */
  readonly meleeHealMaxPerSec: number;
  /** Obrażenia zadawane wrogom, przez których gracz przelatuje dashem (0 = brak). */
  readonly dashDamage: number;
  /** Krok 150: łańcuch piorunów i przemiany przedmiotów (3. kopia). */
  readonly evolved: EvolvedEffects;
  /** Krok 170: relikwie bossów działające poza bronią. */
  readonly relics: RelicEffects;
}

/** Krok 170: efekty relikwii bossów (zero/null = brak relikwii). */
export interface RelicEffects {
  /** Korona Szlamu: co `cooldownMs` jedno trafienie zadaje ułamek obrażeń. */
  readonly jelly: { readonly cooldownMs: number; readonly damageMultiplier: number } | null;
  /** Ząb Pożeracza: leczenie za zabitego wroga. */
  readonly killHeal: number;
  /** Fajka Barona: mnożnik ładowania paska mocy z czasem (1 = bez zmian). */
  readonly ultimatePassiveMultiplier: number;
}

/** Łańcuch pioruna (Elektryczna strzała): z trafionego celu przeskakuje na `targets` najbliższych. */
export interface ChainLightningEffect {
  readonly targets: number;
  readonly range: number;
  readonly damageFraction: number;
}

/** Iskrownik (Elektryczna strzała ×3): kula przy ramieniu sama razi piorunem najbliższego wroga. */
export interface SparkerEffect {
  readonly intervalMs: number;
  readonly range: number;
  readonly damage: number;
  readonly chains: number;
  readonly chainRange: number;
}

/** Fala ostrza (Ostrze ×3): co `every`. atak wypuszcza falę przelatującą przez wrogów. */
export interface BladeWaveEffect {
  readonly every: number;
  readonly damageFraction: number;
  readonly speed: number;
  readonly lifetimeMs: number;
  readonly radius: number;
  readonly knockback: number;
}

/** Rozpęd (Rękawice ×3): ciągły atak przyspiesza o `stepPct` co `stepEveryMs`, do `steps` stopni. */
export interface AttackRampEffect {
  readonly stepPct: number;
  readonly steps: number;
  readonly stepEveryMs: number;
  readonly resetAfterMs: number;
}

/** Ślad burzy (Burzowy pęd ×3): dash zostawia ślad błyskawic raniący wrogów. */
export interface StormTrailEffect {
  readonly durationMs: number;
  readonly tickMs: number;
  readonly radius: number;
  readonly damage: number;
  readonly spacing: number;
}

/** Krok 150: efekty przemian przedmiotów (3. kopia) i łańcuch pioruna. Brak = null / 0 / false. */
export interface EvolvedEffects {
  readonly chain: ChainLightningEffect | null;
  readonly sparker: SparkerEffect | null;
  readonly bladeWave: BladeWaveEffect | null;
  readonly attackRamp: AttackRampEffect | null;
  /** Pętla czasu: ładunki dasha (1 = zwykły dash). */
  readonly dashCharges: number;
  /** Pętla czasu +4/+5 (krok 236): nietykalność jeszcze przez tyle ms po dashu. */
  readonly dashGuardAfterMs: number;
  /** Rykoszet: ile razy pocisk odbija się od ścian (0 = rozbija się). */
  readonly ricochet: number;
  readonly ricochetExtraLifetimeMs: number;
  /** Kołczan bez dna: strzał z ładunku leci podwójnie. */
  readonly twinShot: boolean;
  readonly twinSpreadDeg: number;
  /** Krwawa tarcza: najwyższa tarcza z leczenia przy pełnym HP (0 = brak). */
  readonly bloodShieldMax: number;
  readonly stormTrail: StormTrailEffect | null;
  /** Krok U8c, Rozdeptanie (Buty ×3): dash rani dotkniętych i odrzuca ich na boki; null — brak. */
  readonly stomp: StompEffect | null;
}

/** Rozdeptanie: obrażenia za dotknięcie w dashu, siła odrzutu w bok i poszerzenie zasięgu dasha (px). */
export interface StompEffect {
  readonly damage: number;
  readonly knockback: number;
  readonly radiusBonus: number;
}

export interface DamageResult {
  readonly dealt: number;
  readonly died: boolean;
}

interface BaseAttackDefinition {
  readonly damage: number;
  /** Dystans (środek–środek, px), z którego AI rozpoczyna atak. */
  readonly range: number;
  /** Czas zamachu — telegraf, w którym gracz może zareagować. */
  readonly windupMs: number;
  /** Czas od rozpoczęcia ataku do gotowości następnego. */
  readonly cooldownMs: number;
  readonly knockback: number;
  /** Status nakładany trafieniem (krok 28b: trucizna wrogów Grzybni). */
  readonly status?: StatusApplication;
}

export interface MeleeAttackDefinition extends BaseAttackDefinition {
  readonly kind: EnemyAttackKind.Melee;
  /** Faktyczny zasięg trafienia w chwili uderzenia (po zamachu). */
  readonly hitRange: number;
  /** Seria ciosów (Czyhacz, krok 123); brak = pojedyncze ciosy w rytmie `cooldownMs`. */
  readonly series?: AttackSeries;
}

/**
 * Seria (krok 123): `hits` ciosów co `gapMs` po każdym uderzeniu, potem zadyszka `breatherMs` (wróg stoi — okno
 * na kontrę) i odnowienie do pełnego `cooldownMs` liczonego od początku ostatniego zamachu.
 */
export interface AttackSeries {
  readonly hits: number;
  readonly gapMs: number;
  readonly breatherMs: number;
}

/** Kształt fali (półksiężyc) w układzie lotu: szeroka w poprzek, wąska wzdłuż. */
export interface WaveShape {
  /** Połowa szerokości w poprzek lotu (px). */
  readonly halfWidth: number;
  /** Połowa grubości wzdłuż lotu (px). */
  readonly halfDepth: number;
}

export interface ProjectileAttackDefinition extends BaseAttackDefinition {
  readonly kind: EnemyAttackKind.Projectile;
  readonly projectileSpeed: number;
  readonly projectileLifetimeMs: number;
  /** Fala zamiast kulki (nietoperz): trafia w całej szerokości półksiężyca. */
  readonly wave?: WaveShape;
}

/** Płonący ślad na podłodze (smuga ogara, kałuża smoły): parzy gracza jak teren, wrogów nie. */
export interface FirePatchDefinition {
  readonly radius: number;
  readonly durationMs: number;
  readonly damage: number;
}

export interface PounceAttackDefinition extends BaseAttackDefinition {
  readonly kind: EnemyAttackKind.Pounce;
  /** Prędkość skoku (px/s). */
  readonly speed: number;
  /** Najdalszy skok (px) — cel dalej niż to skraca skok do tej długości. */
  readonly maxDistance: number;
  /** Trafia gracza, gdy środki są bliżej niż tyle + promień gracza (raz na skok). */
  readonly hitRadius: number;
  /** Po chybionym skoku stoi tyle ms (okno na kontrę). */
  readonly missRecoveryMs: number;
  /** Smuga żaru: plamy co `spacing` px wzdłuż toru skoku; brak = skok bez śladu (polerka, krok U8g). */
  readonly trail?: FirePatchDefinition & { readonly spacing: number };
}

export interface LobAttackDefinition extends BaseAttackDefinition {
  readonly kind: EnemyAttackKind.Lob;
  /** Czas lotu bomby (ms) — tyle trwa telegraf strefy upadku. */
  readonly flightMs: number;
  /** Promień wybuchu (obrażenia `damage`). */
  readonly blastRadius: number;
  /** Kałuża płonącej smoły po wybuchu. */
  readonly patch: FirePatchDefinition;
}

/**
 * Wylęg Gniazdownika (krok 122): po zamachu (telegraf — worek pęcznieje) wypluwa `count` stworków.
 * Gniazdo ma limit żywych stworków i zapas na całe życie — nie da się go farmić, a pokój w końcu cichnie.
 * Pole `damage` archetypu nie jest używane (gniazdo samo nie rani).
 */
export interface BroodAttackDefinition extends BaseAttackDefinition {
  readonly kind: EnemyAttackKind.Brood;
  /** Stworków na jeden wylęg. */
  readonly count: number;
  /** Najwięcej żywych stworków jednego gniazda naraz. */
  readonly maxAlive: number;
  /** Zapas stworków na całe życie gniazda. */
  readonly total: number;
  /** Stworki pojawiają się tyle px od środka gniazda, wachlarzem w stronę celu. */
  readonly spawnDistance: number;
  /** Rozpiętość wachlarza (stopnie). */
  readonly spreadDeg: number;
  /** Wykluwanie: tyle ms stworek stoi nietykalny i niegroźny. */
  readonly hatchMs: number;
  /** Wariant stworka (archetyp Rusher). */
  readonly minion: EnemyVariant;
}

export type EnemyAttackDefinition =
  | MeleeAttackDefinition
  | ProjectileAttackDefinition
  | PounceAttackDefinition
  | LobAttackDefinition
  | BroodAttackDefinition;

/** Utrzymywanie dystansu przez przeciwników dystansowych. */
export interface KitingBehaviour {
  /** Powyżej tego dystansu podchodzi bliżej. */
  readonly preferredRange: number;
  /** Poniżej tego dystansu ucieka od gracza. */
  readonly retreatRange: number;
}

export interface EnemyBehaviour {
  /** Zasięg wykrycia gracza (wymaga linii wzroku). */
  readonly aggroRange: number;
  readonly kiting?: KitingBehaviour;
}

/**
 * Wróg atakuje tylko z obszaru, który gracz na pewno widzi na ekranie (krok 18, zoom 2,0),
 * i nie ucieka poza niego. Wymiary w px świata, względem pozycji gracza.
 */
export interface EnemyViewRule {
  /** Połowy boków prostokąta zawsze widocznego wokół gracza. */
  readonly halfX: number;
  readonly halfY: number;
  /** Zapas od krawędzi (sylwetka wroga ma być cała widoczna). */
  readonly margin: number;
  /** Ucieczka (kiting) zatrzymuje się tyle px przed granicą — bez drgania na krawędzi. */
  readonly retreatSlack: number;
}

/**
 * Wchłanianie (krok 246, galareta): w ciało można wejść — to ją budzi (tak jak cios), a póki bohater jest w środku
 * (i `lingerMs` po wyjściu), chodzi wolniej o `slowPct`. Przez `wakeMs` galareta się wypiętrza i jeszcze nie bije.
 */
export interface EngulfDefinition {
  readonly slowPct: number;
  readonly lingerMs: number;
  readonly wakeMs: number;
}

export interface EnemyDefinition {
  readonly type: EnemyType;
  readonly variant: EnemyVariant;
  readonly radius: number;
  readonly color: number;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly attack: EnemyAttackDefinition;
  readonly behaviour: EnemyBehaviour;
  /** Przenikanie upiora (krok 49): na przemian cielesny i bezcielesny (wtedy nietykalny i nie atakuje). */
  readonly phasing?: PhasingDefinition;
  /** Galareta (krok 246): można w nią wejść; brak = zwykłe ciało. */
  readonly engulf?: EngulfDefinition;
  /** Cechy elity (krok 42); brak albo pusto = zwykły wróg. */
  readonly affixes?: readonly EliteAffix[];
}

export interface DashConfig {
  readonly speed: number;
  readonly durationMs: number;
  readonly cooldownMs: number;
  /** Krok 150, Pętla czasu (Klepsydra ×3): ładunki dasha; brak = 1. */
  readonly charges?: number;
  /** Krok 181, teleport Czarodziejki: postać znika na czas dasha, błysk w miejscu startu i przybycia. */
  readonly blink?: boolean;
}

/** Atak dystansowy gracza (PPM): strzał z puli ładunków odnawiających się z czasem. */
export interface RangedConfig {
  readonly damage: number;
  readonly knockback: number;
  readonly projectileSpeed: number;
  readonly projectileLifetimeMs: number;
  readonly projectileRadius: number;
  readonly maxCharges: number;
  /** Czas odnowienia jednego ładunku. */
  readonly rechargeMs: number;
  /** Minimalny odstęp między strzałami (żeby seria nie wyszła w jednej klatce). */
  readonly shotIntervalMs: number;
}

export interface PlayerCombatConfig {
  readonly meleeDamage: number;
  readonly meleeRange: number;
  readonly meleeArcDeg: number;
  readonly attackCooldownMs: number;
  readonly knockback: number;
  /** Nietykalność po otrzymaniu trafienia. */
  readonly invulnerabilityMs: number;
  readonly dash: DashConfig;
  readonly ranged: RangedConfig;
  /** Krok 167 (próba „cięższych ciosów”): drżenie kamery, gdy cios kogoś trafi; brak = bez drżenia. */
  readonly hitShake?: { readonly durationMs: number; readonly intensity: number };
}

export interface EnemyScalingConfig {
  /** Przyrost HP na każde piętro powyżej pierwszego (0.15 = +15%). */
  readonly hpPerFloor: number;
  readonly damagePerFloor: number;
  /** Mnożnik obrażeń ataków (bossowie, krok 175); brak = 1. */
  readonly damageMultiplier?: number;
}
