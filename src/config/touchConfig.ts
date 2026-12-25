/**
 * Sterowanie dotykowe wersji mobilnej (krok 96; przeniesione z gałęzi testowej, kroki „49–49d”).
 * Liczby do strojenia w testach właściciela na telefonie. Piksele płótna 960×540, chyba że opisano inaczej.
 */
import type { CornerButtonSpec } from '@/systems/touchLayout';

/** Wspomaganie celowania gałką: atak dociąga do wroga w wąskim stożku wokół kierunku kciuka. */
export interface AimAssistConfig {
  /** Połowa kąta stożka (°); 0 = bez wspomagania. */
  readonly coneHalfDeg: number;
  /** Najdalszy wróg, do którego celowanie dociąga (px świata). */
  readonly range: number;
}

/** Kciuk jest mniej precyzyjny od myszy — lekkie dociąganie do celu. */
export const TOUCH_AIM_ASSIST: AimAssistConfig = { coneHalfDeg: 12, range: 300 };

/** Wróg słabiej widoczny (Mrok, mgła; alfa z krzywej światła) nie przyciąga celowania. */
export const AIM_ASSIST_MIN_VISIBILITY = 0.5;

/** Odległość punktu celowania od bohatera, gdy celowanie to sam kierunek (px świata). */
export const TOUCH_AIM_POINT_DISTANCE = 64;

/**
 * Gałka ruchu (krok 141: piksele CSS ekranu, nie płótna): pojawia się tam, gdzie lewy kciuk dotknął ekranu,
 * i idzie za kciukiem, gdy ten wyjedzie poza promień (`followStickOrigin`).
 */
export const TOUCH_STICK = {
  /** Promień gałki (px CSS): wychylenie na brzeg = pełna siła. Mniejszy niż wcześniej — krótszy ruch kciuka. */
  radius: 44,
  /** Martwa strefa (ułamek promienia): drobny ruch kciuka nie rusza postaci ani nie zmienia celu. */
  deadzone: 0.18,
  /** Lewa część ekranu (ułamek szerokości) to strefa gałki ruchu. */
  moveZoneWidth: 0.45,
  /** Blada podpowiedź gałki, gdy kciuk jej nie trzyma: środek od lewego dolnego rogu ekranu (px CSS). */
  restHint: { left: 96, bottom: 96 },
  /** Gałki przycisków ataku: promień przeciągnięcia (px CSS). */
  aimRadius: 52,
  /**
   * Krok 227: celowanie ręczne zaczyna się dopiero po przeciągnięciu o tyle px CSS od miejsca dotknięcia.
   * Wcześniej gałka miała środek w środku przycisku — dotyk kilka mm od środka z drgnięciem celował w stronę kciuka,
   * SALWA strzelała od razu w bok, a stuknięcie ŁUK nie było stuknięciem.
   */
  dragThreshold: 18,
} as const;

/**
 * Przycisk PPM działa jak gałka (krok 96a): przeciągnięcie celuje ręcznie i strzela, przytrzymanie bez
 * przeciągania po tylu ms strzela z celowaniem samym, a krótkie stuknięcie to jeden strzał w najbliższego wroga
 * (ładunki strzału są cenne — strzał nie leci, zanim kciuk zdąży wybrać stronę).
 * Duże kółko ataku od kroku 141 atakuje od razu przy dotknięciu (celuje samo), przeciągnięcie przejmuje cel.
 */
export const TOUCH_SHOT_HOLD_MS = 150;

/**
 * Jak w Brawl Stars: stuknięcie i przytrzymanie przycisku ataku bez przeciągania celują same
 * w najbliższego widocznego wroga w tym zasięgu (px świata). 0 wyłącza.
 * Ułatwia grę względem myszy — dlatego wyniki z telefonu idą na osobną tablicę.
 */
export const TOUCH_AUTO_AIM_RANGE = 280;
/** Najdłuższy dotyk (ms), który jeszcze liczy się jako stuknięcie. */
export const TOUCH_TAP_MAX_MS = 250;
/** Jak długo (ms) kierunek z automatycznego celowania nie ustępuje kierunkowi ruchu — dłużej niż zamach kuli. */
export const TOUCH_AUTO_AIM_HOLD_MS = 400;

/** Okrągły przycisk: środek od prawego dolnego rogu ekranu i promień (px CSS, krok 141). */
export type TouchButtonSpec = CornerButtonSpec;

/**
 * Układ prawej ręki (krok 96a, prośba właściciela; krok 141 — przy krawędzi ekranu, piksele CSS):
 * duże kółko ataku podstawowego (LPM) w rogu, atak PPM wyżej i bardziej w prawo, dash po lewej od kółka,
 * E nad dashem (tylko gdy coś zrobi), ultimate nad kółkiem.
 * Na szerokim telefonie przyciski leżą w czarnym pasie obok płótna i nie zasłaniają walki.
 */
