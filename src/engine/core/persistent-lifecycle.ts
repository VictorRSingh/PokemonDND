import type { EncounterState } from './types';
import { combatModelVersion } from './combat-model';
import { pauseEncounter, resumeEncounter, completeEncounter } from './encounter';
export type LifecycleAction = 'pause'|'resume'|'terminate';
export function canManageEncounter(permissions:{owner:boolean;dm:boolean}, creator:string, user:string, solo:boolean) {
 return permissions.owner || permissions.dm || (solo && creator===user);
}
export function publicEncounter(state:EncounterState) {
 const {rngState:_, ...visible}=state;
 return visible;
}
export function transitionEncounter(state:EncounterState, action:LifecycleAction, expectedVersion:number):EncounterState {
 if(combatModelVersion(state)!==1) throw new Error('Unsupported legacy combat model');
 if(state.version!==expectedVersion) throw new Error('Stale encounter version');
 if(action==='pause') return pauseEncounter(state,expectedVersion);
 if(action==='resume') return resumeEncounter(state,expectedVersion);
 if(action==='terminate') {
  if(state.status==='setup') return {...state,status:'completed',version:state.version+1,result:{kind:'terminated',winner:null}};
  return completeEncounter(state,expectedVersion);
 }
 throw new Error('Invalid lifecycle action');
}
