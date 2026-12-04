import {fieldSaveAbility} from '../../battle-fields';
import type { CustomSupportDefinition } from './custom-support-types';
import {getMoveStats} from '../../move-power';
import {effectiveScores,saveBoost} from '../../advanced-modifiers';
import {getAbilityModifier} from '../../ability-scores';
import {getProficiencyBonus} from '../../progression';
import {linkedSaveAdvantage,concentrating,concentrationAdvantage,concentrationRollDice} from '../../concentration';
import {statusDisadvantages} from '../../status-rules';
import {recordManualD20,rollD20} from '../../d20';
import {diceOwner} from '../../random';
import {resetArmorChanges} from '../../defensive-effects';

export const miracleEye: CustomSupportDefinition = {
 id:'miracle-eye',
 rule:{range:50,target:'other',effect:'miracle-eye'},
 resolve({context:{s,actor,target,definition,species,defender,input,rng,penaltySources},next,caster,recipient}){
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'psychic',input.movePower);
   const fieldAbility=fieldSaveAbility(s,target,'wis');
  const bonus=getAbilityModifier(effectiveScores(target)[fieldAbility])+(defender.savingThrows.includes(fieldAbility)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
   const sources={advantage:[...concentrationAdvantage(target,'save'),...linkedSaveAdvantage(target,actor),...penaltySources],disadvantage:[...statusDisadvantages(target,'save',fieldAbility),...(fieldAbility==='wis'&&concentrating(actor,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(target,'save',s)};
   const roll=s.rules.rollMode==='manual'?recordManualD20(bonus,input.manualAttack??[],sources):diceOwner(target.name,'Miracle Eye'+' '+fieldAbility.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,sources,'digital'));
   const success=roll.total>=stats.saveDC;
   if(!success){recipient=resetArmorChanges(recipient,false);recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='miracle-eye'),{kind:'miracle-eye',expiresRound:s.turn!.round+10,expiresOnTurn:true}]};}
  return {next,caster,recipient,message:success?'Miracle Eye resisted':'Miracle Eye reset AC modifiers and applicable type immunities',save:{roll,dc:stats.saveDC,success,ability:fieldAbility}};
 }
};
