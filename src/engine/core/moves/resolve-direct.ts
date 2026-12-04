import {combatBerry,eatBerry,rememberConsumedItem} from '../berry-effects';
import {knownHeldItemPrice} from '../shop-items';
import {activeHeldItem} from '../item-suppression';
import {dragonSplash} from '../dragon-splash';
import {postMoveEffectReactions} from '../move-reactions';
import {transferredStat,stealPositiveStats} from '../stat-transfer';
import {substituteHP,substituteOverflow} from '../substitute';
import {smokeObscures} from '../smoke-geometry';
import {fieldDamageType,fieldSaveAbility} from '../battle-fields';
import type {DamageType} from '../../data/types';
import {petalDanceReady,petalDanceAfterUse} from './mechanics/petal-dance';
import {finishChargedMove} from './mechanics/charged-move';
import {grantTimed,throughNextTurn,nextOwnRound} from './mechanics/timed-effects';
import { moveEffectiveness } from "../immunity-effects";
import { isRaised } from '../grounding';
import { alliedPledgeLanded, recordAttackResult } from "../attack-history";
import { damageHistoryApplies } from "../damage-history";
import { gearUpActive, linkedSaveAdvantage, linkedConcentration, concentrationAdvantage, rageDamageBonus, chargeReady, concentrationRollDice, withinField, protectedBy, concentration, concentrating, stopConcentration, normalizeConcentration } from "../concentration";
import { effectiveScores, effectiveAttackScores, saveBoost, criticalBoost, recordActivity, clearStatChanges } from "../advanced-modifiers";
import { statAttackBonus, statDamageBonus, boostDamageDice } from "../special-moves";
import { effectiveAC, effectiveSpeed, damageAfterDefense, moveDamageAfterDefense, kingsShieldActive, matBlockActive, sportEffectiveness } from "../defensive-effects";
import { pushAway } from "../forced-movement";
import { roundChorus, afterAttackRoll, beforeAttackDamage, beforeAttackRoll, beforeMoveEffect, beforeStatusApplication } from "../move-reactions";
import { environmentAt, environmentMultiplier, terrainMovePowerMultiplier, terrainStabMultiplier, grassyMovePowerMultiplier } from "../environment";
import { coverBonus } from "../targeting";
import { getAbilityModifier } from "../ability-scores";
import { evaluateAbility,attackDamageBonus } from "../ability-effects";
import { insideSmog } from "../area-moves";
import { conditionalDamage } from "../conditional-damage";
import { nextAttackSources, consumeNextAttack, grantNextRoll, nextOffensePenalty } from "../next-attack-effects";
import type { AbilityKey } from "../../data/types";
import type { Combatant, EncounterState, PokemonCombatant } from "../types";
import { completeEncounter } from "../encounter";
import { diceOwner, diceLabel } from "../random";
import {rollDice,recordManualRoll} from '../dice';
import { rollD20, recordManualD20 } from "../d20";
import { getMoveStats } from "../move-power";
import { getProficiencyBonus } from "../progression";
import { resolveAttack, resolveDamage, resolveFixedDamage, typeMultiplier } from "../resolution";
import { statusRestrictions, statusDisadvantages, sleepRecovery } from "../status-rules";
import { freeze, pokemon, battlefieldDistance, withHeldItem, inflictStatus, grantTargetNextRoll, startRecharge, applyDamage, battleOutcome, knockProne, concentrationDamage, statusFace, recover } from "./mechanics";
import type { DirectMoveContext } from './context';
import { effectivePokemonTypes } from '../effective-types';
import { createZone } from '../persistent-zones';
import { approachedTarget } from '../approach-history';
import {isPhaseMove} from '../phase-state';
import {scatterPayDay} from '../battle-money';
import {berryType} from './mechanics/berry-types';
function limitNonlethalDamage(target: PokemonCombatant, amount: number) {
 return Math.min(amount, substituteHP(target) + target.temporaryHP + Math.max(0, target.currentHP - 1));
}

