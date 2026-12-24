import { GAME_WIDTH } from '@/config/gameConfig';
import { SPLASH_PALETTE } from '@/config/splashConfig';

/**
 * Ekran wyboru bohatera (krok 38): układ i kolory.
 * Paleta ekranu startowego (system „Matka Pająków”), żeby oba ekrany wyglądały jak jedna całość.
 */
export const HERO_SELECT_PALETTE = {
  background: SPLASH_PALETTE.chitin0,
  card: SPLASH_PALETTE.chitin1,
  cardSelected: SPLASH_PALETTE.chitin2,
  border: SPLASH_PALETTE.chitin3,
  borderSelected: SPLASH_PALETTE.egg2,
  /** Tekst (CSS): tytuł, imię, opis, podpowiedź. */
  title: '#e7b140',
  name: '#f1e2a9',
  nameDim: '#9c8f74',
  text: '#d8ccb0',
  textDim: '#7a6e5c',
  input: '#e7b140',
  hint: '#9c8f74',
  /** Zakładka trybu „Areny bossów” — fiolet teleportu, żeby tryb testowy było widać od razu. */
  arenaMode: '#c8a8ff',
} as const;

/** „Graj z botem” (krok U9a): opis zamiast zakładek trybu — bot to zawsze wspinaczka. */
export const HERO_SELECT_BOT_TEXT = 'Z BOTEM · bot gra bohaterem po twoim · run treningowy';

export const HERO_SELECT_LAYOUT = {
  centerX: GAME_WIDTH / 2,
  title: { y: 44, fontSize: 30, letterSpacing: 1 },
  // Trzy karty (krok 82: łucznik) mieszczą się w szerokości gry: 3 × 292 + 2 × 16 = 908 px (krok 230: krój z lat 80 jest szerszy).
  card: { width: 292, height: 340, gap: 16, top: 104, borderWidth: 3 },
  /** Postać na karcie: skala całkowita (pixel-perfect), środek względem górnej krawędzi karty. */
  sprite: { scale: 3, offsetY: 104 },
  name: { offsetY: 190, fontSize: 20, letterSpacing: 1 },
  tagline: { offsetY: 220, fontSize: 12 },
  stats: { offsetY: 246, fontSize: 13 },
  attacks: { offsetY: 276, step: 22, fontSize: 12 },
  /** Wybór trybu pod kartami (krok 90): dwie zakładki i opis zaznaczonej. */
  mode: { y: 468, tabWidth: 240, tabHeight: 26, gap: 16, fontSize: 13, letterSpacing: 1, borderWidth: 2, descriptionY: 494, descriptionFontSize: 11 },
  hint: { y: 520, fontSize: 13, letterSpacing: 1 },
  /** Kierunek, w którym patrzą postacie na kartach (wiersz arkusza: 4 = S, przodem do gracza). */
  facing: 4,
  /** Wejście ekranu z czerni i wyjście do gry (ms). */
  fadeMs: 250,
} as const;
