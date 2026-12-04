import type { GameDataRegistry } from '../data/registry';
import type { Combatant, EncounterState, PokemonCombatant } from './types';
import {effectiveDefensivePokemonTypes} from './effective-types';
import {effectiveAbilityId} from './effective-abilities';
import {gravityActive} from './gravity-field';

/** Shared raised/grounded predicates for terrain, Ground moves and state effects. */
export function isRaised(state: EncounterState, target: Combatant, registry?: GameDataRegistry): boolean {
  if(gravityActive(state,target))return false;
  if (target.kind !== 'pokemon' || target.currentHP <= 0) return false;
  if (target.modifiers?.some(effect => effect.kind === 'grounded')) return false;
  if (target.modifiers?.some(effect => effect.kind === 'raised' || effect.kind === 'magnet-rise')) return true;
  if ((target.position?.elevation ?? 0) > 0) return true;
  if (effectiveAbilityId(target)==='levitate') return true;
  return effectiveDefensivePokemonTypes(target,registry?.getSpecies(target.pokemon.speciesId)?.types??[]).includes('flying');
}

export function isGrounded(state: EncounterState, target: Combatant, registry?: GameDataRegistry): boolean {
  if (target.kind !== 'pokemon' || target.currentHP <= 0) return false;
  if (gravityActive(state,target)||target.modifiers?.some(effect => effect.kind === 'grounded')) return true;
  return (target.position?.elevation ?? 0) === 0 && !isRaised(state, target, registry);
}

export function groundUntilNextTurn(target: PokemonCombatant, sourceId: string, round: number, expiresRound: number, moveId = 'thousand-arrows'): PokemonCombatant {
  return {
    ...target,
    modifiers: [...(target.modifiers ?? []).filter(effect => effect.kind !== 'grounded'),
      { kind: 'grounded', sourceId, moveId, appliedRound: round, expiresRound, expiresOnTurn: true }],
  };
}

export function applyRaisedState(
  target: PokemonCombatant,
  sourceId: string,
  moveId: string,
  appliedRound: number,
  expiresRound: number,
): PokemonCombatant {
  return {
    ...target,
    modifiers: [...(target.modifiers ?? []).filter(effect => !(effect.kind === 'raised' && effect.moveId === moveId)),
      { kind: 'raised', sourceId, moveId, appliedRound, expiresRound, expiresOnTurn: true }],
  };
}
