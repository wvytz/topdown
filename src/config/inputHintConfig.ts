/**
 * Podpowiedzi sterowania zależne od urządzenia (krok U9c): klawiatura z myszą, pad albo dotyk.
 * Gra pokazuje napisy dla urządzenia, którego gracz użył ostatnio (telefon — zawsze dotyk).
 */
export type HintDevice = 'keyboard' | 'pad' | 'touch';

/** Tekst dla każdego urządzenia. */
export type DeviceText = Readonly<Record<HintDevice, string>>;

/** Pad liczy się jako „używany”, gdy przycisk albo gałka przekroczy ten próg. */
export const PAD_ACTIVITY_THRESHOLD = 0.5;

export const INPUT_HINTS = {
  menuMain: {
    keyboard: '↑ ↓  WYBÓR   ·   ENTER — OK',
    pad: 'KRZYŻAK  WYBÓR   ·   A — OK',
    touch: 'STUKNIJ POZYCJĘ',
  },
  menuSub: {
    keyboard: '↑ ↓  WYBÓR   ·   ENTER — OK   ·   ESC — WRÓĆ',
    pad: 'KRZYŻAK  WYBÓR   ·   A — OK   ·   B — WRÓĆ',
    touch: 'STUKNIJ POZYCJĘ   ·   „WRÓĆ” — POWRÓT',
  },
  menuFloor: {
    keyboard: '← →  PIĘTRO   ·   ENTER — DALEJ   ·   ESC — WRÓĆ',
    pad: '← →  PIĘTRO   ·   A — DALEJ   ·   B — WRÓĆ',
    touch: 'STUKNIJ ◂ ▸ — PIĘTRO   ·   NAZWĘ — DALEJ',
  },
  slotDelete: {
    keyboard: 'X / DELETE — usuń zapis',
    pad: 'Y — usuń zapis',
    touch: 'Stuknij „USUŃ ZAPIS”',
  },
  slotDeleteConfirm: {
    keyboard: 'Naciśnij X ponownie, by usunąć',
    pad: 'Naciśnij Y ponownie, by usunąć',
    touch: 'Stuknij „USUŃ ZAPIS” ponownie, by usunąć',
  },
  /** Pauza (krok 254): strona główna, podstrony i „Dźwięk i obraz”. */
  pauseMain: {
    keyboard: '↑ ↓ wybór · Enter — OK · Esc — wznów',
    pad: 'Krzyżak — wybór · A — OK · B / START — wznów',
    touch: 'Stuknij pozycję',
  },
  pauseSub: {
    keyboard: '↑ ↓ wybór · Enter — OK · Esc — wróć',
    pad: 'Krzyżak — wybór · A — OK · B — wróć · START — wznów',
    touch: 'Stuknij pozycję',
  },
  pauseSettings: {
    keyboard: '← → głośność, styl i jakość · Enter — zmień · Esc — wróć',
    pad: '← → głośność, styl i jakość · A — zmień · B — wróć',
    touch: 'Stuknij pozycję',
  },
  /** Ekran końca runu (krok 254: pad nie widział swoich przycisków; Enter i Esc działają jak A i B). */
  deathPrompt: {
    keyboard: 'R / ENTER — NOWA WSPINACZKA · C — ZMIANA BOHATERA · M / ESC — MENU',
    pad: 'A — NOWA WSPINACZKA · Y — ZMIANA BOHATERA · B — MENU',
    touch: '',
  },
  deathPromptArenas: {
    keyboard: 'R / ENTER — ARENY OD NOWA · C — ZMIANA BOHATERA · M / ESC — MENU',
    pad: 'A — ARENY OD NOWA · Y — ZMIANA BOHATERA · B — MENU',
    touch: '',
  },
  deathPromptFloor: {
    keyboard: 'R / ENTER — OD TEGO PIĘTRA · C — ZMIANA BOHATERA · M / ESC — MENU',
    pad: 'A — OD TEGO PIĘTRA · Y — ZMIANA BOHATERA · B — MENU',
    touch: '',
  },
  /** Wpisywanie imienia na ekranie końca. */
  deathName: {
    keyboard: 'ENTER — ZAPISZ · ESC — BEZ IMIENIA',
    pad: 'A — ZAPISZ · B — BEZ IMIENIA',
    touch: 'PODAJ IMIĘ PRZYCISKIEM PONIŻEJ',
  },
  /** Karty nagrody (krok 227: telefon nie ma klawiszy 1–3 ani pada). */
  reward: {
    keyboard: 'Wybierz nagrodę — kliknij kartę albo naciśnij 1–3 (pad: ← → i A)',
    pad: 'Wybierz nagrodę — kliknij kartę albo naciśnij 1–3 (pad: ← → i A)',
    touch: 'Stuknij kartę, żeby wybrać nagrodę',
  },
  heroSelect: {
    keyboard: '← →  BOHATER   ·   ↑ ↓  TRYB   ·   ENTER — START   ·   ESC — MENU',
    pad: '← →  BOHATER   ·   ↑ ↓  TRYB   ·   A — START   ·   B — MENU',
    touch: 'STUKNIJ BOHATERA, BY ZACZĄĆ',
  },
  heroSelectNoMode: {
    keyboard: '← →  BOHATER   ·   ENTER — START   ·   ESC — MENU',
    pad: '← →  BOHATER   ·   A — START   ·   B — MENU',
    touch: 'STUKNIJ BOHATERA, BY ZACZĄĆ',
  },
  /** Linia sterowania w HUD (PC); `{attacks}` — ataki bohatera. Na telefonie przyciski są podpisane, więc pusto. */
  hud: {
    keyboard: 'WASD — ruch · {attacks} · R — ultimate · Spacja — dash · E — kapliczka, schody',
    pad: 'Gałka — ruch · {attacks} · RB — ultimate · A — dash · Y — kapliczka, schody',
    touch: '',
  },
  hudAttacks: {
    keyboard: { melee: 'LPM — atak · PPM — strzał', sorcery: 'LPM — kule energii · PPM — Wyrwa (przytrzymaj, rośnie)' },
    pad: { melee: 'X / RT — atak · B / LT — strzał', sorcery: 'X / RT — kule energii · B / LT — Wyrwa (przytrzymaj)' },
    touch: { melee: '', sorcery: '' },
  },
  /** „Naciśnij E” przy schodach i kapliczce. */
  pressInteract: { keyboard: 'Naciśnij E', pad: 'Naciśnij Y', touch: 'Stuknij E' },
  /** Przycisk usuwania zapisu na dotyk (menu → Wczytaj grę). */
  deleteButton: 'USUŃ ZAPIS',
} as const satisfies Record<string, unknown>;

/**
 * Steam Deck w trybie pulpitu (krok 254): Steam zamienia przyciski na klawisze (A = Enter, B i ≡ = Esc, Y = Spacja),
 * więc gra nie widzi pada. Przytrzymanie ≡ przełącza Decka w tryb pada. Podpowiedź pokazujemy w menu i pauzie
 * na przeglądarce z Linuksa z ekranem Decka, dopóki gra nie zobaczy pada.
 */
export const STEAM_DECK = {
  screen: { width: 1280, height: 800 },
  hint: 'STEAM DECK: PRZYTRZYMAJ ≡ KILKA SEKUND, ŻEBY WŁĄCZYĆ PADA',
} as const;
