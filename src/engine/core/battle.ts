import {naturePowerMove,sleepTalkMove,metronomeMove,delegatedMoveIds} from './delegated-moves';
import {copiedMove,recordLastMove} from './move-history';
import {mimicChoice} from './mimic';
import {interceptDoubleTeam} from './double-team';
import {resolveDestinyBonds} from './destiny-bond';
import {relocationPoint,landMoveJumps} from './move-relocation';
import {tickSmokeBlind} from './smoke-wall';
import {psychoShiftSelection} from './moves/definitions/psycho-shift';
import {fieldDamageType,fieldSaveAbility} from './battle-fields';
import {knownHeldItemPrice} from './shop-items';
import {activeHeldItem} from './item-suppression';
import {dynamicAreaType} from './moves/mechanics/dynamic-typing';
import {petalDanceAfterUse} from './moves/mechanics/petal-dance';
import {tickRagePowder} from './moves/mechanics/rage-powder';
import {tickInfestation} from './moves/mechanics/infestation';
import {bindingKind,bindingLabel,releaseBindings,type BindingAction} from './moves/mechanics/bindings';
import { foresightType, moveEffectiveness } from "./immunity-effects";
import { moveRestriction, concentrationAdvantage, reconcileMovement, concentrationRollDice, concentration, concentrating, stopConcentration, normalizeConcentration, withinUproar, wakeUproar, withinField, imprisonBlocksMove } from "./concentration";
import { effectiveScores, saveBoost, powerChoices, recordActivity, withoutWorkUp, clearAcupressure } from "./advanced-modifiers";
import { moveApproach, attackApproachPath } from "./special-moves";
import { effectiveSpeed, moveDamageAfterDefense, moveResource, sportEffectiveness } from "./defensive-effects";
import { battleMoveTargetEligible } from "./support-moves";
import { sketchActivation, fireActivationPowder, beforeMoveEffect, interceptHealing, type SelectMoveReaction } from "./move-reactions";
import { rollDice } from "./dice";
import { environmentAt, environmentMultiplier, terrainPreventsBonusAction, tickEnvironment, tickGrassyTerrain } from "./environment";
import { expireSludgeAtTurnStart, triggerZones } from './persistent-zones';
import { tacticalCover } from "./targeting";
import { getAbilityModifier } from "./ability-scores";
import { evaluateAbility } from "./ability-effects";
import { faintedReplacementOptions } from "./battle-completion";
import type { GameDataRegistry } from "../data/registry";
import { activePoisonClouds, areaMoves, insidePoisonCloud, validAreaPoint, directionalArea } from "./area-moves";
import { nextOffensePenalty } from "./next-attack-effects";
import type { AbilityKey } from "../data/types";
import { ELEMENTAL_TYPES } from "../data/types";
import type { Combatant, EncounterState, PokemonCombatant, Position, NonvolatileStatus } from "./types";
import { spendTurnResource, spendMovement, completeEncounter, endTurn, spendReaction } from "./encounter";
import { restoreRandom, diceOwner, withDice } from "./random";
import { rollD20, recordManualD20, type RollSources } from "./d20";
import { getProficiencyBonus } from "./progression";
import { resolveDamage, typeMultiplier } from "./resolution";
import { getMoveStats } from "./move-power";
import {recordApproach} from './approach-history';
import {tickLeechSeed} from './moves/mechanics/leech-seed';
import {outrageTurn} from './outrage';
import {phaseState,isPhaseMove,phaseLanding,preparePhaseTurn,clearPhase} from './phase-state';
import {multiAttackType,revelationDanceType} from './moves/mechanics/dynamic-typing';
import {berryType,naturalGiftType} from './moves/mechanics/berry-types';
import { statusRestrictions, statusDisadvantages, paralysisBlocksTurn, sleepRecovery, confusionOutcome, frozenRecovery, opportunityCandidates, webEscapeEffect } from "./status-rules";
import { createRulesetSnapshot, type RulesetOverrides, type RulesetPreset } from "./rules";
import { freeze, active, pokemon, battlefieldDistance, inflictStatus, startRecharge, applyDamage, battleOutcome, concentrationDamage, statusFace, applyVolatile, recover } from "./moves/mechanics";
import { handlers, statusSaves, debuffs } from "./moves/definitions";
import { getMovePlan, resolveMove, battleMoveRange, moveBlockedByRecharge, canThawWithMove, type MovePlan } from './moves/MoveManager';
import { advanceBide,chargedMoveReady,finishBideTurn,finishChargedMove } from './moves/mechanics/charged-move';
import type { BattleMoveInput } from './moves/context';
import { chosenTargetMoves, chosenTargetCount, chosenTargetMinimum } from './moves/multi-target';

export { battlefieldDistance, applyDamage, applyNonvolatile, applyVolatile, battleOutcome } from './moves/mechanics';
export { battleMoveRange, battleMoveTiming, moveBlockedByRecharge, supportedBattleMoves } from './moves/MoveManager';


/** Spend the current action to suppress opportunity attacks against this Pokémon until turn end. */
export function disengageBattlePokemon(s:EncounterState,v:number,id:string):EncounterState {
 active(s,v);const actor=pokemon(s,id);
 if(statusRestrictions(actor).incapacitated||actor.actionForfeited)throw new Error('Incapacitated');
 const next=spendTurnResource(s,v,id,'action');
 return freeze({...next,turn:{...next.turn!,disengagedIds:[...(next.turn!.disengagedIds??[]),id]}});
}
export function moveOnGrid(s:EncounterState,v:number,id:string,destination:Position){active(s,v);const c=s.combatants.find(c=>c.id===id);if(s.rules.battlefield!=='grid'||!c?.position||destination.elevation!==c.position.elevation)throw new Error('Unsupported movement');if(s.rules.opportunityAttacks&&s.rules.reactions&&!s.turn?.disengagedIds?.includes(id))throw new Error('Manual resolution required: opportunity attacks');if(c.kind==='pokemon'&&(phaseState(c)||statusRestrictions(c).incapacitated))throw new Error('Incapacitated');const next=spendMovement(s,v,id,Math.ceil(battlefieldDistance(c.position,destination)/(c.kind==='pokemon'?statusRestrictions(c).movementMultiplier:1))); return freeze({...next,combatants:next.combatants.map(x=>x.id===id?recordApproach(s,x,destination):x)});}

