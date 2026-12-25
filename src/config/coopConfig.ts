import { PAD_BUTTON } from '@/config/gamepadConfig';
import type { ReviveConfig, RevivePenalty } from '@/systems/Revive';
import type { CoopBalanceConfig } from '@/systems/CoopBalance';
import type { HeroBubbleConfig } from '@/systems/HeroBubble';

/**
 * Lokalny co-op (krok 101, decyzja właściciela): dwóch graczy na jednym ekranie. Liczby balansu co-opu
 * (HP wrogów, dodatkowy wróg na pokój) dojdą tu w etapie C6.
 */
export const COOP_CONFIG = {
  /** Ilu bohaterów naraz — co-op dla par i znajomych. */
  maxPlayers: 2,
  /** Dołączenie do drużyny na padzie (klawiatura: Enter). */
  joinButtons: [PAD_BUTTON.A, PAD_BUTTON.Start],
  /** Wyjście z drużyny przed startem na padzie (klawiatura: Esc). */
  leaveButtons: [PAD_BUTTON.B],
  /**
   * Smycz (etap C2, decyzja właściciela: wspólny ekran): bohaterowie nie oddalą się od siebie bardziej, niż mieści
   * widok kamery minus ten zapas (px świata) — obaj zawsze są w kadrze, z marginesem na ich sylwetki.
   */
  leashMarginPx: { x: 48, y: 40 },
  /** Drugi bohater pojawia się obok pierwszego, tyle px w bok (gdy tam podłoga). */
  partnerSpawnOffsetPx: 24,
  /** Partner bliżej krawędzi pokoju niż tyle kafli przy opadnięciu krat zostaje ściągnięty do środka (etap C3). */
  gatherMarginTiles: 1,
  /**
   * Wskrzeszanie (etap C4, decyzja właściciela: powalenie zamiast śmierci): partner stoi przy powalonym 3 s,
   * ten wstaje z 40% HP i 1,5 s nietykalności. Run kończy się, gdy padną obaj.
   */
  revive: { radiusPx: 30, durationMs: 3000, decaySlowdown: 3, hpFraction: 0.4 } satisfies ReviveConfig,
  /**
   * Krok U5d (rozróżnianie bohaterów w co-opie): znacznik nad głową w barwie gracza z HUD (P1 zielony, P2 niebieski) —
   * trójkąt `halfWidth`×`height` px, `offsetY` nad środkiem postaci, kołysze się o piksel co `bobMs`.
   */
  seatMarker: { colors: [0x3ddc84, 0x6ec6ff], outline: 0x1b1a22, offsetY: 22, halfWidth: 3, height: 3, bobMs: 300 },
  /**
   * Bohaterowie jak bańki żelu (krok 152, pomysł właściciela) zamiast twardej kolizji: mogą lekko na siebie najść,
   * sprężyna ich rozpycha (do 90 px/s — mniej niż chód, więc w korytarzu da się przecisnąć).
   */
  bubble: { paddingPx: 2, stiffness: 9, maxPushSpeed: 90, bounceGapMs: 450 } satisfies HeroBubbleConfig,
  /**
   * Łączone ataki (krok 248, `#decyzja`): cel spowolniony albo podpalony przez jednego bohatera dostaje od drugiego
   * `multiplier`× obrażeń (boss: `bossMultiplier`), najwyżej raz na `cooldownMs` na cel. Żeby combo działało bez
   * przedmiotów, w co-opie drugi atak (PPM: rzut, salwa, promień) spowalnia (`mark`); solo bez zmian.
   */
  combo: {
    multiplier: 2,
    bossMultiplier: 1.6,
    cooldownMs: 1200,
    bossCooldownMs: 2500,
    mark: { slow: { pct: 0.2, durationMs: 2000 } },
  },
  /**
   * Ratunek pod presją (krok 248): każde kolejne powalenie tego samego bohatera na piętrze wydłuża podnoszenie
   * o `extraMs` (najwyżej do `maxDurationMs`) i zabiera `hpLoss` z HP po wstaniu (nie mniej niż `minHpFraction`).
   */
  revivePenalty: { extraMs: 1500, maxDurationMs: 7500, hpLoss: 0.1, minHpFraction: 0.15 } satisfies RevivePenalty,
  /** Nietykalność po wstaniu (ms). */
  reviveInvulnerabilityMs: 1500,
  /**
   * Balans co-opu (etap C6, decyzja właściciela: więcej HP wrogów i bossów oraz 1 wróg więcej na pokój).
   * Dwóch bohaterów zadaje mniej więcej dwa razy więcej obrażeń, a wrogów jest więcej — HP rośnie mniej
   * niż dwukrotnie, żeby walka trwała podobnie długo jak solo. Do strojenia po testach właściciela.
   */
  // Krok 246 (`#decyzja`: większe zagęszczenie w co-opie — dwaj testerzy przeszli całą grę): +2 wrogów na pokój (było +1).
  balance: { enemyHpMultiplier: 1.4, bossHpMultiplier: 1.7, extraEnemiesPerRoom: 2 } satisfies CoopBalanceConfig,
} as const;

/** Błysk łączonego ataku (krok 248): tylko obraz. */
export const COMBO_VISUAL = { color: 0xffd23a, core: 0xffffff, textColor: '#ffe066', ringPaddingPx: 6, rays: 6, flashMs: 240 } as const;

/** Krok 248: ekran „kto więcej” po bossie; `armDelayMs` chroni przed zamknięciem klawiszem trzymanym w walce. */
export const COOP_RACE_CONFIG = { armDelayMs: 1200 } as const;

/** Podpowiedź o łączonych atakach na pierwszym piętrze co-opu. */
export const COOP_COMBO_HINT = 'Combo: drugi atak spowalnia — partner uderza mocniej!';

/** Nagłówki tablicy co-op na ekranie śmierci (etap C7). */
export const COOP_BOARD_HEADERS = {
  local: 'NAJLEPSZE DRUŻYNY',
  pending: 'NAJLEPSZE DRUŻYNY · ŁĄCZENIE…',
  shared: 'NAJLEPSZE DRUŻYNY · WSZYSCY GRACZE',
} as const;

/** Napisy ekranu co-opu (etap C5). */
export const COOP_SELECT_TEXT = {
  title: 'CO-OP · DWÓCH GRACZY',
  join: 'Enter (klawiatura) albo A (pad) — dołącz',
  keyboard: 'klawiatura + mysz',
  pad: (n: number): string => `pad ${n}`,
  choosing: 'wybiera',
  ready: 'GOTOWY',
  hint: '← →  BOHATER   ·   ENTER / A — GOTOWY   ·   ESC / B — WSTECZ',
} as const;
