/** Stan galarety (krok 246): śpi płasko na posadzce, budzi się (wypiętrza) i dopiero potem atakuje. Czas jawnie (`now`, ms). */
export enum JellyPhase {
  Dormant = 'dormant',
  Waking = 'waking',
  Awake = 'awake',
}

export class JellyState {
  private awakeAt: number | null = null;

  constructor(private readonly wakeMs: number) {}

  get isDormant(): boolean {
    return this.awakeAt === null;
  }

  phase(now: number): JellyPhase {
    if (this.awakeAt === null) return JellyPhase.Dormant;
    return now < this.awakeAt ? JellyPhase.Waking : JellyPhase.Awake;
  }

  /** Wejście w galaretę albo cios. Zwraca true tylko za pierwszym razem — wtedy gra wypiętrzenie i dźwięk. */
  wake(now: number): boolean {
    if (this.awakeAt !== null) return false;
    this.awakeAt = now + this.wakeMs;
    return true;
  }
}
