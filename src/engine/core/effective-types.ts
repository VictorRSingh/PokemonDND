import type { DamageType, ElementalType } from '../data/types';
import type { PokemonCombatant } from './types';

/** Temporary encounter typing lives on the combatant, never on shared species data. */
export function effectivePokemonTypes(pokemon: PokemonCombatant, native: readonly ElementalType[]): readonly ElementalType[] {
  const shift = [...(pokemon.modifiers ?? [])].reverse().find(effect => effect.kind === 'type-shift' || effect.kind === 'reflect-type');
  return shift?.types ? shift.types : native;
}

export function hasEffectiveStab(types: readonly ElementalType[], moveType: DamageType): boolean {
  return moveType !== 'typeless' && types.includes(moveType);
}
