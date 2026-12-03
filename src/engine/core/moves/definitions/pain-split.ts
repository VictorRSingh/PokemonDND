import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';

export const painSplit:CustomSupportDefinition={
 id:'pain-split',
 rule:{range:30,target:'other',effect:'hp-assignment',offensive:true},
 resolve({context,next,caster,recipient}){
  const save=supportSave(context,'con','normal');
  caster=recordActivity(caster);
  if(save.success)return {next,caster,recipient,save,message:'Pain Split resisted'};
  // HP assignment is not damage: temporary HP and damage-triggered effects are untouched.
  const average=Math.floor((caster.currentHP+recipient.currentHP)/2);
  caster={...caster,currentHP:Math.min(caster.maximumHP,average)};
  recipient={...recipient,currentHP:Math.min(recipient.maximumHP,average)};
  return {next,caster,recipient,save,message:'Pain Split set HP to '+caster.currentHP+' and '+recipient.currentHP};
 }
};
