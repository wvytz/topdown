import { AmbushVariant } from '@/systems/AmbushVariants';
import { DeadlyTrialKind, type TrialForce } from '@/systems/DeadlyTrials';
import { RoomEventKind } from '@/systems/RoomEvents';

/**
 * Start runu z adresu (krok 41g): `?floor=6` i `?seed=3` zaczynają run od danego piętra / seeda, `?boss=1` — w arenie bossa.
 * Działa też na Pages, ale taki run jest testowy — jego wynik nie trafia na żadną tablicę.
 */
export interface StartOverrides {
  readonly runSeed?: number;
  readonly floor?: number;
  /** `?boss=1`: gracz startuje w arenie bossa piętra. */
  readonly atBoss?: boolean;
  /** `?vault=1` (krok U4f): na piętrach z ukrytą komnatą (Grzybnia) gracz startuje w skarbcu pająków. */
  readonly atVault?: boolean;
  /** `?ambush=storm|flight|haunt` (krok 183): zasadzka na każdym piętrze, w tej wersji. */
  readonly ambush?: AmbushVariant;
  /** `?event=torch|purse|dark` (krok U8a): każdy pokój z nawałą dostaje to wydarzenie. */
  readonly roomEvent?: RoomEventKind;
  /** `?chest=1` (krok U8b): przeklęta skrzynia na każdym piętrze. */
  readonly cursedChest?: boolean;
  /**
   * Zabójcza próba na każdym piętrze, które ma pasujący pokój (kroki 193, 195): `?crusher=1` (ołtarz zgniatacza, dowolny
   * kierunek), `?crusher=h` (ściany z boków), `?crusher=v` (z góry i z dołu), `?memory=1` (Memory), `?torches=1` (Pochodnie), `?flood=1` (Zalewana komnata), `?pendulums=1` (Wahadła), `?trial=1` (dowolna).
   */
  readonly trial?: TrialForce;
  /** `?flooded=1` (krok 222): po chwili na piętrze bohaterowie spadają od razu do Zatopionej cysterny (test bez próby wody). */
  readonly flooded?: boolean;
  /** `?trapvault=1` (krok 226): po chwili na piętrze otwiera się klapa i ekipa spada od razu do Komnat Pułapek (test bez próby zgniatacza). */
  readonly trapvault?: boolean;
  /** `?tarcze=1` (krok 249, co-op): wszystkie elity mają parę tarcz. */
  readonly twinShields?: boolean;
  /** true, gdy adres zmienił piętro, seed albo zasady (np. `?wagi=`) — wynik runu nie jest zapisywany. */
  readonly practice: boolean;
}

function parseTrial(params: URLSearchParams): TrialForce | undefined {
  const crusher = params.get('crusher');
  if (crusher === 'h') return DeadlyTrialKind.CrusherHorizontal;
  if (crusher === 'v') return DeadlyTrialKind.CrusherVertical;
  if (crusher === '1') return 'crusher';
  if (params.get('memory') === '1') return DeadlyTrialKind.Memory;
  if (params.get('torches') === '1') return DeadlyTrialKind.Torches;
  if (params.get('flood') === '1') return DeadlyTrialKind.Flood;
  if (params.get('pendulums') === '1') return DeadlyTrialKind.Pendulums;
  if (params.get('trial') === '1') return 'any';
  return undefined;
}

export function parseStartOverrides(search: string): StartOverrides {
  const params = new URLSearchParams(search);
  const seed = Number(params.get('seed'));
  const floor = Number(params.get('floor'));
  const runSeed = params.has('seed') && params.get('seed') !== '' && Number.isInteger(seed) ? seed >>> 0 : undefined;
  const startFloor = params.has('floor') && Number.isInteger(floor) && floor >= 1 ? floor : undefined;
  const atBoss = params.get('boss') === '1';
  const atVault = params.get('vault') === '1';
  const ambush = Object.values(AmbushVariant).find((v) => v === params.get('ambush'));
  const roomEvent = Object.values(RoomEventKind).find((v) => v === params.get('event'));
  const cursedChest = params.get('chest') === '1';
  const trial = parseTrial(params);
  const flooded = params.get('flooded') === '1';
  const twinShields = params.get('tarcze') === '1';
  const trapvault = params.get('trapvault') === '1';
  // Krok 188: `?wagi=0|1` przełącza system wag (krok U11a) — taki run zmienia zasady walki, więc jest testowy.
  const weightsOverride = params.has('wagi');
  // Krok 237: `?spin=0` (krok 213) wyłącza atak sprzątaczek — od wejścia do gry testerów też robi run testowy.
  const spinOff = params.get('spin') === '0';
  return {
    ...(atBoss ? { atBoss } : {}),
    ...(atVault ? { atVault } : {}),
    ...(runSeed !== undefined ? { runSeed } : {}),
    ...(startFloor !== undefined ? { floor: startFloor } : {}),
    ...(ambush ? { ambush } : {}),
    ...(roomEvent ? { roomEvent } : {}),
    ...(cursedChest ? { cursedChest } : {}),
    ...(trial ? { trial } : {}),
    ...(flooded ? { flooded } : {}),
    ...(twinShields ? { twinShields } : {}),
    ...(trapvault ? { trapvault } : {}),
    practice: twinShields || flooded || trapvault || atBoss || atVault || weightsOverride || spinOff || ambush !== undefined || roomEvent !== undefined || cursedChest || trial !== undefined || runSeed !== undefined || (startFloor !== undefined && startFloor > 1),
  };
}
