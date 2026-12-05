import type {CustomSupportDefinition} from './custom-support-types';
import {stopConcentration} from '../../concentration';
export const doubleTeam:CustomSupportDefinition={id:'double-team',rule:{range:0,target:'self',effect:'concentration'},resolve({context,next,caster}){
 caster=stopConcentration(caster);
 caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'double-team',expiresRound:context.s.turn!.round+10,expiresOnTurn:true}]};
 return {next,caster,recipient:caster,message:caster.name+' created a Double Team image for up to one minute'};
}};
