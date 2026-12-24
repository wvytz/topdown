/**
 * Ikony statusów (krok 238): umiejętność (cecha potwora, atak, przedmiot) → status (jedna ikona) → kategoria (barwa
 * ramki). Ten sam status ma tę samą ikonę u potwora i u bohatera.
 */

/** Kategoria statusu — barwa ramki ikony. */
export enum StatusCategory {
  Attack = 'attack',
  Control = 'control',
  Defense = 'defense',
  Movement = 'movement',
  Life = 'life',
}

export enum StatusId {
  // Atak
  Melee = 'melee',
  Ranged = 'ranged',
  Brood = 'brood',
  Power = 'power',
  Tempo = 'tempo',
  Pierce = 'pierce',
  Ammo = 'ammo',
  Fire = 'fire',
  Poison = 'poison',
  Explosion = 'explosion',
  Execute = 'execute',
  DashStrike = 'dash-strike',
  Charge = 'charge',
  // Kontrola
  Lightning = 'lightning',
  Slow = 'slow',
  Root = 'root',
  // Obrona
  Shield = 'shield',
  Phase = 'phase',
  // Życie
  Vitality = 'vitality',
  Drain = 'drain',
  // Ruch
  Haste = 'haste',
  Leap = 'leap',
  Ambush = 'ambush',
  Dash = 'dash',
  Cooldown = 'cooldown',
  Slip = 'slip',
}
