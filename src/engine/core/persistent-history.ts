import type {EncounterState} from './types';
import {summarizeEncounter} from './encounter-history';
export function authoritativeSummary(state:Pick<EncounterState,'status'|'result'|'combatants'>,round:number,events:readonly {kind:string;details:unknown}[]){
 const log=events.map(e=>{const d=e.details;if(d&&typeof d==='object'&&'message' in d&&typeof d.message==='string')return d.message;return e.kind;});
 return summarizeEncounter(state,round,log);
}