export function resolveDirectMove(context: DirectMoveContext) {
 let { s, next, v, registry, input, actor, acting, target, definition, species, defender, rng, penaltySources, useForesight, completeOnOutcome, handler, struggle, continuation, bonusContinuation, repeatEffect, cover, attackPosition, quickPath, meleeReach } = context;
if(handler){const type=fieldDamageType(s,acting,handler.type);if(type!==handler.type)handler={...handler,type};}
const initialStats=getMoveStats(actor.level,effectiveScores(actor),input.moveId==='swift'?['dex']:definition.movePower,effectivePokemonTypes(actor,species.types),handler?.type??'typeless',input.movePower);const attackStats=actor.modifiers?.some(m=>m.kind==='power-swap')?getMoveStats(actor.level,effectiveAttackScores(actor),input.moveId==='swift'?['dex']:definition.movePower,effectivePokemonTypes(actor,species.types),handler?.type??'typeless',input.movePower):initialStats;const swappedStats={...attackStats,saveDC:initialStats.saveDC};let stats=input.moveId==='swift'?{...swappedStats,modifier:0,attackBonus:0,damageBonus:0,stab:0}:input.moveId==='flying-press'&&handler?.type==='flying'?{...swappedStats,stab:0}:swappedStats;const loyaltyBonus=handler?.loyaltyBonus==='positive'?Math.max(0,actor.pokemon.loyalty??0):handler?.loyaltyBonus==='negative'?Math.max(0,-(actor.pokemon.loyalty??0)):0;const boosted=evaluateAbility({hook:'before-attack',state:s,owner:actor,counterpart:target,moveId:input.moveId,damageType:handler?.type??'typeless'},registry).some(effect=>effect.kind==='double-stab');
 const saveRule=handler?.save;
 const rollMoveSave=(recipient:PokemonCombatant,source:PokemonCombatant,state:EncounterState,ability:AbilityKey)=>{
  ability=fieldSaveAbility(state,recipient,ability);
  const bonus=getAbilityModifier(effectiveScores(recipient)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(recipient.level)*(concentrating(recipient,'meditate')?2:1):0)+saveBoost(recipient)+(ability==='dex'?coverBonus(cover):0);
  const sources={advantage:[...concentrationAdvantage(recipient,'save'),...linkedSaveAdvantage(recipient,source),...penaltySources],disadvantage:[...statusDisadvantages(recipient,'save',ability),...(ability==='wis'&&concentrating(source,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(recipient,'save',state)};
  const roll=diceOwner(recipient.name,ability.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,sources,s.rules.rollMode==='digital'?'digital':'automatic'));
  const autoFail=(ability==='str'||ability==='dex')&&recipient.modifiers?.some(m=>m.kind==='memento');
  return {roll,dc:stats.saveDC,success:!autoFail&&roll.total>=stats.saveDC,ability};
 };
 const applySaveEffect=(p:PokemonCombatant,state:EncounterState)=>saveRule!.kind==='none'?p:saveRule!.kind==='fire-lash'?(protectedBy(p,'mist')||(p.modifiers??[]).filter(m=>m.kind==='fire-lash').length>=5?p:grantTimed(p,{kind:'fire-lash',sourceId:actor.id,expiresRound:s.turn!.round+10,expiresOnTurn:true},false)):saveRule!.kind==='snarl'?grantTimed(p,{kind:'snarl',sourceId:actor.id,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}):saveRule!.kind==='acid-spray'?(protectedBy(p,'mist')||(p.modifiers??[]).filter(m=>m.kind==='acid-spray').length>=3?p:grantTimed(p,{kind:'acid-spray',amount:1,expiresRound:s.turn!.round+10,expiresOnTurn:true},false)):saveRule!.kind==='ability-suppression'?grantTimed(p,{kind:'ability-suppression',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}):saveRule!.kind==='prone'?knockProne(p):saveRule!.kind==='restrain'?{...p,modifiers:[...(p.modifiers??[]).filter(m=>!(m.kind==='restrain'&&m.sourceId===actor.id&&m.moveId===input.moveId)),{kind:'restrain' as const,sourceId:actor.id,moveId:input.moveId,dc:stats.saveDC,expiresRound:Number.MAX_SAFE_INTEGER,appliedRound:s.turn!.round,lastUseRound:s.turn!.round}]}:(saveRule!.kind==='next-attack-disadvantage'||saveRule!.kind===nextOffensePenalty)?grantTargetNextRoll(p,saveRule!.kind):inflictStatus(p,saveRule!.kind,actor.id,state,registry);
 const echoSources=handler?.repeatDamage==='echoed-voice'
  ?s.combatants.filter(p=>p.kind==='pokemon'&&p.id!==actor.id&&p.deployment==='active'&&p.currentHP>0&&withinField(s,actor,p,handler.range)&&p.modifiers?.some(m=>m.kind==='echoed-voice'))
  :[];
 const echoMultiplier=Math.min(8,Math.max(1,...echoSources.map(p=>2*(p.modifiers?.find(m=>m.kind==='echoed-voice')?.amount??1))));
 const punchHits=handler?.repeatDamage==='power-up-punch'
  ?actor.modifiers?.find(m=>m.kind==='power-up-punch'&&m.targetId===target.id)?.amount??0
  :0;
 const configuredMulti=input.moveId==='swords-dance'&&context.chargeRelease?{kind:'fixed' as const,count:actor.level>=17?4:actor.level>=10?3:1,moveBonus:true,stopOnMiss:false}:handler?.multi;
 const rosterOwner=(p:PokemonCombatant)=>p.trainerId??(p as PokemonCombatant&{teamId?:string}).teamId;
 const owner=configuredMulti?.kind==='roster'?rosterOwner(actor):undefined;
 const multi=configuredMulti?.kind==='roster'?{kind:'fixed' as const,count:1+(owner?s.combatants.filter(c=>c.kind==='pokemon'&&c.id!==actor.id&&c.sideId===actor.sideId&&rosterOwner(c)===owner&&c.deployment==='recalled'&&c.currentHP>0&&!c.volatile.some(m=>m.kind==='asleep')).length:0),moveBonus:true,stopOnMiss:false}:configuredMulti;
 let updatedActor:PokemonCombatant={...recordActivity(acting),helped:false,...(actor.pokemon.learnedMoves.some(m=>m.moveId==='tickle')&&handler&&handler.dice.length>0&&definition.range.trim().toLowerCase()==='melee'?{lastMeleeAttackTurn:s.turnNumber??1}:{}),pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&!context.chargeRelease&&!context.reactionAlreadyPaid&&!struggle&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
 let updatedTarget=target;
 const applyCondition=(proposed:PokemonCombatant,scope:string)=>{
  const current=updatedTarget;
  const newCondition=proposed.nonvolatile!==current.nonvolatile||
   proposed.volatile.some(condition=>!current.volatile.includes(condition))||
   proposed.modifiers?.some(modifier=>modifier.kind==='prone'&&!current.modifiers?.includes(modifier));
  if(!input.selectMoveReaction||!newCondition)return proposed;
  const beforeCondition={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===current.id?current:c)};
  const reaction=beforeStatusApplication(beforeCondition,updatedActor,current,input.selectMoveReaction,definition.name,scope);
  next=reaction.state;
  updatedActor=pokemon(next,updatedActor.id);
  return reaction.cancelled?pokemon(next,current.id):proposed;
 };
 if(handler?.itemEffect==='swap-on-failed-save'){
  const save=rollMoveSave(updatedTarget,updatedActor,s,'dex');
  if(!save.success){
   updatedActor=withHeldItem(updatedActor,target.pokemon.heldItemId);
   updatedTarget=withHeldItem(target,actor.pokemon.heldItemId);
  }
  const state=freeze(normalizeConcentration(postMoveEffectReactions(s,{...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},actor.id,definition.name,input.selectMoveReaction,rng,registry),s));
  return freeze({state,save,attack:undefined,damage:undefined,amount:0,supportMessage:save.success?'Held item swap resisted':'Held items exchanged',outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
 }
 if(saveRule?.mode==='damage'&&!continuation){
  const consumedBerry=input.moveId==='belch'&&input.buffChoice==='consume-berry';
  if(consumedBerry)updatedActor=rememberConsumedItem(withHeldItem(updatedActor,undefined),actor.pokemon.heldItemId!,s);
  const save=consumedBerry?{roll:{rolls:[],natural:0,total:0,modifier:0,condition:'normal' as const,selectedIndex:0},dc:stats.saveDC,success:false,ability:saveRule.ability}:rollMoveSave(target,updatedActor,s,saveRule.ability);
  if(handler.saveNoHalf&&save.success){const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c)},s));return freeze({state,save,attack:undefined,damage:undefined,amount:0,outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});}
  const fixedHP=handler.damageFormula==='actor-hp';
  const chorus=input.moveId==='round'&&input.selectMoveReaction?roundChorus(next,updatedActor,input.selectMoveReaction):undefined;
  if(chorus)next=chorus.state;
  let [count,sides]=fixedHP?[0,0]:handler.dice[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);
  if(chorus)count+=chorus.extraDice;if(input.meFirstCopy)count*=2;
  const stab=stats.stab+(boosted||concentrating(updatedActor,'calm-mind')||concentrating(updatedActor,'tail-glow')||chargeReady(updatedActor,s)?stats.stab:0);
  const damage=fixedHP?resolveFixedDamage(Math.floor(actor.currentHP*(save.success?0.5:1)),sportEffectiveness(target,handler.type,moveEffectiveness(s,updatedActor,target,handler.type,defender,registry,useForesight)),false):diceOwner(actor.name,'Damage roll',()=>resolveDamage({count,sides,modifier:0},stats.modifier*grassyMovePowerMultiplier(s,updatedActor,handler.type,registry,stats.modifier)+stab+statDamageBonus(updatedActor)+rageDamageBonus(updatedActor)+attackDamageBonus(s,updatedActor,registry),sportEffectiveness(target,handler.type,moveEffectiveness(s,updatedActor,target,handler.type,defender,registry,useForesight)),false,rng,{burned:updatedActor.nonvolatile?.kind==='burned',half:save.success,digital:s.rules.rollMode==='digital'}));
  let amount=handler.saveNoHalf&&save.success?0:Math.floor(damage.amount*environmentMultiplier(s,updatedActor,target,handler.type,registry));
  for(const effect of evaluateAbility({hook:'before-damage',state:s,owner:target,counterpart:updatedActor,moveId:input.moveId,damageType:handler.type,amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
  if(updatedActor.modifiers?.some(m=>m.kind==='parting-shot'))amount=Math.floor(amount/2);
  const beforeDefense=amount;amount=moveDamageAfterDefense(target,amount,handler.type,damage.multiplier,s);
  let grudgeMessage:string|undefined;
  if(input.selectMoveReaction&&amount>0&&target.pokemon.learnedMoves.some(m=>m.moveId==='grudge')){
   const beforeDamage={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c)};
   const reaction=beforeAttackDamage(beforeDamage,updatedActor,target,input.selectMoveReaction,0,'ranged',amount,rng,registry,false,undefined,input.moveId,true,handler.type);
   next=reaction.state;
   updatedActor=pokemon(next,updatedActor.id);
   updatedTarget=pokemon(next,target.id);
   grudgeMessage=reaction.message;
  }
  updatedTarget=concentrationDamage(applyDamage(updatedTarget,amount,true,s,actor.id,handler.type),substituteOverflow(updatedTarget,amount),rng,registry,s);
  if(updatedTarget.currentHP>0&&updatedTarget.volatile.some(x=>x.kind==='asleep')&&sleepRecovery(diceOwner(target.name,'Sleep recovery',()=>statusFace(s,rng,20,input.manualSleep))))updatedTarget=recover(updatedTarget,'asleep');
  if(!substituteHP(target)&&!save.success&&updatedTarget.currentHP>0&&(handler.saveMargin===undefined||save.dc-save.roll.total>=handler.saveMargin)){
   updatedTarget=applyCondition(applySaveEffect(updatedTarget,s),input.moveId+':save-status');
  }
  if(input.moveId==='dragon-tail'&&!save.success&&!substituteHP(target)&&updatedTarget.currentHP>0)updatedActor={...updatedActor,moveSwitchRequest:{targetId:target.id,kind:'forced',sourceLevel:actor.level}};
  if(fixedHP)updatedActor=stopConcentration({...updatedActor,currentHP:0,temporaryHP:0});
  let state:EncounterState=freeze(normalizeConcentration(postMoveEffectReactions(s,{...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},actor.id,definition.name,input.selectMoveReaction,rng,registry),s));const outcome=battleOutcome(state);
  if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
  return freeze({state,save,attack:undefined,damage:{...damage,amount},amount,afterType:damage.amount,defenseReduction:beforeDefense-amount,...(grudgeMessage?{supportMessage:grudgeMessage}:{}),...(handler.type!==context.handler?.type?{resolvedDamageType:handler.type}:{}),outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});
 }
 const guaranteed=handler?.guaranteed||input.moveId==='sky-drop'&&context.chargeRelease||input.moveId==='vital-throw'&&context.chargeRelease||!!handler?.petalDance&&!input.reaction&&petalDanceReady(actor,s)||alliedPledgeLanded(s,actor,input.moveId);
 let secondarySave:ReturnType<typeof rollMoveSave>|undefined;
 let total=0,recoilDamage=0,stabUsed=false,rageUsed=false,planned=multi?.kind==='fixed'?multi.count:1;
 const strikes:{attack:ReturnType<typeof resolveAttack>;automatic:boolean;damage?:ReturnType<typeof resolveDamage>;afterType:number;amount:number;defenseReduction:number;hpLost:number;temporaryHpLost:number;critical:boolean}[]=[];
 const controlRolls:{kind:'count'|'continue';value:number;beforeStrike:number}[]=[];
 const abilityEvents:{abilityId:string;roll?:number;amount:number}[]=[];
 const reactiveEvents:string[]=[];
 const attackKind=isPhaseMove(input.moveId)||['hyperspace-hole','spectral-thief','dragon-ascent'].includes(input.moveId)?'melee':definition.description.match(/\bmake (?:an? |two |three )?(melee|ranged) attacks?\b/i)?.[1].toLowerCase()
  ?? (definition.range.trim().toLowerCase()==='melee'?'melee':'ranged');
 const damagingAttack=!continuation&&(struggle||!!(handler?.dice.length||handler?.damageFormula==='target-level'||handler?.delayedAttack)&&!['string-shot','spider-web'].includes(input.moveId));
 const partingPenalty=updatedActor.modifiers?.some(m=>m.kind==='parting-shot');
 const leafPenalty=!continuation&&damagingAttack&&updatedActor.modifiers?.some(m=>m.kind==='leaf-storm');
 let shield:ReturnType<typeof beforeAttackRoll>['shield'];
 let retaliated=false,guarded=false;
 for(let i=0;i<planned;i++){
  if(updatedActor.currentHP<=0||updatedTarget.currentHP<=0)break;
  const currentState:EncounterState={...s,combatants:s.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)};
  const bonusDice=handler?.boostDice?boostDamageDice(handler.boostDice,handler.boostDice==='punishment'?updatedTarget:updatedActor,currentState):0;
  const automatic=i>0&&multi?.kind!=='fixed';
  if(!automatic){shield=undefined;retaliated=false;}
  const reactionEffects:string[]=[];let handsAttack=0,handsAC=0;
  if(input.selectMoveReaction&&!automatic&&!continuation){
   const beforeRoll={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===updatedTarget.id?updatedTarget:c)};
   const reactions=beforeAttackRoll(beforeRoll,updatedActor,updatedTarget,input.selectMoveReaction,i,!guaranteed,damagingAttack,attackKind==='melee',rng,registry);
   next=reactions.state;
   const interrupted=next.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&(c.id===updatedActor.id||c.id===updatedTarget.id)&&c.currentHP===0);
   if(interrupted){
    const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),concentrationEvents:[...(next.concentrationEvents??[]),...(reactions.message?[reactions.message]:[]),interrupted.name+' fainted before the incoming attack']},s));
    const outcome=battleOutcome(state);return freeze({state:completeOnOutcome&&outcome.finished?freeze({...completeEncounter(state,state.version),version:v+1}):state,save:undefined,attack:undefined,damage:undefined,amount:total,supportMessage:reactions.message??'Attack interrupted by a reaction',outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});
   }
   updatedActor=pokemon(next,updatedActor.id);
   updatedTarget=pokemon(next,updatedTarget.id);
   handsAttack=reactions.attackBonus;handsAC=reactions.acBonus;
   shield=reactions.shield;
   guarded=guarded||reactions.guarded;
   if(reactions.message)reactiveEvents.push(reactions.message);
   for(const moveId of reactions.effects)reactionEffects.push(registry.getMove(moveId)?.name??moveId);
  }
  const doubled=concentrating(updatedActor,'meditate')||concentrating(updatedActor,'dragon-dance')||updatedActor.volatile.some(m=>m.kind==='confused'&&m.doubleAttackProficiency);
  const oneShot=nextAttackSources(updatedActor,updatedTarget);
  const fellBonus=updatedActor.modifiers?.some(m=>m.kind==='fell-stinger'&&m.expiresRound===s.turn!.round)?stats.modifier:0;
  const exposed=(updatedTarget.modifiers??[]).filter(m=>(m.kind==='screech'||m.kind==='fire-lash')&&currentState.combatants.some(c=>c.id===m.sourceId&&c.sideId===updatedActor.sideId)).length;
  const abilityBonus=attackDamageBonus(currentState,updatedActor,registry);
  const adjustment=handsAttack+transferredStat(updatedTarget,'incomingAttack')+loyaltyBonus+abilityBonus+exposed+fellBonus+(updatedActor.modifiers??[]).filter(m=>m.kind==='tearful-look').length*-1+(updatedActor.modifiers??[]).reduce((n,m)=>n+(m.kind==='shadow-ball'?-2:m.kind==='crush-claw'&&m.targetId===updatedTarget.id?1:0),0)+(updatedActor.volatile.find(m=>m.kind==='confused')?.attackBonus??0)+oneShot.bonus+((updatedTarget.modifiers??[]).some(x=>x.kind==='fake-tears'||x.kind==='metal-sound')?5:0)+(linkedConcentration(currentState,updatedActor.id,'feather-dance').length? -stats.proficiency:doubled?stats.proficiency:0)+statAttackBonus(updatedActor)+(updatedActor.modifiers??[]).reduce((n,x)=>n+(x.kind==='howl'?1:x.kind==='persistent-attack-penalty'?-(x.amount??1):x.kind==='growl'||x.kind==='sand-attack'||x.kind==='mud-slap'?-1:x.kind==='charm'&&x.sourceId===updatedTarget.id?-(x.amount??2):0),0)+(updatedTarget.modifiers??[]).filter(x=>x.kind==='leer'||x.kind==='tail-whip').length;
  const snarl=updatedActor.modifiers?.find(m=>m.kind==='snarl');
  const sources={bonusDice:concentrationRollDice(updatedActor,'attack',currentState),disadvantage:[...oneShot.disadvantage,...(snarl?.sourceId===updatedTarget.id?['Snarl']:[]),...penaltySources,...reactionEffects,...(insideSmog(currentState,updatedActor.position)?['Smog']:[]),...(attackKind==='ranged'&&smokeObscures(currentState,updatedActor.position,updatedTarget.position)?['Smokescreen']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='prone')&&!(attackPosition&&updatedTarget.position?battlefieldDistance(attackPosition,updatedTarget.position)<=5:definition.range.trim().toLowerCase()==='melee')?['Prone target at distance']:[]),...(handler?.weatherRoll&&environmentAt(currentState).weather==='sun'?['Harsh sunlight']:[]),...statusDisadvantages(updatedActor,'attack'),...(updatedTarget.dodging&&!statusRestrictions(updatedTarget).incapacitated?['Dodge']:[])],advantage:[...oneShot.advantage,...(context.chargeRelease&&isPhaseMove(input.moveId)&&!(input.moveId==='dig'&&defender.senses.some(s=>/tremorsense/i.test(s)))?['Reappearance attack']:[]),...(gearUpActive(updatedActor,currentState,registry)?['Gear Up']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='memento')?['Memento']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='hyperspace-fury')?['Hyperspace Fury']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='area-exposed'||m.kind==='flash-blind')?['Exposed target']:[]),...(linkedConcentration(currentState,updatedTarget.id,'spotlight').length?['Spotlight']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='close-combat'&&m.targetId===updatedActor.id)?['Close Combat']:[]),...(updatedTarget.modifiers?.some(m=>m.kind==='prone')&&(attackPosition&&updatedTarget.position?battlefieldDistance(attackPosition,updatedTarget.position)<=5:definition.range.trim().toLowerCase()==='melee')?['Prone target within 5 ft']:[]),...(concentrating(updatedActor,'geomancy')?['Geomancy']:[]),...(handler?.weatherRoll&&environmentAt(currentState).weather==='rain'?['Rain']:[]),...(input.moveId==='feint-attack'?['Feint Attack']:[]),...(stats.ability==='wis'&&concentrating(updatedActor,'nasty-plot')?['Nasty Plot']:[]),...(statusRestrictions(updatedTarget).restrained?['Restrained target']:[]),...(i===0&&actor.helped?['Help']:[])]};
  let attack=automatic?strikes[0].attack:(guaranteed||continuation)?{hit:true,critical:false,ac:substituteHP(updatedTarget)&&damagingAttack?1:Math.max(1,effectiveAC(updatedTarget,currentState)+coverBonus(cover)),roll:{...recordManualD20(0,[10]),rolls:[],selectedIndex:-1}}:resolveAttack(s.rules.rollMode==='manual'?recordManualD20(stats.attackBonus+adjustment,input.manualAttack??[],sources):diceOwner(actor.name,multi?'Strike '+(i+1)+' attack roll':'Attack roll',()=>rollD20(stats.attackBonus+adjustment,rng,sources,s.rules.rollMode==='digital'?'digital':'automatic')),substituteHP(updatedTarget)&&damagingAttack?1:Math.max(1,effectiveAC(updatedTarget,currentState,handler?.ignoreACBoosts)+handsAC+coverBonus(cover)+(!handler?.ignoreACBoosts&&input.moveId!=='fire-lash'&&definition.range.trim().toLowerCase()!=='melee'&&updatedTarget.modifiers?.some(m=>m.kind==='kinesis'&&!m.suppressAC)?2:0)),(handler?.criticalThreshold??20)-Math.min(5,(updatedActor.modifiers??[]).filter(x=>x.kind==='focus-energy').length)-criticalBoost(updatedActor));
  // Aiming is consumed by one actual attack roll on the user's next own turn.
  const aim=!automatic&&!guaranteed&&!continuation&&!input.reaction&&s.initiative[s.turn!.slotIndex]?.combatantIds.includes(updatedActor.id)&&!['fissure','guillotine','horn-drill','sheer-cold'].includes(input.moveId)
   ?updatedActor.modifiers?.find(m=>(m.kind==='mind-reader'||m.kind==='lock-on'&&m.targetId===updatedTarget.id)&&m.expiresRound===s.turn!.round):undefined;
  if(aim){
   const threshold=(handler?.criticalThreshold??20)-Math.min(5,(updatedActor.modifiers??[]).filter(x=>x.kind==='focus-energy').length)-criticalBoost(updatedActor);
   attack={...attack,hit:true,critical:attack.roll.natural>=threshold};
   updatedActor={...updatedActor,modifiers:updatedActor.modifiers?.filter(m=>m!==aim)};
   reactiveEvents.push(definition.name+' guaranteed hit from '+(aim.kind==='lock-on'?'Lock-On':'Mind Reader'));
  }
  const laser=!automatic&&!continuation&&!input.reaction&&s.initiative[s.turn!.slotIndex]?.combatantIds.includes(updatedActor.id)&&concentrating(updatedActor,'laser-focus')&&concentration(updatedActor)?.expiresRound===s.turn!.round;
  if(laser){attack={...attack,hit:true,critical:true};updatedActor=stopConcentration(updatedActor);}
  const presentHeal=handler?.present&&attack.roll.natural<=2&&!automatic;
  if(presentHeal)attack={...attack,hit:false,critical:false};
  if(attack.hit&&input.selectMoveReaction&&!automatic&&!continuation){
   const beforeResult={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===updatedTarget.id?updatedTarget:c)};
   const reaction=afterAttackRoll(beforeResult,updatedActor,updatedTarget,input.selectMoveReaction,i,attack,definition.name,attackKind==='melee',damagingAttack,rng,input.moveId,registry,!!aim||!!laser);
   next=reaction.state;
   updatedActor=pokemon(next,updatedActor.id);
   updatedTarget=pokemon(next,updatedTarget.id);
   attack=reaction.attack;
   if('damageType' in reaction&&reaction.damageType&&handler){handler={...handler,type:reaction.damageType};const typed=getMoveStats(updatedActor.level,effectiveScores(updatedActor),definition.movePower,effectivePokemonTypes(updatedActor,species.types),handler.type,input.movePower);stats={...stats,stab:typed.stab,damageBonus:stats.modifier+typed.stab};}
   shield=reaction.shield??shield;
   if(reaction.message)reactiveEvents.push(reaction.message);
  }
  if(leafPenalty&&i===0)updatedActor={...updatedActor,modifiers:updatedActor.modifiers?.filter(m=>m.kind!=='leaf-storm')};
  const criticalImmune=!handler?.ignoreAbilities&&evaluateAbility({hook:'before-damage',state:currentState,owner:updatedTarget,counterpart:updatedActor,moveId:input.moveId,damageType:handler?.type??'typeless'},registry).some(e=>e.kind==='critical-immunity');
  const critical=attack.critical&&(!automatic||multi?.kind==='barrage')&&!criticalImmune;
  if(attack.critical&&criticalImmune)reactiveEvents.push(updatedTarget.name+' is immune to extra critical damage');
  if(!automatic&&!guaranteed&&!continuation){if(snarl)updatedActor={...updatedActor,modifiers:updatedActor.modifiers?.filter(m=>m.kind!=='snarl')};const consumed=consumeNextAttack(updatedActor,updatedTarget);updatedActor=consumed.actor;updatedTarget=consumed.target;if(updatedActor.modifiers?.some(m=>m.kind==='crush-claw'&&m.targetId===updatedTarget.id))updatedActor={...updatedActor,modifiers:updatedActor.modifiers.filter(m=>m.kind!=='crush-claw'||m.targetId!==updatedTarget.id)};}
  const before=updatedTarget;
  const pollenHealing=!!handler?.pollenPuff&&updatedActor.sideId===updatedTarget.sideId;
  const attackDamageAdjustments=(base:number,type:DamageType)=>{
   let adjusted=Math.floor(base*environmentMultiplier(currentState,updatedActor,updatedTarget,type,registry));
   for(const effect of handler?.ignoreAbilities?[]:evaluateAbility({hook:'before-damage',state:currentState,owner:updatedTarget,counterpart:updatedActor,moveId:input.moveId,damageType:type,amount:adjusted},registry)){
    if(effect.kind==='damage-multiplier')adjusted=Math.floor(adjusted*effect.multiplier);
   }
   if(handler?.stormThrow&&criticalImmune)adjusted=Math.floor(adjusted/2);
   return adjusted;
  };
  let damage:ReturnType<typeof resolveDamage>|undefined,afterType=0,amount=0,defenseReduction=0;
  if(presentHeal){const expr={count:1,sides:6,modifier:stats.modifier};const heal=s.rules.rollMode==='manual'?recordManualRoll(expr,input.manualDamage?.[0]??[]):diceOwner(actor.name,'Present healing',()=>rollDice(expr,rng,'digital'));const restored=Math.min(updatedTarget.maximumHP-updatedTarget.currentHP,Math.max(0,heal.total));updatedTarget={...updatedTarget,currentHP:updatedTarget.currentHP+restored};reactiveEvents.push(updatedTarget.name+' restored '+restored+' HP from Present');}
  if(attack.hit){
   if(input.moveId==='spectral-thief'&&!substituteHP(updatedTarget)){[updatedActor,updatedTarget]=stealPositiveStats(updatedActor,updatedTarget);reactiveEvents.push(updatedActor.name+' stole positive stat changes from '+updatedTarget.name);}
   if(multi?.kind==='barrage'&&i===0){planned=diceOwner(actor.name,'Projectile count',()=>diceLabel('Barrage d4',()=>rng.nextInt(1,4)));controlRolls.push({kind:'count',value:planned,beforeStrike:1});}
   if(handler?.itemEffect==='swap-on-hit'){
    const item=updatedActor.pokemon.heldItemId;
    updatedActor=withHeldItem(updatedActor,updatedTarget.pokemon.heldItemId);
    updatedTarget=withHeldItem(updatedTarget,item);
   }else if(input.moveId==='spider-web'){
    updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]).filter(m=>m.kind!=='spider-web'||m.sourceId!==actor.id),{kind:'spider-web',sourceId:actor.id,dc:stats.saveDC,expiresRound:s.turn!.round+10}]};
   }else if(input.moveId==='string-shot'){
    if(!protectedBy(updatedTarget,'mist'))updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]),{kind:'string-shot',sourceId:actor.id,amount:stats.saveDC,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
   }else if(handler?.delayedAttack){
    const old=updatedActor.modifiers?.filter(m=>m.kind==='move-charge'&&m.moveId==='doom-desire')??[];
    updatedActor=stopConcentration(updatedActor);
    updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]),{kind:'move-charge',moveId:'doom-desire',targetId:updatedTarget.id,sourceId:updatedTarget.trainerId,sourceLevel:actor.level,dc:stats.modifier,amount:1,appliedRound:s.turn!.round+2,expiresRound:s.turn!.round+3,expiresOnTurn:false},...old.filter(m=>m.moveId!=='doom-desire')]};
    damage=resolveFixedDamage(0,1,false);
    reactiveEvents.push(definition.name+' will strike '+updatedTarget.name+' at the beginning of round '+(s.turn!.round+2));
   }else if(input.moveId==='sky-drop'&&!context.chargeRelease){
    if(!substituteHP(updatedTarget)){
     updatedActor=stopConcentration(updatedActor);
     updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]),{kind:'move-charge',moveId:'sky-drop',targetId:target.id,amount:0,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true}]};
     updatedTarget=grantTimed(updatedTarget,{kind:'grapple',moveId:'sky-drop',sourceId:actor.id,dc:stats.saveDC,reach:meleeReach,expiresRound:Number.MAX_SAFE_INTEGER});
     reactiveEvents.push(updatedTarget.name+' grappled by Sky Drop; may spend its next action to escape');
    }
   }else if(input.moveId==='sky-drop'&&context.chargeRelease&&isRaised(currentState,updatedTarget,registry)){
    damage=resolveFixedDamage(0,1,false);reactiveEvents.push(updatedTarget.name+' is airborne and takes no Sky Drop damage');
   }else if(handler?.statusOnly){/* No damage dice or damage evidence for a status-only attack. */}
   else if(struggle)amount=Math.max(0,2+stats.modifier+statDamageBonus(updatedActor));
   else{
    if(input.moveId==='fling'){
     const price=knownHeldItemPrice(activeHeldItem(s,actor));
     if(price===undefined)throw Error('Fling requires a verified item price');
     damage=resolveFixedDamage(Math.floor(price/100)+stats.stab,sportEffectiveness(updatedTarget,handler.type,moveEffectiveness(currentState,updatedActor,updatedTarget,handler.type,defender,registry,useForesight)),false);
    }else if(handler.damageFormula==='bide'){
     const stored=actor.modifiers?.find(m=>m.kind==='bide'&&m.moveId==='bide');
     damage=resolveFixedDamage(Math.max(0,(stored?.damageBonus??0)*2),1,false);
    }else if(input.moveId==='super-fang'&&critical&&input.buffChoice==='half-hp'){
     damage=resolveFixedDamage(Math.min(Math.floor(updatedTarget.currentHP/2),actor.level*5),sportEffectiveness(updatedTarget,handler.type,moveEffectiveness(currentState,updatedActor,updatedTarget,handler.type,defender,registry,useForesight)),false);
    }else if(handler.damageFormula==='target-level'){
     damage=resolveFixedDamage(updatedTarget.level,sportEffectiveness(updatedTarget,handler.type,moveEffectiveness(currentState,updatedActor,updatedTarget,handler.type,defender,registry,useForesight)),critical);
    }else{
    const tier=actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0;const faster=handler.speedTier&&Math.max(...Object.keys(updatedActor.speed).map(mode=>effectiveSpeed(updatedActor,mode as keyof PokemonCombatant['speed'],currentState)))>Math.max(...Object.keys(updatedTarget.speed).map(mode=>effectiveSpeed(updatedTarget,mode as keyof PokemonCombatant['speed'],currentState)));
    let [count,sides]=(bonusContinuation?handler.repeat!:handler.dice[Math.min(3,tier+(faster?1:0))]).split('d').map(Number);
    if(input.meFirstCopy)count*=2;
    const conditional=conditionalDamage(handler.conditional,updatedActor,updatedTarget);if(input.meFirstCopy)conditional.dice*=2;if(faster&&tier===3)conditional.dice*=2;if(handler.largeTargetDice&&['large','huge','gargantuan'].includes(defender.size))conditional.dice*=2;if(handler.stockpile)conditional.dice*=updatedActor.modifiers?.filter(m=>m.kind==='stockpile').length??0;
    if(handler.damageHistory&&damageHistoryApplies(currentState,updatedActor,updatedTarget,handler.damageHistory)){
     if(handler.damageHistory==='since-last-turn')conditional.total*=2;
     else conditional.dice*=2;
    }
    const chain=updatedActor.modifiers?.find(m=>m.kind==='damage-chain'&&m.moveId===input.moveId&&m.expiresRound===s.turn!.round+1);if(handler.chain&&!input.reaction&&chain)conditional.dice*=chain.amount??1;
    const sizes=['tiny','small','medium','large','huge','gargantuan'];const sizeBonus=handler.sizeBonus?Math.max(0,sizes.indexOf(species.size)-sizes.indexOf(defender.size))*stats.modifier:0;
    const ppBefore=actor.pokemon.learnedMoves.find(m=>m.moveId===input.moveId)?.pp;
    const extraPP=handler.ppDamage&&s.rules.trackPP&&ppBefore?.kind==='limited'&&definition.pp.kind==='limited'?Math.max(0,definition.pp.maximum-ppBefore.remaining)*stats.modifier:0;
    const targetPower=handler.targetMovePower?getMoveStats(updatedTarget.level,effectiveScores(updatedTarget),definition.movePower,defender.types,handler.type).modifier:stats.modifier;
    const damageMoveModifier=input.moveId==='spectral-thief'?getMoveStats(updatedActor.level,effectiveScores(updatedActor),definition.movePower,effectivePokemonTypes(updatedActor,species.types),handler.type,input.movePower).modifier:targetPower;
    const moveBonus=handler.damageFormula==='user-level-dice'?updatedActor.level:!handler?.noMoveBonus&&(!multi||multi.moveBonus&&(multi.kind==='fixed'||i===0))?damageMoveModifier:0;
    const terrainStab=terrainStabMultiplier(currentState,updatedActor,handler.type,registry),stab=!stabUsed&&input.moveId!=='swift'?stats.stab*terrainStab+(boosted||concentrating(updatedActor,'calm-mind')||concentrating(updatedActor,'tail-glow')||chargeReady(updatedActor,currentState)?stats.stab*terrainStab:0):0;stabUsed=true;
    damage=diceOwner(actor.name,multi?'Strike '+(i+1)+' damage roll':'Damage roll',()=>resolveDamage({count:(count+Math.min(count,punchHits)+bonusDice)*conditional.dice*echoMultiplier,sides,modifier:0},bonusContinuation||input.moveId==='swift'?0:moveBonus*terrainMovePowerMultiplier(currentState,updatedActor,handler.type,registry,moveBonus)*conditional.move*(handler.sunDoubleMove&&environmentAt(currentState).weather==='sun'?2:1)+loyaltyBonus+extraPP+fellBonus+sizeBonus+stab+abilityBonus+(handler.highHpProficiency&&before.currentHP*2>before.maximumHP?stats.proficiency:0)+statDamageBonus(updatedActor)+(rageUsed?0:rageDamageBonus(updatedActor))+(input.moveId==='charge-beam'&&attack.roll.natural>=10?stats.proficiency:0),sportEffectiveness(updatedTarget,handler.type,handler.freezeDry&&defender.types.includes('water')?(defender.types.some(t=>t!=='water'&&registry.species.find(p=>p.types.length===1&&p.types[0]===t)?.resistances.includes('ice'))?1:2):moveEffectiveness(currentState,updatedActor,updatedTarget,handler.type,defender,registry,useForesight)),critical,rng,{preTypeMultiplier:conditional.total,burned:updatedActor.nonvolatile?.kind==='burned',manual:s.rules.rollMode==='manual'?input.manualDamage??[]:undefined,digital:s.rules.rollMode==='digital'}));
    rageUsed=true;
    }
    afterType=damage.amount;amount=attackDamageAdjustments(damage.amount,handler.type);
    if(amount!==damage.amount)damage=Object.freeze({...damage,amount});
   }
   if(leafPenalty)amount=Math.floor(amount/2);
   if(partingPenalty)amount=Math.floor(amount/2);
   const beforeDefense=amount;amount=pollenHealing?amount:matBlockActive(updatedTarget,currentState)?0:handler?.ignoreDefense?amount:guarded?0:moveDamageAfterDefense(updatedTarget,amount,handler?.type??'typeless',damage?.multiplier??1,currentState);defenseReduction=beforeDefense-amount;if(handler?.nonlethal)amount=limitNonlethalDamage(updatedTarget,amount);
   if(handler?.ignoreDefense&&(guarded||kingsShieldActive(updatedTarget)))reactiveEvents.push(definition.name+' ignored damage prevention');
   if(shield&&handler?.ignoreDefense)reactiveEvents.push(definition.name+' ignored '+shield+' damage prevention');
   if(shield&&!handler?.ignoreDefense&&!pollenHealing){
    const prevented=amount;
    defenseReduction+=prevented;
    amount=0;
    if(prevented>0&&attackKind==='melee'&&!retaliated){
     retaliated=true;
     const shieldState={...next,combatants:next.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c.id===updatedActor.id?updatedActor:c)};
     if(shield==='baneful-bunker'){
      const poisoned=inflictStatus(updatedActor,'poisoned',updatedTarget.id,shieldState,registry);
      if(poisoned!==updatedActor)reactiveEvents.push(updatedActor.name+' was poisoned by Baneful Bunker');
      updatedActor=poisoned;
     }else{
      const multiplier=moveEffectiveness(shieldState,updatedTarget,updatedActor,'grass',species,registry,false);
      let retaliation=Math.floor(getProficiencyBonus(updatedTarget.level)*multiplier*environmentMultiplier(shieldState,updatedTarget,updatedActor,'grass',registry));
      for(const effect of evaluateAbility({hook:'before-damage',state:shieldState,owner:updatedActor,counterpart:updatedTarget,moveId:shield,damageType:'grass',amount:retaliation},registry))if(effect.kind==='damage-multiplier')retaliation=Math.floor(retaliation*effect.multiplier);
      retaliation=moveDamageAfterDefense(updatedActor,retaliation,'grass',multiplier,shieldState);
      updatedActor=concentrationDamage(applyDamage(updatedActor,retaliation,true,shieldState,updatedTarget.id),retaliation,rng,registry,shieldState);
      reactiveEvents.push(updatedActor.name+' took '+retaliation+' Grass damage from Spiky Shield');
     }
    }
   }else if(!pollenHealing&&input.selectMoveReaction&&amount>0&&!continuation){
    const beforeDamage={...next,combatants:next.combatants.map(c=>c.id===updatedActor.id?updatedActor:c.id===updatedTarget.id?updatedTarget:c)};
    const rerollDamage=damage?.rolls.length?()=>{
     const original=damage!;
     const repeated=diceOwner(actor.name,definition.name+' damage reroll',()=>resolveDamage(original.rolls[0].expression,0,original.multiplier,false,rng,{preTypeMultiplier:original.preTypeMultiplier,burned:original.rolls.length>1,digital:true}));
     const type=handler?.type??'typeless';
     let repeatedAmount=attackDamageAdjustments(repeated.amount,type);
     if(leafPenalty)repeatedAmount=Math.floor(repeatedAmount/2);
     if(partingPenalty)repeatedAmount=Math.floor(repeatedAmount/2);
     if(!(handler?.ignoreDefense||input.moveId==='psychic-fangs'))repeatedAmount=moveDamageAfterDefense(updatedTarget,repeatedAmount,type,original.multiplier,currentState);
     if(handler?.nonlethal)repeatedAmount=Math.min(repeatedAmount,updatedTarget.temporaryHP+Math.max(0,updatedTarget.currentHP-1));
     return repeatedAmount;
    }:undefined;
    const reactions=beforeAttackDamage(beforeDamage,updatedActor,updatedTarget,input.selectMoveReaction,i,attackKind==='melee'?'melee':'ranged',amount,rng,registry,handler?.ignoreDefense||input.moveId==='psychic-fangs',rerollDamage,input.moveId,false,handler?.type??'typeless');
    next=reactions.state;
    updatedActor=pokemon(next,updatedActor.id);
    updatedTarget=pokemon(next,updatedTarget.id);
    if(reactions.message)reactiveEvents.push(reactions.message);
    defenseReduction+=amount-reactions.amount;
    amount=reactions.amount;
   }
   if(damage&&amount!==damage.amount)damage=Object.freeze({...damage,amount});
   if(pollenHealing){const restored=Math.min(updatedTarget.maximumHP-updatedTarget.currentHP,Math.max(0,amount));updatedTarget={...updatedTarget,currentHP:updatedTarget.currentHP+restored};reactiveEvents.push(updatedTarget.name+' restored '+restored+' HP from Pollen Puff');amount=0;}
   else updatedTarget=concentrationDamage(applyDamage(updatedTarget,amount,true,currentState,updatedActor.id,handler?.type??'typeless'),substituteOverflow(updatedTarget,amount),rng,registry,currentState);
   const beakCharge=updatedTarget.modifiers?.find(m=>m.kind==='move-charge'&&m.moveId==='beak-blast'&&m.amount===0);
   if(attack.hit&&beakCharge&&definition.range.trim().toLowerCase()==='melee'){
    updatedActor=inflictStatus(updatedActor,'burned',updatedTarget.id,currentState,registry);
    reactiveEvents.push(updatedActor.name+' was burned by Beak Blast');
   }
   if(handler?.recoil){const recoil=Math.floor(amount*handler.recoil);recoilDamage+=recoil;updatedActor=concentrationDamage(applyDamage(updatedActor,recoil,true,currentState),recoil,rng,registry,{...currentState,combatants:currentState.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c)});}
   if(handler?.drain){const dealt=before.currentHP-updatedTarget.currentHP+before.temporaryHP-updatedTarget.temporaryHP;updatedActor={...updatedActor,currentHP:Math.min(updatedActor.maximumHP,updatedActor.currentHP+Math.floor(dealt*(typeof handler.drain==='number'?handler.drain:0.5)))};}
  }
  if(attack.hit&&updatedTarget.pokemon.heldItemId){
   const item=updatedTarget.pokemon.heldItemId;
   if(['bug-bite','pluck'].includes(input.moveId)&&combatBerry(item)&&!substituteHP(before)&&updatedActor.currentHP>0){updatedTarget=withHeldItem(updatedTarget,undefined);updatedActor=eatBerry(updatedActor,item!,currentState,rng,registry);reactiveEvents.push(updatedActor.name+' ate '+item);}
   if(handler?.itemEffect==='remove'||input.moveId==='incinerate'&&berryType(item))updatedTarget=withHeldItem(updatedTarget,undefined);
   if(!updatedActor.pokemon.heldItemId&&(handler?.itemEffect==='steal'||handler?.itemEffect==='steal-on-failed-save')){
    if(handler.itemEffect==='steal-on-failed-save')secondarySave=rollMoveSave(updatedTarget,updatedActor,currentState,'dex');
    if(!secondarySave?.success){
     updatedActor=withHeldItem(updatedActor,item);
     updatedTarget=withHeldItem(updatedTarget,undefined);
    }
   }
  }
  if(attack.hit&&handler?.push&&input.buffChoice!=='no-push'&&updatedTarget.currentHP>0)updatedTarget=pushAway(currentState,attackPosition,updatedTarget,handler.push);
  if(!attack.hit&&handler?.missDamage){recoilDamage+=handler.missDamage;updatedActor=concentrationDamage(applyDamage(updatedActor,handler.missDamage,true,currentState),handler.missDamage,rng,registry,currentState);}
  if(handler?.trap&&attack.hit&&!continuation&&updatedTarget.currentHP>0){const kind=handler.trap;updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]).filter(m=>!(m.kind===kind&&m.sourceId===actor.id&&m.moveId===input.moveId)),{kind,sourceId:actor.id,moveId:input.moveId,dc:stats.saveDC,appliedRound:s.turn!.round,lastUseRound:s.turn!.round,...(kind==='grapple'?{reach:meleeReach}:{}),expiresRound:handler.rounds?s.turn!.round+handler.rounds:Number.MAX_SAFE_INTEGER}]};}
  if(continuation&&repeatEffect)updatedTarget={...updatedTarget,modifiers:updatedTarget.modifiers?.map(m=>m===repeatEffect||m.kind===repeatEffect.kind&&m.sourceId===actor.id&&m.moveId===input.moveId?{...m,lastUseRound:s.turn!.round}:m)};
  if(handler?.mudPenalty&&attack.hit&&updatedTarget.currentHP>0&&!protectedBy(updatedTarget,'mist')&&(updatedTarget.modifiers??[]).filter(m=>m.kind==='mud-slap').length<5)updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]),{kind:'mud-slap',expiresRound:Number.MAX_SAFE_INTEGER}]};
  if(handler?.groundRaised&&attack.hit&&updatedTarget.currentHP>0&&isRaised(currentState,updatedTarget,registry)){updatedTarget=knockProne(updatedTarget);updatedTarget=throughNextTurn(updatedTarget,currentState,'grounded',{sourceId:actor.id,moveId:input.moveId,appliedRound:s.turn!.round});}
  if(handler?.proneThreshold&&attack.hit&&attack.roll.natural>=handler.proneThreshold&&updatedTarget.currentHP>0)updatedTarget=knockProne(updatedTarget);
  if(!substituteHP(before)&&handler?.randomStatus&&attack.hit&&attack.roll.natural>=15&&updatedTarget.currentHP>0){const face=diceOwner(actor.name,'Secret Power effect',()=>diceLabel('Secret Power d6',()=>rng.nextInt(1,6)));const effects=['poisoned','burned','confused','frozen','paralyzed','asleep'] as const;let allowed=true;if(input.selectMoveReaction){const reaction=beforeStatusApplication(next,actor,updatedTarget,input.selectMoveReaction,definition.name,input.moveId+':random-status:'+i);next=reaction.state;allowed=!reaction.cancelled;const shield=next.combatants.find(c=>c.id===updatedTarget.id);if(reaction.cancelled&&shield?.kind==='pokemon')updatedTarget={...updatedTarget,pokemon:{...updatedTarget.pokemon,learnedMoves:shield.pokemon.learnedMoves}};}if(allowed)updatedTarget=inflictStatus(updatedTarget,effects[face-1],actor.id,currentState,registry);}
  if(handler?.allScoreBoost&&attack.hit&&attack.roll.natural>=19&&(updatedActor.modifiers??[]).filter(m=>m.kind==='all-score-boost').length<5)updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]),{kind:'all-score-boost',expiresRound:handler.allScoreRounds?s.turn!.round+handler.allScoreRounds:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};
  if(handler?.permanentPenalty&&attack.hit&&attack.roll.natural>=handler.permanentPenalty.threshold&&updatedTarget.currentHP>0&&!protectedBy(updatedTarget,'mist')){const kind=handler.permanentPenalty.kind==='ac'?'persistent-ac-penalty' as const:'persistent-attack-penalty' as const;const mods=updatedTarget.modifiers??[];const amount=mods.filter(m=>m.kind===kind).reduce((n,m)=>n+(m.amount??1),0);if(amount<5)updatedTarget={...updatedTarget,modifiers:[...mods,{kind,amount:1,moveId:input.moveId,expiresRound:Number.MAX_SAFE_INTEGER,...(['liquidation','shadow-bone','rock-smash'].includes(input.moveId)?{expiresOnTurn:true}:{})}]};}
  if(!substituteHP(before)&&(saveRule?.mode==='on-hit'&&attack.hit||saveRule?.mode==='on-approach'&&!input.reaction&&approachedTarget(s,actor,target.id,20))&&updatedTarget.currentHP>0){
   secondarySave=rollMoveSave(updatedTarget,updatedActor,currentState,saveRule.ability);
   if(!secondarySave.success){
    const previous=updatedTarget.nonvolatile;
    updatedTarget=applyCondition(applySaveEffect(updatedTarget,currentState),input.moveId+':secondary-save-status:'+i);
    if(handler?.doublePoison&&!previous&&updatedTarget.nonvolatile?.kind==='poisoned')updatedTarget={...updatedTarget,nonvolatile:{...updatedTarget.nonvolatile,poisonDamageMultiplier:2}};
   }
  }
  if(handler?.nextRoll&&!automatic&&attack.hit&&attack.roll.natural>=(handler.nextThreshold??20)){if(handler.nextRoll==='next-attack-bonus'||handler.nextRoll==='next-attack-advantage')updatedActor=grantNextRoll(updatedActor,handler.nextRoll);else if(updatedTarget.currentHP>0)updatedTarget=grantTargetNextRoll(updatedTarget,handler.nextRoll);}
  if(!substituteHP(before)&&handler?.status&&!automatic&&(!handler.beforeTurnOnly||s.initiative.findIndex(slot=>slot.combatantIds.includes(target.id))>s.turn!.slotIndex)&&(attack.hit||handler.status.onMiss)&&attack.roll.natural>=(actor.level>=17?handler.status.threshold17??handler.status.threshold:handler.status.threshold)&&updatedTarget.currentHP>0){let allowed=true;if(input.selectMoveReaction){const reaction=beforeStatusApplication(next,actor,updatedTarget,input.selectMoveReaction,definition.name,input.moveId+':status:'+i);next=reaction.state;allowed=!reaction.cancelled;const shield=next.combatants.find(c=>c.id===updatedTarget.id);if(reaction.cancelled&&shield?.kind==='pokemon')updatedTarget={...updatedTarget,pokemon:{...updatedTarget.pokemon,learnedMoves:shield.pokemon.learnedMoves}};}if(allowed){updatedTarget=handler.status.kind==='ability-suppression'?grantTimed(updatedTarget,{kind:'ability-suppression',expiresRound:Math.max(s.turn!.round+10,updatedTarget.modifiers?.find(m=>m.kind==='ability-suppression')?.expiresRound??0),expiresOnTurn:true}):inflictStatus(updatedTarget,handler.status.kind,actor.id,currentState,registry);if(handler.status.secondary)updatedTarget=inflictStatus(updatedTarget,handler.status.secondary,actor.id,currentState,registry);}}
  if(input.moveId==='leech-seed'&&attack.hit&&updatedTarget.currentHP>0){
   next={...next,combatants:next.combatants.map(c=>c.modifiers?.some(m=>m.kind==='leech-seed'&&m.sourceId===actor.id)?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='leech-seed'||m.sourceId!==actor.id)}:c)};
   updatedTarget={...updatedTarget,modifiers:[...(updatedTarget.modifiers??[]).filter(m=>m.kind!=='leech-seed'||m.sourceId!==actor.id),{kind:'leech-seed',sourceId:actor.id,sourceLevel:actor.level,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};
   reactiveEvents.push(updatedTarget.name+' was seeded');
  }
  if(input.moveId==='throat-chop'&&attack.hit&&updatedTarget.currentHP>0){
   const turns=diceOwner(actor.name,'Throat Chop duration d4',()=>rng.nextInt(1,4));
   const expiresRound=nextOwnRound(s,updatedTarget)+turns-1;
   updatedTarget=grantTimed(updatedTarget,{kind:'throat-chop',sourceId:actor.id,expiresRound:Math.max(expiresRound,updatedTarget.modifiers?.find(m=>m.kind==='throat-chop')?.expiresRound??0),expiresOnTurn:true,expiresAtEnd:true});
   reactiveEvents.push(updatedTarget.name+' cannot activate sound-based moves for '+turns+' turn(s)');
  }
  if(handler?.infestation&&attack.hit&&updatedTarget.currentHP>0){const duration=diceOwner(actor.name,'Infestation duration',()=>diceLabel('Infestation duration d4',()=>rng.nextInt(1,4)));updatedTarget=grantTimed(updatedTarget,{kind:'infestation',sourceId:actor.id,sourceLevel:actor.level,damageBonus:stats.modifier,dc:stats.saveDC,amount:duration,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});}
  if(handler?.binding&&attack.hit&&updatedTarget.currentHP>0){
   const kind=handler.binding;
   const mobile=Object.keys(updatedTarget.speed).some(mode=>effectiveSpeed(updatedTarget,mode as keyof PokemonCombatant['speed'],currentState)>0);
   if(!protectedBy(updatedTarget,'mist')||kind==='toxic-thread')updatedTarget=grantTimed(updatedTarget,{kind,sourceId:actor.id,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true,...(kind==='toxic-thread'&&protectedBy(updatedTarget,'mist')?{amount:0}:{})},false);
   if(kind==='toxic-thread'&&updatedTarget.modifiers?.some(m=>m.kind===kind))updatedTarget=inflictStatus(updatedTarget,'poisoned',actor.id,currentState,registry);
   if(kind==='glaciate'&&mobile&&Object.keys(updatedTarget.speed).every(mode=>effectiveSpeed(updatedTarget,mode as keyof PokemonCombatant['speed'],currentState)===0))updatedTarget=inflictStatus(updatedTarget,'frozen',actor.id,currentState,registry);
  }
  if(handler?.timedHit&&(attack.hit||(handler as {timedOnRoll?:boolean}).timedOnRoll)&&attack.roll.natural>=(handler.timedThreshold??1)){
   const kind=handler.timedHit;
   if(kind==='flame-charge')updatedActor=grantTimed(updatedActor,{kind,amount:Math.min(30,5+(updatedActor.modifiers?.find(m=>m.kind===kind)?.amount??0)),expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});
   else if(kind==='fell-stinger'&&before.currentHP>0&&updatedTarget.currentHP===0)updatedActor=grantTimed(updatedActor,{kind,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true});
   else if(kind==='crush-claw')updatedActor=grantTimed(updatedActor,{kind,targetId:updatedTarget.id,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});
   else if((kind==='shadow-ball'||kind==='attack-disadvantage'||kind==='mud-shot')&&updatedTarget.currentHP>0&&!protectedBy(updatedTarget,'mist'))updatedTarget=throughNextTurn(updatedTarget,s,kind);
  }
  if(handler?.wakeTarget&&attack.hit&&before.volatile.some(x=>x.kind==='asleep'))updatedTarget=recover(updatedTarget,'asleep');
  if(!presentHeal&&!handler?.preserveSleep&&!handler?.statusOnly&&handler?.itemEffect!=='swap-on-hit'&&!['string-shot','spider-web'].includes(input.moveId)&&(!handler?.randomStatus||before.volatile.some(x=>x.kind==='asleep'))&&(!multi||attack.hit&&amount>0)&&updatedTarget.currentHP>0&&updatedTarget.volatile.some(x=>x.kind==='asleep')&&sleepRecovery(diceOwner(target.name,'Sleep recovery',()=>statusFace(s,rng,20,input.manualSleep))))updatedTarget=recover(updatedTarget,'asleep');
  if(attack.hit&&!pollenHealing&&!['string-shot','spider-web'].includes(input.moveId)){
   // Acid Armor triggers from the shield present at the instant of a melee hit.
   if(concentrating(before,'acid-armor')&&attackKind==='melee'&&updatedActor.currentHP>0){
    const dc=concentration(before)!.dc!;
    let reactiveState:EncounterState={...next,combatants:next.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c.id===updatedActor.id?updatedActor:c)};
    let avoided=false;
    if(input.selectMoveReaction){
     const reaction=beforeMoveEffect(reactiveState,before,updatedActor,input.selectMoveReaction,'Acid Armor',rng,'retaliation:'+i);
     next=reactiveState=reaction.state;
     updatedActor=pokemon(next,updatedActor.id);
     avoided=reaction.avoided;
    }
    const fieldAbility=fieldSaveAbility(reactiveState,updatedActor,'con');
  const bonus=getAbilityModifier(effectiveScores(updatedActor)[fieldAbility])+(species.savingThrows.includes(fieldAbility)?getProficiencyBonus(updatedActor.level)*(concentrating(updatedActor,'meditate')?2:1):0)+saveBoost(updatedActor);
    const save=avoided?undefined:diceOwner(updatedActor.name,'Acid Armor'+' '+fieldAbility.toUpperCase()+' save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(updatedActor,'save'),disadvantage:statusDisadvantages(updatedActor,'save',fieldAbility),bonusDice:concentrationRollDice(updatedActor,'save',reactiveState)},'digital'));
    let acidAmount=0;
    if(save&&save.total<dc){
     const mult=moveEffectiveness(reactiveState,before,updatedActor,'poison',species,registry,false);
     const acid=diceOwner(before.name,'Acid Armor retaliation',()=>resolveDamage({count:before.level>=10?2:1,sides:6,modifier:0},0,mult,false,rng,{digital:true}));
     acidAmount=Math.floor(acid.amount*environmentMultiplier(reactiveState,before,updatedActor,'poison'));
     for(const effect of evaluateAbility({hook:'before-damage',state:reactiveState,owner:updatedActor,counterpart:before,damageType:'poison',amount:acidAmount},registry))if(effect.kind==='damage-multiplier')acidAmount=Math.floor(acidAmount*effect.multiplier);
     acidAmount=moveDamageAfterDefense(updatedActor,acidAmount,'poison',mult,reactiveState);
     updatedActor=concentrationDamage(applyDamage(updatedActor,acidAmount,true,reactiveState,before.id,'poison',false),acidAmount,rng,registry,reactiveState);
    }
    if(save)reactiveEvents.push(before.name+' Acid Armor: '+updatedActor.name+' CON '+save.total+' vs DC '+dc+(save.total>=dc?' resisted':', '+acidAmount+' poison damage'));
   }
   for(const effect of evaluateAbility({hook:'after-damage',state:currentState,owner:before,counterpart:updatedActor,moveId:input.moveId,amount,melee:input.moveId==='fire-lash'||definition.range.trim().toLowerCase()==='melee',knockedOut:updatedTarget.currentHP===0},registry)){
    if(effect.kind!=='retaliation'||(effect.optional&&input.declineAbility))continue;
    const roll=effect.roll?diceOwner(target.name,'Ability retaliation',()=>statusFace(s,rng,4,input.manualAbility)):undefined;
    const retaliationMultiplier=sportEffectiveness(updatedActor,effect.damageType,typeMultiplier(effect.damageType,species));
    let retaliationAmount=roll===undefined||roll===4?Math.floor(effect.amount*retaliationMultiplier):0;
    for(const passive of evaluateAbility({hook:'before-damage',state:currentState,owner:updatedActor,counterpart:before,damageType:effect.damageType,amount:retaliationAmount},registry))if(passive.kind==='damage-multiplier')retaliationAmount=Math.floor(retaliationAmount*passive.multiplier);
    retaliationAmount=damageAfterDefense(updatedActor,retaliationAmount,effect.damageType,retaliationMultiplier);updatedActor=concentrationDamage(applyDamage(updatedActor,retaliationAmount,true,currentState,before.id,effect.damageType,false),retaliationAmount,rng,registry,{...currentState,combatants:currentState.combatants.map(c=>c.id===updatedTarget.id?updatedTarget:c)});abilityEvents.push({abilityId:target.pokemon.abilityId!,roll,amount:retaliationAmount});
   }
  }
  total+=amount;
  strikes.push({attack,automatic,damage,afterType,amount,defenseReduction,hpLost:before.currentHP-updatedTarget.currentHP,temporaryHpLost:before.temporaryHP-updatedTarget.temporaryHP,critical});
  if(updatedActor.currentHP<=0||updatedTarget.currentHP<=0)break;
  if(multi?.kind==='chain'&&attack.hit&&i<(input.moveId==='thrash'?2:4)){const value=diceOwner(actor.name,'Continue combo',()=>diceLabel('Continue on 3 or 4 (d4)',()=>rng.nextInt(1,4)));controlRolls.push({kind:'continue',value,beforeStrike:i+2});if(value>=3)planned++;}
  if(!attack.hit&&(multi?.kind==='fixed'&&multi.stopOnMiss||multi?.kind==='barrage'||multi?.kind==='chain'))break;
 }
 if(handler?.petalDance&&!input.reaction&&updatedActor.currentHP>0)updatedActor=petalDanceAfterUse(updatedActor,s);
 if(input.moveId==='thrash'&&updatedActor.currentHP>0)updatedActor=inflictStatus(updatedActor,'confused',updatedActor.id,s,registry);
 if(handler?.recharge)updatedActor=startRecharge(updatedActor,handler.recharge,input.moveId,s.turn!.round);
 if(handler?.hyperspaceFury)updatedActor=throughNextTurn(updatedActor,s,'hyperspace-fury');
 const {attack,damage,afterType}=strikes[0];const amount=total;if(handler?.stockpile)updatedActor={...updatedActor,modifiers:updatedActor.modifiers?.filter(m=>m.kind!=='stockpile')};
 if(handler?.chain||updatedActor.modifiers?.some(m=>m.kind==='damage-chain')){const old=updatedActor.modifiers?.find(m=>m.kind==='damage-chain'&&m.moveId===input.moveId&&m.expiresRound===s.turn!.round+1);const used=old?.amount??1;const valid=handler?.chain&&!input.reaction&&attack.hit&&(input.moveId!=='rollout'||amount>0&&effectiveSpeed(updatedActor,'walking',s)>0);updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]).filter(m=>m.kind!=='damage-chain'),...(valid&&handler?.chain?[{kind:'damage-chain' as const,moveId:input.moveId,amount:input.moveId==='rollout'&&used===handler.chain?1:Math.min(handler.chain,used*2),expiresRound:s.turn!.round+2,expiresOnTurn:true}]:[])]};}
 if(handler?.repeatDamage){
  const kind=handler.repeatDamage;
  const modifiers=(updatedActor.modifiers??[]).filter(m=>m.kind!==kind);
  if(attack.hit)modifiers.push(kind==='echoed-voice'
   ?{kind,amount:echoMultiplier,expiresRound:s.turn!.round+1,expiresOnTurn:true}
   :{kind,targetId:target.id,amount:Math.min(4,punchHits+1),expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true});
  updatedActor={...updatedActor,modifiers};
  if(kind==='echoed-voice'&&!attack.hit){
   const ids=new Set(echoSources.map(source=>source.id));
   const reset=<T extends Combatant>(p:T):T=>ids.has(p.id)?{...p,modifiers:p.modifiers?.filter(m=>m.kind!==kind)}:p;
   updatedTarget=reset(updatedTarget);
   next={...next,combatants:next.combatants.map(reset)};
  }
 }
 if(updatedActor.currentHP>0&&['u-turn','volt-switch'].includes(input.moveId))updatedActor={...updatedActor,moveSwitchRequest:{targetId:actor.id,kind:'self'}};
 if(input.moveId==='circle-throw'&&attack.hit&&!substituteHP(target)&&updatedTarget.currentHP>0)updatedActor={...updatedActor,moveSwitchRequest:{targetId:target.id,kind:'forced',sourceLevel:actor.level}};
 if(input.moveId==='fling'||input.moveId==='natural-gift')updatedActor=rememberConsumedItem(withHeldItem(updatedActor,undefined),actor.pokemon.heldItemId!,s);
 if(input.moveId==='outrage'&&updatedActor.currentHP>0)updatedActor={...stopConcentration(updatedActor),modifiers:[...(stopConcentration(updatedActor).modifiers??[]),{kind:'outrage',targetId:target.id,amount:1,appliedRound:s.turn!.round,expiresRound:s.turn!.round+3,expiresOnTurn:true}]};
 if(input.moveId==='dragon-ascent')updatedActor=grantTimed(updatedActor,{kind:'hyperspace-fury',expiresRound:s.turn!.round+1,expiresOnTurn:true});
 if(input.moveId==='dragon-hammer'||input.moveId==='dragon-ascent'){
  if(input.moveId==='dragon-hammer'||attack.hit){
   const dice=handler!.dice[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0];
   const [count,sides]=dice.split('d').map(Number);
   const shared=damage?.subtotal??diceOwner(actor.name,'Dragon Hammer shared damage',()=>rollDice({count,sides,modifier:stats.damageBonus},rng,'digital')).total;
   next=dragonSplash({...next,combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},updatedActor,updatedTarget,actor.position,input.moveId,Math.max(0,shared),stats.saveDC,rng,registry);
  }
 }
 if(input.moveId==='pay-day'&&strikes.some(strike=>strike.attack.hit))next=scatterPayDay(next,actor,target);
 if(input.moveId==='clear-smog'&&attack.hit)updatedTarget=clearStatChanges(updatedTarget);
 if(input.moveId==='fire-spin'){updatedActor=stopConcentration(updatedActor);if(attack.hit&&updatedTarget.currentHP>0)updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]),{kind:'fire-spin',targetId:target.id,amount:3,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]};}
 if(handler?.selfEffect){const kind=handler.selfEffect;updatedActor={...updatedActor,modifiers:[...(updatedActor.modifiers??[]).filter(m=>m.kind!==kind),{kind,...(kind==='close-combat'?{targetId:target.id}:{}),expiresRound:kind==='superpower'?Number.MAX_SAFE_INTEGER:s.turn!.round+1,expiresOnTurn:true}]};}
 if(context.chargeRelease&&input.moveId==='sky-drop')updatedTarget={...updatedTarget,modifiers:updatedTarget.modifiers?.filter(m=>m.kind!=='grapple'||m.moveId!=='sky-drop'||m.sourceId!==actor.id)};
 if(context.chargeRelease)updatedActor=finishChargedMove(updatedActor,input.moveId);
 if(strikes.length)updatedActor=recordAttackResult(updatedActor,input.moveId,s.turn!.round,strikes.some(strike=>strike.attack.hit));
 let state:EncounterState=freeze(normalizeConcentration(postMoveEffectReactions(s,{...next,rngState:rng.snapshot(),...(reactiveEvents.length?{concentrationEvents:[...(next.concentrationEvents??[]),...reactiveEvents]}:{}),combatants:next.combatants.map(c=>c.id===actor.id?updatedActor:c.id===target.id?updatedTarget:c)},actor.id,definition.name,input.selectMoveReaction,rng,registry),s));
 if(input.moveId==='sludge-bomb'&&attack.hit){const point=updatedTarget.position??target.position??{x:0,y:0,elevation:0};state=freeze(createZone(state,{id:`${actor.id}:sludge-bomb:${s.turnNumber??1}`,kind:'sludge-bomb',ownerId:actor.id,point,radius:5,expiresRound:s.turn!.round+1,createdTurn:s.turnNumber??1,concentration:false,triggered:[],poisonOnSaveFailure:true,saveDC:stats.saveDC}));}
 const outcome=battleOutcome(state);if(completeOnOutcome&&outcome.finished){const completed=completeEncounter(state,state.version);state=freeze({...completed,version:v+1});}return freeze({state,save:undefined,...(secondarySave?{secondarySave}:{}),...(guaranteed||continuation?{automaticHit:true}:{}),attack,damage,amount,afterType,abilityEvents,...((['hidden-power','multi-attack','revelation-dance','natural-gift'].includes(input.moveId)||handler?.type!==context.handler?.type)?{resolvedDamageType:handler.type}:{}),...(recoilDamage?{recoilDamage}:{}),...(input.moveId==='string-shot'&&attack.hit&&protectedBy(target,'mist')?{effectPrevented:'Mist prevented the speed reduction'}:{}),...(quickPath.length?{quickMovement:quickPath.length*5}:{}),defenseReduction:strikes.reduce((n,h)=>n+h.defenseReduction,0),...(multi?{multiHit:{strikes,controlRolls}}:{}),outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});

}
