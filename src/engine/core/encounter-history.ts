import type {EncounterState} from './types';
export function summarizeEncounter(state:Pick<EncounterState,'status'|'result'|'combatants'>,round:number,log:readonly string[]) {
 if(state.status!=='completed'||!state.result||!Number.isSafeInteger(round)||round<1)throw new Error('Encounter is not complete');
 return {round,result:state.result,participants:state.combatants.map(c=>({id:c.id,name:c.name,sideId:c.sideId,currentHP:c.currentHP,maximumHP:c.maximumHP})),log:log.slice(-500).map(x=>x.slice(0,500))};
}
