/**
 * Iskierki ikony przemiany (krok 218): sprite przemiany ma dwie iskry w przeciwległych rogach komórki. Na karcie
 * nagrody mają zniknąć (kasynowy wygląd), a sam sprite zostaje nietknięty — iskry zamazujemy na kopii.
 * Rozpoznajemy je po barwie, a środek krzyżyka (inna barwa) po tym, że wszystkie jego sąsiedzi to iskry.
 */

export interface SparkleSearch {
  readonly width: number;
  readonly height: number;
  /** Barwa iskry (RGB). */
  readonly color: readonly [number, number, number];
  /** Iskry szukamy tylko w narożnikach o tym boku (px) — reszta ikony nigdy nie jest ruszana. */
  readonly cornerSize: number;
}

/** Zwraca indeksy komórek (y * szerokość + x) do wymazania. `pixel(x, y)` — RGBA komórki albo null, gdy pusta. */
export function findSparkleCells(search: SparkleSearch, pixel: (x: number, y: number) => readonly [number, number, number, number] | null): number[] {
  const { width, height, color, cornerSize } = search;
  const inCorner = (x: number, y: number): boolean => {
    const nearLeft = x < cornerSize;
    const nearRight = x >= width - cornerSize;
    const nearTop = y < cornerSize;
    const nearBottom = y >= height - cornerSize;
    return (nearLeft || nearRight) && (nearTop || nearBottom);
  };
  const isSpark = (x: number, y: number): boolean => {
    const p = pixel(x, y);
    return p !== null && p[3] > 0 && p[0] === color[0] && p[1] === color[1] && p[2] === color[2];
  };
  const cells = new Set<number>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inCorner(x, y) && isSpark(x, y)) cells.add(y * width + x);
    }
  }
  // Środek krzyżyka: zajęta komórka w narożniku, której 4 sąsiadów to iskry.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inCorner(x, y) || cells.has(y * width + x)) continue;
      const p = pixel(x, y);
      if (p === null || p[3] === 0) continue;
      const around = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const;
      if (around.every(([nx, ny]) => nx >= 0 && ny >= 0 && nx < width && ny < height && cells.has(ny * width + nx))) cells.add(y * width + x);
    }
  }
  return [...cells];
}
