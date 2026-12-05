import type {CustomSupportDefinition} from './custom-support-types';
import {copyStatChanges,swapStatChanges,reverseStatChanges} from '../../stat-transfer';
import {supportSave} from '../mechanics/support-save';
export const statTransferMoves:readonly CustomSupportDefinition[]=[
 {id:'psych-up',rule:{range:40,target:'other'},resolve({next,caster,recipient}){
  caster=copyStatChanges(caster,recipient);return {next,caster,recipient,message:caster.name+' copied '+recipient.name+' stat changes'};
 }},
 {id:'heart-swap',rule:{range:80,target:'other',offensive:true},resolve({context,next,caster,recipient}){
  const save=supportSave(context,'cha','psychic');if(!save.success)[caster,recipient]=swapStatChanges(caster,recipient);
  return {next,caster,recipient,save,message:save.success?recipient.name+' resisted Heart Swap':'Heart Swap exchanged numerical stat changes'};
 }},
 {id:'topsy-turvy',rule:{range:30,target:'other',offensive:true},resolve({context,next,caster,recipient}){
  const save=supportSave(context,'cha','dark');if(!save.success)recipient=reverseStatChanges(recipient);
  return {next,caster,recipient,save,message:save.success?recipient.name+' resisted Topsy-Turvy':recipient.name+' stat changes were reversed'};
 }}
];
