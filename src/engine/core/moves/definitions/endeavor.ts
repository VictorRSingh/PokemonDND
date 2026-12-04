import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';

export const endeavor:CustomSupportDefinition={
 id:'endeavor',
 rule:{range:30,target:'other',effect:'hp-assignment',offensive:true},
 resolve({context,next,caster,recipient}){
  const save=supportSave(context,'wis','normal');
  caster=recordActivity(caster);
  if(save.success)return {next,caster,recipient,save,message:'Endeavor resisted'};
  // The handbook specifies reduction, so a healthier caster cannot heal the target.
  recipient={...recipient,currentHP:Math.min(recipient.currentHP,caster.currentHP)};
  return {next,caster,recipient,save,message:'Endeavor reduced target HP to '+recipient.currentHP};
 }
};
