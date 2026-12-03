import type {CustomSupportDefinition} from '../definitions/custom-support-types';
import {recordActivity,withoutWorkUp} from '../../advanced-modifiers';
import {recordManualD20,rollD20} from '../../d20';
import {diceOwner} from '../../random';
import {stopConcentration} from '../../concentration';

/** The handbook calls for an unmodified d20, not an attack or damage roll. */
export function instantFaint(id:string,range:number):CustomSupportDefinition{
 return {id,rule:{range,target:'enemy',effect:'instant-faint',offensive:true},
 resolve({context:{actor,target,s,input,rng,definition},next,caster,recipient}){
  caster=recordActivity(caster);
  if(target.level-actor.level>=10)return {next,caster,recipient,message:definition.name+' automatically failed: level difference'};
  const roll=s.rules.rollMode==='manual'?recordManualD20(0,input.manualAttack??[]):diceOwner(actor.name,definition.name+' d20',()=>rollD20(0,rng,{},'digital'));
  if(roll.natural===20)recipient=withoutWorkUp(recordActivity(stopConcentration({...recipient,currentHP:0,temporaryHP:0})));
  return {next,caster,recipient,message:definition.name+' rolled '+roll.natural+(roll.natural===20?': target fainted':': no effect')};
 }};
}
