export const encounterStatuses = ['setup', 'active', 'paused', 'completed'] as const;
export type EncounterStatus = typeof encounterStatuses[number];
export type SavedEncounter = { id: string; status: EncounterStatus; createdAt: string };

export function isEncounterId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value);
}

export function isSavedEncounter(value: unknown): value is SavedEncounter {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<SavedEncounter>;
  return isEncounterId(row.id) && encounterStatuses.some(status => status === row.status) &&
    typeof row.createdAt === 'string' && Number.isFinite(Date.parse(row.createdAt));
}

export function savedBattleHref(campaignId: string, encounterId: string) {
  return `/campaigns/${encodeURIComponent(campaignId)}/battle?encounter=${encodeURIComponent(encounterId)}`;
}

type Availability = 'loading' | 'error' | 'ready';
type Choice =
  | { kind: 'unavailable' | 'inactive' | 'loading' | 'error' | 'trainer' | 'team' | 'prepare' | 'waiting' | 'journal' }
  | { kind: 'battle'; encounter: SavedEncounter }
  | { kind: 'choose'; encounters: SavedEncounter[] };

export function nextAdventure(input: {
  canEnter: boolean;
  campaignActive: boolean;
  isPlayer: boolean;
  canCreate: boolean;
  roster: Availability | 'missing' | 'empty';
  encounters: unknown[] | Availability;
}): Choice {
  if (!input.canEnter) return { kind: 'unavailable' };
  if (!input.campaignActive) return { kind: 'inactive' };
  if (input.isPlayer) {
    if (input.roster === 'loading' || input.roster === 'error') return { kind: input.roster };
    if (input.roster === 'missing') return { kind: 'trainer' };
    if (input.roster === 'empty') return { kind: 'team' };
  }
  if (input.encounters === 'loading' || input.encounters === 'error') return { kind: input.encounters };
  const saved = Array.isArray(input.encounters) ? input.encounters.filter(isSavedEncounter) : [];
  if (Array.isArray(input.encounters) && input.encounters.length && !saved.length) return { kind: 'error' };
  const current = saved.filter(encounter => encounter.status !== 'completed');
  if (current.length > 1) return { kind: 'choose', encounters: current };
  if (current.length === 1) return { kind: 'battle', encounter: current[0] };
  if (input.canCreate) return { kind: 'prepare' };
  return { kind: saved.length ? 'journal' : 'waiting' };
}
