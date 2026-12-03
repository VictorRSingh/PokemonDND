import type {CustomSupportDefinition} from './custom-support-types';
import {stopConcentration} from '../../concentration';
import {recordActivity} from '../../advanced-modifiers';
export const magnetRise:CustomSupportDefinition={id:'magnet-rise',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 caster=stopConcentration(recordActivity(caster));caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'magnet-rise',expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient:caster,message:'Magnet Rise granted ground immunity'};
}};