import type { PokemonCombatant } from './types';

/** Resolve the encounter-local selected ability without creating extra species slots. */
export function effectiveAbilityId(pokemon: PokemonCombatant): string | undefined {
  if (pokemon.modifiers?.some(effect => effect.kind === 'ability-suppression')) return undefined;
  const override = [...(pokemon.modifiers ?? [])].reverse().find(effect => effect.kind === 'transform' || effect.kind === 'ability-shift');
  return override?.abilityId ?? pokemon.pokemon.abilityId;
}
