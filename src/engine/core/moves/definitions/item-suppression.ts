import type {CustomSupportDefinition} from './custom-support-types';
import {supportSave} from '../mechanics/support-save';
import {grantTimed} from '../mechanics/timed-effects';
import {stopConcentration} from '../../concentration';
export const itemSuppressionMoves:readonly CustomSupportDefinition[]=[
 {id:'embargo',rule:{range:30,target:'other',offensive:true},resolve({context,next,caster,recipient}){
 const save=supportSave(context,'wis','dark');
 if(!save.success)recipient=grantTimed(recipient,{kind:'embargo',expiresRound:context.s.turn!.round+10});
 return {next,caster,recipient,save,message:save.success?'Embargo resisted':recipient.name+' cannot benefit from held items or trainer items for 10 rounds'};
 }},
 {id:'magic-room',rule:{range:0,target:'self',effect:'concentration'},resolve({context,next,caster}){
 caster=grantTimed(stopConcentration(caster),{kind:'magic-room',expiresRound:context.s.turn!.round+5,expiresOnTurn:true});
 return {next,caster,recipient:caster,message:'Magic Room suppresses held item effects within 50 feet for up to five rounds'};
 }}
];
