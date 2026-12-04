import {supportSave} from '../mechanics/support-save';
import type {CustomSupportDefinition} from './custom-support-types';
export const simpleBeam:CustomSupportDefinition={id:'simple-beam',rule:{range:80,target:'other',effect:'effective-ability',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'wis','normal');
 if(!save.success)recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='ability-shift'),{kind:'ability-shift',abilityId:'simple',sourceId:caster.id,moveId:'simple-beam',expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient,save,message:save.success?recipient.name+' resisted Simple Beam':recipient.name+' gained Simple for 10 rounds'};
}};
