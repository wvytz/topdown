import { describe, expect, it } from 'vitest';
import { REWARD_SCREEN } from '@/config/rewardScreenConfig';
import { evolveCommitRange, evolvePreviewFrame, evolvePreviewLength } from '@/systems/EvolvePreview';

const config = REWARD_SCREEN.preview;

describe('podgląd przemiany na karcie', () => {
  it('zaczyna od starej formy stojącej przodem', () => {
    const frame = evolvePreviewFrame(0, config, false);
    expect(frame).toMatchObject({ oldAlpha: 1, newAlpha: 0, width: 1, back: false, ring: null });
  });

  it('podmienia formę na kancie, żeby podmiany nie było widać', () => {
    const swap = config.restOldMs + config.spinUpMs;
    const before = evolvePreviewFrame(swap - 0.01, config, false);
    const after = evolvePreviewFrame(swap, config, false);
    expect(before.oldAlpha).toBe(1);
    expect(after.newAlpha).toBe(1);
    expect(before.width).toBeLessThan(0.01);
    expect(after.width).toBeLessThan(0.01);
    expect(after.ring).toBe(0);
  });

  it('kończy obrót nową formą przodem, a potem wraca do starej i zapętla się', () => {
    const { to } = evolveCommitRange(config);
    const settled = evolvePreviewFrame(to, config, false);
    expect(settled.newAlpha).toBe(1);
    expect(settled.width).toBeCloseTo(1, 5);
    expect(settled.back).toBe(false);
    const length = evolvePreviewLength(config);
    expect(evolvePreviewFrame(length - 0.01, config, false).oldAlpha).toBeGreaterThan(0.99);
    expect(evolvePreviewFrame(length, config, false)).toEqual(evolvePreviewFrame(0, config, false));
  });

  it('w trybie spokojnym nie obraca i nie rysuje pierścienia', () => {
    const length = evolvePreviewLength(config);
    for (let t = 0; t < length; t += 37) {
      const frame = evolvePreviewFrame(t, config, true);
      expect(frame.width).toBe(1);
      expect(frame.ring).toBeNull();
      expect(frame.oldAlpha + frame.newAlpha).toBeCloseTo(1, 5);
    }
  });
});
