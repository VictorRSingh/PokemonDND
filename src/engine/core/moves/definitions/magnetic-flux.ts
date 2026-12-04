import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {withinField,linkedConcentration} from '../../concentration';
import {hasPlusMinus} from '../../ability-effects';
import {getProficiencyBonus} from '../../progression';
import {grantTimed} from '../mechanics/timed-effects';
export const magneticFlux:CustomSupportDefinition={id:'magnetic-flux',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 const expiresRound=context.s.turn!.round+1;
 const grant=(p:typeof caster)=>hasPlusMinus(next,p,context.registry)&&withinField(next,caster,p,40)?grantTimed(p,{kind:'magnetic-flux',sourceId:caster.id,amount:getProficiencyBonus(caster.level),expiresRound,expiresOnTurn:true,...(linkedConcentration(next,p.id,'odor-sleuth').length?{suppressAC:true}:{})}):p;
 caster=grant(recordActivity(caster));
 next={...next,combatants:next.combatants.map(p=>p.kind==='pokemon'&&p.id!==caster.id?grant(p):p)};
 return {next,caster,recipient:caster,message:'Magnetic Flux protects eligible creatures within 40 feet'};
}};
