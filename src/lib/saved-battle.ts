import type { AdventureBattleOrigin } from './adventure-view';
import { encounterStatuses } from './campaign-adventure';
import { combatModelVersion } from '@/engine/core/combat-model';
import { sharedRules, validateV2Snapshot } from '@/engine/core/v2/snapshot';
import { v2Lobby } from '@/engine/core/v2/views';
import type { PublicV2Encounter } from '@/engine/core/v2/types';
import type { Lobby } from '@/engine/core/multiplayer';
import type { DicePrompt } from '@/engine/core/random';
import type { EncounterState } from '@/engine/core/types';

export type SavedSnapshot = {
  id: string;
  version: number;
  // The public projection omits RNG state. Saved commands run only on the server.
  state: EncounterState;
  lobby: Lobby | null;
  v2?: PublicV2Encounter;
  adventure?: AdventureBattleOrigin;
  canManage?: boolean;
  updatedAt?: string;
  archivedAt?: string | null;
  events?: { version: number; kind: string; details?: { attackBreakdown?:import('@/engine/core/attack-breakdown').AttackBreakdown;targetResults?:import('@/engine/core/attack-breakdown').MoveTargetResolution[];message?: string; rolls?: DicePrompt[] } | null }[];
  attackBreakdown?:import('@/engine/core/attack-breakdown').AttackBreakdown;
  targetResults?:import('@/engine/core/attack-breakdown').MoveTargetResolution[];
  message?: string;
  rolls?: DicePrompt[];
};

export async function encounterRequest(path: string, method = 'GET', body?: object, signal?: AbortSignal) {
  const response = await fetch(path, {
    method, signal, cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = typeof data?.error === 'string' ? data.error : 'Request failed';
    throw Object.assign(new Error(`${response.status}: ${message}`), { status: response.status });
  }
  return { data: await response.json(), status: response.status };
}

function validRolls(value: unknown): value is DicePrompt[] {
  return Array.isArray(value) && value.every(roll => roll && Number.isInteger(roll.value)
    && Number.isInteger(roll.min) && Number.isInteger(roll.max) && typeof roll.label === 'string');
}

function dictionary(value: unknown, type: 'string' | 'boolean') {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.values(value).every(entry => typeof entry === type);
}

export function checkedSnapshot(value: unknown, campaignId: string, encounterId: string): SavedSnapshot {
  const row = value as (SavedSnapshot & { campaignId?: string; status?: string }) | null;
  const state = row?.state;
  const v2 = combatModelVersion(state) === 2;
  if (!row || row.id !== encounterId || (row.campaignId !== undefined && row.campaignId !== campaignId)
    || !state || state.id !== encounterId || state.campaignId !== campaignId
    || !Number.isSafeInteger(row.version) || row.version < 0 || row.version !== state.version
    || !encounterStatuses.includes(state.status) || (row.status !== undefined && row.status !== state.status)
    || !Array.isArray(state.combatants) || state.combatants.some(actor => !actor || typeof actor.id !== 'string' || typeof actor.name !== 'string' || !actor.speed || (actor.kind !== 'pokemon' && actor.kind !== 'trainer') || (actor.kind === 'pokemon' && !actor.pokemon))
    || !Array.isArray(state.initiative) || (state.rules?.battlefield !== 'grid' && state.rules?.battlefield !== 'arena') || !state.reactionAvailable
    || ((state.status === 'active' || state.status === 'paused') && (!v2 || state.turn) && (!state.turn?.resources || !state.turn.movementRemaining || !Array.isArray(state.initiative[state.turn.slotIndex]?.combatantIds)))
    || (row.message !== undefined && typeof row.message !== 'string')
    || (row.events !== undefined && (!Array.isArray(row.events) || row.events.some(event => !event
      || !Number.isSafeInteger(event.version) || typeof event.kind !== 'string'
      || (event.details?.message !== undefined && typeof event.details.message !== 'string')
      || (event.details?.rolls !== undefined && !validRolls(event.details.rolls)))))
    || (row.rolls !== undefined && !validRolls(row.rolls))
    || (row.lobby != null && (!dictionary(row.lobby.owners, 'string') || !dictionary(row.lobby.ready, 'boolean')))) {
    throw Error('Invalid saved battle response.');
  }
  if (!v2) return { ...row, lobby: row.lobby ?? null };
  if (Object.hasOwn(state, 'rngState')) throw Error('Private v2 snapshot received.');
  const model = validateV2Snapshot(state as unknown as PublicV2Encounter);
  if (row.lobby) {
    const expected = v2Lobby(model, row.lobby.ready).owners;
    if (Object.keys(expected).length !== Object.keys(row.lobby.owners).length
      || Object.entries(expected).some(([id, member]) => row.lobby?.owners[id] !== member)) {
      throw Error('Inconsistent v2 ownership projection.');
    }
  }
  // Shared read-only HUD helpers use the legacy rule shape. Server commands never use this projection.
  return { ...row, v2: model, state: { ...state, rules: sharedRules(model.rules) }, lobby: row.lobby ?? null };
}
