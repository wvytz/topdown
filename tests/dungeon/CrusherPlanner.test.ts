import { describe, expect, it } from 'vitest';
import { RoomKind } from '@/core/dungeonTypes';
import { createRng } from '@/core/random';
import { CRUSHER_CONFIG } from '@/config/crusherConfig';
import { getEncounterConfigForFloor } from '@/config/combatConfig';
import { planCrusherRoom } from '@/dungeon/CrusherPlanner';
import { planEncounters } from '@/dungeon/EncounterPlanner';
import { planShrineLocation } from '@/dungeon/ShrinePlanner';
import { roomContainsTile } from '@/dungeon/rooms';
import { fitsCrusher } from '@/systems/Crusher';
import { sampleFloors } from '../helpers/floors';

describe('pokój ołtarza zgniatacza (krok 193)', () => {
  it('zwykły pokój dość duży; potem bez wrogów i kapliczki, ołtarz na środku', () => {
    let planned = 0;
    for (const [i, floor] of sampleFloors([1, 2, 3], 25).entries()) {
      const plan = planCrusherRoom(floor, 2, CRUSHER_CONFIG, createRng(i), true);
      if (!plan) continue;
      planned++;
      const room = plan.floor.rooms[plan.roomId]!;
      expect(room.kind).toBe(RoomKind.Crusher);
      expect(floor.rooms[plan.roomId]!.kind).toBe(RoomKind.Normal);
      expect(fitsCrusher(room.width, room.height, CRUSHER_CONFIG)).toBe(true);
      expect(roomContainsTile(room, plan.altarTile)).toBe(true);
      for (const s of planEncounters(plan.floor, getEncounterConfigForFloor(2), createRng(1))) expect(roomContainsTile(room, s.tile)).toBe(false);
      const shrine = planShrineLocation(plan.floor, createRng(2));
      if (shrine) expect(roomContainsTile(room, shrine)).toBe(false);
    }
    expect(planned).toBeGreaterThan(0);
  });

  it('bez wymuszenia decyduje szansa wg piętra, deterministycznie; wyłącznik gasi całość', () => {
    const [floor] = sampleFloors([2], 1);
    const a = planCrusherRoom(floor!, 3, CRUSHER_CONFIG, createRng(5));
    const b = planCrusherRoom(floor!, 3, CRUSHER_CONFIG, createRng(5));
    expect(a?.roomId).toBe(b?.roomId);
    let hits = 0;
    for (let seed = 0; seed < 200; seed++) if (planCrusherRoom(floor!, 3, CRUSHER_CONFIG, createRng(seed))) hits++;
    expect(hits).toBeGreaterThan(20);
    expect(hits).toBeLessThan(150);
    const off = { ...CRUSHER_CONFIG, enabled: false };
    for (let seed = 0; seed < 50; seed++) expect(planCrusherRoom(floor!, 3, off, createRng(seed))).toBeNull();
  });
});
