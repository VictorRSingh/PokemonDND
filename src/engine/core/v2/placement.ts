import { terrainKey, terrainMultiplier, type TerrainMap } from '../tactical-prototype';
import type { Position } from '../types';
import type { V2Encounter, V2Pokemon, V2Policies, V2Side } from './types';

export const v2Bounds = { minX: -30, maxX: 40, minY: -30, maxY: 40 } as const;
const coordinates = Array.from({length:15}, (_, index) => v2Bounds.minX + index * 5);
const ground = coordinates.flatMap(x => coordinates.map(y => ({x,y,elevation:0})));

export function samePosition(a: Position | undefined, b: Position) {
  return a?.x === b.x && a.y === b.y && a.elevation === b.elevation;
}

export function boardPosition(position: Position, maxElevation = 0) {
  return !!position && Number.isInteger(position.x) && Number.isInteger(position.y) && Number.isInteger(position.elevation)
    && position.x % 5 === 0 && position.y % 5 === 0 && position.elevation % 5 === 0
    && position.x >= v2Bounds.minX && position.x <= v2Bounds.maxX
    && position.y >= v2Bounds.minY && position.y <= v2Bounds.maxY
    && position.elevation >= 0 && position.elevation <= maxElevation;
}

export function deployed(actor: V2Pokemon) {
  return actor.deployment === 'active' && actor.currentHP > 0;
}

export function legalPlacement(state: Pick<V2Encounter, 'battlefieldTerrain' | 'combatants'>, position: Position, ...except: string[]) {
  const terrain = (state.battlefieldTerrain ?? {}) as TerrainMap;
  return boardPosition(position) && Number.isFinite(terrainMultiplier(terrain[terrainKey(position)] ?? 'normal'))
    && !state.combatants.some(actor => deployed(actor) && !except.includes(actor.id) && samePosition(actor.position, position));
}

export function activeCapacity(state: Pick<V2Encounter, 'combatants' | 'policies'>, actor: V2Pokemon, excluding?: string) {
  const active = state.combatants.filter(other => other.id !== excluding && other.id !== actor.id && deployed(other));
  const {activeLimitPerTeam,activeLimitPerSide} = state.policies;
  return (activeLimitPerTeam === undefined || actor.teamId === undefined || active.filter(other => other.teamId === actor.teamId).length < activeLimitPerTeam)
    && (activeLimitPerSide === undefined || active.filter(other => other.sideId === actor.sideId).length < activeLimitPerSide);
}

export function setupPosition(state: Pick<V2Encounter, 'battlefieldTerrain' | 'combatants'>, side: V2Side) {
  const origin = side === 'side-0' ? 0 : 5;
  return [...ground].sort((a,b) => Math.abs(a.x-origin) - Math.abs(b.x-origin) || Math.abs(a.y) - Math.abs(b.y) || a.x - b.x || a.y - b.y)
    .find(position => legalPlacement(state,position));
}

export function replacementPositions(state: Pick<V2Encounter, 'combatants' | 'policies' | 'battlefieldTerrain'>, outgoing: V2Pokemon, incoming: V2Pokemon) {
  if (!activeCapacity(state,incoming,outgoing.id)) return [];
  if (outgoing.position && legalPlacement(state,outgoing.position,outgoing.id)) return [outgoing.position];
  return [...(state.policies.spawnCells[outgoing.sideId] ?? ground)]
    .filter(position => legalPlacement(state,position,outgoing.id))
    .sort((a,b) => a.x-b.x || a.y-b.y);
}

export function validatePolicies(policies: V2Policies) {
  if (!policies || Object.keys(policies).some(key => !['allowAdditionalDeployment','bagAccess','activeLimitPerTeam','activeLimitPerSide','spawnCells'].includes(key))
      || typeof policies.allowAdditionalDeployment !== 'boolean' || typeof policies.bagAccess !== 'boolean'
      || !policies.spawnCells || Array.isArray(policies.spawnCells) || typeof policies.spawnCells !== 'object') {
    throw Error('Invalid encounter policies');
  }
  if (policies.bagAccess) throw Error('Bag access requires authoritative inventory support');
  for (const cap of [policies.activeLimitPerTeam, policies.activeLimitPerSide]) {
    if (cap !== undefined && (!Number.isSafeInteger(cap) || cap < 1)) throw Error('Invalid encounter capacity');
  }
  for (const [side,cells] of Object.entries(policies.spawnCells)) {
    if ((side !== 'side-0' && side !== 'side-1') || !Array.isArray(cells)
      || cells.some(cell => !boardPosition(cell)) || new Set(cells.map(terrainKey)).size !== cells.length) {
      throw Error('Invalid encounter spawn cells');
    }
  }
}
