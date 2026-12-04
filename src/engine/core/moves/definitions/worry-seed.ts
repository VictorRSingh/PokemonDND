import { supportSave } from '../mechanics/support-save';
import type { CustomSupportDefinition } from './custom-support-types';

export const worrySeed: CustomSupportDefinition = {
 id:'worry-seed',rule:{range:30,target:'other',effect:'effective-ability'},
 resolve({context,next,caster,recipient}){
  const {s,actor}=context;
  const ability='con' as const;
  const save=supportSave(context,ability,'typeless');
  const success=save.success;
  if(!success)recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(effect=>effect.kind!=='ability-shift'),{kind:'ability-shift',abilityId:'insomnia',sourceId:actor.id,moveId:'worry-seed',expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
  return {next:{...next,rngState:context.rng.snapshot(),combatants:next.combatants.map(c=>c.id===recipient.id?recipient:c.id===caster.id?caster:c)},caster,recipient,message:success?recipient.name+' resisted Worry Seed':recipient.name+' gained Insomnia for 10 rounds',save};
 }
};
