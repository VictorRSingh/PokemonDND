import type {GameDataRegistry} from '../data/registry';
import {compiledAreaMoves} from './compiled-area-moves';
import type {AbilityKey,DamageType} from '../data/types';
import type {EncounterState,PokemonCombatant,NonvolatileStatus,VolatileStatus} from './types';
import {areaPreview,tacticalCover} from './targeting';
export type AreaRule={radius:number;type:DamageType;ability?:AbilityKey;dice?:readonly string[];fixed?:number;half?:boolean;cure?:boolean;sleepPool?:boolean;sport?:'mud-sport'|'water-sport';statusOnly?:boolean;status?:NonvolatileStatus|VolatileStatus|'next-attack-disadvantage';margin?:number;doubleMoveMargin?:number;cureBurn?:boolean;sharedType?:boolean;drain?:boolean};
export const areaMoves:Readonly<Record<string,AreaRule>>=compiledAreaMoves;
export function areaTargets(s:EncounterState,actor:PokemonCombatant,rule:AreaRule,registry:GameDataRegistry):PokemonCombatant[]{
 const types=rule.sharedType?registry.getSpecies(actor.pokemon.speciesId)?.types:undefined;
 return s.combatants.filter((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.deployment==='active'&&p.currentHP>0&&
 (rule.cure||rule.sport?p.sideId===actor.sideId:p.id!==actor.id)&&
 (!rule.sharedType||registry.getSpecies(p.pokemon.speciesId)?.types.some(type=>types?.includes(type))===true)&&
 (s.rules.battlefield!=='grid'||!!actor.position&&!!p.position&&areaPreview(actor.position,p.position,rule.radius)&&tacticalCover(s,actor.position,p.position)!=='full')).sort((a,b)=>a.id.localeCompare(b.id));
}
