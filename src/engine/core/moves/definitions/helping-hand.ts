import type {CustomSupportDefinition} from './custom-support-types';
import {helpingHandDie} from '../../helping-hand';
export const helpingHand:CustomSupportDefinition={id:'helping-hand',rule:{range:60,target:'ally'},resolve({context,next,caster,recipient}){
 if(caster.id===recipient.id||caster.sideId!==recipient.sideId)throw Error('Helping Hand requires another ally');
 if(helpingHandDie(recipient,context.s).length)throw Error('Ally already has a Helping Hand die');
 const sides=caster.level>=17?12:caster.level>=10?10:caster.level>=5?8:6;
 recipient={...recipient,helpingHand:{sourceId:caster.id,grantedTurn:context.s.turnNumber??1,expiresRound:context.s.turn!.round+100,sides}};
 return {next,caster,recipient,message:recipient.name+' received one optional Helping Hand d'+sides+' for 10 minutes'};
}};
