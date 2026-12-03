import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';
import {protectedBy} from '../../concentration';
export const cottonSpore:CustomSupportDefinition={id:'cotton-spore',rule:{range:30,target:'enemy',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'con','grass');caster=recordActivity(caster);
 if(!save.success&&!protectedBy(recipient,'mist'))recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='cotton-spore'),{kind:'cotton-spore',expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient,save,message:save.success?'Cotton Spore resisted':'Cotton Spore applied'};
}};