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

export {typeReplacements};
