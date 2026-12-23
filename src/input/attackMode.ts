/**
 * Sposób atakowania na telefonie (krok 227): tryb arcade (atak leci sam, domyślny) albo ręczny przycisk ataku.
 * Wybór w pauzie, na stronie „Sterowanie”; pamiętany w przeglądarce.
 */
import { browserLocalStorage } from '@/persistence/scopedStorage';

export enum TouchAttackMode {
  Auto = 'auto',
  Manual = 'manual',
}

export const ATTACK_MODE_STORAGE_KEY = 'tower-crawler.touch-attack.v1';

class AttackModeSetting {
  private mode: TouchAttackMode | null = null;

  get current(): TouchAttackMode {
    if (this.mode === null) {
      let stored: string | null = null;
      try {
        stored = browserLocalStorage()?.getItem(ATTACK_MODE_STORAGE_KEY) ?? null;
      } catch {
        // Zablokowany magazyn — tryb domyślny.
      }
      this.mode = stored === TouchAttackMode.Manual ? TouchAttackMode.Manual : TouchAttackMode.Auto;
    }
    return this.mode;
  }

  get auto(): boolean {
    return this.current === TouchAttackMode.Auto;
  }

  toggle(): void {
    this.mode = this.auto ? TouchAttackMode.Manual : TouchAttackMode.Auto;
    try {
      browserLocalStorage()?.setItem(ATTACK_MODE_STORAGE_KEY, this.mode);
    } catch {
      // Zablokowany magazyn — wybór zostaje do końca sesji.
    }
  }
}

export const attackMode = new AttackModeSetting();
