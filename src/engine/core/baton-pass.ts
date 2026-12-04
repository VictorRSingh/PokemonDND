import type {PokemonCombatant} from './types';
import {statDeltaFor} from './stat-transfer';
import {concentrationMoves} from './concentration';
import {restoreMimic} from './mimic';
type Modifier=NonNullable<PokemonCombatant['modifiers']>[number];
// Transfer independent effects; effects with their own target, source or move slots
// require a separate ownership-transfer implementation.
export function batonPass<T extends PokemonCombatant>(outgoing:T,incoming:T,round:number):[T,T]{
 const actor=restoreMimic(outgoing);
 const transfers=(actor.modifiers??[]).filter(m=>!m.targetId&&(!m.sourceId||m.sourceId===actor.id)&&m.kind!=='mimic'&&m.kind!=='stat-transfer'&&(
  !!statDeltaFor(actor,m)||concentrationMoves.some(kind=>kind===m.kind)||['substitute','focus-energy','next-attack-bonus','next-attack-advantage','next-attack-disadvantage','next-offense-penalty','prone','double-team','aqua-ring','wish','mist','safeguard','ingrain','laser-focus','barrier','meditate','charge'].includes(m.kind)));
 const moved:Modifier[]=transfers.map(m=>({...m,...(m.sourceId===actor.id?{sourceId:incoming.id}:{}),...(m.kind==='substitute'?{amount:Math.min(m.amount??0,Math.floor(incoming.maximumHP/4))}:{})})).filter(m=>m.kind!=='substitute'||(m.amount??0)>0);
 const transferredStats=(actor.modifiers??[]).filter(m=>m.kind==='stat-transfer'&&!m.sourceId&&!m.targetId);
 const all=[...moved,...transferredStats],hasConcentration=all.some(m=>concentrationMoves.some(k=>k===m.kind));
 const existing=(incoming.modifiers??[]).filter(m=>!all.some(x=>x.kind===m.kind)&&(!hasConcentration||!concentrationMoves.some(k=>k===m.kind)&&m.kind!=='move-charge'));
 const left={...actor,nonvolatile:undefined,volatile:[],modifiers:actor.modifiers?.filter(m=>!transfers.includes(m)&&!transferredStats.includes(m)),substituteAttempted:actor.substituteAttempted};
 const arrived={...incoming,nonvolatile:actor.nonvolatile??incoming.nonvolatile,volatile:[...incoming.volatile.filter(m=>!actor.volatile.some(n=>n.kind===m.kind)),...actor.volatile.map(m=>({...m,appliedRound:Math.min(round,m.appliedRound)}))],modifiers:[...existing,...all],...(all.some(m=>m.kind==='substitute')?{substituteAttempted:true}:{})};
 return [left,arrived];
}
