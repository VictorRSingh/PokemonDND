import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
export const destinyBond:CustomSupportDefinition={id:'destiny-bond',rule:{range:100,target:'other',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'wis','ghost');
 if(!save.success)caster={...caster,modifiers:[...(caster.modifiers??[]).filter(m=>m.kind!=='destiny-bond'||m.targetId!==recipient.id),{kind:'destiny-bond',targetId:recipient.id,expiresRound:Number.MAX_SAFE_INTEGER}]};
 return {next,caster,recipient,save,message:save.success?recipient.name+' resisted Destiny Bond':caster.name+' bonded with '+recipient.name+' for the encounter'};
}};
