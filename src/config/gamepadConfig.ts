/**
 * Pad (krok 95): układ przycisków i czułość gałek.
 *
 * Indeksy według standardowego układu W3C („standard mapping”), który przeglądarki podają dla padów Xbox,
 * PlayStation i większości klonów. Nazwy jak na padzie Xbox (na PlayStation: A = ✕, B = ○, X = □, Y = △).
 */
export const PAD_BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  Back: 8,
  Start: 9,
  LeftStick: 10,
  RightStick: 11,
  Up: 12,
  Down: 13,
  Left: 14,
  Right: 15,
} as const;

/**
 * Pady Valve (Steam Deck i wirtualny pad Steama) w Firefoksie na Linuksie mają zamienione X i Y (krok 256):
 * przeglądarka odwraca je tylko sterownikom `xpad` i `microsoft`, więc fizyczne X przychodzi jako Y.
 * Takie id pada (`28de-11ff-…`, producent-produkt-nazwa) podaje tylko Firefox.
 */
export const SWAPPED_XY_PAD = { idPrefix: '28de-' } as const;

/**
 * Rozpoznawanie pada po numerach producenta i modelu (krok 260).
 * Pady Nintendo — i 8BitDo, które zwykle mają napisy jak Nintendo (w trybie S udają Pro Controller) — mają A po
 * prawej, B na dole, X u góry i Y po lewej, czyli odwrotnie niż pad Xbox.
 */
export const PAD_MODELS = {
  nintendoVendor: '057e',
  /** Sony: DualShock i DualSense (krok 262). */
  sonyVendor: '054c',
  eightBitDoVendor: '2dc8',
  /** Modele 8BitDo z napisami jak na Xboxie: Ultimate 2.4G, Ultimate C, Ultimate 2C. */
  eightBitDoXboxLabels: ['3012', '3106', '301a', '301b'],
} as const;

/**
 * Jak nazywać przyciski na padach, które nie są Xboxem (krok 260 i 262): litera z układu Xbox → napis na obudowie
 * przycisku w tym samym miejscu. Symbole PlayStation ma pikselowa czcionka (`core/pixelFont.ts`).
 */
