import type { DamageType, ElementalType, PokemonSpeciesDefinition } from '../data/types';
import type { GameDataRegistry } from '../data/registry';
import {typeMultiplier} from './resolution';
import type { PokemonCombatant } from './types';

/** Temporary encounter typing lives on the combatant, never on shared species data. */
export function effectivePokemonTypes(pokemon: PokemonCombatant, native: readonly ElementalType[]): readonly ElementalType[] {
  const shift = [...(pokemon.modifiers ?? [])].reverse().find(effect => effect.kind === 'transform' || effect.kind === 'type-shift' || effect.kind === 'reflect-type');
  const types=shift?.types??native;
  return pokemon.burnedUp?types.filter(type=>type!=='fire'):types;
}

/** Conversion changes defensive matchups only; it does not grant STAB or alter offensive typing. */
export function effectiveDefensivePokemonTypes(pokemon:PokemonCombatant,native:readonly ElementalType[]):readonly ElementalType[]{
 const shift=[...(pokemon.modifiers??[])].reverse().find(effect=>effect.kind==='transform'||effect.kind==='defensive-type-shift'||effect.kind==='camouflage'||effect.kind==='type-shift'||effect.kind==='reflect-type');
 const types=shift?.types??native;
 return pokemon.burnedUp?types.filter(type=>type!=='fire'):types;
}

/** Use the native species matchup unless temporary typing changes its type set. */
export function effectiveTypeMultiplier(type:DamageType, pokemon:PokemonCombatant, species:PokemonSpeciesDefinition, registry:GameDataRegistry):number {
  const types=effectiveDefensivePokemonTypes(pokemon,species.types);
  if(types.length===species.types.length&&types.every((t,i)=>t===species.types[i]))return typeMultiplier(type,species);
  const raw=types.reduce((factor,t)=>{
    const mono=registry.species.find(p=>p.types.length===1&&p.types[0]===t);
    if(!mono)throw Error('No monotype reference for '+t);
    return factor*typeMultiplier(type,mono);
  },1);
  return raw===0?0:Math.max(0.5,Math.min(2,raw));
}

export function hasEffectiveStab(types: readonly ElementalType[], moveType: DamageType): boolean {
  return moveType !== 'typeless' && types.includes(moveType);
}
