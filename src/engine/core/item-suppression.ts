import type {Combatant,EncounterState,PokemonCombatant} from './types';
export function embargoActive(p:Combatant){return !!p.modifiers?.some(m=>m.kind==='embargo');}
export function heldItemsSuppressed(s:EncounterState,p:Combatant){
 return embargoActive(p)||s.combatants.some(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.modifiers?.some(m=>m.kind==='magic-room')&&(s.rules.battlefield!=='grid'||!!c.position&&!!p.position&&Math.max(Math.abs(c.position.x-p.position.x),Math.abs(c.position.y-p.position.y),Math.abs(c.position.elevation-p.position.elevation))<=50));
}
export function activeHeldItem(s:EncounterState,p:PokemonCombatant){return heldItemsSuppressed(s,p)?undefined:p.pokemon.heldItemId;}
