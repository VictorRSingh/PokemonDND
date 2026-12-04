import type {EncounterState,PokemonCombatant} from './types';
import type {GameDataRegistry} from '../data/registry';
import {restoreRandom,diceOwner} from './random';
import {resolveDamage} from './resolution';
import {getMoveStats} from './move-power';
import {effectiveScores} from './advanced-modifiers';
import {effectivePokemonTypes} from './effective-types';
import {moveEffectiveness} from './immunity-effects';
import {moveDamageAfterDefense,sportEffectiveness} from './defensive-effects';
import {applyDamage,concentrationDamage,applyVolatile} from './moves/mechanics';
import {substituteOverflow} from './substitute';
import {normalizeConcentration,stopConcentration,withinField} from './concentration';
import {statusRestrictions} from './status-rules';
import {phaseTargetAllowed} from './phase-state';
import {tacticalCover} from './targeting';
export function outrageTurn(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry)return s;
 let next=s;
 const rng=restoreRandom(s.rngState);
 for(const id of ids){
  const actor=next.combatants.find(c=>c.id===id);
  if(actor?.kind!=='pokemon')continue;
  const effect=actor.modifiers?.find(m=>m.kind==='outrage');
  if(!effect)continue;
  const round=next.turn!.round;
  if(round<=(effect.appliedRound??round))continue;
  const species=registry.getSpecies(actor.pokemon.speciesId),definition=registry.getMove('outrage');
  if(!species||!definition)throw Error('Outrage requires registered species and move');
  const reach=['huge','gargantuan'].includes(species.size)?10:5;
  const valid=(p:typeof next.combatants[number]):p is PokemonCombatant=>p.kind==='pokemon'&&p.sideId!==actor.sideId&&p.deployment==='active'&&p.currentHP>0&&phaseTargetAllowed(p,'outrage')&&withinField(next,actor,p,reach)
   &&(!actor.position||!p.position||tacticalCover(next,actor.position,p.position)!=='full');
  const targets=next.combatants.filter(valid);
  const target=targets.find(p=>p.id===effect.targetId)??targets[0];
  let updated=actor;
  if(statusRestrictions(actor).incapacitated||!target){
   updated=applyVolatile(stopConcentration(actor),'confused',actor.id,round,next,registry);
   next={...next,combatants:next.combatants.map(c=>c.id===id?updated:c)};
   continue;
  }
  const defender=registry.getSpecies(target.pokemon.speciesId);if(!defender)throw Error('Unknown Outrage target');
  const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,effectivePokemonTypes(actor,species.types),'dragon');
  const sides=actor.level>=17?12:actor.level>=10?10:actor.level>=5?8:6;
  const count=effect.amount===2?4:2;
  const mult=sportEffectiveness(target,'dragon',moveEffectiveness(next,actor,target,'dragon',defender,registry));
  const damage=diceOwner(actor.name,'Outrage automatic damage',()=>resolveDamage({count,sides,modifier:0},stats.damageBonus,mult,false,rng,{burned:actor.nonvolatile?.kind==='burned',digital:true}));
  const amount=moveDamageAfterDefense(target,damage.amount,'dragon',mult,next);
  const hurt=concentrationDamage(applyDamage(target,amount,true,next,actor.id,'dragon'),substituteOverflow(target,amount),rng,registry,next);
  updated=effect.amount===2?applyVolatile(stopConcentration(actor),'confused',id,round,next,registry):{...actor,modifiers:actor.modifiers?.map(m=>m===effect?{...m,amount:2,targetId:target.id}:m)};
  next=normalizeConcentration({...next,combatants:next.combatants.map(c=>c.id===id?updated:c.id===target.id?hurt:c),turn:{...next.turn!,resources:{...next.turn!.resources,actionAvailable:false}},concentrationEvents:[...(next.concentrationEvents??[]),actor.name+' Outrage round '+(count===4?3:2)+': '+amount+' damage']},next);
 }
 return {...next,rngState:rng.snapshot()};
}
