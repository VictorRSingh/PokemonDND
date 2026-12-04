import type {EncounterState,InitiativeSlot} from './types';
export interface InitiativeReversal {readonly round:number;readonly reversed:boolean}
export function orderForRound(slots:readonly InitiativeSlot[],state:Pick<EncounterState,'initiativeReversal'>,round:number):InitiativeSlot[]{
 const ordered=[...slots].sort((a,b)=>b.initiative-a.initiative||(a.id<b.id?-1:a.id>b.id?1:0));
 return state.initiativeReversal?.reversed&&state.initiativeReversal.round<=round?ordered.reverse():ordered;
}
export function scheduleTrickRoom(state:EncounterState):EncounterState{
 return {...state,initiativeReversal:{round:state.turn!.round+1,reversed:!state.initiativeReversal?.reversed}};
}
export function canQuash(state:EncounterState,targetId:string):boolean{
 const turn=state.turn;
 return !!turn&&state.rules.initiative==='individual'&&state.initiative.findIndex(slot=>slot.combatantIds.includes(targetId))>turn.slotIndex;
}
export function quashTurn(state:EncounterState,targetId:string):EncounterState{
 if(!canQuash(state,targetId))return state;
 const slot=state.initiative.find(s=>s.combatantIds.includes(targetId))!;
 return {...state,initiative:[...state.initiative.filter(s=>s!==slot),slot],initiativeQuashRound:state.turn!.round};
}
