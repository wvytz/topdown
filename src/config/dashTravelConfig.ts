/**
 * Dokładna długość dasha (krok 209, zgłoszenie: „Czarodziejką trudniej trafić w miejsce, w które chcę”).
 *
 * Dash trwał `durationMs` zegara, ale ciało rusza się co klatkę: faktyczna droga to prędkość × (czas + nawet klatka
 * ponad limit). Blink Czarodziejki (nominalnie 77 px) lądował więc od 77 do 95 px przy 60 FPS i dalej przy niskim FPS.
 * Teraz dash kończy się po przebyciu dokładnie `prędkość × czas` — ostatnia klatka dostaje taką prędkość, by stanąć co do piksela.
 */
export const DASH_TRAVEL_CONFIG = {
  /** Wyłącznik (false = dawne dash „na czas”, z rozrzutem długości). */
  enabled: true,
  /**
   * Zapas czasu: dash trwa najwyżej `durationMs × timeoutFactor` — dopiero ściana (dash stoi w miejscu)
   * kończy go przez limit czasu, więc nietykalność nie wydłuża się o więcej niż ten zapas.
   */
  timeoutFactor: 1.6,
  /**
   * Bufor wejścia: Spacja wciśnięta na tyle ms przed końcem odnowienia (albo w trakcie dasha) wykona dash od razu po jego
   * gotowości. Przy szybkim combo „nic się nie dzieje” bywało po prostu wciśnięciem o klatkę za wcześnie. 0 = bez bufora.
   */
  inputBufferMs: 110,
  /**
   * Opóźniony wybór kierunku (krok 210): od wciśnięcia Spacji do startu dasha mija tyle ms, by dojść mógł drugi klawisz
   * skosu (palce nie naciskają jednocześnie — 20–40 ms różnicy wystarcza, by dash poszedł osią zamiast skosu). Nie czeka,
   * gdy kierunek jest już skosem. Krok 211: włączone na stałe w labie, 30 ms — z testu Wicia (Surface Book, klawiatura
   * bezprzewodowa) drugi klawisz skosu dochodził średnio 11 ms po Spacji; 30 ms to ok. 2 klatki. `?settle=0` wyłącza
   * (porównanie), `?settle=40` ustawia inną wartość.
   */
  directionSettleMs: 30,
  /** Przy tyle px reszty dash uznajemy za dokończony. */
  arriveEpsilonPx: 0.5,
  /** Zakres długości klatki (ms), którym liczymy prędkość ostatniego kroku — chroni przed zerem i skokami. */
  minFrameMs: 4,
  maxFrameMs: 50,
} as const;
