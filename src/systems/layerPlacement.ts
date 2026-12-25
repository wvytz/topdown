import type { PaintOp } from '@/systems/paintOps';

/** Małe płótno na jeden element sterowania (krok 253): położenie na ekranie i rysunek we własnych współrzędnych. */
export interface LayerPlacement<T> {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly ops: readonly PaintOp<T>[];
}

/**
 * Najmniejszy prostokąt obejmujący stemple i te same stemple przesunięte do jego rogu. Dzięki temu sam ruch
 * elementu (gałka pod kciukiem) nie zmienia rysunku — wystarczy przesunąć płótno.
 */
export function placeLayer<T>(ops: readonly PaintOp<T>[]): LayerPlacement<T> {
  if (ops.length === 0) return { x: 0, y: 0, width: 0, height: 0, ops };
  const x = Math.min(...ops.map((op) => op.x));
  const y = Math.min(...ops.map((op) => op.y));
  const width = Math.max(...ops.map((op) => op.x + op.width)) - x;
  const height = Math.max(...ops.map((op) => op.y + op.height)) - y;
  return { x, y, width, height, ops: ops.map((op) => ({ ...op, x: op.x - x, y: op.y - y })) };
}
