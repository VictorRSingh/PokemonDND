import type {EncounterState,PokemonCombatant,Position} from './types';
import type {GameDataRegistry} from '../data/registry';
import type {RandomSource} from './random';
import {diceOwner} from './random';
import {rollD20} from './d20';
import {getAbilityModifier} from './ability-scores';
import {getProficiencyBonus} from './progression';
import {effectiveScores,saveBoost} from './advanced-modifiers';
import {concentrationAdvantage,concentrationRollDice,concentrating,withinField} from './concentration';
import {fieldSaveAbility} from './battle-fields';
import {statusDisadvantages} from './status-rules';
import {moveEffectiveness} from './immunity-effects';
import {moveDamageAfterDefense,sportEffectiveness} from './defensive-effects';
import {environmentMultiplier} from './environment';
import {applyDamage,concentrationDamage} from './moves/mechanics';
import {substituteOverflow} from './substitute';
import {areaContains} from './area-moves';
import {phaseTargetAllowed} from './phase-state';
export function dragonSplash(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,origin:Position|undefined,moveId:'dragon-ascent'|'dragon-hammer',subtotal:number,dc:number,rng:RandomSource,registry:GameDataRegistry){
 let next=state;
 const events=[...(state.concentrationEvents??[])];
 for(const old of state.combatants){
  if(old.kind!=='pokemon'||old.id===source.id||old.id===target.id||old.deployment!=='active'||old.currentHP<=0||!phaseTargetAllowed(old,moveId))continue;
  const inRange=moveId==='dragon-ascent'?withinField(state,target,old,10):state.rules.battlefield!=='grid'||!!origin&&!!target.position&&!!old.position&&areaContains(origin,target.position,old.position,{radius:25,lineWidth:5,type:'dragon'});
  if(!inRange)continue;
  const species=registry.getSpecies(old.pokemon.speciesId);if(!species)throw Error('Unknown species');
  const ability=fieldSaveAbility(next,old,'dex');
  const bonus=getAbilityModifier(effectiveScores(old)[ability])+(species.savingThrows.includes(ability)?getProficiencyBonus(old.level)*(concentrating(old,'meditate')?2:1):0)+saveBoost(old);
  const save=diceOwner(old.name,moveId+' '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(old,'save'),disadvantage:statusDisadvantages(old,'save',ability),bonusDice:concentrationRollDice(old,'save',next)},'digital'));
  const success=save.total>=dc,type=moveId==='dragon-ascent'?'flying':'dragon';
  // Dragon Ascent intentionally follows the handbook's unusual success/full, failure/half rule.
  const factor=moveId==='dragon-ascent'?(success?1:0.5):(success?0:1);
  const mult=sportEffectiveness(old,type,moveEffectiveness(next,source,old,type,species,registry));
  const amount=moveDamageAfterDefense(old,Math.floor(Math.floor(subtotal*factor)*mult*environmentMultiplier(next,source,old,type,registry)),type,mult,next);
  const hurt=concentrationDamage(applyDamage(old,amount,true,next,source.id,type),substituteOverflow(old,amount),rng,registry,next);
  next={...next,combatants:next.combatants.map(c=>c.id===old.id?hurt:c)};
  events.push(old.name+' '+moveId+' '+ability.toUpperCase()+' '+save.total+' vs '+dc+', '+amount+' splash damage');
 }
 return {...next,concentrationEvents:events};
}
