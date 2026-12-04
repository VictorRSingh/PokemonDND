import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';
export const naturesMadness:CustomSupportDefinition={id:'natures-madness',rule:{range:40,target:'enemy',effect:'hp-assignment',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'con','fairy');caster=recordActivity(caster);
 if(!save.success)recipient={...recipient,currentHP:Math.max(0,recipient.currentHP-Math.max(1,Math.floor(recipient.currentHP/2)))};
 return {next,caster,recipient,save,message:save.success?"Nature's Madness resisted":"Nature's Madness reduced target HP to "+recipient.currentHP};
}};