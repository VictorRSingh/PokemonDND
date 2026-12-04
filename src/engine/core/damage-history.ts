import type {EncounterState,PokemonCombatant} from './types';
import type {DamageType,ElementalType} from '../data/types';
import {ELEMENTAL_TYPES} from '../data/types';
import type {GameDataRegistry} from '../data/registry';
import {typeMultiplier} from './resolution';

export type DamageHistoryRule='same-round'|'since-last-turn'|'previous-turn'|'last-attack-missed';
export interface DamageHistory {
 readonly round:number;
 readonly attackTypes?:Readonly<Partial<Record<ElementalType,number>>>;
 readonly sources:readonly {id:string;turn:number;previousTurn?:number}[];
}
type TurnContext=Pick<EncounterState,'turn'|'turnNumber'>;

export function recordDamage(target:PokemonCombatant,state:TurnContext,sourceId?:string,attackType?:DamageType):PokemonCombatant{
 if(!state.turn)return target;
 const turn=state.turnNumber??1;
 const sources=target.damageHistory?.sources??[];
 const previous=sources.find(source=>source.id===sourceId);
 const recent=sourceId&&previous?.turn!==turn
  ?[...sources.filter(source=>source.id!==sourceId),{id:sourceId,turn,...(previous?{previousTurn:previous.turn}:{})}]
  :sources;
 const old=target.damageHistory?.attackTypes;
 const attackTypes=attackType&&attackType!=='typeless'&&sourceId&&sourceId!==target.id?{...old,[attackType]:turn}:old;
 return {...target,damageHistory:{round:state.turn.round,sources:recent,...(attackTypes?{attackTypes}:{})}};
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

/** Only damage from actual attacks since the recipient last finished a turn qualifies. */
export function conversionTwoChoices(actor:PokemonCombatant,registry:GameDataRegistry):ElementalType[]{
 const types=ELEMENTAL_TYPES.filter(t=>(actor.damageHistory?.attackTypes?.[t]??0)>(actor.lastFinishedTurn??0));
 return ELEMENTAL_TYPES.filter(type=>{
  const mono=registry.species.find(p=>p.types.length===1&&p.types[0]===type);
  return !!mono&&types.some(t=>typeMultiplier(t,mono)<1);
 });
}
