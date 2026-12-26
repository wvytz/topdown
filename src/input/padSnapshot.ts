import { pickActivePad, type PadSnapshot } from '@/systems/gamepadInput';
import { PadNormalizer } from '@/systems/padLayout';
import { padChoice } from '@/input/padChoice';

/** Jeden na grę: pamięta, które wejścia pada okazały się osiami gałki (krok 260). */
const normalizer = new PadNormalizer();

/** Układ standardowy z napisami rozpoznanymi po nazwie pada albo wybranymi w ustawieniach (krok 262). */
const snapshotOf = (pad: Gamepad): PadSnapshot => {
  const snapshot = normalizer.read(pad.index, { id: pad.id, mapping: pad.mapping, buttons: pad.buttons.map((button) => button.value), axes: pad.axes }, navigator.userAgent);
  const choice = padChoice.current;
  return choice === 'auto' ? snapshot : { ...snapshot, labels: choice };
};

function connectedPads(): Gamepad[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  return navigator.getGamepads().filter((pad): pad is Gamepad => pad !== null && pad.connected);
}

/** Pad, którym gracz grał ostatnio (indeks Gamepad API). */
let activeIndex: number | null = null;

/**
 * Migawka pada gry solo (krok 95) prosto z Gamepad API przeglądarki — bez wtyczki pada Phasera, której stan żyje
 * osobno w każdej scenie. Przeglądarka pokazuje pad dopiero po pierwszym wciśnięciu przycisku.
 * Przy kilku padach (krok 254) bierzemy ten, którego gracz używa (`pickActivePad`).
 */
export function readPadSnapshot(): PadSnapshot | null {
  const pads = readAllPadSnapshots();
  activeIndex = pickActivePad(activeIndex, pads);
  return pads.find((pad) => pad.index === activeIndex)?.snapshot ?? null;
}

/** Migawka pada o danym indeksie Gamepad API (co-op, etap C1: każdy gracz ma swój pad); odłączony — null. */
export function readPadSnapshotAt(index: number): PadSnapshot | null {
  const pad = connectedPads().find((p) => p.index === index);
  return pad ? snapshotOf(pad) : null;
}

/** Migawki wszystkich podłączonych padów z ich indeksami — do dołączania graczy. */
export function readAllPadSnapshots(): { readonly index: number; readonly snapshot: PadSnapshot }[] {
  return connectedPads().map((pad) => ({ index: pad.index, snapshot: snapshotOf(pad) }));
}
