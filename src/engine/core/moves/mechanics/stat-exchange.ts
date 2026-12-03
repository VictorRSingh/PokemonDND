import type {CustomSupportDefinition} from '../definitions/custom-support-types';
import {supportSave} from './support-save';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';
import {effectiveAC,effectiveSpeed} from '../../defensive-effects';
import {grantTimed} from './timed-effects';
export function statExchange(id:'guard-split'|'guard-swap'|'speed-swap',range:number):CustomSupportDefinition{
 return {id,rule:{range,target:'other',effect:'timed-buff',offensive:true},resolve({context,next,caster,recipient}){
  const {s}=context,save=supportSave(context,'cha','psychic');caster=stopConcentration(recordActivity(caster));
  if(save.success)return {next,caster,recipient,save,message:context.definition.name+' resisted'};
  const round=s.turn!.round+10,sourceId=caster.id;
  const a=id==='speed-swap'?effectiveSpeed(caster,'walking',s):effectiveAC(caster,s),b=id==='speed-swap'?effectiveSpeed(recipient,'walking',s):effectiveAC(recipient,s);
  caster=grantTimed(caster,{kind:id,targetId:recipient.id,amount:id==='guard-split'?Math.floor((a+b)/2)-a:b-a,expiresRound:round,expiresOnTurn:true});
  if(id!=='guard-split')recipient=grantTimed(recipient,{kind:id==='guard-swap'?'guard-swap-target':'speed-swap-target',sourceId,amount:a-b,expiresRound:round,expiresOnTurn:true});
  return {next,caster,recipient,save,message:context.definition.name+' modified '+(id==='speed-swap'?'walking speed':'armor class')};
 }};
}