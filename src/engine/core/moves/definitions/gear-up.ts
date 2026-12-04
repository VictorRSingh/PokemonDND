import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration,withinField} from '../../concentration';
import {hasPlusMinus} from '../../ability-effects';
export const gearUp:CustomSupportDefinition={id:'gear-up',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 const expiresRound=context.s.turn!.round+10;
 const recipients=next.combatants.filter(p=>p.kind==='pokemon'&&p.sideId===caster.sideId&&hasPlusMinus(next,p,context.registry)&&withinField(next,caster,p,30));
 caster=stopConcentration(recordActivity(caster));
 caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'gear-up',expiresRound,expiresOnTurn:true},...recipients.map(p=>({kind:'gear-up-eligible' as const,targetId:p.id,expiresRound,expiresOnTurn:true}))]};
 return {next,caster,recipient:caster,message:'Gear Up granted attack advantage to '+recipients.length+' eligible allies'};
}};
