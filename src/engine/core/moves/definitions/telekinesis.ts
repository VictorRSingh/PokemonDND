import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';
import {applyRaisedState} from '../../grounding';

export const telekinesis:CustomSupportDefinition={id:'telekinesis',rule:{range:20,target:'other',effect:'concentration',offensive:true},resolve({context,next,caster,recipient}){
 const {s,actor}=context;
 const save=supportSave(context,'con','normal');
 caster=stopConcentration(recordActivity(caster));
 const expiresRound=s.turn!.round+3;
 if(!save.success){
  caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'telekinesis',sourceId:actor.id,targetId:recipient.id,appliedRound:s.turn!.round,expiresRound,expiresOnTurn:true}]};
  recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>!(['grapple','restrain','raised'].includes(m.kind)&&m.sourceId===actor.id&&m.moveId==='telekinesis')),
   {kind:'grapple',sourceId:actor.id,moveId:'telekinesis',appliedRound:s.turn!.round,expiresRound,expiresOnTurn:true},
   {kind:'restrain',sourceId:actor.id,moveId:'telekinesis',appliedRound:s.turn!.round,expiresRound,expiresOnTurn:true} ]};
  recipient=applyRaisedState(recipient,actor.id,'telekinesis',s.turn!.round,expiresRound);
 }
 next={...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c.id===recipient.id?recipient:c)};
 return {next,caster,recipient,save,message:save.success?recipient.name+' resisted Telekinesis':recipient.name+' is grappled, restrained and raised by Telekinesis'};
}};