export const TOUCH_BUTTONS = {
  attack: { right: 92, bottom: 84, radius: 46 },
  shoot: { right: 46, bottom: 186, radius: 44 },
  dash: { right: 196, bottom: 54, radius: 36 },
  /** Krok U12c: przesunięte w lewo-górę (było 206/140), żeby nie leżało pod ultimate — kółka się nie stykają (test układu). */
  interact: { right: 268, bottom: 124, radius: 28 },
  /** Ultimate (krok 98): nad dużym kółkiem, na lewo od PPM; krok U12c: dalej od PPM (TOTEM i SALWA się stykały). */
  ultimate: { right: 162, bottom: 152, radius: 34 },
  /** Strefa dotyku jest trochę większa od rysunku — kciuk nie musi trafić idealnie. */
  hitSlop: 1.25,
} as const;

/**
 * Łucznik na dotyku (krok U12c, uwaga właściciela po teście na telefonie: „sterowanie łucznikiem jest uciążliwe”):
 * ŁUK trzeba było trzymać cały czas, a salwa, zryw i totem wymagały zdjęcia kciuka z łuku — ostrzał się urywał.
 * Teraz krótkie stuknięcie ŁUK włącza ostrzał automatyczny (strzela w najbliższego wroga w zasięgu, bez trzymania),
 * kolejne stuknięcie go wyłącza; przytrzymanie i przeciągnięcie działa jak dawniej. Tylko dotyk (osobna tablica
 * wyników telefonu); `enabled: false` przywraca wyłącznie trzymanie.
 */
export const TOUCH_ARCHER_FIRE_LOCK = { enabled: true } as const;

/**
 * Układ trybu arcade (krok 227): atak leci sam, więc duże kółko pod kciukiem to ZRYW. Obok tylko umiejętność
 * (STRZAŁ / WYRWA / SALWA), ultimate i E — dwa kciuki wystarczają.
 */
export const TOUCH_BUTTONS_ARCADE = {
  dash: { right: 92, bottom: 84, radius: 46 },
  shoot: { right: 46, bottom: 186, radius: 44 },
  ultimate: { right: 196, bottom: 54, radius: 36 },
  interact: { right: 200, bottom: 150, radius: 28 },
} as const;

/**
 * Pauza i AUTO (krok 251, właściciel: podłużne napisy „nie podobają mi się”): dwa małe kwadratowe klawisze
 * automatu przy prawej krawędzi ekranu, u góry. Na szerokim telefonie stoją w czarnym pasie obok gry, jeden pod
 * drugim; bez pasa — w rzędzie pod minimapą. Jednostki: px CSS, `rowTopCanvas` — piksele płótna.
 */
export const TOUCH_SYSTEM_KEYS = {
  /** Bok klawisza w „pikselach” guzika (rozmiar na ekranie = `art` × `TOUCH_ARCADE_STYLE.pixel`). */
  art: 26,
  /** Najmniejszy odstęp od krawędzi ekranu i między klawiszami. */
  margin: 8,
  gap: 8,
  /** Bez czarnego pasa: górna krawędź rzędu, pod minimapą. */
  rowTopCanvas: 146,
  /** W pasie klawisz stoi w jednej kolumnie z przyciskiem umiejętności (odstęp środka od krawędzi). */
  columnRight: TOUCH_BUTTONS_ARCADE.shoot.right,
} as const;

/** Zryw bez wychylonej gałki ruchu (krok 227): od najbliższego wroga w tym zasięgu, nie w jego stronę. */
export const TOUCH_ESCAPE = {
  /** Wróg bliżej niż to (px świata) wyznacza kierunek ucieczki. */
  range: 200,
  /** Tyle wolnej drogi (px świata) sprawdzamy, żeby nie zrywać się w ścianę. */
  probe: 80,
} as const;

/** Tryb arcade (krok 227): atak automatyczny na telefonie. Zasięgi w px świata, liczone do brzegu celu. */
export const TOUCH_ARCADE = {
  /** Barbarzyńca: cios rusza, gdy cel jest w zasięgu miecza pomniejszonym o ten zapas. */
  meleeMargin: 2,
  /** Czarodziejka (kule) i łucznik (strzały): od tego dystansu strzelają sami. */
  sorceryRange: 220,
  archeryRange: 250,
  /** Urny, skrzynie i kokony skarbu: bohaterowie dystansowi rozbijają je z bliska, gdy nie ma wroga w zasięgu. */
  breakableRange: 70,
  /** Inny wróg przejmuje cel dopiero, gdy jest o tyle bliżej — pierścień nie skacze co chwilę. */
  stickiness: 24,
  /** Cel z poprzedniej klatki to ten, który jest nie dalej niż tyle od dawnego miejsca. */
  matchRadius: 32,
} as const;

/** Złoty pierścień wokół celu (krok 227): promień = promień celu + `padding`. */
export const TOUCH_FOCUS_RING = { color: 0xf0c848, alpha: 0.9, width: 2, padding: 6 } as const;

/**
 * Nazwy akcji: słowa w podpowiedziach tekstowych (`systems/inputHints.ts`). Same przyciski walki od
 * kroku 228 pokazują ikony (`TOUCH_ICONS`), nie napisy.
 */
