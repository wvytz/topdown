import { describe, expect, it } from 'vitest';
import { DEATH_LAYOUT } from '@/config/deathScreenConfig';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { HIGHSCORE_CONFIG } from '@/config/lootConfig';
import { TOUCH_ARCADE_STYLE, TOUCH_BUTTONS, TOUCH_BUTTONS_ARCADE, TOUCH_DEATH_BUTTONS, TOUCH_STICK, TOUCH_SYSTEM_KEYS, TOUCH_UI_SCALE } from '@/config/touchConfig';
import { buttonAt, followStickOrigin, onSquareKey, placeButton, placeSystemKeys, touchUiScale, type CornerButtonSpec } from '@/systems/touchLayout';

describe('placeButton — przycisk od prawego dolnego rogu ekranu', () => {
  it('liczy środek od krawędzi ekranu, nie płótna', () => {
    expect(placeButton({ right: 90, bottom: 80, radius: 44 }, { width: 915, height: 412 })).toEqual({ x: 825, y: 332, radius: 44 });
  });

  it('duże kółko ataku mieści się na ekranie małego telefonu (640×360)', () => {
    const attack = placeButton(TOUCH_BUTTONS.attack, { width: 640, height: 360 });
    expect(attack.x + attack.radius).toBeLessThanOrEqual(640);
    expect(attack.y + attack.radius).toBeLessThanOrEqual(360);
  });

  it('przyciski walki nie nachodzą na siebie i mają przerwę 12 px (krok U12c: TOTEM i SALWA się stykały)', () => {
    const screen = { width: 915, height: 412 };
    const ids = ['attack', 'shoot', 'dash', 'interact', 'ultimate'] as const;
    for (const a of ids) {
      for (const b of ids) {
        if (a >= b) continue;
        const p = placeButton(TOUCH_BUTTONS[a], screen);
        const q = placeButton(TOUCH_BUTTONS[b], screen);
        expect(Math.hypot(p.x - q.x, p.y - q.y), `${a} / ${b}`).toBeGreaterThanOrEqual(p.radius + q.radius + 12);
      }
    }
  });
});

describe('układ trybu arcade (krok 227)', () => {
  const ids = ['dash', 'shoot', 'interact', 'ultimate'] as const;

  it('przyciski mają przerwę 12 px, także na dużym ekranie', () => {
    for (const scale of [1, TOUCH_UI_SCALE.max]) {
      for (const a of ids) for (const b of ids) {
        if (a >= b) continue;
        const p = placeButton(TOUCH_BUTTONS_ARCADE[a], { width: 1280, height: 720 }, scale);
        const q = placeButton(TOUCH_BUTTONS_ARCADE[b], { width: 1280, height: 720 }, scale);
        expect(Math.hypot(p.x - q.x, p.y - q.y), `${a} / ${b}`).toBeGreaterThanOrEqual(p.radius + q.radius + 12 * scale);
      }
    }
  });

  it('na małym telefonie żaden przycisk nie wchodzi w strefę gałki ruchu', () => {
    const screen = { width: 640, height: 360 };
    for (const id of ids) {
      const button = placeButton(TOUCH_BUTTONS_ARCADE[id], screen);
      expect(button.x - button.radius, id).toBeGreaterThan(screen.width * TOUCH_STICK.moveZoneWidth);
    }
  });
});

describe('buttonAt — przycisk pod kciukiem', () => {
  const buttons = { big: { x: 100, y: 100, radius: 40 }, small: { x: 160, y: 100, radius: 20 } };

  it('trafienie obok rysunku, ale w zapasie strefy, liczy się', () => {
    expect(buttonAt(buttons, { x: 100, y: 145 }, 1.2)).toBe('big');
    expect(buttonAt(buttons, { x: 100, y: 160 }, 1.2)).toBeNull();
  });

  it('w części wspólnej stref wygrywa bliższy środek', () => {
    expect(buttonAt(buttons, { x: 141, y: 100 }, 1.2)).toBe('small');
  });

  it('wyłączony przycisk nie łapie dotyku', () => {
    expect(buttonAt(buttons, { x: 160, y: 100 }, 1.2, (id) => id !== 'small')).toBeNull();
  });
});

describe('followStickOrigin — gałka idzie za kciukiem', () => {
  it('w promieniu środek stoi', () => {
    const origin = { x: 0, y: 0 };
    expect(followStickOrigin(origin, { x: 30, y: 0 }, 48)).toBe(origin);
  });

  it('poza promieniem środek dociąga tak, że kciuk jest na brzegu', () => {
    const next = followStickOrigin({ x: 0, y: 0 }, { x: 100, y: 0 }, 48);
    expect(next).toEqual({ x: 52, y: 0 });
  });

  it('po odjechaniu daleko zawrócenie zmienia kierunek po drodze krótszej niż średnica, nie przez cały ekran', () => {
    const origin = followStickOrigin({ x: 0, y: 0 }, { x: 200, y: 0 }, 48);
    expect(origin.x).toBeCloseTo(152);
    // Kciuk cofa się o 60 px (do 140): jest już po lewej stronie środka — bohater idzie w lewo.
    expect(140 - origin.x).toBeLessThan(0);
  });
});

