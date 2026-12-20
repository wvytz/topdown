/**
 * Aura ołtarza zabójczych prób (krok 204, prośba właściciela 20.12: „mroczna obwódka z emanującą energią, która
 * eksploduje nie raniącą mityczną energią”). Liczby cyklu i wyglądu; aura jest tylko ozdobą — nikogo nie rani.
 * Barwa celowo inna niż czerwień kary (fiolet i chłodny błękit z złotymi iskrami): to „mit”, nie zagrożenie.
 */
export interface AltarAuraConfig {
  /** Długość cyklu (ms): spokój → ładowanie → wybuch. */
  readonly periodMs: number;
  /** Ile ms przed końcem cyklu energia się zbiera (obwódka kurczy się i jaśnieje). */
  readonly chargeMs: number;
  /** Ile ms po początku cyklu trwa wybuch (pierścień i iskry rozchodzą się na zewnątrz). */
  readonly burstMs: number;
}

export const ALTAR_AURA_CONFIG: AltarAuraConfig = {
  periodMs: 5200,
  chargeMs: 1500,
  burstMs: 1100,
};

/** Wygląd aury (czysto wizualne). */
export const ALTAR_AURA_VISUAL = {
  /** Mroczna obwódka: półosie elipsy (px) i barwa. */
  rim: { rx: 30, ry: 13, dark: 0x120a1c, edge: 0x3a1f5c, thickness: 5 },
  /** Energia: rdzeń, chłodny odcień, złote iskry. */
  energy: { core: 0xe6d4ff, violet: 0x9a63ff, cyan: 0x6fd8ff, gold: 0xffd98a },
  /** Smugi unoszące się z obwódki: liczba, wysokość (px) i czas życia (ms). */
  wisps: { count: 9, rise: 26, lifeMs: 1700 },
  /** Wybuch: największy promień pierścienia (px), liczba promieni i iskier. */
  burst: { radius: 64, rays: 12, sparks: 14 },
} as const;
