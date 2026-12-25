/**
 * Margines kafli (krok 250): przy niecałkowitym zoomie kamery (1,6) karta graficzna telefonu potrafi na szwie
 * kafli sięgnąć o teksel poza swoją klatkę i narysować linię z sąsiada w arkuszu. Każdy kafel dostaje więc obwódkę
 * z powtórzonych skrajnych pikseli — sięgnięcie poza klatkę trafia w ten sam kolor.
 */

/** Jedno kopiowanie prostokąta: źródło w arkuszu → cel w arkuszu z marginesem. */
export interface CopyRect {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly dx: number;
  readonly dy: number;
  readonly dw: number;
  readonly dh: number;
}

export interface ExtrudePlan {
  readonly width: number;
  readonly height: number;
  readonly copies: readonly CopyRect[];
}

/**
 * Plan przerysowania arkusza `width × height` z kaflami `tile` na arkusz, w którym każdy kafel ma obwódkę `edge` px.
 * Układ pasuje do Phasera: `margin = edge`, `spacing = 2 × edge`, numery klatek bez zmian.
 */
export function extrudePlan(width: number, height: number, tile: number, edge: number): ExtrudePlan {
  const columns = Math.floor(width / tile);
  const rows = Math.floor(height / tile);
  const cell = tile + 2 * edge;
  // Trzy pasy wzdłuż osi: obwódka przed, sam kafel, obwódka po (źródło 1 px rozciągnięte na szerokość obwódki).
  const bands = [
    { from: 0, size: 1, to: 0, drawn: edge },
    { from: 0, size: tile, to: edge, drawn: tile },
    { from: tile - 1, size: 1, to: edge + tile, drawn: edge },
  ];
  const copies: CopyRect[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      for (const y of bands) {
        for (const x of bands) {
          copies.push({
            sx: column * tile + x.from,
            sy: row * tile + y.from,
            sw: x.size,
            sh: y.size,
            dx: column * cell + x.to,
            dy: row * cell + y.to,
            dw: x.drawn,
            dh: y.drawn,
          });
        }
      }
    }
  }
  return { width: columns * cell, height: rows * cell, copies };
}
