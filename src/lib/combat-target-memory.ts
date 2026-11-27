import type {EncounterState} from '@/engine/core/types';

export type HostileTargetMemory={scope:string;targets:Record<string,string>};
export function isHostileTarget(state:EncounterState,actorId:string,targetId:string){
 const actor=state.combatants.find(candidate=>candidate.id===actorId);
 const target=state.combatants.find(candidate=>candidate.id===targetId);
 return !!actor&&target?.kind==='pokemon'&&target.deployment==='active'&&target.currentHP>0&&target.sideId!==actor.sideId;
}
export function rememberedHostile(memory:HostileTargetMemory,scope:string,state:EncounterState,actorId:string){
 const target=memory.scope===scope?memory.targets[actorId]:undefined;
 return target&&isHostileTarget(state,actorId,target)?target:'';
}
export function reconcileHostileTargets(memory:HostileTargetMemory,scope:string,state:EncounterState){
 if(memory.scope!==scope)return {scope,targets:{}};
 const targets=Object.entries(memory.targets).filter(([actor,target])=>isHostileTarget(state,actor,target));
 return targets.length===Object.keys(memory.targets).length?memory:{scope,targets:Object.fromEntries(targets)};
}
