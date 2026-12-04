import type {EncounterState,PokemonCombatant} from './types';
export interface LastMove {readonly moveId:string;readonly turn:number;readonly order:number}
export interface LastActionMove extends LastMove {readonly targetId:string}
export const copyingMoveIds=['copycat','mirror-move'] as const;
export function recordLastMove(s:EncounterState,actorId:string,moveId:string,targetId?:string):EncounterState{
 const order=1+Math.max(0,...s.combatants.map(c=>c.kind==='pokemon'?c.lastMove?.order??0:0));
 return {...s,combatants:s.combatants.map(c=>c.id===actorId&&c.kind==='pokemon'?{...c,lastMove:{moveId,turn:s.turnNumber??1,order},...(targetId?{lastActionMove:{moveId,turn:s.turnNumber??1,order,targetId}}:{})}:c)};
}
export function copiedMove(s:EncounterState,actor:PokemonCombatant,target:PokemonCombatant,moveId:string){
 const history=moveId==='mirror-move'?target.lastMove:s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.id!==actor.id&&!!c.lastMove).sort((a,b)=>b.lastMove!.order-a.lastMove!.order)[0]?.lastMove;
 if(!history||moveId==='mirror-move'&&history.turn<=(actor.lastFinishedTurn??0))throw Error('No eligible move in history');
 if(['copycat','mirror-move','mimic','sketch','metronome','nature-power','sleep-talk','assist','me-first','instruct','struggle'].includes(history.moveId))throw Error('Cannot recursively copy this move');
 return history.moveId;
}
