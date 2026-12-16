import { describe, expect, it } from 'vitest';
import { RoomKind } from '@/core/dungeonTypes';
import { createRng } from '@/core/random';
import { CRUSHER_CONFIG } from '@/config/crusherConfig';
import { getEncounterConfigForFloor } from '@/config/combatConfig';
import { DEADLY_TRIAL_CONFIG } from '@/config/deadlyTrialConfig';
import { LIGHT_TRIAL_CONFIG } from '@/config/lightTrialConfig';
import { FLOOD_CONFIG } from '@/config/floodConfig';
import { MEMORY_CONFIG } from '@/config/memoryConfig';
import { PENDULUM_CONFIG } from '@/config/pendulumConfig';
import { fitsTrial, planDeadlyTrial, roomKindOf } from '@/dungeon/DeadlyTrialPlanner';
import { planEncounters } from '@/dungeon/EncounterPlanner';
import { planShrineLocation } from '@/dungeon/ShrinePlanner';
import { roomContainsTile } from '@/dungeon/rooms';
import { DeadlyTrialKind } from '@/systems/DeadlyTrials';
import { sampleFloors } from '../helpers/floors';

const CONFIGS = { trial: DEADLY_TRIAL_CONFIG, crusher: CRUSHER_CONFIG, memory: MEMORY_CONFIG, light: LIGHT_TRIAL_CONFIG, flood: FLOOD_CONFIG, pendulums: PENDULUM_CONFIG };

describe('pokój zabójczej próby (kroki 193, 195)', () => {
  it('pasujący zwykły pokój; potem bez wrogów i kapliczki, ołtarz na środku; rodzaj pokoju zgodny z próbą', () => {
    const planned = new Set<DeadlyTrialKind>();
    for (const [i, floor] of sampleFloors([1, 2, 3], 30).entries()) {
      const plan = planDeadlyTrial(floor, 2, CONFIGS, createRng(i), 'any');
      if (!plan) continue;
      planned.add(plan.kind);
      const room = plan.floor.rooms[plan.roomId]!;
      expect(room.kind).toBe(roomKindOf(plan.kind));
      expect(floor.rooms[plan.roomId]!.kind).toBe(RoomKind.Normal);
      expect(fitsTrial(room, plan.kind, CONFIGS)).toBe(true);
      expect(roomContainsTile(room, plan.altarTile)).toBe(true);
      for (const s of planEncounters(plan.floor, getEncounterConfigForFloor(2), createRng(1))) expect(roomContainsTile(room, s.tile)).toBe(false);
      const shrine = planShrineLocation(plan.floor, createRng(2));
      if (shrine) expect(roomContainsTile(room, shrine)).toBe(false);
    }
    expect(planned.size).toBeGreaterThan(0);
  });

  it('wymuszony rodzaj daje tylko ten rodzaj; „crusher” — któryś kierunek', () => {
    let memory = 0;
    for (const [i, floor] of sampleFloors([2, 3, 4], 30).entries()) {
      const m = planDeadlyTrial(floor, 3, CONFIGS, createRng(i), DeadlyTrialKind.Memory);
      if (m) {
        memory++;
        expect(m.kind).toBe(DeadlyTrialKind.Memory);
      }
      const v = planDeadlyTrial(floor, 3, CONFIGS, createRng(i), DeadlyTrialKind.CrusherVertical);
      if (v) expect(v.kind).toBe(DeadlyTrialKind.CrusherVertical);
      const c = planDeadlyTrial(floor, 3, CONFIGS, createRng(i), 'crusher');
      if (c) expect([DeadlyTrialKind.CrusherHorizontal, DeadlyTrialKind.CrusherVertical]).toContain(c.kind);
    }
    expect(memory).toBeGreaterThan(0);
  });

  it('próba Pochodnie: pokój o rodzaju Torches, pasuje do próby, wymuszenie daje tylko ją', () => {
    let torches = 0;
    for (const [i, floor] of sampleFloors([2, 3, 4], 30).entries()) {
      const plan = planDeadlyTrial(floor, 3, CONFIGS, createRng(i), DeadlyTrialKind.Torches);
      if (!plan) continue;
      torches++;
      expect(plan.kind).toBe(DeadlyTrialKind.Torches);
      const room = plan.floor.rooms[plan.roomId]!;
      expect(room.kind).toBe(RoomKind.Torches);
      expect(roomKindOf(DeadlyTrialKind.Torches)).toBe(RoomKind.Torches);
      expect(fitsTrial(room, DeadlyTrialKind.Torches, CONFIGS)).toBe(true);
    }
    expect(torches).toBeGreaterThan(0);
  });

  it('Zalewana komnata: wymuszona ma pokój RoomKind.Flood mieszczący siatkę wysp', () => {
    let flood = 0;
    for (const [i, floor] of sampleFloors([2, 3, 4], 40).entries()) {
      const plan = planDeadlyTrial(floor, 3, CONFIGS, createRng(i), DeadlyTrialKind.Flood);
      if (!plan) continue;
      flood++;
      expect(plan.kind).toBe(DeadlyTrialKind.Flood);
      expect(plan.floor.rooms[plan.roomId]!.kind).toBe(RoomKind.Flood);
      expect(fitsTrial(plan.floor.rooms[plan.roomId]!, DeadlyTrialKind.Flood, CONFIGS)).toBe(true);
    }
    expect(flood).toBeGreaterThan(0);
  });

  it('Wahadła: wymuszone dają tylko pokój o długości co najmniej 9 kafli i rodzaj pokoju Pendulums', () => {
    let planned = 0;
    for (const [i, floor] of sampleFloors([2, 3, 4], 30).entries()) {
      const plan = planDeadlyTrial(floor, 3, CONFIGS, createRng(i), DeadlyTrialKind.Pendulums);
      if (!plan) continue;
      planned++;
      const room = plan.floor.rooms[plan.roomId]!;
      expect(plan.kind).toBe(DeadlyTrialKind.Pendulums);
      expect(room.kind).toBe(RoomKind.Pendulums);
      expect(Math.max(room.width, room.height)).toBeGreaterThanOrEqual(9);
      expect(Math.min(room.width, room.height)).toBeGreaterThanOrEqual(5);
      expect(roomKindOf(plan.kind)).toBe(RoomKind.Pendulums);
    }
    expect(planned).toBeGreaterThan(10);
  });

  it('bez wymuszenia decyduje szansa wg piętra, deterministycznie; piętro 1 i wyłącznik gaszą próbę', () => {
    const [floor] = sampleFloors([2], 1);
    const a = planDeadlyTrial(floor!, 3, CONFIGS, createRng(5));
    const b = planDeadlyTrial(floor!, 3, CONFIGS, createRng(5));
    expect(a?.roomId).toBe(b?.roomId);
    expect(a?.kind).toBe(b?.kind);
    let hits = 0;
    for (let seed = 0; seed < 200; seed++) if (planDeadlyTrial(floor!, 3, CONFIGS, createRng(seed))) hits++;
    expect(hits).toBeGreaterThan(20);
    expect(hits).toBeLessThan(150);
    for (let seed = 0; seed < 50; seed++) expect(planDeadlyTrial(floor!, 1, CONFIGS, createRng(seed))).toBeNull();
    const off = { ...CONFIGS, trial: { ...DEADLY_TRIAL_CONFIG, enabled: false } };
    for (let seed = 0; seed < 50; seed++) expect(planDeadlyTrial(floor!, 3, off, createRng(seed))).toBeNull();
  });
});
