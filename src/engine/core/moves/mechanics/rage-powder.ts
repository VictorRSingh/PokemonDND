import {fieldSaveAbility} from '../../battle-fields';
import type {EncounterState,PokemonCombatant} from '../../types';
import type {GameDataRegistry} from '../../../data/registry';
import {getAbilityModifier} from '../../ability-scores';
import {effectiveScores,saveBoost} from '../../advanced-modifiers';
import {getProficiencyBonus} from '../../progression';
import {concentrating,concentrationAdvantage,concentrationRollDice,linkedSaveAdvantage,normalizeConcentration} from '../../concentration';
import {statusDisadvantages} from '../../status-rules';
import {restoreRandom,diceOwner} from '../../random';
import {rollD20} from '../../d20';
export function tickRagePowder(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry||!s.combatants.some(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='rage-powder')))return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])];
 const combatants=s.combatants.map(c=>{
  if(c.kind!=='pokemon'||c.deployment!=='active'||c.currentHP<=0||!ids.includes(c.id))return c;
  const effects=c.modifiers?.filter(m=>m.kind==='rage-powder')??[];
  if(!effects.length)return c;
  const species=registry.getSpecies(c.pokemon.speciesId);if(!species)throw Error('Unknown species');
  const fieldAbility=fieldSaveAbility(s,c,'wis');
  const bonus=getAbilityModifier(effectiveScores(c)[fieldAbility])+(species.savingThrows.includes(fieldAbility)?getProficiencyBonus(c.level)*(concentrating(c,'meditate')?2:1):0)+saveBoost(c);
  const removed=new Set<typeof effects[number]>();
  for(const effect of effects){
   const owner=s.combatants.find(p=>p.id===effect.sourceId);
   if(!owner||owner.kind!=='pokemon'||owner.deployment!=='active'||owner.currentHP<=0){removed.add(effect);continue;}
   const roll=diceOwner(c.name,'Rage Powder recovery'+' '+fieldAbility.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:[...concentrationAdvantage(c,'save'),...linkedSaveAdvantage(c,owner)],disadvantage:[...statusDisadvantages(c,'save',fieldAbility),...(fieldAbility==='wis'&&concentrating(owner,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(c,'save',s)},'digital'));
   if(roll.total>=effect.dc!)removed.add(effect);
   events.push(c.name+' Rage Powder recovery: '+roll.total+' vs '+effect.dc+(removed.has(effect)?' freed':' failed'));
  }
  return {...c,modifiers:c.modifiers!.filter(m=>!removed.has(m))};
 });
 return normalizeConcentration({...s,combatants,rngState:rng.snapshot(),concentrationEvents:events},s);
}
