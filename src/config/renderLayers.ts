/**
 * Głębokości rysowania (depth w Phaserze) — jedno źródło prawdy dla całej sceny gry.
 * Tło (0–4) < rozgrywka (5–12) < elementy nad postaciami (13) < światło i mrok (14–15) < napisy w świecie.
 */
export const RENDER_DEPTH = {
  // Tło: warstwy z FloorDressing.
  floorBase: 0,
  floorDecal: 0.5,
  floorFeature: 1,
  /** Trwałe ślady walki: nad nakładkami i schodami, pod cieniami (mur nadal je przyciemnia). */
  combatDecal: 1.5,
  /** Skarbiec pająków (krok U4f): jedwab, śluz i sieci na posadzce ukrytej komnaty — nad nakładkami podłogi. */
  vaultFloor: 1.2,
  /** Nici skarbca z cieniem na posadzce i zawinięte ciała — nad jedwabiem, pod śladami walki. */
  vaultThreads: 1.4,
  /** Lepkie pajęczyny na podłodze (krok 23e): element rozgrywki, nad śladami walki, pod cieniami. */
  floorHazard: 1.6,
  /** Żywe otoczenie na posadzce (krok 156): kępy grzybów, lampy, znicze — pod cieniami murów. */
  ambientProp: 1.7,
  envShadow: 2,
  /** Cień pod chodzącą postacią (rysowany przez silnik, STYLEGUIDE §6). */
  actorShadow: 2.5,
  walls: 3,
  /** Uchwyty pochodni na licach murów. */
  wallDecor: 3.2,
  /** Kraty na wejściach do areny stoją między ścianami. */
  gates: 3.5,

  // Rozgrywka.
  telegraph: 5,
  /** Ściany zgniatacza (krok 193): nad podłogą i znacznikami, pod łupami i postaciami. */
  crusher: 5.5,
  groundFlash: 6,
  /** Płomienie na podłodze po wybuchu (krok 144): nad błyskiem strefy, pod łupami i postaciami. */
  fireGround: 6.5,
  shrine: 6,
  /** Piedestały skarbca pająków (krok U4f): jak kapliczka — pod łupami, kokonami i postaciami. */
  vaultProp: 6,
  coin: 7,
  /** Kruki na posadzce (krok 156): nad monetami, pod przedmiotami i postaciami. */
  ambientCritter: 7.5,
  item: 8,
  deathBurst: 8,
  enemy: 9,
  boss: 9,
  /** Kula ognia wybuchu (krok 144): nad wrogami, pod bohaterem — bohater zawsze widoczny w ogniu. */
  fireBurst: 9.5,
  player: 10,
  aimMarker: 11,
  projectile: 11,
  slash: 12,

  /** Mury z podłogą od północy (kopie z warstwy ścian): postać stoi „za” nimi. */
  overhead: 13,
  /** Łuki nad przejściami i pajęczyny — dekoracje nad postaciami, bez kolizji. */
  overheadDecor: 13.2,
  /** Odlatujące kruki (krok 156): nad murami i postaciami, pod mrokiem. */
  ambientFlyer: 13.4,
  /** Pyłki w powietrzu: pod warstwą mroku (gasną na krawędziach), pod poświatą pochodni. */
  motes: 14,
  /** Dryfujące obłoczki mgły (Grzybnia, krok 28a): nad postaciami, pod warstwą mgły. */
  fogWisps: 14.5,
  /** Warstwa mroku i świateł (LightingOverlay); przy modyfikatorze „Mrok” prawie nieprzezroczysta. */
  darkness: 15,
  /** Barwna poświata świateł dynamicznych (krok U3, ADD): pociski, magia, wybuchy — nad mrokiem, pod pochodniami. */
  dynamicLight: 15.4,
  /** Zimne światło Czarnego Słońca z narożnika kadru (krok U3, ADD) — pod światłami pocisków. */
  blackSun: 15.35,
  /** Ciepła poświata pochodni (mieszanie ADD) i same płomienie — świecą, więc nad mrokiem. */
  torchGlow: 15.5,
  torchFlame: 15.6,
  /** Świecące drobiazgi żywego otoczenia (krok 156): ćmy, zarodniki, błędne ogniki — świecą nad mrokiem. */
  ambientGlow: 15.65,
  /** Ogień walki (krok 144): poświata (ADD) i żar w powietrzu nad mrokiem — ogień świeci jak pochodnie. */
  fireGlow: 15.7,
  fireEmbers: 15.8,
  /** Światło pocisków wrogów (krok U2, ADD): pocisk w tłumie i w mroku widać zawsze. */
  projectileLight: 15.72,
  /** Feel walki (krok U2): iskry trafień, smuga cięcia, pierścień wybuchu — nad mrokiem (STYLEGUIDE §13.5). */
  combatFx: 15.75,
  worldText: 20,
} as const;
