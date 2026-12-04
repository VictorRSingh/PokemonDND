import type {Combatant,PokemonCombatant} from './types';
import type {ElementalType} from '../data/types';
export interface TransformOriginal {
 readonly speciesId:string;
 readonly abilityScores:PokemonCombatant['abilityScores'];
 readonly pokemonAbilityScores:PokemonCombatant['pokemon']['abilityScores'];
 readonly speed:PokemonCombatant['speed'];
 readonly abilityId:PokemonCombatant['pokemon']['abilityId'];
 readonly learnedMoves:PokemonCombatant['pokemon']['learnedMoves'];
 readonly burnedUp:PokemonCombatant['burnedUp'];
}
export function controlRating(level:number){return level>=17?15:level>=14?14:level>=11?12:level>=8?10:level>=6?8:level>=3?5:2}
export function restoreTransform<T extends Combatant>(p:T):T{
 if(p.kind!=='pokemon'||!p.transformOriginal)return p;
 const {transformOriginal:o,...rest}=p;
 return {...rest,abilityScores:o.abilityScores,speed:o.speed,burnedUp:o.burnedUp,pokemon:{...p.pokemon,speciesId:o.speciesId,abilityScores:o.pokemonAbilityScores,abilityId:o.abilityId,learnedMoves:o.learnedMoves},modifiers:p.modifiers?.filter(m=>m.kind!=='transform')} as unknown as T;
}
export function cleanupTransform<T extends Combatant>(p:T):T{
 return p.kind==='pokemon'&&p.transformOriginal&&!p.modifiers?.some(m=>m.kind==='transform')?restoreTransform(p):p;
}
