import {fieldSaveAbility} from '../../battle-fields';
import type {CustomSupportDefinition} from './custom-support-types';
import {effectiveScores} from '../../advanced-modifiers';
import {stopConcentration,concentrationAdvantage,concentrationRollDice,linkedSaveAdvantage} from '../../concentration';
import {effectivePokemonTypes} from '../../effective-types';
import {saveBoost} from '../../advanced-modifiers';
import {getAbilityModifier} from '../../ability-scores';
import {getProficiencyBonus} from '../../progression';
import {rollD20,recordManualD20} from '../../d20';
import {rollDice,recordManualRoll} from '../../dice';
import {diceOwner} from '../../random';
import {applyDamage,concentrationDamage} from '../mechanics';
import {statusDisadvantages} from '../../status-rules';
import {getMoveStats} from '../../move-power';

const diceByLevel=['1d6','2d4','1d12','4d4'] as const;
const tier=(level:number)=>level>=17?3:level>=10?2:level>=5?1:0;

export const curse:CustomSupportDefinition={id:'curse',rule:{range:10,target:'any',effect:'advanced'},resolve({context:{s,actor,target,registry,definition,input,rng,species},next,caster}){
 const ghostUser=effectivePokemonTypes(actor,species.types).includes('ghost'),expiresRound=s.turn!.round+10;
 caster=stopConcentration(caster);
 const concentrationMod={kind:'curse' as const,sourceId:actor.id,targetId:ghostUser?target.id:actor.id,dc:0,...(ghostUser?{}:{amount:1}),expiresRound,expiresOnTurn:true};
 let recipient=actor.id===target.id?caster:target;
 let save:{roll:ReturnType<typeof rollD20>;dc:number;success:boolean;ability:import('../../../data/types').AbilityKey}|undefined;
 let message:string;
 if(ghostUser){
  const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'ghost',input.movePower),dc=stats.saveDC;
  const targetSpecies=registry.getSpecies(target.pokemon.speciesId);if(!targetSpecies)throw Error('Unknown species');
  const fieldAbility=fieldSaveAbility(s,target,'wis');
  const bonus=getAbilityModifier(effectiveScores(target)[fieldAbility])+(targetSpecies.savingThrows.includes(fieldAbility)?getProficiencyBonus(target.level):0)+saveBoost(target);
  const sources={advantage:[...concentrationAdvantage(target,'save'),...linkedSaveAdvantage(target,actor)],disadvantage:statusDisadvantages(target,'save',fieldAbility),bonusDice:concentrationRollDice(target,'save',s)};
  const roll=s.rules.rollMode==='manual'?recordManualD20(bonus,input.manualAttack??[],sources):diceOwner(target.name,fieldAbility.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,sources,'digital'));
  save={roll,dc,success:roll.total>=dc,ability:fieldAbility};
  if(!save.success){
   const [count,sides]=diceByLevel[tier(actor.level)].split('d').map(Number);
   const damage=s.rules.rollMode==='manual'?recordManualRoll({count,sides,modifier:0},input.manualDamage?.[0]??[]):diceOwner(actor.name,'Curse self damage',()=>rollDice({count,sides,modifier:0},rng,'digital'));
   caster=concentrationDamage(applyDamage(caster,damage.total,true,s,actor.id),damage.total,rng,registry,s);
   caster={...caster,modifiers:[...(caster.modifiers??[]),concentrationMod]};
   if(recipient.id===caster.id)recipient=caster;
   recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='curse-target'||m.sourceId!==actor.id),{kind:'curse-target',sourceId:actor.id,dc,amount:tier(actor.level),expiresRound,expiresOnTurn:true}]};
   if(recipient.id===caster.id)caster=recipient;
  }
  message=save.success?target.name+' resisted Curse (WIS '+roll.total+' vs DC '+dc+')':target.name+' was cursed; '+caster.name+' took '+(actor.currentHP-caster.currentHP)+' initial damage';
 }else{
  caster={...caster,modifiers:[...(caster.modifiers??[]),concentrationMod]};recipient=caster;
  message=caster.name+' cursed itself: STR +2, CON +2, DEX -4 for up to 10 rounds';
 }
 next={...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===caster.id?caster:c.id===recipient.id?recipient:c)};
 return {next,caster,recipient,message,save};
}};
