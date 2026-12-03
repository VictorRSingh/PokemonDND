import type {CustomSupportDefinition} from './custom-support-types';
import {recordActivity} from '../../advanced-modifiers';
import {stopConcentration} from '../../concentration';
export const flowerShield:CustomSupportDefinition={id:'flower-shield',rule:{range:0,target:'self',effect:'timed-buff'},resolve({context,next,caster}){
 const expiresRound=context.s.turn!.round+10;
 const eligible=next.combatants.filter(p=>p.kind==='pokemon'&&p.sideId===caster.sideId&&context.registry.getSpecies(p.pokemon.speciesId)?.types.includes('grass'));
 caster=stopConcentration(recordActivity(caster));
 caster={...caster,modifiers:[...(caster.modifiers??[]),{kind:'flower-shield',expiresRound,expiresOnTurn:true},...eligible.map(p=>({kind:'flower-shield-eligible' as const,targetId:p.id,expiresRound,expiresOnTurn:true}))]};
 return {next,caster,recipient:caster,message:'Flower Shield protects Grass-type allies within 15 feet'};
}};
