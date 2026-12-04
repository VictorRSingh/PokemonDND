import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';
export const spotlight:CustomSupportDefinition={id:'spotlight',rule:{range:80,target:'other',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'dex','normal');caster=stopConcentration(recordActivity(caster));
 if(!save.success)caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'spotlight',targetId:recipient.id,expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient,save,message:save.success?'Spotlight resisted':'Spotlight illuminated '+recipient.name};
}};