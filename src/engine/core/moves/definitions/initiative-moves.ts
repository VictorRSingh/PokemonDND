import {canQuash,quashTurn,scheduleTrickRoom} from '../../initiative-order';
import {supportSave} from '../mechanics/support-save';
import type {CustomSupportDefinition} from './custom-support-types';
export const initiativeMoves:readonly CustomSupportDefinition[]=[
 {id:'trick-room',rule:{range:0,target:'self'},resolve({next,caster}){
  next=scheduleTrickRoom(next);
  return {next,caster,recipient:caster,message:'Trick Room changes initiative order starting next round'};
 }},
 {id:'quash',rule:{range:30,target:'other',offensive:true},resolve({context,next,caster,recipient}){
  if(!canQuash(next,recipient.id))return {next,caster,recipient,message:recipient.name+' is unaffected: no upcoming individual turn this round'};
  const save=supportSave(context,'wis','dark');
  if(!save.success)next=quashTurn(next,recipient.id);
  return {next,caster,recipient,save,message:save.success?recipient.name+' resisted Quash':recipient.name+' moves to the end of this round’s initiative'};
 }}
];
