import { describe, expect, it } from 'vitest';
import { DEATH_HERO_ICON, DEATH_LAYOUT, DEATH_TIMING as T, DEATH_TITLE_FLOW } from '@/config/deathScreenConfig';
import { pixelText } from '@/core/pixelArt';
import { deathFrame, deathHeadline, flowGroupOf, formatScoreRow, knownHero, stepParticle, titleFlowIndex } from '@/systems/deathScreen';
import { HIGHSCORE_CONFIG } from '@/config/lootConfig';
import { HeroId } from '@/core/heroTypes';

const ROWS = 5;
const frame = (t: number) => deathFrame(t, ROWS);
const title = pixelText('POLEGŁEŚ', DEATH_LAYOUT.title.gap);

describe('POLEGŁEŚ w foncie pikselowym', () => {
  it('ma polskie litery, akcent Ś nad linią i mieści się na ekranie także po urośnięciu', () => {
    expect(title.top).toBeLessThan(0);
    expect(title.cells.filter((c) => c.y < 0)).toHaveLength(2);
    expect(title.width * DEATH_LAYOUT.title.unit * T.titleToScale).toBeLessThan(960);
  });
});

describe('deathHeadline — napis końca runu (krok 259)', () => {
  it('porażka: solo w liczbie pojedynczej, co-op w mnogiej; zwycięstwo wspólne', () => {
    expect(deathHeadline({}).title).toBe('POLEGŁEŚ');
    expect(deathHeadline({ coop: true }).title).toBe('POLEGLIŚCIE');
    expect(deathHeadline({ coop: true, victory: true }).title).toBe('ZWYCIĘSTWO');
  });

  it('POLEGLIŚCIE ma wszystkie litery w foncie, mieści się na ekranie i każda litera ma grupę spływania', () => {
    const { title: text, flow } = deathHeadline({ coop: true });
    expect(pixelText(text, DEATH_LAYOUT.title.gap).width * DEATH_LAYOUT.title.unit * T.titleToScale).toBeLessThan(960);
    expect(flow.groups.reduce((sum, g) => sum + g.letters, 0)).toBe([...text].length);
  });
});

