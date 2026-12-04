import type {CustomSupportDefinition} from './custom-support-types';
import {stopConcentration} from '../../concentration';
import {recordActivity} from '../../advanced-modifiers';
export const laserFocus:CustomSupportDefinition={id:'laser-focus',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 caster=stopConcentration(recordActivity(caster));
 caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'laser-focus',expiresRound:context.s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true}]};
 return {next,caster,recipient:caster,message:'Laser Focus prepared a critical attack'};
}};