import type {V2Encounter} from './v2/types';
export type HealthEnrollment={pokemonId:string;trainerId:string;entered:boolean};
/** Only committed participants, never generated opponents, temporary HP or unused reserves. */
export function terminalHealth(state:V2Encounter,enrolled:readonly HealthEnrollment[]){
 if(state.status!=='completed'||!state.result)throw Error('Expected terminal encounter');
 const seen=new Set<string>();
 return enrolled.flatMap(row=>{
  if(!row.entered)return [];
  if(seen.has(row.pokemonId))throw Error('Duplicate health enrollment');
  seen.add(row.pokemonId);
  const actor=state.combatants.find(a=>a.id===row.pokemonId&&a.teamId===row.trainerId&&a.sideId==='side-0');
  if(!actor||!Number.isSafeInteger(actor.maximumHP)||actor.maximumHP<1||!Number.isSafeInteger(actor.currentHP)||actor.currentHP<0||actor.currentHP>actor.maximumHP)throw Error('Invalid terminal health evidence');
  return [{pokemonId:row.pokemonId,trainerId:row.trainerId,hp:actor.currentHP,max:actor.maximumHP}];
 });
}
