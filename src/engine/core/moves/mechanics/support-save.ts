import {fieldSaveAbility} from '../../battle-fields';
import type { MoveContext } from '../context';
import type { AbilityKey, DamageType } from '../../../data/types';
import {getMoveStats} from '../../move-power';
import {effectiveScores,saveBoost} from '../../advanced-modifiers';
import {getAbilityModifier} from '../../ability-scores';
import {getProficiencyBonus} from '../../progression';
import {linkedSaveAdvantage,concentrating,concentrationAdvantage,concentrationRollDice} from '../../concentration';
import {statusDisadvantages} from '../../status-rules';
import {recordManualD20,rollD20} from '../../d20';
import {diceOwner} from '../../random';

/** Target saves for bespoke support effects, using the shared move DC and dice evidence. */
export function supportSave({s,actor,target,definition,species,defender,input,rng,penaltySources}:MoveContext,ability:AbilityKey,type:DamageType){
 ability=fieldSaveAbility(s,target,ability);
 const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,type,input.movePower);
 const bonus=getAbilityModifier(effectiveScores(target)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
 const sources={advantage:[...concentrationAdvantage(target,'save'),...linkedSaveAdvantage(target,actor),...penaltySources],disadvantage:[...statusDisadvantages(target,'save',ability),...(ability==='wis'&&concentrating(actor,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(target,'save',s)};
 const roll=s.rules.rollMode==='manual'?recordManualD20(bonus,input.manualAttack??[],sources):diceOwner(target.name,definition.name+' '+ability.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,sources,'digital'));
 const autoFail=(ability==='str'||ability==='dex')&&target.modifiers?.some(m=>m.kind==='memento');
 return {roll,dc:stats.saveDC,success:!autoFail&&roll.total>=stats.saveDC,ability};
}