function executeBattleMoveCore(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome=true,sleepDelegated=false,grantedAction=false){
 active(s,v);const actor=pokemon(s,input.actorId);let target=pokemon(s,input.targetId);let plan:MovePlan=getMovePlan(input.moveId);const sunnyImmediate=!actor.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId===input.moveId)&&['solar-beam','solar-blade'].includes(input.moveId)&&environmentAt(s).weather==='sun';if(!battleMoveTargetEligible(actor,target,input.moveId,sunnyImmediate,registry))throw new Error('Invalid move target');
 if(concentrating(actor,'uproar'))throw Error('Uproar prevents using other moves');
 const chargeRelease=chargedMoveReady(actor,input.moveId);
 if(input.moveId==='vital-throw'&&!chargeRelease&&input.buffChoice!=='hold')plan={...plan,kind:'direct',support:undefined,handler:plan.handler?{...plan.handler,charge:false}:undefined} as unknown as MovePlan;
 const {handler,struggle}=plan;
 if(input.moveId==='vital-throw'&&chargeRelease&&actor.modifiers?.find(m=>m.kind==='vital-throw')?.targetId!==target.id)throw Error('Vital Throw must release against its original target');
 const definition=registry.getMove(input.moveId);if(!definition||plan.kind==='reaction'||plan.kind==='unsupported')throw new Error('Manual resolution required: unsupported move');
 if(definition.actionKind==='bonus-action'&&terrainPreventsBonusAction(s,actor,registry))throw Error('Psychic Terrain prevents bonus actions for grounded creatures in the area');
 const restriction=moveRestriction(s,actor,input.moveId,target.id,!!handler&&(handler.dice.length>0||(handler.damageFormula==='target-level'||handler.damageFormula==='actor-hp'))&&!['string-shot','spider-web'].includes(input.moveId)&&(!handler.charge||chargeRelease)||struggle,input.buffChoice);if(restriction)throw Error(restriction);
 for(const [owner,counterpart] of (plan.area?.ignoreAbilities||handler?.ignoreAbilities?[[actor,target]]:[[actor,target],[target,actor]])){const effects=evaluateAbility({hook:'before-attack',state:s,owner,counterpart,moveId:input.moveId},registry);const manual=effects.find(effect=>effect.kind==='manual');if(manual?.kind==='manual')throw new Error(`Manual resolution required: ${manual.reason}`);}
 const thawUser=!input.reaction&&canThawWithMove(actor,input.moveId);
 const snoreWhileAsleep=(sleepDelegated||!!plan.area?.requiresSleep)&&actor.volatile.some(effect=>effect.kind==='asleep')&&actor.nonvolatile?.kind!=='frozen'&&!actor.paralysisBlocked&&!actor.modifiers?.some(effect=>effect.kind==='slack-off');
 if(statusRestrictions(thawUser?recover(actor,'frozen'):actor).incapacitated&&!snoreWhileAsleep||(!input.reaction&&actor.actionForfeited))throw new Error('Incapacitated');if(input.reaction&&(!statusRestrictions(actor).reactions||definition.timing.trim().toLowerCase()!=='1 action'||(!struggle&&(!handler||handler.itemEffect==='swap-on-failed-save'||handler.save?.mode==='damage'||definition.range.trim().toLowerCase()!=='melee'))))throw new Error('Invalid reaction move');
 const species=registry.getSpecies(actor.pokemon.speciesId),defender=registry.getSpecies(target.pokemon.speciesId);if(!species||!defender)throw new Error('Unknown species');
 if(input.moveId==='amnesia'&&(input.buffChoice==='amnesia'||!input.buffChoice||!actor.pokemon.learnedMoves.some(m=>m.moveId===input.buffChoice)))throw new Error('Choose another learned move to forget');
 if(input.moveId==='bulk-up'&&(input.buffChoice!=='attack'&&input.buffChoice!=='ac'))throw new Error('Choose Bulk Up attack or AC');
 if(input.moveId==='power-trick'&&!powerChoices.some(k=>k===input.buffChoice))throw new Error('Choose a non-Constitution ability score');
 if(!['bulk-up','power-trick','amnesia','power-split','power-swap','belch','super-fang','psycho-shift','smokescreen','teleport','mimic','whirlwind','future-sight','vital-throw'].includes(input.moveId)&&input.buffChoice!==undefined&&(input.moveId!=='strength'||input.buffChoice!=='no-push'))throw new Error('Invalid buff choice');
 if(input.moveId==='future-sight'&&input.buffChoice!==undefined&&(input.buffChoice!=='delay'||chargeRelease))throw Error('Invalid Future Sight delay');
 if(input.moveId==='vital-throw'&&input.buffChoice!==undefined&&(input.buffChoice!=='hold'||chargeRelease))throw Error('Vital Throw can only choose hold when first used');
 if(input.moveId==='whirlwind'&&input.buffChoice!==undefined&&(input.buffChoice!=='escape'||s.kind!=='wild'||actor.sideId!=='side-0'||actor.wildEscapeCredit))throw Error('Whirlwind escape credit requires a wild encounter and no prior credit');
 if(input.moveId==='belch'&&input.buffChoice!==undefined&&(input.buffChoice!=='consume-berry'||!berryType(activeHeldItem(s,actor))))throw Error('Belch requires a held berry to consume');
 if(input.moveId==='super-fang'&&input.buffChoice!==undefined&&input.buffChoice!=='half-hp')throw Error('Invalid Super Fang choice');
 if(input.moveId==='mimic')mimicChoice(actor,target,input.buffChoice);
 if(input.moveId==='psycho-shift')psychoShiftSelection(s,actor,target,input);
 if(input.moveId==='fling'&&knownHeldItemPrice(activeHeldItem(s,actor))===undefined)throw Error('Fling requires a held item with a verified handbook price');
 if(input.moveId==='natural-gift')naturalGiftType(activeHeldItem(s,actor));
 if(input.moveId==='judgment')dynamicAreaType(input.moveId,actor,s);
 if(input.moveId==='multi-attack')multiAttackType(actor,registry,input.damageTypeChoice);
 else if(input.moveId==='flying-press'?(input.damageTypeChoice!=='fighting'&&input.damageTypeChoice!=='flying'):input.damageTypeChoice!==undefined)throw new Error('Choose Flying Press fighting or flying damage');
 if(input.defensiveTypeChoice!==undefined&&!ELEMENTAL_TYPES.includes(input.defensiveTypeChoice))throw Error('Invalid defensive type choice');
 if(!['conversion','camouflage','conversion-2'].includes(input.moveId)&&input.defensiveTypeChoice!==undefined)throw Error('Invalid defensive type choice');
 const currentAreaRule=plan.area;
 if(moveBlockedByRecharge(actor,input.moveId)&&!(grantedAction&&actor.roarOfTime?.turn===(s.turnNumber??1)))throw Error('Recharging prevents attacks');
 const areaPointRange=currentAreaRule?.pointRange??(plan.support?.effect==='zone'?plan.support.pointRange:undefined);
 if(input.moveId==='splash'||input.moveId==='teleport')relocationPoint(s,actor,input.moveId,input.areaPoint,input.buffChoice);
 else if(areaPointRange!==undefined&&s.rules.battlefield==='grid'&&(plan.support?.effect!=='charge'||chargeRelease||sunnyImmediate)){
  if(!actor.position||!input.areaPoint||!validAreaPoint(s,actor.position,input.areaPoint,areaPointRange,directionalArea(currentAreaRule)))throw Error('Choose a legal area point in range');
  if(currentAreaRule?.explosion&&(!target.position||target.position.x!==input.areaPoint.x||target.position.y!==input.areaPoint.y||target.position.elevation!==input.areaPoint.elevation))throw Error('Explosion point must match the selected target');
 }else if(input.areaPoint&&!(plan.support?.effect==='charge'&&input.moveId==='shadow-force'&&chargeRelease)&&!['copycat','mirror-move'].includes(input.moveId))throw Error('Unexpected area point');
 const meleeReach=species.size==='huge'||species.size==='gargantuan'?10:5;
 const approach=moveApproach(input.moveId);
 const phaseRelease=chargeRelease&&isPhaseMove(input.moveId);
 const phaseDestination=phaseRelease||['hyperspace-hole','spectral-thief','dragon-ascent'].includes(input.moveId)?phaseLanding(s,actor,target,battleMoveRange(registry,actor,input.moveId)!,meleeReach,input.moveId==='shadow-force'?input.areaPoint:undefined):undefined;
 if(phaseDestination===null)throw Error('No legal reappearance square within range');
 const quickPath=approach?attackApproachPath(s,actor,target,meleeReach,approach):[];
 if(!quickPath)throw new Error('No legal '+definition.name+' route');
 const attackPosition=phaseDestination??quickPath[quickPath.length-1]??actor.position;
 if(s.rules.battlefield==='grid'){if(!attackPosition||!target.position||battlefieldDistance(attackPosition,target.position)>(input.reaction||approach||phaseRelease||['hyperspace-hole','spectral-thief','dragon-ascent'].includes(input.moveId)?meleeReach:battleMoveRange(registry,actor,input.moveId)!))throw new Error('Target out of range');}
 const cover=actor.id!==target.id&&attackPosition&&target.position?tacticalCover(quickPath.length?{...s,combatants:s.combatants.map(c=>c.id===actor.id?{...c,position:attackPosition}:c)}:s,attackPosition,target.position):'none';if(cover==='full')throw new Error('Target has full cover (line of sight blocked)');
 const repeatEffect=handler?.repeat&&!input.reaction?target.modifiers?.find(m=>m.kind===handler.trap&&m.sourceId===actor.id&&m.moveId===input.moveId):undefined;if(repeatEffect?.lastUseRound===s.turn!.round)throw Error('Continuation requires a subsequent turn');const continuation=!!repeatEffect;const bonusContinuation=continuation&&handler?.repeat!=='scaled';
 const learned=actor.pokemon.learnedMoves.find(m=>m.moveId===input.moveId);if(!struggle&&!learned)throw new Error('Move not learned');if(s.rules.trackPP&&learned?.pp.kind==='limited'&&learned.pp.remaining<=0&&!struggle&&!chargeRelease)throw new Error('No PP');
 if(s.rules.rollMode!=='manual'&&(input.manualAttack||input.manualDamage))throw new Error('Manual rolls disabled');
 let next=grantedAction||chargeRelease&&input.moveId==='future-sight'?{...s,version:v+1}:input.reaction?spendReaction(s,v,actor.id):spendTurnResource(s,v,actor.id,bonusContinuation||chargeRelease&&input.moveId==='swords-dance'?'bonus-action':moveResource(definition.timing));let rng=restoreRandom(s.rngState);let acting=actor;if(actor.volatile.some(x=>x.kind==='confused')){const result=confusionOutcome(diceOwner(actor.name,'Confusion check',()=>statusFace(s,rng,20,input.manualConfusion)),actor.level);if(result.recovered)acting=recover(actor,'confused',2);if(result.forfeit){const hurt={...concentrationDamage(applyDamage(actor,result.selfDamage,false,s),result.selfDamage,rng,registry,s),actionForfeited:true};let state:EncounterState=freeze({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===actor.id?hurt:c),turn:{...next.turn!,resources:s.rules.initiative==='shared'?s.turn!.resources:{actionAvailable:false,bonusActionAvailable:false}}});const outcome=battleOutcome(state);if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});}} if(quickPath.length||phaseDestination){acting={...acting,position:attackPosition};next={...next,combatants:next.combatants.map(c=>c.id===actor.id?acting:c)};} if(phaseRelease){acting=clearPhase(acting);next={...next,combatants:next.combatants.map(c=>c.id===actor.id?acting:c)};} const support=plan.support;
 if(thawUser){acting=recover(acting,'frozen');next={...next,combatants:next.combatants.map(c=>c.id===actor.id?acting:c)};}
 const meFirstDamage=!!handler&&(handler.dice.length>0||!!handler.damageFormula)&&!handler.statusOnly&&!handler.charge&&!handler.delayedAttack&&!handler.repeat||!!currentAreaRule?.dice&&!currentAreaRule.cloud;
 if(!input.meFirstCopy&&input.selectMoveReaction&&actor.id!==target.id&&s.rules.reactions&&next.reactionAvailable[target.id]&&statusRestrictions(target).reactions&&!target.mimicSlot&&!target.delegatedMoveSlot&&!['fake-out','sucker-punch'].includes(input.moveId)&&meFirstDamage&&['direct','status','area'].includes(plan.kind)&&!handler?.charge&&!handler?.delayedAttack&&!handler?.repeat&&withinField(s,target,acting,40)){
  const learned=target.pokemon.learnedMoves.find(m=>m.moveId==='me-first');
  const range=battleMoveRange(registry,target,input.moveId);
  if(learned&&!imprisonBlocksMove(s,target,'me-first')&&(!s.rules.trackPP||learned.pp.kind!=='limited'||learned.pp.remaining>0)&&battleMoveTargetEligible(target,acting,input.moveId)&&range!==undefined&&withinField(s,target,acting,range)&&(!target.position||!acting.position||tacticalCover(s,target.position,acting.position)!=='full')){
   const choice=input.selectMoveReaction({key:JSON.stringify(['me-first',actor.id,target.id,input.moveId,s.turnNumber]),actorId:target.id,moveIds:['me-first'],incomingMove:definition.name+' activation'});
   if(choice==='me-first'){
    const paid=spendReaction(next,next.version,target.id),original=target.pokemon.learnedMoves.find(m=>m.moveId===input.moveId);
    const prepared={...target,pokemon:{...target.pokemon,learnedMoves:[...target.pokemon.learnedMoves.filter(m=>m.moveId!==input.moveId).map(m=>s.rules.trackPP&&m.moveId==='me-first'&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m),{moveId:input.moveId,pp:{kind:'unlimited' as const}}]}};
    const copyState={...paid,rngState:rng.snapshot(),combatants:paid.combatants.map(p=>p.id===target.id?prepared:p)};
    const copiedTargetIds=chosenTargetMoves[input.moveId]&&input.targetIds?input.targetIds.map((_,i)=>chosenTargetMoves[input.moveId].distinct&&i>0?next.combatants.find(c=>c.kind==='pokemon'&&c.sideId===actor.sideId&&c.id!==actor.id&&c.deployment==='active'&&c.currentHP>0)?.id??actor.id:actor.id):undefined;
    const copied=executeBattleMove(copyState,copyState.version,registry,{actorId:target.id,targetId:actor.id,moveId:input.moveId,meFirstCopy:true,...(copiedTargetIds?{targetIds:copiedTargetIds}:{}),...(input.areaPoint?{areaPoint:input.areaPoint}:{}),...(input.damageTypeChoice?{damageTypeChoice:input.damageTypeChoice}:{})},false,false,true);
    next={...copied.state,version:v+1,combatants:copied.state.combatants.map(p=>{
     if(p.kind!=='pokemon'||p.id!==target.id)return p;
     const moves=p.pokemon.learnedMoves.filter(m=>m.moveId!==input.moveId);
     if(original)moves.splice(target.pokemon.learnedMoves.findIndex(m=>m.moveId===input.moveId),0,original);
     return {...p,pokemon:{...p.pokemon,learnedMoves:moves}};
    }),concentrationEvents:[...(copied.state.concentrationEvents??[]),target.name+' used Me First to copy '+definition.name]};
    rng=restoreRandom(next.rngState);acting=pokemon(next,actor.id);target=pokemon(next,target.id);
    if(acting.currentHP<=0){
     const used={...acting,pokemon:{...acting.pokemon,learnedMoves:acting.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:Math.max(0,m.pp.remaining-1)}}:m)}};
     let state=freeze(normalizeConcentration({...next,combatants:next.combatants.map(p=>p.id===used.id?used:p)},s));const outcome=battleOutcome(state);
     if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
     return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id,supportMessage:'Me First interrupted the move'});
    }
   }
  }
 }
 if(input.selectMoveReaction){next=sketchActivation(next,acting,input.moveId,input.selectMoveReaction,registry);const changed=next.combatants.find(c=>c.id===target.id);if(changed?.kind==='pokemon')target=changed;}
 const baseActivationType=dynamicAreaType(input.moveId,acting,s)??(input.moveId==='natural-gift'?naturalGiftType(activeHeldItem(s,acting)):input.moveId==='multi-attack'?multiAttackType(acting,registry,input.damageTypeChoice):input.moveId==='revelation-dance'?revelationDanceType(acting):definition.typing.kind==='fixed'?definition.typing.type:undefined);
 const activationType=fieldDamageType(s,acting,baseActivationType);
 if(activationType==='fire'&&input.selectMoveReaction&&(!plan.support||plan.support.effect!=='charge'||chargeRelease||sunnyImmediate)){
  next=fireActivationPowder(next,acting,input.selectMoveReaction,rng,registry);
  const victim=next.combatants.find(c=>c.id===actor.id);
  if(victim?.kind==='pokemon'){
   acting=victim;
   if(victim.currentHP<=0){
    const used={...victim,pokemon:{...victim.pokemon,learnedMoves:victim.pokemon.learnedMoves.map(m=>s.rules.trackPP&&!chargeRelease&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
    let state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===used.id?used:c)},s));
    const outcome=battleOutcome(state);
    if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
    return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id,supportMessage:'Powder interrupted the move'});
   }
  }
 }
 const useForesight=activationType!==undefined&&foresightType(activationType)&&!!acting.modifiers?.some(m=>m.kind==='foresight');
 if(useForesight){acting={...acting,modifiers:acting.modifiers?.filter(m=>m.kind!=='foresight')};next={...next,combatants:next.combatants.map(c=>c.id===acting.id?acting:c)};}
 const offensive=!!(handler&&!handler.charge||struggle||debuffs[input.moveId]||statusSaves[input.moveId]||
  (support?.effect==='concentration'&&['disable','feather-dance','imprison','taunt'].includes(input.moveId))||support?.effect==='miracle-eye'||support?.offensive||
  ((currentAreaRule?.ability||currentAreaRule?.automatic)&&!currentAreaRule.cloud));
 const penalized=offensive&&acting.modifiers?.some(m=>m.kind===nextOffensePenalty);
 const penaltySources=[...(penalized?['Next offensive move penalty']:[]),...(input.meFirstCopy?['Me First']:[])];
 if(penalized){
  acting={...acting,modifiers:acting.modifiers?.filter(m=>m.kind!==nextOffensePenalty)};
  next={...next,combatants:next.combatants.map(c=>c.id===acting.id?acting:c)};
 }
 if(plan.kind==='area')return resolveMove(plan,{s, next, v, registry, input, actor, acting, target, definition, species, defender, rng, penaltySources, useForesight, completeOnOutcome, handler, struggle, continuation, bonusContinuation, repeatEffect, cover, attackPosition, quickPath, meleeReach});
 if(actor.id!==target.id){
  const duplicate=interceptDoubleTeam(next,acting,target,registry,rng,plan.kind==='direct'&&!handler?.statusOnly&&!handler?.delayedAttack&&!handler?.itemEffect&&!handler?.present&&!(handler?.pollenPuff&&actor.sideId===target.sideId)&&(struggle||!!handler?.dice.length||!!handler?.damageFormula));
  const reaction=duplicate.avoided?{...duplicate,encored:undefined}:input.selectMoveReaction?beforeMoveEffect(duplicate.state,acting,target,input.selectMoveReaction,definition.name,rng,'target',handler?.bypassAvoidance,{registry,moveId:input.moveId}):{state:duplicate.state,avoided:false,encored:undefined};
  next=reaction.state;
  if(reaction.encored)acting=reaction.encored;
  target=pokemon(next,target.id);
  if(reaction.avoided){
   let used:PokemonCombatant={...recordActivity(acting),...(!support&&!debuffs[input.moveId]&&!statusSaves[input.moveId]?{helped:false}:{}),
    pokemon:{...acting.pokemon,learnedMoves:acting.pokemon.learnedMoves.map(move=>s.rules.trackPP&&!chargeRelease&&!struggle&&move.moveId===input.moveId&&move.pp.kind==='limited'?{...move,pp:{kind:'limited' as const,remaining:move.pp.remaining-1}}:move)}};
   if(input.moveId==='final-gambit')used=stopConcentration({...used,currentHP:0,temporaryHP:0});
   if(handler?.petalDance&&!input.reaction)used=petalDanceAfterUse(used,s);
if(input.moveId==='thrash')used=inflictStatus(used,'confused',used.id,s,registry);
   if(handler?.recharge)used=startRecharge(used,handler.recharge,input.moveId,s.turn!.round);
   if(chargeRelease&&input.moveId==='vital-throw')used=finishChargedMove(used,input.moveId);
   if(chargeRelease&&!phaseRelease&&input.moveId!=='vital-throw'||support?.effect==='concentration'||support?.effect==='zone'||support?.effect==='odor-sleuth'||['spotlight','guard-split','guard-swap','speed-swap'].includes(input.moveId)||input.moveId==='fire-spin')used=stopConcentration(used);
   if(handler?.selfEffect){const kind=handler.selfEffect;used={...used,modifiers:[...(used.modifiers??[]).filter(m=>m.kind!==kind),{kind,...(kind==='close-combat'?{targetId:target.id}:{}),expiresRound:kind==='superpower'?Number.MAX_SAFE_INTEGER:s.turn!.round+1,expiresOnTurn:true}]};}
   let state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===used.id?used:c)},s));
   if(input.moveId==='final-gambit'&&completeOnOutcome&&battleOutcome(state).finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
   return freeze({state,save:undefined,attack:undefined,damage:undefined,amount:0,supportMessage:duplicate.avoided?'Double Team absorbed '+definition.name:'The target avoided '+definition.name,outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
  }
 }

 return resolveMove(plan,{s, next, v, registry, input, actor, acting, target, definition, species, defender, rng, penaltySources, useForesight, completeOnOutcome, handler, struggle, continuation, bonusContinuation, repeatEffect, cover, attackPosition, quickPath, meleeReach});
}
/** Public and reaction entry: direct physical multi-hit callers use one ordered die sequence. */
function recordMoveUse<T extends {state:EncounterState}>(result:T,actorId:string,moveId:string,targetId?:string):T{
 result={...result,state:recordLastMove(result.state,actorId,moveId,targetId)};
 const actor=result.state.combatants.find(c=>c.id===actorId);
 if(actor?.kind!=='pokemon'||!actor.pokemon.learnedMoves.some(m=>m.moveId==='last-resort')||actor.usedMoveIds?.includes(moveId))return result;
 const updated={...actor,usedMoveIds:[...(actor.usedMoveIds??[]),moveId]};
 return {...result,state:{...result.state,combatants:result.state.combatants.map(c=>c.id===actorId?updated:c)}};
}
function executeCopiedMove(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome:boolean):ReturnType<typeof executeBattleMoveCore>{
 active(s,v);
 const actor=pokemon(s,input.actorId),target=pokemon(s,input.targetId);
 const randomOrTerrain=['sleep-talk','nature-power','metronome'].includes(input.moveId);
 if(input.reaction||!randomOrTerrain&&actor.id===target.id||!battleMoveTargetEligible(actor,target,input.moveId))throw Error('Invalid copying target');
 if(!randomOrTerrain&&s.rules.battlefield==='grid'&&(!actor.position||!target.position||battlefieldDistance(actor.position,target.position)>50||tacticalCover(s,actor.position,target.position)==='full'))throw Error('Copying target must be visible within 50 feet');
 const restriction=moveRestriction(s,actor,input.moveId,target.id,false);
 if(restriction)throw Error(restriction);
 const original=actor.pokemon.learnedMoves.find(m=>m.moveId===input.moveId);
 if(!original||s.rules.trackPP&&original.pp.kind==='limited'&&original.pp.remaining<=0)throw Error('No PP or copying move not learned');
 if(actor.mimicSlot||actor.delegatedMoveSlot)throw Error('Nested temporary copying is not supported');
 if(input.moveId!=='sleep-talk'&&(statusRestrictions(actor).incapacitated||actor.actionForfeited))throw Error('Incapacitated');
 const rng=restoreRandom(s.rngState);
 const moveId=input.moveId==='metronome'?metronomeMove(actor,rng):input.moveId==='nature-power'?naturePowerMove(input.buffChoice):input.moveId==='sleep-talk'?sleepTalkMove(actor,registry,rng):copiedMove(s,actor,target,input.moveId);
 const definition=moveId?registry.getMove(moveId):undefined,plan=getMovePlan(moveId??'');
 const failed=(reason:string):ReturnType<typeof executeBattleMoveCore>=>{
  const spent=spendTurnResource(s,v,actor.id,'action');
  const state=freeze({...spent,rngState:rng.snapshot(),combatants:spent.combatants.map(c=>c.id===actor.id?{...actor,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}}:c)});
  return recordMoveUse({state,save:undefined,attack:undefined,damage:undefined,amount:0,supportMessage:reason,outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id},actor.id,input.moveId,input.targetId);
 };
 if(!moveId||!definition||delegatedMoveIds.includes(moveId)||plan.kind==='unsupported'||plan.kind==='reaction'){
  if(randomOrTerrain)return failed('Selected move cannot be executed: '+(definition?.name??moveId??'no eligible move'));
  throw Error('Copied move requires an executable non-recursive move');
 }
 if(actor.modifiers?.some(m=>m.kind==='move-recharge'&&m.moveId===input.moveId))throw Error('Recharging prevents copying');
 const existing=actor.pokemon.learnedMoves.find(m=>m.moveId===moveId);
 // A temporary execution slot supplies the copied move with no PP cost of its own.
 // Preserve the original move list including an existing copy of that move.
 const prepared={...actor,pokemon:{...actor.pokemon,learnedMoves:[...actor.pokemon.learnedMoves.filter(m=>m.moveId!==moveId),{moveId,pp:{kind:'unlimited' as const}}]}};
 const state={...s,rngState:rng.snapshot(),combatants:s.combatants.map(c=>c.id===actor.id?prepared:c)};
 const targetId=plan.support?.target==='self'?actor.id:target.id;
 const delegatedInput={...input,moveId,targetId,...(input.moveId==='nature-power'?{buffChoice:undefined}:{})};
 if(randomOrTerrain&&!battleMoveTargetEligible(prepared,pokemon(state,targetId),moveId))return failed('Selected move has no legal target');
 let result:ReturnType<typeof executeBattleMoveCore>;
 try{result=executeBattleMove(state,v,registry,delegatedInput,completeOnOutcome,input.moveId==='sleep-talk');}catch(error){if(input.moveId==='metronome'&&error instanceof Error&&/Target out of range|full cover|No legal|Choose a legal area point|Unexpected area point|Invalid move target|requires a held item|requires a known held berry|Choose Flying Press|Invalid buff choice/.test(error.message))return failed(definition.name+' failed: '+error.message);throw error;}
 const restored=result.state.combatants.map(c=>{
  if(c.kind!=='pokemon'||c.id!==actor.id)return c;
  if(hasPendingDelegatedCharge(c,moveId))return {...c,delegatedMoveSlot:{moveId,sourceMoveId:input.moveId},pokemon:{...c.pokemon,learnedMoves:c.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:Math.max(0,m.pp.remaining-1)}}:m)}};
  const learnedMoves=c.pokemon.learnedMoves.filter(m=>m.moveId!==moveId);
  const originalIndex=actor.pokemon.learnedMoves.findIndex(m=>m.moveId===moveId);
  if(existing)learnedMoves.splice(originalIndex,0,existing);
  return {...c,pokemon:{...c.pokemon,learnedMoves:learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:Math.max(0,m.pp.remaining-1)}}:m)}};
 });
 const resolved={...result,state:{...result.state,combatants:restored},moveId:input.moveId,supportMessage:'Copied '+definition.name+('supportMessage' in result&&result.supportMessage?': '+result.supportMessage:'')};
 return recordMoveUse(resolved,actor.id,input.moveId,input.targetId);
}
function hasPendingDelegatedCharge(actor:PokemonCombatant,moveId:string){return actor.modifiers?.some(m=>['move-charge','bide','phase-charge','vital-throw'].includes(m.kind)&&m.moveId===moveId)??false;}
function clearDelegatedMoveSlot<T extends ReturnType<typeof executeBattleMoveCore>>(result:T,actorId:string,moveId:string):T{
 const actor=result.state.combatants.find(c=>c.kind==='pokemon'&&c.id===actorId);
 if(actor?.kind!=='pokemon'||actor.delegatedMoveSlot?.moveId!==moveId||hasPendingDelegatedCharge(actor,moveId))return result;
 const {delegatedMoveSlot:_,...rest}=actor;
 return {...result,state:{...result.state,combatants:result.state.combatants.map(c=>c.id===actorId?{...rest,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.filter(m=>m.moveId!==moveId)}}:c)}} as T;
}
function executeAssist(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome:boolean):ReturnType<typeof executeBattleMoveCore>{
 active(s,v);
 const actor=pokemon(s,input.actorId),ally=pokemon(s,input.targetId);
 if(input.reaction||actor.id===ally.id||actor.sideId!==ally.sideId||statusRestrictions(actor).incapacitated||statusRestrictions(ally).incapacitated||actor.actionForfeited||ally.actionForfeited||!s.turn?.resources.actionAvailable)throw Error('Assist requires an available action and conscious ally');
 if(moveRestriction(s,actor,'assist',ally.id,false)||terrainPreventsBonusAction(s,actor,registry))throw Error('Assist is restricted');
 const original=actor.pokemon.learnedMoves.find(m=>m.moveId==='assist');
 if(!original||s.rules.trackPP&&original.pp.kind==='limited'&&original.pp.remaining<=0)throw Error('No Assist PP');
 const candidates=s.combatants.filter((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.deployment==='active'&&p.currentHP>0);
 const explicit=input.buffChoice?candidates.find(p=>p.id===input.buffChoice):undefined;
 if(input.buffChoice&&!explicit)throw Error('Invalid Assist recipient');
 const choices=ally.pokemon.learnedMoves.flatMap(m=>{
  const definition=registry.getMove(m.moveId),plan=getMovePlan(m.moveId),range=battleMoveRange(registry,ally,m.moveId);
  if(!definition||definition.timing.trim().toLowerCase()!=='1 action'||delegatedMoveIds.includes(m.moveId)||!['direct','status','area','support'].includes(plan.kind)||plan.kind==='reaction'||range===undefined||s.rules.trackPP&&m.pp.kind==='limited'&&m.pp.remaining<=0)return [];
  const victim=(explicit?[explicit]:candidates).find(p=>battleMoveTargetEligible(ally,p,m.moveId)&&withinField(s,ally,p,range)&&(!ally.position||!p.position||tacticalCover(s,ally.position,p.position)!=='full'));
  return victim?[{moveId:m.moveId,victim}]:[];
 });
 const paid=spendTurnResource(s,v,actor.id,'bonus-action');
 const used={...actor,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId==='assist'&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
 const prepared={...paid,combatants:paid.combatants.map(c=>c.id===actor.id?used:c)};
 const choice=choices.length&&input.selectMoveReaction?input.selectMoveReaction({key:JSON.stringify(['assist',actor.id,ally.id,explicit?.id??'automatic',s.turnNumber]),actorId:ally.id,moveIds:choices.map(c=>c.moveId),incomingMove:'Assist: choose an action'+(explicit?' against '+explicit.name:'')}):undefined;
 const selected=choices.find(c=>c.moveId===choice);
 if(!selected)return recordMoveUse({state:prepared,save:undefined,attack:undefined,damage:undefined,amount:0,outcome:battleOutcome(prepared),moveId:'assist',actorId:actor.id,targetId:ally.id,supportMessage:'Assist was declined or had no eligible action'},actor.id,'assist',ally.id);
 const result=executeBattleMove(prepared,prepared.version,registry,{actorId:ally.id,targetId:selected.victim.id,moveId:selected.moveId,...(input.targetIds?{targetIds:input.targetIds}:{}),...(input.areaPoint?{areaPoint:input.areaPoint}:{}),...(input.damageTypeChoice?{damageTypeChoice:input.damageTypeChoice}:{}),selectMoveReaction:input.selectMoveReaction},false,false,true);
 let state=recordLastMove({...result.state,version:v+1,turn:result.state.turn&&prepared.turn?{...result.state.turn,resources:prepared.turn.resources}:result.state.turn},ally.id,selected.moveId,selected.victim.id);
 const outcome=battleOutcome(state);
 if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
 return recordMoveUse({...result,state,outcome,moveId:'assist',actorId:actor.id,targetId:ally.id,supportMessage:ally.name+' performed '+selected.moveId+' for Assist'},actor.id,'assist',ally.id);
}
function executeInstruct(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome:boolean):ReturnType<typeof executeBattleMoveCore>{
 active(s,v);
 const actor=pokemon(s,input.actorId),target=pokemon(s,input.targetId);
 if(input.reaction||!battleMoveTargetEligible(actor,target,'instruct')||statusRestrictions(actor).incapacitated||actor.actionForfeited||concentrating(actor,'uproar'))throw Error('Invalid Instruct actor or target');
 if(s.rules.battlefield==='grid'&&(!actor.position||!target.position||battlefieldDistance(actor.position,target.position)>60||tacticalCover(s,actor.position,target.position)==='full'))throw Error('Instruct target must be visible within 60 feet');
 const restriction=moveRestriction(s,actor,'instruct',target.id,false);
 if(restriction)throw Error(restriction);
 const learned=actor.pokemon.learnedMoves.find(m=>m.moveId==='instruct');
 if(!learned||s.rules.trackPP&&learned.pp.kind==='limited'&&learned.pp.remaining<=0)throw Error('No Instruct PP');
 const history=target.lastActionMove;
 if(!history)throw Error('Instruct requires a previous action or bonus-action move');
 const id=history.moveId,plan=getMovePlan(id),definition=registry.getMove(id);
 const original=target.pokemon.learnedMoves.find(m=>m.moveId===id);
 if(!original||!definition||!['1 action','1 bonus action'].includes(definition.timing.trim().toLowerCase())||delegatedMoveIds.includes(id)||!['direct','status','area','support'].includes(plan.kind)||plan.kind==='reaction'||target.mimicSlot||target.delegatedMoveSlot)throw Error('Instruct repeat requires an executable non-recursive move');
 if(input.damageTypeChoice||input.defensiveTypeChoice)throw Error('Unsupported Instruct repeat choice');
 const victim=pokemon(s,input.buffChoice??history.targetId);
 if(!battleMoveTargetEligible(target,victim,id))throw Error('Invalid Instruct repeat target');
 // Repeated moves can require a fresh destination/area selection. Keep the
 // command's targetId for the Instruct recipient and pass the selected move's
 // target list separately to the nested move dispatcher.
 if(input.targetIds&&(input.targetIds[0]!==victim.id||input.targetIds.some(id=>!s.combatants.some(c=>c.kind==='pokemon'&&c.id===id&&c.deployment==='active'&&c.currentHP>0))))throw Error('Invalid Instruct repeat target selection');
 const paid=spendTurnResource(s,v,actor.id,'action');
 const used={...actor,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId==='instruct'&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
 const prepared={...target,pokemon:{...target.pokemon,learnedMoves:target.pokemon.learnedMoves.map(m=>m.moveId===id?{...m,pp:{kind:'unlimited' as const}}:m)}};
 const state={...paid,combatants:paid.combatants.map(c=>c.id===actor.id?used:c.id===target.id?prepared:c)};
 const result=executeBattleMove(state,state.version,registry,{actorId:target.id,targetId:victim.id,moveId:id,...(input.targetIds?{targetIds:input.targetIds}:{}),...(input.areaPoint?{areaPoint:input.areaPoint}:{}),...(input.damageTypeChoice?{damageTypeChoice:input.damageTypeChoice}:{}),...(input.defensiveTypeChoice?{defensiveTypeChoice:input.defensiveTypeChoice}:{}),selectMoveReaction:input.selectMoveReaction},false,false,true);
 const combatants=result.state.combatants.map(c=>c.kind==='pokemon'&&c.id===target.id?{...c,pokemon:{...c.pokemon,learnedMoves:c.pokemon.learnedMoves.map(m=>m.moveId===id?original:m)}}:c);
 let restored:EncounterState={...result.state,version:v+1,turn:result.state.turn&&paid.turn?{...result.state.turn,resources:paid.turn.resources}:result.state.turn,combatants};
 const outcome=battleOutcome(restored);
 if(completeOnOutcome&&outcome.finished)restored=freeze({...completeEncounter(restored,restored.version),version:v+1});
 return recordMoveUse({...result,state:restored,outcome,moveId:'instruct',actorId:actor.id,targetId:target.id,supportMessage:target.name+' repeated '+definition.name+' without spending PP'},actor.id,'instruct',target.id);
}
type DelegatedMoveExecutor=(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome:boolean)=>ReturnType<typeof executeBattleMoveCore>;
const delegatedMoveExecutors:Readonly<Record<string,DelegatedMoveExecutor>>=Object.freeze({
 assist:executeAssist,instruct:executeInstruct,
 copycat:executeCopiedMove,'mirror-move':executeCopiedMove,'nature-power':executeCopiedMove,'sleep-talk':executeCopiedMove,metronome:executeCopiedMove,
});
function executeBattleMove(s:EncounterState,v:number,registry:GameDataRegistry,input:BattleMoveInput,completeOnOutcome=true,sleepDelegated=false,grantedAction=false):ReturnType<typeof executeBattleMoveCore>{
 const owner=pokemon(s,input.actorId),extra=owner.roarOfTime;
 if(!input.reaction&&extra?.turn===(s.turnNumber??1)&&extra.remaining>0&&!s.turn?.resources.actionAvailable&&input.moveId!=='roar-of-time'){
  const plan=getMovePlan(input.moveId),definition=registry.getMove(input.moveId);
  if(definition?.timing.trim().toLowerCase()==='1 action'&&extra.targetIds.includes(input.targetId)&&['direct','status'].includes(plan.kind)&&!delegatedMoveIds.includes(input.moveId)&&!plan.handler?.charge&&!chosenTargetMoves[input.moveId]){
   const result=executeBattleMoveCore(s,v,registry,input,completeOnOutcome,false,true);
   const remaining=extra.remaining-1,targetIds=extra.targetIds.filter(id=>id!==input.targetId);
   return recordMoveUse({...result,state:{...result.state,combatants:result.state.combatants.map(c=>c.kind==='pokemon'&&c.id===owner.id?{...c,roarOfTime:remaining>0?{...extra,remaining,targetIds}:undefined}:c)}},owner.id,input.moveId,input.targetId);
  }
 }
 const delegated=delegatedMoveExecutors[input.moveId];
 if(delegated)return delegated(s,v,registry,input,completeOnOutcome);
 const selected=input.moveId==='psycho-shift'?undefined:input.targetIds??(input.moveId==='swift'?Array(chosenTargetCount('swift',pokemon(s,input.actorId).level)!).fill(input.targetId):undefined);
 if(selected){
  const rule=chosenTargetMoves[input.moveId];
  if(!rule)throw Error('This move does not accept multiple target selection');
  const expectedCount=chosenTargetCount(input.moveId,pokemon(s,input.actorId).level)!;
  if(selected.length<chosenTargetMinimum(input.moveId,pokemon(s,input.actorId).level)!||selected.length>expectedCount||selected[0]!==input.targetId||selected.some(id=>!id)||rule.distinct&&new Set(selected).size!==selected.length)throw Error('Invalid selected targets');
  const initialActor=pokemon(s,input.actorId),initialMove=initialActor.pokemon.learnedMoves.find(move=>move.moveId===input.moveId);
  let state=s;let finalResult:ReturnType<typeof executeBattleMoveCore>|undefined;const results:unknown[]=[];
  for(const targetId of selected){
   if(state.status!=='active')break;
   const selectedTarget=state.combatants.find(combatant=>combatant.id===targetId);
   // A repeated projectile may select a creature that an earlier projectile
   // has already fainted. Keep the ordered result, but do not resolve another
   // attack or spend resources against a target that is no longer active.
   if(selectedTarget?.kind!=='pokemon'||selectedTarget.deployment!=='active'||selectedTarget.currentHP<=0){
    results.push({targetId,amount:0,hpLost:0,temporaryHpLost:0,skipped:'target-unavailable'});
    continue;
   }
   if(results.length){const key=moveResource(registry.getMove(input.moveId)?.timing??'1 action')==='bonus-action'?'bonusActionAvailable':'actionAvailable';state={...state,turn:{...state.turn!,resources:{...state.turn!.resources,[key]:true}}};
    const current=pokemon(state,input.actorId);if(initialMove){const restored={...current,pokemon:{...current.pokemon,learnedMoves:current.pokemon.learnedMoves.map(move=>move.moveId===input.moveId?initialMove:move)}};state={...state,combatants:state.combatants.map(combatant=>combatant.id===restored.id?restored:combatant)};}
   }
   const {targetIds:_,...single}=input;
   const beforeTarget=pokemon(state,targetId),result=executeBattleMoveCore(state,state.version,registry,{...single,...(handlers[input.moveId]?.bypassAvoidance?{selectMoveReaction:undefined}:{}),targetId},false,sleepDelegated,grantedAction);
   finalResult??=result;state=result.state;const afterTarget=state.combatants.find(combatant=>combatant.id===targetId);if(afterTarget?.kind!=='pokemon')throw Error('Selected target disappeared');results.push({targetId,attack:result.attack,damage:result.damage,save:result.save,amount:result.amount,hpLost:Math.max(0,beforeTarget.currentHP-afterTarget.currentHP),temporaryHpLost:Math.max(0,beforeTarget.temporaryHP-afterTarget.temporaryHP),...('supportMessage'in result&&result.supportMessage?{supportMessage:result.supportMessage}:{})});
  }
  state=freeze({...state,version:v+1});
  if(completeOnOutcome&&battleOutcome(state).finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
  const last=results[results.length-1] as {targetId?:string}|undefined;
  return freeze(recordMoveUse({...finalResult!,state,targetId:last?.targetId??input.targetId,outcome:battleOutcome(state),targetResults:results} as unknown as ReturnType<typeof executeBattleMoveCore>,input.actorId,input.moveId,input.reaction?undefined:input.targetId));
 }
 if(input.manualSequence!==undefined){
  if(s.rules.rollMode!=='manual'||input.manualAttack||input.manualDamage||input.manualConfusion!==undefined||input.manualSleep!==undefined||input.manualAbility!==undefined||input.manualSequence.includes(null))throw new Error('Invalid multi-hit physical dice sequence');
  const {manualSequence,...rest}=input;
  const {result}=withDice(manualSequence,true,()=>executeBattleMoveCore({...s,rules:{...s.rules,rollMode:'digital'}},v,registry,rest,completeOnOutcome,sleepDelegated));
  return freeze(recordMoveUse({...result,state:{...result.state,rules:s.rules}},input.actorId,input.moveId,input.reaction?undefined:input.targetId));
 }
 if(s.rules.rollMode==='manual'&&(handlers[input.moveId]?.save||handlers[input.moveId]?.itemEffect==='steal-on-failed-save'||handlers[input.moveId]?.itemEffect==='swap-on-failed-save'))throw Error('Saving throw damage move requires ordered manualSequence');
 if(s.rules.rollMode==='manual'&&handlers[input.moveId]?.multi)throw new Error('Multi-hit move requires ordered manualSequence');
 if(s.rules.rollMode==='manual'&&input.moveId==='hidden-power')throw Error('Hidden Power requires ordered manualSequence');
 const result=recordMoveUse(executeBattleMoveCore(s,v,registry,input,completeOnOutcome,sleepDelegated,grantedAction),input.actorId,input.moveId,input.reaction?undefined:input.targetId);
 return clearDelegatedMoveSlot(result,input.actorId,input.moveId);
}
/** Escape one caster's String Shot stacks (highest stored DC first). */

export function standCost(s:EncounterState,p:Combatant){return Math.ceil(effectiveSpeed(p,'walking',s)/2);}
export function standFromProne(s:EncounterState,id:string){
 const p=pokemon(s,id);if(!p.modifiers?.some(m=>m.kind==='prone'))throw Error('Not prone');
 if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Cannot stand while incapacitated');
 const cost=standCost(s,p);if(cost<=0)throw Error('Cannot stand with zero speed');
 const next=spendMovement(s,s.version,id,cost);
 return {state:{...next,combatants:next.combatants.map(c=>c.id===id?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='prone')}:c)},message:p.name+' stood up ('+cost+' ft movement)'};
}
export function clearMud(s:EncounterState,id:string){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 if(!p.modifiers?.some(m=>m.kind==='mud-slap'))throw Error('No mud to clear');
 const next=spendTurnResource(s,s.version,id,'action');
 return {state:{...next,combatants:next.combatants.map(c=>c.id===id?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='mud-slap')}:c)},message:p.name+' cleared mud'};
}
export function clearBinding(s:EncounterState,id:string,action:BindingAction){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 const kind=bindingKind(action);if(!p.modifiers?.some(m=>m.kind===kind))throw Error('No matching binding to remove');
 const next=spendTurnResource(s,s.version,id,'action'),freed=releaseBindings(p,[kind]);
 return {state:reconcileMovement({...next,combatants:next.combatants.map(c=>c.id===id?freed:c)},s),message:p.name+': '+bindingLabel(action)};
}
export function escapeWeb(s:EncounterState,registry:GameDataRegistry,id:string){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 const binding=webEscapeEffect(p);
 if(!binding)throw Error('No web or Sky Drop grapple to escape');
 const next=spendTurnResource(s,s.version,id,'action'),rng=restoreRandom(s.rngState),species=registry.getSpecies(p.pokemon.speciesId);
 if(!species)throw Error('Unknown species');
 const dc=binding.dc!,bonus=getAbilityModifier(effectiveScores(p).str)+(species.savingThrows.includes('str')?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const label=binding.moveId==='sky-drop'?'Sky Drop':'Spider Web';
 const roll=diceOwner(p.name,label+' escape (STR save)',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save','str'),bonusDice:concentrationRollDice(p,'save',s)},'digital'));
 const success=roll.total>=dc;
 const freed=success?{...p,modifiers:p.modifiers!.filter(m=>m!==binding)}:p;
 return {state:normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===id?freed:c)},s),message:p.name+' '+label+' escape: STR '+roll.total+' vs DC '+dc+' - '+(success?'freed':'failed')};
}
export function escapeStringShot(s:EncounterState,registry:GameDataRegistry,id:string){
 const p=pokemon(s,id);if(statusRestrictions(p).incapacitated||p.actionForfeited)throw Error('Action unavailable');
 const strings=(p.modifiers??[]).filter(m=>m.kind==='string-shot').sort((a,b)=>(b.amount??0)-(a.amount??0)||String(a.sourceId).localeCompare(String(b.sourceId)));
 if(!strings.length)throw Error('No String Shot to escape');
 const next=spendTurnResource(s,s.version,id,'action'),rng=restoreRandom(s.rngState),species=registry.getSpecies(p.pokemon.speciesId);
 if(!species)throw Error('Unknown species');
 const dc=strings[0].amount!,bonus=getAbilityModifier(effectiveScores(p).str)+(species.savingThrows.includes('str')?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
 const roll=diceOwner(p.name,'String Shot escape (STR save)',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:statusDisadvantages(p,'save','str'),bonusDice:concentrationRollDice(p,'save',s)},s.rules.rollMode==='automatic'?'automatic':'digital'));
 const success=roll.total>=dc;
 const freed=success?{...p,modifiers:p.modifiers!.filter(m=>m.kind!=='string-shot'||m.sourceId!==strings[0].sourceId)}:p;

 return {state:reconcileMovement({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===id?freed:c)},s),message:p.name+' String Shot escape: STR '+roll.total+' vs DC '+dc+' - '+(success?'freed from strings':'failed')};
}