export const PAD_LABEL_NAMES: Readonly<Record<'nintendo' | 'playstation', Readonly<Record<string, string>>>> = {
  nintendo: { A: 'B', B: 'A', X: 'Y', Y: 'X' },
  playstation: { A: '✖', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', START: 'OPTIONS', Start: 'OPTIONS' },
};

/**
 * Wybór pada w ustawieniach (krok 262): „auto” rozpoznaje po nazwie pada, pozostałe wymuszają napisy — np. gdy Steam
 * udaje, że pad PlayStation to Xbox. Kolejność to kolejność przełączania.
 */
export const PAD_CHOICES = ['auto', 'xbox', 'playstation', 'nintendo'] as const;
export const PAD_CHOICE_NAMES = { auto: 'AUTOMATYCZNY', xbox: 'XBOX', playstation: 'PLAYSTATION', nintendo: 'NINTENDO / 8BITDO' } as const;
export const PAD_CHOICE_TEXT = {
  pause: (choice: string): string => `Pad: ${choice}  ← →`,
  menu: (choice: string): string => `◂ PAD: ${choice} ▸`,
} as const;

/**
 * Pad 8BitDo w trybie D (D-input, np. Lite SE z przełącznikiem na D) — przeglądarka nie zna jego układu (krok 260).
 * `buttons`: indeks w układzie standardowym → numer surowego przycisku HID (układ 8BitDo: 0 = prawy, 1 = dolny,
 * 3 = górny, 4 = lewy; kolejność jak w bazie SDL_GameControllerDB). Krzyżak przychodzi jako osie:
 * na Linuksie prawa gałka to osie 2 i 3, a krzyżak dwie ostatnie; na Windows i Macu prawa gałka to 2 i 5,
 * a krzyżak jedna oś nr 9 z ośmioma kierunkami.
 */
export const EIGHTBITDO_RAW = {
  buttons: { 0: 1, 1: 0, 2: 4, 3: 3, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11, 10: 13, 11: 14, 16: 12 },
  linux: { rightX: 2, rightY: 3, minAxesWithHat: 6 },
  other: { rightX: 2, rightY: 5, hat: 9 },
} as const;

/**
 * Ten sam pad w Firefoksie na Linuksie udaje układ standardowy, ale dolny i prawy przycisk są zamienione,
 * prawa gałka przychodzi jako spusty (6 i 7, połowa = środek), a prawdziwe L2/R2 jako osie 7 i 6.
 */
export const EIGHTBITDO_FIREFOX_LINUX = { rightXButton: 6, rightYButton: 7, l2Axis: 7, r2Axis: 6, axesWithTriggers: 8 } as const;

/** Osie gałek w standardowym układzie: lewa (ruch) i prawa (celowanie). */
export const PAD_AXIS = { leftX: 0, leftY: 1, rightX: 2, rightY: 3 } as const;

export const GAMEPAD_CONFIG = {
  /** Martwa strefa gałki ruchu (0..1): drobne wychylenie z luzu gałki nie rusza bohatera. */
  moveDeadzone: 0.2,
  /** Martwa strefa gałki celowania — większa, żeby puszczona gałka nie szarpała celownikiem (krok 114: 0,35 → 0,25). */
  aimDeadzone: 0.25,
  /** Od jakiego wciśnięcia (0..1) analogowy przycisk (spust) liczy się jako wciśnięty. */
  pressThreshold: 0.35,
  /** Solo przy kilku padach (krok 254): od takiego wciśnięcia albo wychylenia gra przechodzi na drugi pad. */
  activeThreshold: 0.5,
  /** Punkt celowania leży tyle pikseli świata przed bohaterem (liczy się tylko kierunek). */
  aimDistancePx: 64,
  /**
   * Celowanie padem (krok 114, „mało precyzyjne” w teście właściciela).
   * Prawa gałka celuje ręcznie z lekkim dociąganiem do wroga. Bez niej (gra przyciskami X/B, kciuk zdjęty z gałki)
   * atak sam celuje we wroga — najpierw w szerokim stożku przed bohaterem, potem w najbliższego w zasięgu.
   */
  aim: {
    /** Dociąganie prawej gałki: wąski stożek, gracz wybiera cel, gałka tylko poprawia niedokładność. */
    stickAssist: { coneHalfDeg: 10, range: 320 },
    /** Samo celowanie przy ataku bez prawej gałki: stożek wokół kierunku bohatera… */
    autoAimCone: { coneHalfDeg: 50, range: 300 },
    /** …a gdy w nim nikogo nie ma — najbliższy wróg w tym zasięgu (px świata). */
    autoAimRange: 260,
    /** Po puszczeniu prawej gałki jej kierunek trzyma się tyle ms — szybkie „pstryknięcie” gałką nie ucieka. */
    stickHoldMs: 300,
  },
  /**
   * Przyciski akcji w grze (krok 114, decyzja po teście właściciela): jeden układ dla wszystkich bohaterów.
   * Przyciski twarzy: X — atak (LPM), B — drugi atak (PPM), A — dash, Y — E (kapliczka, schody).
   * RB — ultimate. Spusty powtarzają ataki (RT = X, LT = B) dla grających prawą gałką, LB powtarza dash.
   */
  actions: {
    attack: [PAD_BUTTON.X, PAD_BUTTON.RT],
    shoot: [PAD_BUTTON.B, PAD_BUTTON.LT],
    dash: [PAD_BUTTON.A, PAD_BUTTON.LB],
    interact: [PAD_BUTTON.Y],
    ultimate: [PAD_BUTTON.RB],
  },
  /** Nawigacja w menu i na ekranach między grą (pauza, nagroda, śmierć). */
  menu: {
    confirm: [PAD_BUTTON.A],
    back: [PAD_BUTTON.B],
    alt: [PAD_BUTTON.Y],
    pause: [PAD_BUTTON.Start],
    /** Wychylenie lewej gałki, od którego działa jak krzyżak. */
    stickThreshold: 0.6,
    /** Przytrzymany kierunek: pierwsze powtórzenie po `repeatDelayMs`, kolejne co `repeatIntervalMs`. */
    repeatDelayMs: 400,
    repeatIntervalMs: 150,
  },
  /** Po śmierci pad czeka tyle, zanim A/Y/B zaczną działać — wciskany w walce dash nie może od razu restartować runu. */
  deathInputDelayMs: 1500,
} as const;
