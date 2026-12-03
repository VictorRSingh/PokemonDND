import type {EncounterState,PokemonCombatant} from './types';

export type DamageHistoryRule='same-round'|'since-last-turn'|'previous-turn'|'last-attack-missed';
export interface DamageHistory {
 readonly round:number;
 readonly sources:readonly {id:string;turn:number;previousTurn?:number}[];
}
type TurnContext=Pick<EncounterState,'turn'|'turnNumber'>;

export function recordDamage(target:PokemonCombatant,state:TurnContext,sourceId?:string):PokemonCombatant{
 if(!state.turn)return target;
 const turn=state.turnNumber??1;
 const sources=target.damageHistory?.sources??[];
 const previous=sources.find(source=>source.id===sourceId);
 const recent=sourceId&&previous?.turn!==turn
  ?[...sources.filter(source=>source.id!==sourceId),{id:sourceId,turn,...(previous?{previousTurn:previous.turn}:{})}]
  :sources;
 return {...target,damageHistory:{round:state.turn.round,sources:recent}};
}

export function damageHistoryApplies(state:EncounterState,actor:PokemonCombatant,target:PokemonCombatant,rule:DamageHistoryRule){
 if(rule==='last-attack-missed')return actor.lastAttackHit===false;
 if(rule==='same-round')return target.damageHistory!==undefined&&target.damageHistory.round===state.turn?.round;
 const source=actor.damageHistory?.sources.find(entry=>entry.id===target.id);
 if(!source)return false;
 if(rule==='since-last-turn')return source.turn>(actor.lastFinishedTurn??0);
 if(!state.turn||!state.initiative[state.turn.slotIndex]?.combatantIds.includes(actor.id))return false;
 const previous=(state.turnNumber??1)-1;
 return source.turn===previous||source.previousTurn===previous;
}