export function advanceBattleTurn(s:EncounterState,v:number,actorId:string,manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction){active(s,v);const slot=s.initiative[s.turn!.slotIndex];if(!slot.combatantIds.includes(actorId))throw new Error('Wrong turn');if(battleOutcome(s).finished)return completeEncounter(s,v);if(s.combatants.some(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP===0&&faintedReplacementOptions(s,c.id).length>0))throw new Error('Manual resolution required: fainted Pokémon replacement');
 const statusIds=slot.combatantIds.filter(id=>!s.turn!.releasedIds?.includes(id));
 let state:EncounterState=resolveBattleTurnEnd(s,statusIds,manual,registry);if(battleOutcome(state).finished)return completeEncounter(state,v);state=endTurn(state,v,actorId);const ids=state.initiative[state.turn!.slotIndex].combatantIds;state=freeze({...state,combatants:state.combatants.map(c=>({...c,dodging:ids.includes(c.id)?false:c.dodging,modifiers:c.modifiers?.filter(x=>x.expiresOnTurn||x.expiresRound>state.turn!.round)}))});return initializeBattleTurn(state,manual,registry,select);}
/** Concentration is checked per damage instance; no save is needed when unconscious. */

function concentrationTickDamage(before:EncounterState,after:EncounterState,registry?:GameDataRegistry):EncounterState{
 if(!registry)return normalizeConcentration(after,before);
 const rng=restoreRandom(after.rngState);
 const combatants=after.combatants.map(c=>{const old=before.combatants.find(x=>x.id===c.id);return c.kind==='pokemon'&&old?concentrationDamage(c,Math.max(0,old.currentHP-c.currentHP)+Math.max(0,old.temporaryHP-c.temporaryHP),rng,registry,after):c});
 return normalizeConcentration({...after,combatants,rngState:rng.snapshot()},before);
}
function uproarTurn(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry,select?:SelectMoveReaction):EncounterState{
 if(!registry)return s;
 let state=wakeUproar(s);const rng=restoreRandom(state.rngState),sources=state.combatants.filter(c=>c.kind==='pokemon'&&concentrating(c,'uproar')).map(c=>c.id);
 for(const id of ids)for(const sourceId of sources){
  if(id===sourceId)continue;
  const owner=state.combatants.find(c=>c.id===sourceId);let target=state.combatants.find(c=>c.id===id);
  if(owner?.kind!=='pokemon'||target?.kind!=='pokemon'||target.deployment!=='active'||target.currentHP<=0||!withinUproar(state,owner,target))continue;
  if(select){
   const reaction=beforeMoveEffect(state,owner,target,select,'Uproar',rng,'turn-start');
   state=reaction.state;
   if(reaction.avoided)continue;
   target=pokemon(state,id);
  }
  const effect=concentration(owner)!,species=registry.getSpecies(target.pokemon.speciesId);if(!species)throw Error('Unknown species');
  const fieldAbility=fieldSaveAbility(state,target,'con');
  const dc=effect.dc!,bonus=getAbilityModifier(effectiveScores(target)[fieldAbility])+(species.savingThrows.includes(fieldAbility)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
  const save=diceOwner(target.name,'Uproar'+' '+fieldAbility.toUpperCase()+' save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(target,'save'),disadvantage:statusDisadvantages(target,'save',fieldAbility),bonusDice:concentrationRollDice(target,'save',state)},'digital'));
  if(save.total>=dc){state={...state,concentrationEvents:[...(state.concentrationEvents??[]),target.name+' resisted Uproar (CON '+save.total+' vs DC '+dc+')']};continue;}
  const [count,sides]=['2d8','2d10','3d10','4d12'][owner.level>=17?3:owner.level>=10?2:owner.level>=5?1:0].split('d').map(Number);
  const mult=moveEffectiveness(state,owner,target,'normal',species,registry,!!effect.ignoreTypeImmunity);
  const damage=diceOwner(owner.name,'Uproar damage to '+target.name,()=>resolveDamage({count,sides,modifier:0},effect.amount??0,mult,false,rng,{burned:owner.nonvolatile?.kind==='burned',digital:true}));
  let amount=Math.floor(damage.amount*environmentMultiplier(state,owner,target,'normal',registry));
  for(const e of evaluateAbility({hook:'before-damage',state,owner:target,counterpart:owner,moveId:'uproar',damageType:'normal',amount},registry))if(e.kind==='damage-multiplier')amount=Math.floor(amount*e.multiplier);
  amount=moveDamageAfterDefense(target,amount,'normal',mult,state);
  const hurt=concentrationDamage(applyDamage(target,amount,true,state,owner.id,'normal',false),amount,rng,registry,state);
  state=normalizeConcentration({...state,combatants:state.combatants.map(c=>c.id===id?hurt:c),concentrationEvents:[...(state.concentrationEvents??[]),owner.name+' Uproar: '+target.name+' failed CON save '+save.total+' vs DC '+dc+', '+amount+' damage']},state);
 }
 return {...state,rngState:rng.snapshot()};
}

function tickStatus(state:EncounterState,ids:readonly string[],kind:NonvolatileStatus):EncounterState{return freeze({...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&ids.includes(c.id)&&c.nonvolatile?.kind===kind?applyDamage(c,getProficiencyBonus(c.level)*(kind==='poisoned'?(c.nonvolatile.poisonDamageMultiplier??1):1),false,state,c.nonvolatile.sourceId,kind==='poisoned'?'poison':'fire',false):c)});}
/** Shared status and terrain effects. The caller owns initiative and terminal resolution. */
function recurringMoveTurnEnd(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry)return s;
 const rng=restoreRandom(s.rngState);let state=s;const events=[...(s.concentrationEvents??[])];
 const set=(p:PokemonCombatant)=>{state={...state,combatants:state.combatants.map(c=>c.id===p.id?p:c)};};
 for(const id of ids){
  let p=state.combatants.find(c=>c.id===id);if(p?.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0)continue;
  for(const curseMark of p.modifiers?.filter(m=>m.kind==='curse-target')??[]){
   if(p.currentHP<=0)break;
   const curseOwner=state.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.id===curseMark.sourceId&&c.currentHP>0&&c.deployment==='active'&&concentrating(c,'curse')&&concentration(c)?.targetId===id);
   if(!curseOwner||s.turn!.round>=curseMark.expiresRound)continue;
   const dice=['1d6','2d4','1d12','4d4'][curseOwner.level>=17?3:curseOwner.level>=10?2:curseOwner.level>=5?1:0], [count,sides]=dice.split('d').map(Number);
   const roll=diceOwner(curseOwner.name,'Curse recurring damage',()=>rollDice({count,sides,modifier:0},rng,'digital'));
   const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown species');
   const mult=moveEffectiveness(state,curseOwner,p,'ghost',species,registry,false);let amount=Math.floor(roll.total*mult);
   amount=moveDamageAfterDefense(p,amount,'ghost',mult,state);
   const hurt=applyDamage(p,amount,true,state,curseOwner.id,'ghost',false);
   const hpLost=p.currentHP-hurt.currentHP+p.temporaryHP-hurt.temporaryHP;
   p=concentrationDamage(hurt,hpLost,rng,registry,state);set(p);
   events.push(curseOwner.name+' Curse: '+amount+' Ghost damage to '+p.name);
  }
  for(const owner of state.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&concentrating(c,'fire-spin')&&concentration(c)?.targetId===id)){
   if(p.currentHP<=0)break;
   const species=registry.getSpecies(p.pokemon.speciesId);if(!species)throw Error('Unknown species');
   const mult=sportEffectiveness(p,'fire',moveEffectiveness(state,owner,p,'fire',species,registry,false)),roll=diceOwner(owner.name,'Fire Spin recurring damage',()=>resolveDamage({count:1,sides:6,modifier:0},0,mult,false,rng,{digital:true}));
   let amount=Math.floor(roll.amount*environmentMultiplier(state,owner,p,'fire',registry));
   for(const effect of evaluateAbility({hook:'before-damage',state,owner:p,counterpart:owner,moveId:'fire-spin',damageType:'fire',amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
   amount=moveDamageAfterDefense(p,amount,'fire',mult,state);p=concentrationDamage(applyDamage(p,amount,true,state,owner.id,'fire',false),amount,rng,registry,state);set(p);
   if(owner.kind==='pokemon'){const left=(concentration(owner)?.amount??1)-1;set(left<=0||p.currentHP<=0?stopConcentration(owner):{...owner,modifiers:owner.modifiers!.map(m=>m.kind==='fire-spin'?{...m,amount:left}:m)});}
   events.push(owner.name+' Fire Spin: '+amount+' damage to '+p.name);
  }
  const ingrain=p.modifiers?.find(m=>m.kind==='ingrain');
  if(ingrain&&p.currentHP>0){
   const dice=['1d6','1d10','2d8','5d4'][p.level>=17?3:p.level>=10?2:p.level>=5?1:0];const [count,sides]=dice.split('d').map(Number);
   const heal=diceOwner(p.name,'Ingrain healing',()=>rollDice({count,sides,modifier:ingrain.dc??0},rng,'digital'));const hp=Math.min(p.maximumHP,p.currentHP+Math.max(0,heal.total));events.push(p.name+' Ingrain restored '+(hp-p.currentHP)+' HP');
   const left=(ingrain.amount??1)-1;set({...p,currentHP:hp,modifiers:p.modifiers!.flatMap(m=>m.kind!=='ingrain'?[m]:left>0?[{...m,amount:left}]:[])});
  }
 }
 return normalizeConcentration({...state,rngState:rng.snapshot(),...(events.length?{concentrationEvents:events}:{})},s);
}
export function resolveBattleTurnEnd(s:EncounterState,ids:readonly string[],manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction){
 const before=s;
 s=landMoveJumps(s,ids);
 const poison=concentrationTickDamage(s,tickStatus(resolveStatusTurn(s,ids,'end',manual,registry),ids,'poisoned'),registry);const env=tickLeechSeed(tickRagePowder(recurringMoveTurnEnd(tickGrassyTerrain(concentrationTickDamage(poison,tickEnvironment(poison,ids,registry),registry),ids,registry),ids,registry),ids,registry),ids,registry);const events=[...(env.concentrationEvents??[])];const ticked={...env,combatants:env.combatants.map(c=>{if(c.kind!=='pokemon'||!ids.includes(c.id)||c.currentHP<=0||!concentrating(c,'aqua-ring'))return c;const hp=Math.min(c.maximumHP,c.currentHP+getProficiencyBonus(c.level));if(hp>c.currentHP)events.push(c.name+' Aqua Ring restored '+(hp-c.currentHP)+' HP');return {...c,currentHP:hp};}),...(events.length?{concentrationEvents:events}:{})};const scheduled=resolveDestinyBonds(resolveWishes(ticked,ids,registry));const finished={...scheduled,combatants:scheduled.combatants.map(c=>{if(c.modifiers?.some(m=>(m.kind==='fake-tears'||m.kind==='metal-sound'||m.kind==='area-exposed')&&m.sourceId&&ids.includes(m.sourceId)&&m.expiresRound<=s.turn!.round+1))c={...c,modifiers:c.modifiers.filter(m=>!((m.kind==='fake-tears'||m.kind==='metal-sound'||m.kind==='area-exposed')&&m.sourceId&&ids.includes(m.sourceId)&&m.expiresRound<=s.turn!.round+1))};if(c.modifiers?.some(m=>m.kind==='power-swap'&&m.targetId&&ids.includes(m.targetId)&&m.expiresRound<=s.turn!.round))c={...c,modifiers:c.modifiers.filter(m=>!(m.kind==='power-swap'&&m.targetId&&ids.includes(m.targetId)&&m.expiresRound<=s.turn!.round))};if(!ids.includes(c.id))return c;const {workUpActivity,...rest}=c;let ended=!workUpActivity||(c.kind==='pokemon'&&statusRestrictions(c).incapacitated)?withoutWorkUp(rest):rest;if(concentrating(ended,'rage')&&(!workUpActivity||ended.kind==='pokemon'&&statusRestrictions(ended).incapacitated))ended=stopConcentration(ended);if(ended.kind==='pokemon'){ended={...ended,roarOfTime:undefined,lastFinishedTurn:s.turnNumber??1};const rest=ended.modifiers?.find(m=>m.kind==='slack-off');if(rest&&ended.currentHP>0&&ended.deployment==='active'&&s.turn!.round>(rest.appliedRound??0)){const left=(rest.amount??2)-1;ended={...ended,currentHP:left<=0?Math.min(ended.maximumHP,ended.currentHP+Math.floor(ended.maximumHP/2)):ended.currentHP,modifiers:ended.modifiers!.flatMap(m=>m!==rest?[m]:left>0?[{...m,amount:left}]:[])};}}if(ended.kind==='pokemon'&&ended.currentHP>0&&ended.modifiers?.some(m=>m.kind==='petal-dance-confuse')&&registry)ended=inflictStatus(ended,'confused',ended.id,ticked,registry);if(ended.kind==='pokemon'&&ended.modifiers?.some(m=>m.kind==='yawn'&&(m.amount??0)<=s.turn!.round)){const yawns=ended.modifiers.filter(m=>m.kind==='yawn');ended={...ended,modifiers:ended.modifiers.filter(m=>m.kind!=='yawn')};if(ended.deployment==='active'&&ended.currentHP>0)ended=applyVolatile(ended,'asleep',yawns[0].sourceId!,s.turn!.round,ticked,registry);}return ended.modifiers?.some(m=>m.kind!=='power-swap'&&m.expiresAtEnd&&m.expiresRound<=s.turn!.round)?{...ended,modifiers:ended.modifiers.filter(m=>m.kind==='power-swap'||!m.expiresAtEnd||m.expiresRound>s.turn!.round)}:ended;})};
  const bideFinished={...finished,combatants:finished.combatants.map(c=>c.kind==='pokemon'&&ids.includes(c.id)?finishBideTurn(c,s.turn!.round,s.turn!.resources.actionAvailable):c)};
  return select?interceptHealing(before,bideFinished,select,'turn-end'):bideFinished;
}
function resolveWishes(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry)return s;const rng=restoreRandom(s.rngState),updates=new Map<string,PokemonCombatant>(),events=[...(s.concentrationEvents??[])];
 for(const owner of s.combatants){if(owner.kind!=='pokemon'||!ids.includes(owner.id))continue;const wish=owner.modifiers?.find(m=>m.kind==='wish'&&m.expiresRound<=s.turn!.round);if(!wish)continue;
  const target=s.combatants.find(c=>c.id===wish.targetId);const current=updates.get(target?.id??'')??target;if(current?.kind==='pokemon'&&current.deployment==='active'&&current.currentHP>0&&withinField(s,owner,current,50)){
   const tier=owner.level>=17?3:owner.level>=10?2:owner.level>=5?1:0,[count,sides]=[['3d8','5d6','4d12','8d8'][tier]].map(x=>x.split('d').map(Number))[0];const healing=diceOwner(owner.name,'Wish healing',()=>rollDice({count,sides,modifier:wish.amount??0},rng,s.rules.rollMode==='digital'?'digital':'automatic'));const hp=Math.min(current.maximumHP,current.currentHP+Math.max(0,healing.total));updates.set(current.id,{...current,currentHP:hp});events.push(owner.name+' Wish restored '+(hp-current.currentHP)+' HP to '+current.name);
  }else events.push(owner.name+' Wish expired without a valid target');
  const updatedOwner=updates.get(owner.id)??owner;updates.set(owner.id,{...updatedOwner,modifiers:owner.modifiers?.filter(m=>m!==wish)});
 }
 return {...s,rngState:rng.snapshot(),combatants:s.combatants.map(c=>updates.get(c.id)??c),...(events.length?{concentrationEvents:events}:{})};
}
function expireTurnDefenses(s:EncounterState,ids:readonly string[]):EncounterState{if(s.combatants.some(c=>c.modifiers?.some(m=>m.kind==='magnetic-flux'&&m.sourceId&&ids.includes(m.sourceId)&&m.expiresRound<=s.turn!.round)))s={...s,combatants:s.combatants.map(c=>c.modifiers?.some(m=>m.kind==='magnetic-flux')?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='magnetic-flux'||!m.sourceId||!ids.includes(m.sourceId)||m.expiresRound>s.turn!.round)}:c)};const movement={...s.turn!.movementRemaining};const combatants=s.combatants.map(c=>{if(!ids.includes(c.id)||!c.modifiers?.some(m=>m.expiresOnTurn&&!m.expiresAtEnd&&m.expiresRound<=s.turn!.round))return c;const prior=c.modifiers.some(m=>m.kind==='acupressure'&&m.expiresRound<=s.turn!.round)?clearAcupressure(c):c;const next={...prior,modifiers:prior.modifiers!.filter(m=>m.kind==='magnetic-flux'||!m.expiresOnTurn||m.expiresAtEnd||m.expiresRound>s.turn!.round)};return next;});return reconcileMovement({...s,combatants,turn:{...s.turn!,movementRemaining:movement}},s);}
function escapeLinkedTraps(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry):EncounterState{
 if(!registry)return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])];
 const combatants=s.combatants.map(c=>{
  if(c.kind!=='pokemon'||c.deployment!=='active'||c.currentHP<=0||!ids.includes(c.id)||statusRestrictions(c).incapacitated)return c;
  const traps=(c.modifiers??[]).filter(m=>['grapple','restrain','anchor'].includes(m.kind)&&m.moveId!=='sky-drop');
  if(!traps.length)return c;
  const species=registry.getSpecies(c.pokemon.speciesId);if(!species)throw Error('Unknown species');
  const bonus=getAbilityModifier(effectiveScores(c).str)+(species.savingThrows.includes('str')?getProficiencyBonus(c.level)*(concentrating(c,'meditate')?2:1):0)+saveBoost(c);
  const removed=new Set<typeof traps[number]>();
  for(const m of traps){
   const roll=diceOwner(c.name,'Escape '+m.moveId+' STR save vs DC '+m.dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(c,'save'),disadvantage:statusDisadvantages(c,'save','str'),bonusDice:concentrationRollDice(c,'save',s)},'digital'));
   if(roll.total>=m.dc!)removed.add(m);
   events.push(c.name+' '+m.moveId+' escape: '+roll.total+' vs '+m.dc+(removed.has(m)?' freed':' failed'));
  }
  return {...c,modifiers:c.modifiers!.filter(m=>!removed.has(m))};
 });
 return normalizeConcentration({...s,combatants,rngState:rng.snapshot(),...(events.length?{concentrationEvents:events}:{})},s);
}
function resolvePoisonClouds(s:EncounterState,ids:readonly string[],registry?:GameDataRegistry,select?:SelectMoveReaction){
 if(!s.poisonClouds?.length)return s;
 const active=activePoisonClouds(s).filter(cloud=>!ids.includes(cloud.ownerId)||cloud.expiresRound>s.turn!.round);
 let state:EncounterState={...s,poisonClouds:active};
 if(!registry||!active.length)return state;
 const rng=restoreRandom(s.rngState);
 const events=[...(s.concentrationEvents??[])];
 for(const cloud of active){
  const rule=areaMoves[cloud.moveId];
  for(const id of ids){
   if(!activePoisonClouds(state).includes(cloud))break;
   let target=state.combatants.find(p=>p.id===id);
   if(target?.kind!=='pokemon'||target.deployment!=='active'||target.currentHP<=0||!insidePoisonCloud(state,cloud,target.position))continue;
   const defender=registry.getSpecies(target.pokemon.speciesId);
   if(!defender)throw Error('Unknown species');
   const label=registry.getMove(cloud.moveId)!.name;
   const source=state.combatants.find(p=>p.id===cloud.ownerId);
   if(select&&source?.kind==='pokemon'){
    const reaction=beforeMoveEffect(state,source,target,select,label,rng,'turn-start');
    state=reaction.state;
    if(reaction.avoided)continue;
    target=pokemon(state,id);
   }
   const fieldAbility=fieldSaveAbility(state,target,'con');
  const bonus=getAbilityModifier(effectiveScores(target)[fieldAbility])+(defender.savingThrows.includes(fieldAbility)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
   const save=diceOwner(target.name,label+''+' '+fieldAbility.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(target,'save'),disadvantage:statusDisadvantages(target,'save',fieldAbility),bonusDice:concentrationRollDice(target,'save',state)},'digital'));
   const [count,sides]=cloud.dice.split('d').map(Number);
   const mult=source?moveEffectiveness(state,source,target,'poison',defender,registry,false):typeMultiplier('poison',defender);
   const rolled=diceOwner(target.name,label+' poison damage',()=>resolveDamage({count,sides,modifier:0},cloud.damageBonus,mult,false,rng,{half:!!rule.half&&save.total>=cloud.dc,digital:true}));
   const amount=moveDamageAfterDefense(target,rolled.amount,'poison',mult,state);
   let updated=concentrationDamage(applyDamage(target,amount,true,state,cloud.ownerId,'poison',false),amount,rng,registry,state);
   if(updated.currentHP>0&&save.total<cloud.dc&&cloud.dc-save.total>=(rule.margin??0))updated=inflictStatus(updated,'poisoned',cloud.ownerId,state,registry);
   if(amount>0&&updated.volatile.some(v=>v.kind==='asleep')&&sleepRecovery(diceOwner(target.name,'Sleep recovery',()=>rng.nextInt(1,20))))updated=recover(updated,'asleep');
   state={...state,combatants:state.combatants.map(p=>p.id===id?updated:p)};
   events.push(label+': '+target.name+' CON '+save.total+' vs '+cloud.dc+', '+amount+' poison damage');
  }
 }
 return {...state,rngState:rng.snapshot(),concentrationEvents:[...(state.concentrationEvents??[]),...events.slice(s.concentrationEvents?.length??0)]};
}
export function resolveBattleTurnStart(s:EncounterState,ids:readonly string[],manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction){
 const before=s;
 s=expireSludgeAtTurnStart(preparePhaseTurn(s,ids),ids);
 s={...s,combatants:s.combatants.map(c=>c.modifiers?.some(m=>m.kind==='ethereal'&&m.sourceId&&ids.includes(m.sourceId))?{...c,modifiers:c.modifiers.filter(m=>m.kind!=='ethereal'||!m.sourceId||!ids.includes(m.sourceId))}:c)};
 s={...s,combatants:s.combatants.map(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='move-charge'&&['future-sight','swords-dance'].includes(m.moveId??''))?{...c,modifiers:c.modifiers.map(m=>m.kind==='move-charge'&&['future-sight','swords-dance'].includes(m.moveId??'')?{...m,amount:1}:m)}:c)};
 if(s.combatants.some(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='vital-throw')))s={...s,combatants:s.combatants.map(c=>ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='vital-throw')?{...c,modifiers:c.modifiers!.map(m=>m.kind==='vital-throw'?{...m,amount:1}:m)}:c)};
 if(registry&&s.turn?.slotIndex===0)s=resolveDoomDesires(s,registry);
 s={...s,combatants:s.combatants.map(c=>c.kind==='pokemon'&&ids.includes(c.id)?advanceBide(c,s.turn!.round):c)};
 if(registry)for(const id of ids)s=triggerZones(s,id,registry,false);
 const doomed=s.combatants.filter(c=>c.kind==='pokemon'&&c.currentHP>0&&c.deployment==='active'&&ids.includes(c.id)&&c.modifiers?.some(m=>m.kind==='perish-song'&&m.expiresRound<=s.turn!.round));
 if(doomed.length)s=normalizeConcentration({...s,combatants:s.combatants.map(c=>doomed.some(p=>p.id===c.id)?{...c,currentHP:0,temporaryHP:0,modifiers:c.modifiers?.filter(m=>m.kind!=='perish-song')}:c),concentrationEvents:[...(s.concentrationEvents??[]),...doomed.map(c=>c.name+' fainted from Perish Song')]},s);
 const expired=expireTurnDefenses({...s,combatants:s.combatants.map(c=>ids.includes(c.id)&&(!!c.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId==='bide'&&m.amount===0&&m.appliedRound!==undefined&&m.appliedRound<s.turn!.round)||concentrating(c,'charge')||concentration(c)?.kind==='move-charge'||c.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId==='beak-blast'))&&(concentration(c)?.expiresRound??c.modifiers?.find(m=>m.kind==='move-charge'&&m.moveId==='beak-blast')?.expiresRound??Number.MAX_SAFE_INTEGER)<=s.turn!.round||ids.includes(c.id)&&!!c.modifiers?.some(m=>m.kind==='bide'&&m.amount===0&&m.appliedRound!==undefined&&m.appliedRound<s.turn!.round)?{...c,modifiers:c.modifiers!.map(m=>(m.kind==='charge'||m.kind==='move-charge'||m.kind==='bide')?{...m,amount:1}:m)}:c)},ids);const clouded=resolvePoisonClouds(tickSmokeBlind(expired,ids,registry),ids,registry,select);const burned=concentrationTickDamage(clouded,tickStatus(clouded,ids,'burned'),registry);const started=escapeLinkedTraps(uproarTurn(normalizeConcentration(resolveStatusTurn(burned,ids,'start',manual,registry)),ids,registry,select),ids,registry);const infested=outrageTurn(tickInfestation(started,ids,registry),ids,registry);const finished={...infested,combatants:infested.combatants.map(c=>c.kind==='pokemon'&&statusRestrictions(c).incapacitated?withoutWorkUp(c):c)};return select?interceptHealing(before,finished,select,'turn-start'):finished;
}
function resolveDoomDesires(s:EncounterState,registry:GameDataRegistry):EncounterState{
 const due=s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&!!c.modifiers?.some(m=>m.kind==='move-charge'&&m.moveId==='doom-desire'&&(m.appliedRound??m.expiresRound)<=s.turn!.round));
 if(!due.length)return s;
 const rng=restoreRandom(s.rngState),events=[...(s.concentrationEvents??[])],updates=new Map<string,PokemonCombatant>();
 for(const owner of due){
  const effect=owner.modifiers!.find(m=>m.kind==='move-charge'&&m.moveId==='doom-desire')!;
  const original=s.combatants.find(c=>c.id===effect.targetId);
  const target=original?.kind==='pokemon'&&original.deployment==='active'?original:effect.sourceId?s.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.trainerId===effect.sourceId&&c.deployment==='active'&&c.currentHP>0):undefined;
  if(target&&target.currentHP>0){
   const victim=updates.get(target.id)??target,tier=owner.level>=17?3:owner.level>=10?2:owner.level>=5?1:0,dice=['2d12','3d10','7d6','8d8'][tier],[count,sides]=dice.split('d').map(Number);
   const rolled=diceOwner(owner.name,'Doom Desire damage',()=>resolveDamage({count,sides,modifier:0},effect.dc??0,1,false,rng,{digital:s.rules.rollMode==='digital'}));
   const amount=moveDamageAfterDefense(victim,rolled.amount,'typeless',1,s),next=applyDamage(victim,amount,true,s,owner.id);updates.set(victim.id,next);events.push(owner.name+' Doom Desire struck '+victim.name+' for '+amount+' typeless damage');
  }else events.push(owner.name+' Doom Desire expired without an active target');
  const updated=updates.get(owner.id)??owner;updates.set(owner.id,{...updated,modifiers:updated.modifiers?.filter(m=>m!==effect)});
 }
 return {...s,rngState:rng.snapshot(),combatants:s.combatants.map(c=>updates.get(c.id)??c),concentrationEvents:events};
}
/** Internal turn-entry processing, shared by encounter start and turn advancement. */
export function initializeBattleTurn(s:EncounterState,manual:Readonly<Record<string,StatusTurnRolls>>={},registry?:GameDataRegistry,select?:SelectMoveReaction):EncounterState{if(s.status!=='active'||!s.turn)throw new Error('Active turn required');const ids=s.initiative[s.turn.slotIndex].combatantIds;const state=resolveBattleTurnStart(s,ids,manual,registry,select);if(battleOutcome(state).finished)return freeze({...completeEncounter(state,state.version),version:s.version});return state;}