describe('touchUiScale — sterowanie rośnie z ekranem (krok U12b)', () => {
  it('ekran odniesienia daje 1, a skala jest obcięta z obu stron', () => {
    expect(touchUiScale(TOUCH_UI_SCALE.referenceHeight, TOUCH_UI_SCALE)).toBe(1);
    expect(touchUiScale(200, TOUCH_UI_SCALE)).toBe(TOUCH_UI_SCALE.min);
    expect(touchUiScale(1200, TOUCH_UI_SCALE)).toBe(TOUCH_UI_SCALE.max);
  });

  it('zły rozmiar ekranu (jeszcze nie zmierzony) nie psuje układu', () => {
    expect(touchUiScale(0, TOUCH_UI_SCALE)).toBe(1);
    expect(touchUiScale(Number.NaN, TOUCH_UI_SCALE)).toBe(1);
  });

  it('skala przesuwa środek i promień przycisku od rogu ekranu', () => {
    const button = placeButton({ right: 100, bottom: 80, radius: 40 }, { width: 1000, height: 800 }, 1.5);
    expect(button).toEqual({ x: 850, y: 680, radius: 60 });
  });

  it('przyciski nie nachodzą na siebie także przy największej skali', () => {
    const screen = { width: 1300, height: 900 };
    const ids = ['attack', 'shoot', 'dash', 'interact', 'ultimate'] as const;
    for (const a of ids) for (const b of ids) {
      if (a >= b) continue;
      const p = placeButton(TOUCH_BUTTONS[a], screen, TOUCH_UI_SCALE.max);
      const q = placeButton(TOUCH_BUTTONS[b], screen, TOUCH_UI_SCALE.max);
      expect(Math.hypot(p.x - q.x, p.y - q.y), `${a} / ${b}`).toBeGreaterThanOrEqual(p.radius + q.radius + 12);
    }
  });
});

describe('przyciski ekranu śmierci (krok 250)', () => {
  it('stoją pod całą tablicą wyników i mieszczą się na płótnie', () => {
    // Podium, separator i wiersz bieżącego runu; ostatni wiersz ma wysokość czcionki z zapasem.
    const lastRow = DEATH_LAYOUT.rows.y + (HIGHSCORE_CONFIG.podiumSize + 1) * DEATH_LAYOUT.rows.step;
    const { y, width, height, gap } = TOUCH_DEATH_BUTTONS;
    expect(y - height / 2).toBeGreaterThan(lastRow + DEATH_LAYOUT.rows.fontSize);
    expect(y + height / 2).toBeLessThanOrEqual(GAME_HEIGHT);
    expect(3 * width + 2 * gap).toBeLessThanOrEqual(GAME_WIDTH);
  });
});

describe('klawisze pauzy i AUTO (krok 251)', () => {
  const side = TOUCH_SYSTEM_KEYS.art * TOUCH_ARCADE_STYLE.pixel;
  /** Płótno 16:9 dopasowane do ekranu i wyśrodkowane. */
  const canvasFor = (width: number, height: number) => {
    const k = Math.min(width / GAME_WIDTH, height / GAME_HEIGHT);
    return { left: (width - GAME_WIDTH * k) / 2, top: (height - GAME_HEIGHT * k) / 2, width: GAME_WIDTH * k, height: GAME_HEIGHT * k };
  };
  const place = (width: number, height: number) => {
    const scale = touchUiScale(height, TOUCH_UI_SCALE);
    const keys = placeSystemKeys(TOUCH_SYSTEM_KEYS, side * scale, { width, height }, 0, canvasFor(width, height), GAME_HEIGHT, scale);
    return { ...keys, scale };
  };

  it('na szerokim telefonie stoją w czarnym pasie obok gry, jeden pod drugim', () => {
    const { pause, auto } = place(923, 411);
    const canvas = canvasFor(923, 411);
    expect(pause.x - pause.radius).toBeGreaterThanOrEqual(canvas.left + canvas.width);
    expect(auto.x).toBe(pause.x);
    expect(auto.y - auto.radius).toBeGreaterThanOrEqual(pause.y + pause.radius);
  });

  it('bez pasa (16:9, tablet) stoją w rzędzie pod minimapą', () => {
    for (const [width, height] of [[640, 360], [1280, 800]] as const) {
      const { pause, auto } = place(width, height);
      expect(auto.y).toBe(pause.y);
      expect(auto.x + auto.radius).toBeLessThanOrEqual(pause.x - pause.radius);
      expect(pause.x + pause.radius).toBeLessThanOrEqual(width);
    }
  });

  it('nie nachodzą na przyciski walki w obu układach', () => {
    for (const [width, height] of [[640, 360], [844, 390], [923, 411], [1280, 800]] as const) {
      const { pause, auto, scale } = place(width, height);
      for (const [layout, ids] of [[TOUCH_BUTTONS, ['attack', 'shoot', 'dash', 'interact', 'ultimate']], [TOUCH_BUTTONS_ARCADE, ['dash', 'shoot', 'interact', 'ultimate']]] as const) {
        for (const id of ids) {
          const button = placeButton((layout as unknown as Record<string, CornerButtonSpec>)[id]!, { width, height }, scale);
          for (const key of [pause, auto]) {
            const dx = Math.max(0, Math.abs(button.x - key.x) - key.radius);
            const dy = Math.max(0, Math.abs(button.y - key.y) - key.radius);
            expect(Math.hypot(dx, dy), `${width}×${height} ${id}`).toBeGreaterThanOrEqual(button.radius);
          }
        }
      }
    }
  });

  it('dotyk obok rysunku, ale w zapasie strefy, liczy się', () => {
    const key = { x: 100, y: 100, radius: 24 };
    expect(onSquareKey(key, { x: 128, y: 72 }, 1.25)).toBe(true);
    expect(onSquareKey(key, { x: 131, y: 100 }, 1.25)).toBe(false);
  });
});
