import type {Combatant,EncounterState} from './types';
import type {AbilityKey,DamageType} from '../data/types';
export function fieldActive(s:EncounterState|undefined,p:Combatant,kind:'ion-deluge'|'wonder-room'){
 return !!s?.combatants.some(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.modifiers?.some(m=>m.kind===kind)&&(s.rules.battlefield!=='grid'||!!c.position&&!!p.position&&Math.max(Math.abs(c.position.x-p.position.x),Math.abs(c.position.y-p.position.y),Math.abs(c.position.elevation-p.position.elevation))<=50));
}
export function fieldDamageType<T extends DamageType|undefined>(s:EncounterState,p:Combatant,type:T):T| 'electric'{
 return type==='normal'&&fieldActive(s,p,'ion-deluge')?'electric':type;
}
export function fieldSaveAbility(s:EncounterState|undefined,p:Combatant,ability:AbilityKey):AbilityKey{
 return (ability==='wis'||ability==='con')&&fieldActive(s,p,'wonder-room')?(ability==='wis'?'con':'wis'):ability;
}
