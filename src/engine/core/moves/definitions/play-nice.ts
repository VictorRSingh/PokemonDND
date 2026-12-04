import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {recordActivity} from '../../advanced-modifiers';
import {throughNextTurn} from '../mechanics/timed-effects';
import {protectedBy} from '../../concentration';
export const playNice:CustomSupportDefinition={id:'play-nice',rule:{range:30,target:'enemy',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'cha','normal');caster=recordActivity(caster);
 if(!save.success&&!protectedBy(recipient,'mist'))recipient=throughNextTurn(recipient,context.s,'play-nice',{sourceId:caster.id});
 return {next,caster,recipient,save,message:save.success?'Play Nice resisted':'Play Nice hindered target'};
}};