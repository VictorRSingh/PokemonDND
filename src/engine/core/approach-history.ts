import type {Combatant,EncounterState,PokemonCombatant,Position} from './types';

const chargeMoves=new Set(['horn-attack','megahorn']);
const distance=(a:Position,b:Position)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.elevation-b.elevation));

/** Record only actual voluntary progress toward each currently deployed opponent.
 * Retreating offsets approach; difficult terrain costs do not inflate distance.
 */
export function recordApproach<T extends Combatant>(state:EncounterState,actor:T,destination:Position):T{
 if(actor.kind!=='pokemon'||!actor.position||!state.turn||!actor.pokemon.learnedMoves.some(m=>chargeMoves.has(m.moveId)))return {...actor,position:{...destination}};
 const round=state.turn.round;
 const previous=(actor.modifiers??[]).filter(m=>m.kind==='horn-approach'&&m.appliedRound===round);
 const changes=state.combatants.flatMap(target=>{
  if(target.kind!=='pokemon'||target.sideId===actor.sideId||target.deployment!=='active'||target.currentHP<=0||!target.position)return [];
  const delta=distance(actor.position!,target.position)-distance(destination,target.position);
  const old=previous.find(m=>m.targetId===target.id)?.amount??0;
  const amount=old+delta;
  return amount?[{kind:'horn-approach' as const,targetId:target.id,amount,appliedRound:round,expiresRound:round,expiresOnTurn:true,expiresAtEnd:true}]:[];
 });
 return {...actor,position:{...destination},...(changes.length||previous.length?{modifiers:[...(actor.modifiers??[]).filter(m=>m.kind!=='horn-approach'),...changes]}:{})};
}
export function approachedTarget(state:EncounterState,actor:PokemonCombatant,targetId:string,feet:number){
 return !!state.turn&&state.initiative[state.turn.slotIndex]?.combatantIds.includes(actor.id)&&
  (actor.modifiers?.find(m=>m.kind==='horn-approach'&&m.targetId===targetId&&m.appliedRound===state.turn!.round)?.amount??0)>=feet;
}
