import type Phaser from 'phaser';
import { PERF_CONFIG } from '@/config/perfConfig';
import { FramePacer } from '@/systems/FramePacer';

export function uncappedWanted(search: string): boolean {
  return new URLSearchParams(search).get(PERF_CONFIG.uncappedParam) === PERF_CONFIG.uncappedValue;
}

/** Podłącza `FramePacer` do pętli gry (krok 250). Trzeba wywołać przed startem pętli i po innych nakładkach na `step`. */
export function installFramePacer(game: Phaser.Game): void {
  const pacer = new FramePacer();
  const step = game.step.bind(game);
  game.step = (time: number, delta: number) => {
    const passed = pacer.tick(time, delta);
    if (passed !== null) step(time, passed);
  };
}
