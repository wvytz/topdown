/** Prostokąt w pikselach świata. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Czy `area` (z zapasem `margin`) zahacza o kadr `view`. */
export function areaInView(area: Area, view: Area, margin: number): boolean {
  return (
    area.x - margin < view.x + view.width &&
    area.x + area.width + margin > view.x &&
    area.y - margin < view.y + view.height &&
    area.y + area.height + margin > view.y
  );
}
