import {conversionTwoChoices} from '../../damage-history';
import { supportSave } from '../mechanics/support-save';
import { stopConcentration } from '../../concentration';
import { effectivePokemonTypes } from '../../effective-types';
import type { CustomSupportDefinition } from './custom-support-types';

const replacement: Readonly<Record<string, {type:'grass'|'water'|'ghost';ability:'con'|'cha';rounds:number;range:number}>> = {
 'forests-curse':{type:'grass',ability:'con',rounds:3,range:30},
 'soak':{type:'water',ability:'con',rounds:3,range:50},
 'trick-or-treat':{type:'ghost',ability:'cha',rounds:3,range:30},
};

const typeReplacements: CustomSupportDefinition[] = Object.entries(replacement).map(([id,rule])=>({
 id,
 rule:{range:rule.range,target:'other',effect:'effective-type'},
 resolve({context,next,caster,recipient}){
  const {s,actor,definition}=context;
  const save=supportSave(context,rule.ability,'typeless');
  const success=save.success;
  if(!success)recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(effect=>effect.kind!=='type-shift'),{kind:'type-shift',types:[rule.type],sourceId:actor.id,moveId:id,expiresRound:s.turn!.round+rule.rounds,expiresOnTurn:true}]};
  const updated={...next,rngState:context.rng.snapshot(),combatants:next.combatants.map(c=>c.id===recipient.id?recipient:c.id===caster.id?caster:c)};
  return {next:updated,caster,recipient,message:success?recipient.name+' resisted '+definition.name:recipient.name+' became '+rule.type+' for '+rule.rounds+' rounds',save};
 }
}));

typeReplacements.push({id:'conversion',rule:{range:0,target:'self',effect:'effective-type'},resolve({context,next,caster}){
 const {s,actor,registry}=context,chosen=context.input.defensiveTypeChoice;
 const known=!!chosen&&actor.pokemon.learnedMoves.some(move=>{const typing=registry.getMove(move.moveId)?.typing;return typing?.kind==='fixed'&&typing.type===chosen;});
 if(!known)throw Error('Choose a type from a known move');
 caster={...caster,modifiers:[...(caster.modifiers??[]).filter(effect=>effect.kind!=='defensive-type-shift'),{kind:'defensive-type-shift',types:[chosen],sourceId:actor.id,moveId:'conversion',expiresRound:s.turn!.round+1,expiresOnTurn:true}]};
 return {next:{...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)},caster,recipient:caster,message:caster.name+' adopted '+chosen+' defensive typing until its next turn'};
}});

typeReplacements.push({id:'camouflage',rule:{range:0,target:'self',effect:'effective-type'},resolve({context,next,caster}){
 const {s,actor}=context,chosen=context.input.defensiveTypeChoice;
 if(!chosen)throw Error('Choose a defensive type for Camouflage');
 caster=stopConcentration(caster);
 caster={...caster,modifiers:[...(caster.modifiers??[]).filter(effect=>effect.kind!=='defensive-type-shift'),{kind:'camouflage',types:[chosen],sourceId:actor.id,moveId:'camouflage',expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
 return {next:{...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)},caster,recipient:caster,message:caster.name+' adopted '+chosen+' defensive typing for up to 10 rounds of concentration'};
}});

typeReplacements.push({
 id:'reflect-type',rule:{range:40,target:'other',effect:'effective-type'},
 resolve({context,next,caster,recipient}){
  const {s,actor,definition}=context;
  const types=effectivePokemonTypes(recipient,context.defender.types);
  caster=stopConcentration(caster);
  caster={...caster,modifiers:[...(caster.modifiers??[]).filter(effect=>effect.kind!=='type-shift'&&effect.kind!=='reflect-type'),{kind:'reflect-type',types:[...types],expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
  return {next:{...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)},caster,recipient,message:caster.name+' copied '+recipient.name+' typing for 10 rounds'};
 }
});

for (const id of ['entrainment','role-play','skill-swap'] as const) {
 typeReplacements.push({id,rule:{range:id==='entrainment'?60:50,target:'other',effect:'effective-ability'},resolve({context,next,caster,recipient}){
  const {s,actor,definition}=context;
  const save=supportSave(context,'wis','typeless');
  if(!save.success){
   const casterAbility=caster.pokemon.abilityId, recipientAbility=recipient.pokemon.abilityId;
   if(!casterAbility||!recipientAbility)throw Error('Both Pokémon need a selected ability');
   const shifted=(pokemon:typeof caster,abilityId:string)=>({...pokemon,modifiers:[...(pokemon.modifiers??[]).filter(m=>m.kind!=='ability-shift'),{kind:'ability-shift' as const,abilityId,sourceId:actor.id,moveId:id,expiresRound:s.turn!.round+10,expiresOnTurn:true}]});
   if(id==='entrainment')recipient=shifted(recipient,casterAbility);
   else if(id==='role-play')caster=shifted(caster,recipientAbility);
   else {caster=shifted(caster,recipientAbility);recipient=shifted(recipient,casterAbility);}
  }
  const changed=id==='role-play'?caster.name:id==='entrainment'?recipient.name:caster.name+' and '+recipient.name;
  return {next:{...next,rngState:context.rng.snapshot(),combatants:next.combatants.map(c=>c.id===caster.id?caster:c.id===recipient.id?recipient:c)},caster,recipient,message:save.success?recipient.name+' resisted '+definition.name:changed+' had abilities changed for 10 rounds',save};
 }});
}

typeReplacements.push({id:'conversion-2',rule:{range:0,target:'self',effect:'effective-type'},resolve({context,next,caster}){
 const chosen=context.input.defensiveTypeChoice;
 if(!chosen||!conversionTwoChoices(context.actor,context.registry).includes(chosen))throw Error('Choose a type resistant or immune to an attack that damaged you since your last turn');
 caster={...caster,modifiers:[...(caster.modifiers??[]).filter(m=>m.moveId!=='conversion-2'),{kind:'type-shift',types:[chosen],moveId:'conversion-2',sourceId:caster.id,expiresRound:context.s.turn!.round+1,expiresOnTurn:true}]};
 return {next,caster,recipient:caster,message:caster.name+' changed to '+chosen+' until its next turn'};
}});
export {typeReplacements};
