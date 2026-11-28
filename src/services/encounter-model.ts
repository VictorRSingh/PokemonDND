import { decodeCombatSnapshot } from '@/engine/core/v2/snapshot';
import { publicV2Encounter, v2Lobby } from '@/engine/core/v2/views';
import type { V2Encounter } from '@/engine/core/v2/types';
import type { EncounterState } from '@/engine/core/types';
import { publicEncounter } from '@/engine/core/persistent-lifecycle';
import type { Lobby } from '@/engine/core/multiplayer';
import { ApiError } from '@/lib/game-api';

export type StoredCombat = EncounterState | V2Encounter;
type StoredRow = {
  id: string;
  campaignId: string;
  version: number;
  status: EncounterState['status'];
  state: StoredCombat;
  lobby: Lobby | null;
};

export function isV2Combat(state: StoredCombat): state is V2Encounter {
  return 'modelVersion' in state && state.modelVersion === 2;
}

export function readEncounter(row: StoredRow): StoredCombat {
  try {
    const state = decodeCombatSnapshot(row.state, row);
    if (isV2Combat(state) && row.lobby) {
      const { owners, ready } = row.lobby;
      const registered = new Set(state.teams.map(team => team.memberId));
      // V2 ownership lives in the snapshot. Only readiness is stored in the lobby.
      if (!owners || typeof owners !== 'object' || Array.isArray(owners) || Object.keys(owners).length
        || !ready || typeof ready !== 'object' || Array.isArray(ready)
        || Object.entries(ready).some(([member, value]) => !registered.has(member) || typeof value !== 'boolean')) {
        throw Error('Invalid v2 preparation record');
      }
    }
    return state;
  } catch {
    throw new ApiError(409, 'This encounter has an unsupported or inconsistent combat snapshot.');
  }
}

export function visibleEncounter<Row extends StoredRow>(row: Row) {
  const state = readEncounter(row);
  const { archivedBy: _, ...visible } = row as Row & { archivedBy?: string | null };
  return {
    ...visible,
    state: isV2Combat(state) ? publicV2Encounter(state) : publicEncounter(state),
    lobby: isV2Combat(state) && row.lobby ? v2Lobby(state, row.lobby.ready) : row.lobby,
  };
}
