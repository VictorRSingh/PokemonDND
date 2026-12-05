import type {CustomSupportDefinition} from './custom-support-types';
import {grantTimed} from '../mechanics/timed-effects';
import {stopConcentration} from '../../concentration';
export const battleFieldMoves:readonly CustomSupportDefinition[]=[
 {id:'ion-deluge',rule:{range:0,target:'self'},resolve({context,next,caster}){
 caster=grantTimed(caster,{kind:'ion-deluge',expiresRound:context.s.turn!.round+1,expiresOnTurn:true});
 return {next,caster,recipient:caster,message:'Ion Deluge changes Normal moves within 50 feet to Electric until your next turn'};
 }},
 {id:'wonder-room',rule:{range:0,target:'self',effect:'concentration'},resolve({context,next,caster}){
 caster=grantTimed(stopConcentration(caster),{kind:'wonder-room',expiresRound:context.s.turn!.round+10,expiresOnTurn:true});
 return {next,caster,recipient:caster,message:'Wonder Room swaps WIS and CON saving throws within 50 feet for up to ten rounds'};
 }}
];
