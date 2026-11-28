import { combatModelVersion } from '@/engine/core/combat-model';
import { ApiError } from '@/lib/game-api';

export function legacyEncounterAvailable(snapshot: unknown) {
  try { return combatModelVersion(snapshot) === 1; }
  catch { return false; }
}

/** The existing HTTP contract must never dispatch a tagged v2 record to a legacy handler. */
export function requireLegacyEncounter(snapshot: unknown) {
  if (!legacyEncounterAvailable(snapshot)) throw new ApiError(409,'This combat model is unavailable on the legacy encounter route.');
}
