import type {Combatant,EncounterState} from './types';
import {optionalBonusUsed} from './random';
export type HelpingHandGrant={readonly sourceId:string;readonly grantedTurn:number;readonly expiresRound:number;readonly sides:6|8|10|12};
export function helpingHandKey(p:Combatant,g:HelpingHandGrant){return 'helping-hand:'+p.id+':'+g.sourceId+':'+g.grantedTurn;}
export function helpingHandDie(p:Combatant,s?:EncounterState){
 if(p.kind!=='pokemon'||p.currentHP<=0||p.deployment!=='active'||!p.helpingHand||!s?.turn||p.helpingHand.expiresRound<=s.turn.round)return [];
 const g=p.helpingHand;
 return [{label:'Helping Hand',sides:g.sides,optional:{actorId:p.id,key:helpingHandKey(p,g)}}];
}
export function cleanHelpingHand(s:EncounterState):EncounterState{
 return {...s,combatants:s.combatants.map(p=>{
  if(p.kind!=='pokemon'||!p.helpingHand)return p;
  if(p.currentHP>0&&p.helpingHand.expiresRound>(s.turn?.round??0)&&!optionalBonusUsed(helpingHandKey(p,p.helpingHand)))return p;
  const {helpingHand:_,...rest}=p;return rest;
 })};
}
