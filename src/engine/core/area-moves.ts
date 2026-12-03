import {compiledAreaMoves} from './compiled-area-moves';
import type {AbilityKey,DamageType} from '../data/types';
import type {Combatant,EncounterState,PokemonCombatant,NonvolatileStatus,VolatileStatus} from './types';
import {areaPreview,tacticalCover} from './targeting';
export type AreaRule={radius:number;type:DamageType;ability?:AbilityKey;dice?:readonly string[];fixed?:number;half?:boolean;cure?:boolean;statusOnly?:boolean;status?:NonvolatileStatus|VolatileStatus|'next-attack-disadvantage';margin?:number};
export const areaMoves:Readonly<Record<string,AreaRule>>=compiledAreaMoves;
export function areaTargets(s:EncounterState,actor:Combatant,rule:AreaRule):PokemonCombatant[]{
 return s.combatants.filter((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.deployment==='active'&&p.currentHP>0&&
 (rule.cure?p.sideId===actor.sideId:p.id!==actor.id)&&
 (s.rules.battlefield!=='grid'||!!actor.position&&!!p.position&&areaPreview(actor.position,p.position,rule.radius)&&tacticalCover(s,actor.position,p.position)!=='full')).sort((a,b)=>a.id.localeCompare(b.id));
}