export function campaignBattleRules(settings:{defaultActivePokemonLimit:number},preset:RulesetPreset='classic',overrides:RulesetOverrides={}){return createRulesetSnapshot(preset,{activePokemonLimit:settings.defaultActivePokemonLimit,...overrides});}

export interface StatusTurnRolls { paralysis?:number; sleep?:number; frozen?:number|readonly number[]; frozenSources?:RollSources }

function resolveStatusTurn(s:EncounterState,ids:readonly string[],phase:'start'|'end',manual:Readonly<Record<string,StatusTurnRolls>>,registry?:GameDataRegistry){const rng=restoreRandom(s.rngState);const combatants=s.combatants.map(c=>{if(c.kind!=='pokemon'||c.deployment!=='active'||c.currentHP<=0||!ids.includes(c.id))return c;let p=c;const rolls=manual[c.id]??{};if(phase==='start'){return {...p,actionForfeited:false,paralysisBlocked:p.nonvolatile?.kind==='paralyzed'&&paralysisBlocksTurn(diceOwner(p.name,'Paralysis check',()=>statusFace(s,rng,4,rolls.paralysis)))};}const priorGrace=p.statusGrace??{};p={...p,statusGrace:Object.fromEntries(Object.entries(priorGrace).filter(([,n])=>n>1).map(([k,n])=>[k,n-1]))};if(p.nonvolatile?.kind==='frozen'){const source=s.combatants.find(x=>x.id===p.nonvolatile?.sourceId);const sourceLevel=source?.level??p.nonvolatile.sourceLevel;if(!Number.isInteger(sourceLevel)||sourceLevel!<1||sourceLevel!>20)throw new Error('Frozen source missing');const species=registry?.getSpecies(p.pokemon.speciesId);if(!species)throw new Error('Frozen recovery requires species registry');const sources={bonusDice:concentrationRollDice(p,'save',s),advantage:[...concentrationAdvantage(p,'save'),...(rolls.frozenSources?.advantage??[])],disadvantage:[...statusDisadvantages(p,'save','str'),...(rolls.frozenSources?.disadvantage??[])]};const faces=typeof rolls.frozen==='number'?[rolls.frozen]:rolls.frozen;const roll=s.rules.rollMode==='manual'?recordManualD20(0,faces??[],sources):diceOwner(p.name,'Frozen recovery save',()=>rollD20(0,rng,sources,(s.rules.rollMode==='digital'?'digital':'automatic')));if(s.rules.rollMode!=='manual'&&faces!==undefined)throw new Error('Manual rolls disabled');if(frozenRecovery(p,sourceLevel!,roll.natural,species.savingThrows.includes('str'),roll.total-roll.natural).recovered)p=recover(p,'frozen');}if(!p.paralysisBlocked&&p.volatile.some(x=>x.kind==='asleep')&&sleepRecovery(diceOwner(p.name,'Sleep recovery',()=>statusFace(s,rng,20,rolls.sleep))))p=recover(p,'asleep');for(const effect of p.volatile){if(effect.kind!=='flinched'&&effect.appliedRound>=s.turn!.round)continue;if((effect.remainingRounds??(effect.kind==='flinched'?1:3))<=1)p=recover(p,effect.kind);else p={...p,volatile:p.volatile.map(x=>x.kind===effect.kind?{...x,remainingRounds:(x.remainingRounds??3)-1}:x)};}return p;});return freeze({...s,combatants,rngState:rng.snapshot()});}
/** Explicit endpoint movement with chosen reactions; omitted candidates decline. */
/** Traverse explicit five-foot grid steps. Reactions resolve before leaving reach. */
export function moveWithOpportunity(s:EncounterState,v:number,registry:GameDataRegistry,id:string,destination:Position,reach:Readonly<Record<string,number>>,choices:readonly {actorId:string;moveId:string;movePower?:AbilityKey;manualSleep?:number;manualAbility?:number;declineAbility?:boolean;manualAttack?:readonly number[];manualDamage?:readonly (readonly number[])[];manualSequence?:readonly (number|null)[]}[],path?:readonly Position[],terrainCost:(p:Position)=>number=()=>1,allowElevation=false,completeOnOutcome=true,selectMoveReaction?:SelectMoveReaction){
 active(s,v);const mover=pokemon(s,id);if(!mover.position||phaseState(mover)||statusRestrictions(mover).incapacitated)throw new Error('Invalid mover');
 const verifiedReach={...reach};for(const c of s.combatants){if(c.kind!=='pokemon'||c.sideId===mover.sideId||c.deployment!=='active'||c.currentHP<=0)continue;const species=registry.getSpecies(c.pokemon.speciesId);if(!species)throw new Error('Unknown species');const expected=species.size==='huge'||species.size==='gargantuan'?10:5;if(reach[c.id]!==undefined&&reach[c.id]!==expected)throw new Error('Invalid species reach');verifiedReach[c.id]=expected;}
 const steps=path??[destination];if(!steps.length||battlefieldDistance(steps[steps.length-1],destination)!==0)throw new Error('Path must end at destination');
 const multiplier=statusRestrictions(mover).movementMultiplier;let previous=mover.position,total=0;const candidates=new Set<string>();let preview=s;
 for(const step of steps){const distance=battlefieldDistance(previous,step);if((!allowElevation&&step.elevation!==previous.elevation)||distance!==5)throw new Error('Path requires adjacent five-foot steps');
 if(s.combatants.some(c=>c.id!==id&&c.currentHP>0&&c.position&&(c.kind==='pokemon'?c.deployment==='active':s.rules.trainerParticipation)&&battlefieldDistance(c.position,step)===0))throw new Error('Occupied path');
 const factor=terrainCost(step);if(!Number.isFinite(factor)||factor<1)throw new Error('Blocked terrain');total+=Math.ceil(distance*factor/multiplier);for(const candidate of opportunityCandidates(preview,id,step,verifiedReach))candidates.add(candidate);
 const spent=spendMovement(preview,preview.version,id,Math.ceil(distance*factor/multiplier));preview=reconcileMovement({...spent,combatants:spent.combatants.map(c=>c.id===id?{...c,position:step}:c)},preview);previous=step;}
 if(new Set(choices.map(x=>x.actorId)).size!==choices.length||choices.some(x=>!candidates.has(x.actorId)))throw new Error('Invalid opportunity choice');
 let state=s;const reactions=[];const used=new Set<string>();
 for(const step of steps){const eligible=opportunityCandidates(state,id,step,verifiedReach);for(const choice of choices){if(used.has(choice.actorId)||!eligible.includes(choice.actorId))continue;const result=executeBattleMove(state,state.version,registry,{...choice,targetId:id,selectMoveReaction,reaction:true},completeOnOutcome);used.add(choice.actorId);reactions.push(result);state=result.state;if(state.status!=='active'||state.combatants.find(c=>c.id===id)!.currentHP===0)return freeze({state:{...state,version:v+1},reactions});}
 const cost=Math.ceil(5*terrainCost(step)/multiplier);if((state.turn?.movementRemaining[id]??0)<cost)break;const spent=spendMovement(state,state.version,id,cost);state=freeze(wakeUproar(reconcileMovement({...spent,combatants:spent.combatants.map(c=>c.id===id?recordApproach(state,c,step):c)},state)));state=freeze(triggerZones(state,id,registry,true));if(state.combatants.find(c=>c.id===id)?.currentHP===0)break;}
 let resultState={...state,version:v+1};const outcome=battleOutcome(resultState);if(completeOnOutcome&&outcome.finished)resultState=freeze({...completeEncounter(resultState,resultState.version),version:v+1});
 return freeze({state:resultState,reactions});
}

export function useBattleMove(s:EncounterState,v:number,registry:GameDataRegistry,input:Omit<Parameters<typeof executeBattleMove>[3],'reaction'>,completeOnOutcome=true){return executeBattleMove(s,v,registry,{...input,reaction:false},completeOnOutcome);}
