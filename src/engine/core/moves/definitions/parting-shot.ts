import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {throughNextTurn} from '../mechanics/timed-effects';
export const partingShot:CustomSupportDefinition={id:'parting-shot',rule:{range:50,target:'other',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'wis','dark');
 if(!save.success)recipient=throughNextTurn(recipient,context.s,'parting-shot');
 caster={...caster,moveSwitchRequest:{targetId:caster.id,kind:'self'}};
 return {next,caster,recipient,save,message:save.success?'Parting Shot resisted; user must switch':'Parting Shot halves damage through target’s next turn; user must switch'};
}};
