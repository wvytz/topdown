/**
 * Lista „stempli” warstwy rysowanej na zwykłym płótnie (krok 233): sterowanie dotykowe przerysowuje swoje płótno
 * tylko wtedy, gdy lista różni się od poprzedniej klatki. Współrzędne w pikselach urządzenia.
 */
export interface PaintOp<T> {
  readonly image: T;
  /** Wycinek obrazu (arkusz ikon); `null` — cały obraz. */
  readonly source: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly alpha: number;
}

/** Czy obie listy narysują dokładnie to samo. */
export function samePaint<T>(a: readonly PaintOp<T>[], b: readonly PaintOp<T>[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((op, i) => {
    const other = b[i]!;
    return (
      op.image === other.image &&
      op.x === other.x &&
      op.y === other.y &&
      op.width === other.width &&
      op.height === other.height &&
      op.alpha === other.alpha &&
      op.source?.x === other.source?.x &&
      op.source?.y === other.source?.y &&
      op.source?.width === other.source?.width &&
      op.source?.height === other.source?.height
    );
  });
}