export const TOUCH_LABELS = {
  attack: { melee: 'ATAK', sorcery: 'KULA', archery: 'ŁUK' },
  shoot: { melee: 'STRZAŁ', sorcery: 'WYRWA', archery: 'SALWA' },
  dash: 'ZRYW',
  interact: 'E',
  ultimate: { melee: 'SZAŁ', sorcery: 'NOVA', archery: 'TOTEM' },
} as const;

/**
 * Ikony na przyciskach (krok 228, prośba właściciela: „same napisy są słabe”). Arkusz `public/assets/ui/touch_icons.png`
 * robi `tools/touch_icons.py` — kolejność tutaj i tam musi być ta sama (pilnuje test).
 */
export const TOUCH_ICON_SHEET = {
  url: 'assets/ui/touch_icons.png',
  /** Bok jednej ikony w arkuszu (px). */
  cell: 24,
  order: ['sword', 'orb', 'bow', 'bow-auto', 'bolt', 'rift', 'salvo', 'dash', 'rage', 'nova', 'totem', 'hand'],
} as const;

export type TouchIconId = (typeof TOUCH_ICON_SHEET.order)[number];

/** Która ikona na którym przycisku; przyciski ataku i ultimate zależą od broni bohatera. */
export const TOUCH_ICONS = {
  attack: { melee: 'sword', sorcery: 'orb', archery: 'bow' },
  shoot: { melee: 'bolt', sorcery: 'rift', archery: 'salvo' },
  dash: 'dash',
  interact: 'hand',
  ultimate: { melee: 'rage', sorcery: 'nova', archery: 'totem' },
  /** Łucznik z włączonym ostrzałem automatycznym. */
  attackLocked: 'bow-auto',
} as const;

/** Barwy guzika w stylu automatu z lat 80: czasza (baza, światło, cień). */
export interface ArcadeTone {
  readonly base: string;
  readonly light: string;
  readonly dark: string;
}

/**
 * Wygląd guzików (krok 228): pikselowa czasza w metalowym pierścieniu. Ataki w barwie klasy, zryw niebieski,
 * „użyj” szary, ultimate czerwony (ładuje się) i złoty, gdy gotowy.
 */
export const TOUCH_ARCADE_STYLE = {
  tones: {
    melee: { base: '#b0682a', light: '#e59a44', dark: '#6e3a1a' },
    sorcery: { base: '#5c309e', light: '#8a55d0', dark: '#371c66' },
    archery: { base: '#23785a', light: '#3fae84', dark: '#134a36' },
    dash: { base: '#1f6f9c', light: '#3fa6d0', dark: '#11445f' },
    use: { base: '#55556c', light: '#80809a', dark: '#353546' },
    ultimate: { base: '#8c2430', light: '#c23c48', dark: '#54121c' },
    ready: { base: '#d0941f', light: '#ffd052', dark: '#8a5a12' },
    /** Gałka ruchu i celowania: czerwona kulka joysticka. */
    stick: { base: '#b02c34', light: '#e4545a', dark: '#6c151c' },
  },
  /** Bok piksela guzika w px CSS (przed skalą sterowania). */
  pixel: 2,
  /** Krycie czaszy i pierścienia: walka pod guzikiem (przy ekranie 16:9) zostaje widoczna. */
  domeAlpha: 0.72,
  rimAlpha: 0.88,
  /** Ikona na ładującym się guziku jest przygaszona. */
  chargingIconAlpha: 0.45,
  /** Gotowe ultimate mruga co tyle ms. */
  readyBlinkMs: 420,
} as const;

export type ArcadeToneId = keyof typeof TOUCH_ARCADE_STYLE.tones;

/**
 * Przyciski ekranu śmierci na dotyku: pod tablicą wyników, w miejscu klawiszowej podpowiedzi z PC.
 * Krok 250: niżej i szersze — zachodziły na ostatni wiersz tablicy, a „NOWA WSPINACZKA” nie mieściła się w przycisku.
 */
export const TOUCH_DEATH_BUTTONS = {
  y: 514,
  width: 264,
  height: 44,
  gap: 16,
} as const;

/**
 * Skala sterowania do ekranu (krok U12b): przyciski i gałki mają rozmiar w pikselach CSS, więc na tablecie
 * (albo dużym telefonie) wychodziły drobne w stosunku do ekranu. Skala = wysokość ekranu / wysokość odniesienia
 * (Pixel 7 poziomo), obcięta do przedziału — mały telefon nie dostaje mniejszych przycisków niż kciuk potrzebuje.
 */
export const TOUCH_UI_SCALE = { referenceHeight: 390, min: 0.92, max: 1.45 } as const;

/** Reakcja przycisków (krok U12b): jak długo przycisk świeci po stuknięciu (ms) i wibracje (ms; Android, gdy przeglądarka pozwala). */
export const TOUCH_FEEDBACK = {
  flashMs: 160,
  /** Wibracja przy zrywie, ultimate i interakcji — tylko gdy akcja naprawdę coś zrobi. */
  vibrate: { dash: 12, interact: 18, ultimate: 35, ultimateReady: [18, 40, 18] },
} as const;
