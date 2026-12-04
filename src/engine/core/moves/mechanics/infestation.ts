import {fieldSaveAbility} from '../../battle-fields';
import type {EncounterState,PokemonCombatant} from '../../types';
import type {GameDataRegistry} from '../../../data/registry';
import {getAbilityModifier} from '../../ability-scores';
import {getProficiencyBonus} from '../../progression';
import {effectiveScores,saveBoost} from '../../advanced-modifiers';
import {concentrationAdvantage,concentrationRollDice,concentrating,normalizeConcentration} from '../../concentration';
import {statusDisadvantages} from '../../status-rules';
import {restoreRandom,diceOwner} from '../../random';
import {rollD20} from '../../d20';
import {resolveDamage} from '../../resolution';
import {moveEffectiveness} from '../../immunity-effects';
import {sportEffectiveness,moveDamageAfterDefense} from '../../defensive-effects';
import {environmentMultiplier} from '../../environment';
import {evaluateAbility} from '../../ability-effects';
import {applyDamage,concentrationDamage} from '../mechanics';
/** A non-concentration effect; DC, MOVE and caster level are captured on the successful attack. */
export function tickInfestation(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry||!s.combatants.some(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='infestation')))return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])];let state=s;
 for(const id of ids){
  const initial=state.combatants.find(c=>c.id===id);
  if(initial?.kind!=='pokemon'||initial.deployment!=='active'||initial.currentHP<=0)continue;
  let p:PokemonCombatant=initial;
  const effects=(p.modifiers??[]).filter(m=>m.kind==='infestation');
  for(const effect of effects){
   if(p.currentHP<=0)break;
   const source=state.combatants.find(c=>c.id===effect.sourceId);
   const defender=registry.getSpecies(p.pokemon.speciesId);if(!source||source.kind!=='pokemon'||!defender)throw Error('Infestation source or species missing');
   const fieldAbility=fieldSaveAbility(state,p,'con');
  const bonus=getAbilityModifier(effectiveScores(p)[fieldAbility])+(defender.savingThrows.includes(fieldAbility)?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
   const save=diceOwner(p.name,'Infestation'+' '+fieldAbility.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save',fieldAbility),bonusDice:concentrationRollDice(p,'save',state)},'digital'));
   let amount=0;
   if(save.total<effect.dc!){
    const level=effect.sourceLevel??source.level,[count,sides]=level>=17?[2,6]:level>=10?[1,8]:level>=5?[1,6]:[1,4];
    const mult=sportEffectiveness(p,'bug',moveEffectiveness(state,source,p,'bug',defender,registry,false));
    const roll=diceOwner(source.name,'Infestation recurring damage',()=>resolveDamage({count,sides,modifier:0},effect.damageBonus??0,mult,false,rng,{digital:true}));
    amount=Math.floor(roll.amount*environmentMultiplier(state,source,p,'bug',registry));
    for(const e of evaluateAbility({hook:'before-damage',state,owner:p,counterpart:source,moveId:'infestation',damageType:'bug',amount},registry))if(e.kind==='damage-multiplier')amount=Math.floor(amount*e.multiplier);
    amount=moveDamageAfterDefense(p,amount,'bug',mult,state);
    p=concentrationDamage(applyDamage(p,amount,true,state,source.id),amount,rng,registry,state);
   }
   const left=(effect.amount??1)-1;
   p={...p,modifiers:(p.modifiers??[]).flatMap(m=>m===effect?(left>0&&p.currentHP>0?[{...m,amount:left}]:[]):[m])};
   state={...state,combatants:state.combatants.map(c=>c.id===id?p!:c)};
   events.push(p.name+' Infestation: CON '+save.total+' vs '+effect.dc+', '+amount+' damage');
  }
 }
 return normalizeConcentration({...state,rngState:rng.snapshot(),concentrationEvents:events},s);
}