describe('deathFrame — powolny ekran śmierci', () => {
  it('gra tonie w ciemności płynnie, bez skoku; nie znika całkiem', () => {
    expect(frame(0).dimAlpha).toBe(0);
    expect(frame(T.dimDuration / 2).dimAlpha).toBeCloseTo(T.dimAlpha / 2);
    expect(frame(T.dimDuration).dimAlpha).toBeCloseTo(T.dimAlpha);
    expect(frame(60_000).dimAlpha).toBeLessThan(0.9);
    let prev = 0;
    for (let t = 0; t <= T.dimDuration; t += 50) {
      expect(frame(t).dimAlpha - prev).toBeLessThan(0.06);
      prev = frame(t).dimAlpha;
    }
  });

  it('napis wyłania się powoli, bez uderzenia', () => {
    expect(frame(T.titleAt).titleAlpha).toBe(0);
    expect(frame(T.titleAt + T.titleFadeDuration / 2).titleAlpha).toBeCloseTo(0.5);
    expect(frame(T.titleAt + T.titleFadeDuration).titleAlpha).toBe(1);
    expect(T.titleFadeDuration).toBeGreaterThanOrEqual(1000);
  });

  it('napis bardzo wolno rośnie i staje — nigdy nie zmniejsza się', () => {
    expect(frame(0).titleScale).toBe(T.titleFromScale);
    let prev = 0;
    for (let t = 0; t < T.titleAt + T.titleGrowDuration + 1000; t += 97) {
      const s = frame(t).titleScale;
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
    expect(frame(T.titleAt + T.titleGrowDuration).titleScale).toBeCloseTo(T.titleToScale);
  });

  it('pas pojawia się razem z ciemnością, przed napisem', () => {
    expect(frame(T.bandAt).bandAlpha).toBe(0);
    expect(frame(T.bandAt + T.bandDuration).bandAlpha).toBe(1);
    expect(T.bandAt).toBeLessThan(T.titleAt);
  });

  it('wynik i tablica dopiero po napisie; wiersze po kolei', () => {
    expect(T.scoreAt).toBeGreaterThanOrEqual(T.titleAt + T.titleFadeDuration);
    expect(frame(T.scoreAt).scoreAlpha).toBe(0);
    expect(frame(T.scoreAt + T.scoreFadeDuration).scoreAlpha).toBe(1);
    const mid = frame(T.rowsAt + T.rowInterval + T.rowFadeDuration);
    expect(mid.rowAlphas).toHaveLength(ROWS);
    expect(mid.rowAlphas[0]).toBe(1);
    expect(mid.rowAlphas[1]).toBe(1);
    expect(mid.rowAlphas[ROWS - 1]).toBeLessThan(1);
  });

  it('komunikat pulsuje między promptMinAlpha a pełną jasnością', () => {
    expect(frame(T.promptAt - 1).promptAlpha).toBe(0);
    expect(frame(T.promptAt + T.promptPulsePeriod / 2).promptAlpha).toBeCloseTo(T.promptMinAlpha);
    expect(frame(T.promptAt + T.promptPulsePeriod).promptAlpha).toBeCloseTo(1);
  });
});

describe('stepParticle', () => {
  it('grawitacja przyspiesza spadanie', () => {
    let p = { x: 0, y: 0, vx: 0.1, vy: 0 };
    p = stepParticle(p, 100, 0.001);
    expect(p.vy).toBeCloseTo(0.1);
    expect(p.x).toBeCloseTo(10);
    const next = stepParticle(p, 100, 0.001);
    expect(next.y - p.y).toBeGreaterThan(p.y);
  });
});

describe('titleFlowIndex — czerwień spływająca przez litery', () => {
  const F = DEATH_TITLE_FLOW;
  const cycle = F.ramp.length * F.bandPx;

  it('zwraca poprawny indeks rampy także dla ujemnych przesunięć', () => {
    for (let t = 0; t < 20_000; t += 333) {
      for (let y = -24; y < 80; y += 2) {
        const i = titleFlowIndex(y, t);
        expect(Number.isInteger(i)).toBe(true);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(F.ramp.length);
      }
    }
  });

  it('wzór przesuwa się w dół: to, co było na y, po chwili jest niżej', () => {
    const dt = 500;
    const dy = (dt / 1000) * F.speedPxPerSec;
    for (let y = 0; y < 56; y += 2) expect(titleFlowIndex(y + dy, 1000 + dt)).toBe(titleFlowIndex(y, 1000));
  });

  it('pętla bez szwu: wzór powtarza się co cykl w przestrzeni i w czasie', () => {
    const period = (cycle / F.speedPxPerSec) * 1000;
    for (let y = 0; y < 56; y += 2) {
      expect(titleFlowIndex(y + cycle, 700)).toBe(titleFlowIndex(y, 700));
      expect(titleFlowIndex(y, 700 + period)).toBe(titleFlowIndex(y, 700));
    }
  });

  it('w literze widać kilka tonów naraz (gradient, nie jednolita barwa)', () => {
    const tones = new Set(Array.from({ length: 28 }, (_, i) => titleFlowIndex(i * 2, 1234)));
    expect(tones.size).toBeGreaterThanOrEqual(4);
  });
});

describe('flowGroupOf — grupy liter spływające w swoim tempie', () => {
  const F = DEATH_TITLE_FLOW;

  it('grupy pokrywają cały napis po 2–3 litery', () => {
    expect(F.groups.reduce((sum, g) => sum + g.letters, 0)).toBe([...'POLEGŁEŚ'].length);
    for (const g of F.groups) expect(g.letters === 2 || g.letters === 3).toBe(true);
  });

  it('PO | LEG | ŁEŚ — litery trafiają do swoich grup', () => {
    const [po, leg, les] = F.groups;
    expect(flowGroupOf(0)).toBe(po);
    expect(flowGroupOf(1)).toBe(po);
    expect(flowGroupOf(2)).toBe(leg);
    expect(flowGroupOf(4)).toBe(leg);
    expect(flowGroupOf(5)).toBe(les);
    expect(flowGroupOf(7)).toBe(les);
  });

  it('grupy różnią się tempem, więc po chwili mają inny wzór', () => {
    expect(new Set(F.groups.map((g) => g.speedPxPerSec)).size).toBe(F.groups.length);
    const pattern = (g: (typeof F.groups)[number]) =>
      Array.from({ length: 28 }, (_, i) => titleFlowIndex(i * 2, 5000, F, g.speedPxPerSec, g.offsetPx)).join();
    expect(new Set(F.groups.map(pattern)).size).toBe(F.groups.length);
  });
});

describe('pas za napisem (kroki 66–67)', () => {
  const B = DEATH_LAYOUT.band;

  it('pełna czerń zaczyna się tuż pod HUD-em i obejmuje cały napis', () => {
    // Krok U7: nowy HUD kończy się rzędem przedmiotów na y ≈ 123 (wcześniej 147).
    expect(B.top + B.fadeTopPx).toBe(139);
    const half = ((7 - title.top) * DEATH_LAYOUT.title.unit * T.titleToScale) / 2;
    expect(B.top + B.fadeTopPx).toBeLessThanOrEqual(DEATH_LAYOUT.title.centerY - half);
  });

  it('sięga o połowę dalej w dół niż w kroku 63 (dół 271), w stronę tablicy', () => {
    // Krok U7: pod wynikiem doszły podpis runu i rząd przedmiotów — pas obejmuje je w całości.
    expect(B.bottom).toBe(360);
    expect(B.bottom - B.fadeBottomPx).toBeGreaterThanOrEqual(DEATH_LAYOUT.items.y + DEATH_LAYOUT.items.size);
  });
});

describe('wiersz tablicy i miniaturka bohatera (krok 89)', () => {
  const row = (isCurrent = false) => ({ rank: 2, isCurrent, entry: { score: 120, floor: 4, timestamp: 0, name: 'Wicio', hero: 'archer' } });

  it('wiersz bez nazwy bohatera — bohatera pokazuje miniaturka', () => {
    expect(formatScoreRow(row())).toBe('2. Wicio · 120 złota · piętro 4');
    expect(formatScoreRow(row(true))).toBe('› 2. Wicio · 120 złota · piętro 4 ‹');
  });

  it('miniaturka tylko dla znanego bohatera', () => {
    for (const id of Object.values(HeroId)) expect(knownHero(id)).toBe(id);
    expect(knownHero(undefined)).toBeNull();
    expect(knownHero('paladin')).toBeNull();
    expect(knownHero('toString')).toBeNull();
  });

  it('podium + separator + bieżący run mieszczą się nad komunikatem R / C', () => {
    const rows = HIGHSCORE_CONFIG.podiumSize + 2;
    const lastBottom = DEATH_LAYOUT.rows.y + (rows - 1) * DEATH_LAYOUT.rows.step + DEATH_LAYOUT.rows.fontSize + 4;
    expect(lastBottom).toBeLessThanOrEqual(DEATH_LAYOUT.prompt.y);
  });

  it('miniaturka najwyżej trochę wyższa od wiersza i nad komunikatem R / C, a kadr w klatce 48×48', () => {
    // Postać nie wypełnia kadru, więc miniaturka może zachodzić na sąsiedni wiersz o kilka pikseli.
    expect(DEATH_HERO_ICON.sizePx).toBeLessThanOrEqual(DEATH_LAYOUT.rows.step * 1.25);
    const lastCenter = DEATH_LAYOUT.rows.y + (HIGHSCORE_CONFIG.podiumSize + 1) * DEATH_LAYOUT.rows.step + DEATH_LAYOUT.rows.fontSize / 2;
    expect(lastCenter + DEATH_HERO_ICON.sizePx / 2).toBeLessThanOrEqual(DEATH_LAYOUT.prompt.y);
    const { x, y, size } = DEATH_HERO_ICON.crop;
    expect(x + size).toBeLessThanOrEqual(48);
    expect(y + size).toBeLessThanOrEqual(48);
  });
});
