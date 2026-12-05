import type {CustomSupportDefinition} from './custom-support-types';
import {canQuash} from '../../initiative-order';
export const afterYou:CustomSupportDefinition={id:'after-you',rule:{range:50,target:'other'},resolve({context,next,caster,recipient}){
 if(!canQuash(context.s,recipient.id))throw Error('After You requires an upcoming individual turn');
 caster={...caster,afterYouTargetId:recipient.id};
 return {next,caster,recipient,message:recipient.name+' takes its turn immediately'};
}};
