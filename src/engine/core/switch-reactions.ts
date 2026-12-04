import type {EncounterState,PokemonCombatant} from './types';
import type {GameDataRegistry} from '../data/registry';
import type {SelectMoveReaction} from './move-reactions';
import {compiledReactionMoves} from './compiled-reaction-moves';
import {withinField,concentrating,concentrationAdvantage,concentrationRollDice,normalizeConcentration,ragePowderSources,imprisonBlocksMove} from './concentration';
import {statusRestrictions,statusDisadvantages} from './status-rules';
import {effectiveScores,saveBoost} from './advanced-modifiers';
import {getAbilityModifier} from './ability-scores';
import {getProficiencyBonus} from './progression';
import {getMoveStats} from './move-power';
import {effectivePokemonTypes} from './effective-types';
import {effectiveAC,moveDamageAfterDefense,sportEffectiveness} from './defensive-effects';
import {fieldSaveAbility} from './battle-fields';
import {moveEffectiveness} from './immunity-effects';
import {spendReaction} from './encounter';
import {restoreRandom,diceOwner} from './random';
import {rollD20} from './d20';
import {resolveAttack,resolveDamage} from './resolution';
import {parseDiceExpression} from './dice';
import {applyDamage,concentrationDamage,applyNonvolatile} from './moves/mechanics';
import {substituteHP,substituteOverflow} from './substitute';
import {phaseState} from './phase-state';
import {coverBonus,tacticalCover} from './targeting';
const departureIds=['block','pursuit'] as const;
const entryIds=['spikes','stealth-rock','sticky-web','toxic-spikes'] as const;
export function switchReactions(s:EncounterState,targetId:string,stage:'departure'|'entry'|'escape'|'wild-flee',registry:GameDataRegistry,select?:SelectMoveReaction,round=s.turn?.round??1){
 if(!select||!s.rules.reactions)return {state:s,blocked:false};
 let next=s,blocked=false;
 const rng=restoreRandom(s.rngState);
 const ids=stage==='departure'||stage==='escape'?departureIds:stage==='wild-flee'?['pursuit'] as const:entryIds;
 for(const reactorId of s.initiative.flatMap(slot=>slot.combatantIds)){
  const p=next.combatants.find(c=>c.id===reactorId),t=next.combatants.find(c=>c.id===targetId);
  if(blocked||t?.kind!=='pokemon'||t.currentHP<=0)break;
  if(p?.kind!=='pokemon'||p.id===t.id||p.currentHP<=0||p.deployment!=='active'||phaseState(p)||!next.reactionAvailable[p.id]||!statusRestrictions(p).reactions||concentrating(p,'uproar')||ragePowderSources(next,p).length)continue;
  if(stage==='escape'&&p.sideId!=='side-1'||stage==='wild-flee'&&p.sideId!=='side-0')continue;
  const cover=p.position&&t.position?tacticalCover(next,p.position,t.position):'none';
  const choices=ids.filter(id=>{
   const rule=compiledReactionMoves[id],learned=p.pokemon.learnedMoves.find(m=>m.moveId===id);
   return cover!=='full'&&withinField(next,p,t,rule.range)&&!!learned&&!imprisonBlocksMove(next,p,id)&&(!next.rules.trackPP||learned.pp.kind!=='limited'||learned.pp.remaining>0);
  });
  if(!choices.length)continue;
  const choice=select({key:JSON.stringify([stage==='escape'||stage==='wild-flee'?'escape':'switch',stage,t.id,p.id,s.turnNumber]),actorId:p.id,moveIds:choices,incomingMove:stage==='escape'?'Wild battle escape':stage==='wild-flee'?'Wild Pokémon fleeing':stage==='departure'?'Switch departure':'Switch entry'});
  if(!choice)continue;
  const id=choices.find(x=>x===choice);if(!id)throw Error('Invalid switch reaction');
  const paid=spendReaction(next,next.version,p.id);
  const used={...p,pokemon:{...p.pokemon,learnedMoves:p.pokemon.learnedMoves.map(m=>next.rules.trackPP&&m.moveId===id&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
  next={...paid,version:s.version,combatants:paid.combatants.map(c=>c.id===p.id?used:c)};
  const definition=registry.getMove(id),species=registry.getSpecies(p.pokemon.speciesId),defender=registry.getSpecies(t.pokemon.speciesId);
  if(!definition||!species||!defender)throw Error('Invalid switch reaction move');
  let victim=t,message='';
  if(id==='block'){blocked=true;message=p.name+' Block prevented '+t.name+' from switching';}
  else{
   const rule=compiledReactionMoves[id],stats=getMoveStats(p.level,effectiveScores(p),definition.movePower,effectivePokemonTypes(p,species.types),rule.type);
   if(id==='toxic-spikes'){
    const ability=fieldSaveAbility(next,t,'con'),bonus=getAbilityModifier(effectiveScores(t)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(t.level)*(concentrating(t,'meditate')?2:1):0)+saveBoost(t);
    const save=diceOwner(t.name,'Toxic Spikes '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(t,'save'),disadvantage:statusDisadvantages(t,'save',ability),bonusDice:concentrationRollDice(t,'save',next)},'digital'));
    if(save.total<stats.saveDC)victim=applyNonvolatile(t,'poisoned',p.id,round,registry,next);
    message=t.name+(victim!==t?' poisoned by Toxic Spikes':' resisted Toxic Spikes');
   }else{
    const roll=diceOwner(p.name,definition.name+' reaction attack',()=>rollD20(stats.attackBonus,rng,{disadvantage:statusDisadvantages(p,'attack'),advantage:statusRestrictions(t).restrained?['Restrained target']:[],bonusDice:concentrationRollDice(p,'attack',next)},'digital'));
    const attack=resolveAttack(roll,Math.max(1,effectiveAC(t,next)+coverBonus(cover)));
    if(!attack.hit)message=definition.name+' missed '+t.name;
    else if(id==='sticky-web'){
     if(!substituteHP(t))victim={...t,modifiers:[...(t.modifiers??[]).filter(m=>m.kind!=='restrain'||m.moveId!==id||m.sourceId!==p.id),{kind:'restrain',sourceId:p.id,moveId:id,dc:stats.saveDC,expiresRound:Number.MAX_SAFE_INTEGER}]};
     message=definition.name+(victim===t?' was blocked':' restrained '+t.name);
    }else{
     const dice=compiledReactionMoves[id].dice[p.level>=17?3:p.level>=10?2:p.level>=5?1:0],mult=sportEffectiveness(t,rule.type,moveEffectiveness(next,p,t,rule.type,defender,registry));
     const damage=diceOwner(p.name,definition.name+' damage',()=>resolveDamage(parseDiceExpression(dice),stats.damageBonus,mult,attack.critical,rng,{burned:p.nonvolatile?.kind==='burned',digital:true}));
     const amount=moveDamageAfterDefense(t,damage.amount,rule.type,mult,next);
     victim=concentrationDamage(applyDamage(t,amount,true,next,p.id,rule.type),substituteOverflow(t,amount),rng,registry,next);
     message=definition.name+' dealt '+amount+' '+rule.type+' damage to '+t.name;
    }
   }
  }
  next={...next,combatants:next.combatants.map(c=>c.id===t.id?victim:c),concentrationEvents:[...(next.concentrationEvents??[]),message]};
 }
 return {state:normalizeConcentration({...next,rngState:rng.snapshot()},s),blocked};
}
