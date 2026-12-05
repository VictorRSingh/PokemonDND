import type {CustomSupportDefinition} from './custom-support-types';
import type {MoveContext,BattleMoveInput} from '../context';
import type {EncounterState,PokemonCombatant,NonvolatileStatus,VolatileStatus} from '../../types';
import {supportSave} from '../mechanics/support-save';
import {inflictStatus,recover,battlefieldDistance} from '../mechanics';
import {beforeStatusApplication} from '../../move-reactions';
type Condition=NonvolatileStatus|VolatileStatus;
export function psychoShiftSelection(s:EncounterState,actor:PokemonCombatant,target:PokemonCombatant,input:BattleMoveInput){
 const selected=input.targetIds;
 if(selected&&(selected.length!==2||selected[0]!==target.id))throw Error('Choose recipient and one consenting donor');
 const donor=s.combatants.find(c=>c.id===(selected?.[1]??actor.id));
 if(donor?.kind!=='pokemon'||donor.id===target.id||donor.sideId!==actor.sideId||donor.deployment!=='active'||donor.currentHP<=0)throw Error('Choose a living allied status donor');
 // V2 uses team ownership; legacy uses trainer ownership. No implicit cross-player consent.
 const owner=(p:PokemonCombatant)=>p.trainerId??(p as PokemonCombatant&{teamId?:string}).teamId;
 if(donor.id!==actor.id&&(!owner(actor)||owner(donor)!==owner(actor)))throw Error('Psycho Shift requires donor consent from the same roster');
 if(s.rules.battlefield==='grid'&&(!actor.position||!donor.position||battlefieldDistance(actor.position,donor.position)>40))throw Error('Status donor is out of range');
 const effects=[...(donor.nonvolatile?[donor.nonvolatile]:[]),...donor.volatile];
 const chosen=input.buffChoice===undefined&&effects.length===1?effects[0]:effects.find(m=>m.kind===input.buffChoice);
 if(!chosen)throw Error('Choose an existing donor status for Psycho Shift');
 return {donor,condition:chosen.kind as Condition,effect:chosen};
}
export const psychoShift:CustomSupportDefinition={id:'psycho-shift',rule:{range:40,target:'other',offensive:true},resolve({context,next,caster,recipient}){
 const {s,actor,target,input,registry}=context;
 const {donor,condition,effect}=psychoShiftSelection(s,actor,target,input);
 if(donor.id===caster.id&&caster.nonvolatile?.kind!==condition&&!caster.volatile.some(m=>m.kind===condition))return {next,caster,recipient,message:'The selected status ended before Psycho Shift resolved'};
 const save=supportSave(context,'wis','psychic');
 if(save.success)return {next,caster,recipient,save,message:recipient.name+' resisted Psycho Shift'};
 let applied=inflictStatus(recipient,condition,effect.sourceId??donor.id,s,registry);
 if(applied===recipient)return {next,caster,recipient,save,message:recipient.name+' cannot receive '+condition};
 if(input.selectMoveReaction){
  const reaction=beforeStatusApplication(next,actor,recipient,input.selectMoveReaction,'Psycho Shift','psycho-shift');
  next=reaction.state;
  if(reaction.cancelled){
   const current=next.combatants.find(c=>c.id===recipient.id);
   if(current?.kind==='pokemon')recipient={...recipient,pokemon:{...recipient.pokemon,learnedMoves:current.pokemon.learnedMoves}};
   return {next,caster,recipient,save,message:'Psycho Shift status transfer prevented'};
  }
 }
 const status={...effect,sourceId:effect.sourceId??donor.id,appliedRound:s.turn!.round};
 recipient=applied.nonvolatile?.kind===condition?{...applied,nonvolatile:status as NonNullable<PokemonCombatant['nonvolatile']>}:{...applied,volatile:applied.volatile.map(m=>m.kind===condition?status as PokemonCombatant['volatile'][number]:m)};
 const clear=(p:PokemonCombatant)=>({...recover(p,condition),...(condition==='paralyzed'?{paralysisBlocked:false}:{})});
 if(donor.id===caster.id)caster=clear(caster);
 else next={...next,combatants:next.combatants.map(c=>c.id===donor.id?clear(donor):c)};
 return {next,caster,recipient,save,message:donor.name+' transferred '+condition+' to '+recipient.name};
}};
