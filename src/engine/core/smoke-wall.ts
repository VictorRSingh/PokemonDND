import type {EncounterState,Position,PokemonCombatant} from './types';
import type {GameDataRegistry} from '../data/registry';
import type {PersistentZone} from './persistent-zones';
import {fieldSaveAbility} from './battle-fields';
import {effectiveScores,saveBoost} from './advanced-modifiers';
import {getAbilityModifier} from './ability-scores';
import {getProficiencyBonus} from './progression';
import {concentrating,concentrationAdvantage,concentrationRollDice} from './concentration';
import {statusDisadvantages} from './status-rules';
import {rollD20} from './d20';
import {diceOwner,restoreRandom} from './random';
import {clearExpiredSmokeBlind} from './smoke-geometry';
export {smokeDirections,smokeContains,smokeObscures,activeSmokeWalls,clearExpiredSmokeBlind,type SmokeDirection} from './smoke-geometry';
export function smokeSave(s:EncounterState,p:PokemonCombatant,dc:number,registry:GameDataRegistry,rng:ReturnType<typeof restoreRandom>){
 const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown species');
 const ability=fieldSaveAbility(s,p,'con'),bonus=getAbilityModifier(effectiveScores(p)[ability])+(species.savingThrows.includes(ability)?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const save=diceOwner(p.name,'Smokescreen '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save',ability),bonusDice:concentrationRollDice(p,'save',s)},'digital'));
 return save.total>=dc;
}
export function tickSmokeBlind(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry){
 s=clearExpiredSmokeBlind(s);
 if(!registry||!s.combatants.some(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='flash-blind'&&m.moveId==='smokescreen')))return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])];
 const combatants=s.combatants.map(c=>{
  if(c.kind!=='pokemon'||!ids.includes(c.id)||c.currentHP<=0||c.deployment!=='active')return c;
  return {...c,modifiers:c.modifiers?.filter(m=>{
   if(m.kind!=='flash-blind'||m.moveId!=='smokescreen')return true;
   const saved=smokeSave(s,c,m.dc!,registry,rng);events.push(c.name+(saved?' recovered sight':' remains blinded by Smokescreen'));return !saved;
  })};
 });
 return {...s,combatants,rngState:rng.snapshot(),concentrationEvents:events};
}
