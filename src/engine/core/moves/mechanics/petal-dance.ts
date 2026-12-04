import type {EncounterState,PokemonCombatant} from '../../types';
import {grantTimed} from './timed-effects';
export function petalDanceReady(p:PokemonCombatant,s:EncounterState){
 return s.initiative[s.turn!.slotIndex]?.combatantIds.includes(p.id)&&!!p.modifiers?.some(m=>m.kind==='petal-dance-ready'&&m.expiresRound===s.turn!.round);
}
export function petalDanceAfterUse(p:PokemonCombatant,s:EncounterState){
 const repeat=petalDanceReady(p,s);
 return grantTimed({...p,modifiers:(p.modifiers??[]).filter(m=>m.kind!=='petal-dance-ready')},{kind:repeat?'petal-dance-confuse':'petal-dance-ready',expiresRound:s.turn!.round+(repeat?0:1),expiresOnTurn:true,expiresAtEnd:true});
}
