/**
 * Mała pula obiektów o stałym rozmiarze (krok wydajności 233): dla każdej pary (szerokość, wysokość) jeden obiekt,
 * najdawniej używany wylatuje, gdy rozmiarów jest za dużo. Używa jej `effects/CaptureTargets.ts`.
 */
export class SizePool<T> {
  /** Kolejność wpisów = od najdawniej używanego. */
  private readonly items = new Map<string, T>();

  constructor(
    private readonly create: (width: number, height: number) => T,
    private readonly dispose: (item: T) => void,
    private readonly limit: number,
  ) {}

  get(width: number, height: number): T {
    const key = `${width}x${height}`;
    let item = this.items.get(key);
    if (item === undefined) {
      if (this.items.size >= this.limit) {
        const [oldKey, old] = this.items.entries().next().value as [string, T];
        this.items.delete(oldKey);
        this.dispose(old);
      }
      item = this.create(width, height);
    } else {
      this.items.delete(key);
    }
    this.items.set(key, item);
    return item;
  }
}
