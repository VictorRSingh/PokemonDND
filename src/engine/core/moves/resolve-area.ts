import {postMoveEffectReactions} from '../move-reactions';
import {substituteHP,substituteOverflow} from '../substitute';
import {interceptDoubleTeam,narrowDamagingArea} from '../double-team';
import {fieldDamageType,fieldSaveAbility} from '../battle-fields';
import {dynamicAreaType} from './mechanics/dynamic-typing';
import {releaseBindings,spinBindings} from './mechanics/bindings';
import {finishChargedMove} from './mechanics/charged-move';
import {applyAreaRider} from './mechanics/area-riders';
import {grantTimed,nextOwnRound,throughNextTurn} from './mechanics/timed-effects';
import { moveEffectiveness } from "../immunity-effects";
import { linkedSaveAdvantage, concentrationAdvantage, rageDamageBonus, chargeReady, concentrationRollDice, concentrating, stopConcentration, normalizeConcentration } from "../concentration";
import { clearHazeEffects } from "../advanced-modifiers";
import { effectiveScores, effectiveAttackScores, saveBoost, recordActivity } from "../advanced-modifiers";
import { statDamageBonus } from "../special-moves";
import { moveDamageAfterDefense, sportEffectiveness } from "../defensive-effects";
import { pushAway } from "../forced-movement";
import { areaWideGuard, beforeMoveEffect, beforeStatusApplication, beforeAttackDamage } from "../move-reactions";
import { rollDice, recordManualRoll } from "../dice";
import { environmentAt, environmentMultiplier, terrainMovePowerMultiplier, terrainStabMultiplier } from "../environment";
import { tacticalCover, coverBonus } from "../targeting";
import { getAbilityModifier } from "../ability-scores";
import { evaluateAbility,attackDamageBonus } from "../ability-effects";
import { activePoisonClouds, areaMoves, areaTargets, directionalArea } from "../area-moves";
import {boardPosition} from '../v2/placement';
import { grantNextRoll, nextOffensePenalty } from "../next-attack-effects";
import type { EncounterState, PokemonCombatant } from "../types";
import { completeEncounter } from "../encounter";
import { diceOwner } from "../random";
import { rollD20, recordManualD20 } from "../d20";
import { getMoveStats } from "../move-power";
import { effectivePokemonTypes } from "../effective-types";
import { getProficiencyBonus } from "../progression";
import { resolveDamage } from "../resolution";
import { statusDisadvantages, sleepRecovery } from "../status-rules";
import { freeze, pokemon, inflictStatus, grantTargetNextRoll, startRecharge, applyDamage, battleOutcome, knockProne, concentrationDamage, statusFace, recover } from "./mechanics";
import type { MoveContext } from './context';

function areaAttackStats(actor:PokemonCombatant,used:PokemonCombatant,definition:MoveContext['definition'],species:MoveContext['species'],type:import('../../data/types').DamageType,choice:MoveContext['input']['movePower']){const stats=getMoveStats(actor.level,effectiveScores(used),definition.movePower,effectivePokemonTypes(used,species.types),type,choice);return used.modifiers?.some(m=>m.kind==='power-swap')?{...getMoveStats(actor.level,effectiveAttackScores(used),definition.movePower,effectivePokemonTypes(used,species.types),type,choice),saveDC:stats.saveDC}:stats;}
export function resolveAreaMove(context: MoveContext) {
 let { s, next, v, registry, input, actor, acting, target, definition, species, rng, penaltySources, useForesight, completeOnOutcome } = context;

  const baseType=dynamicAreaType(input.moveId,acting,s)??areaMoves[input.moveId].type;
  const resolvedType=fieldDamageType(s,acting,baseType);
  const dynamicType=resolvedType!==areaMoves[input.moveId].type||input.moveId==='techno-blast'||input.moveId==='judgment'?resolvedType:undefined;
  const rule=dynamicType?{...areaMoves[input.moveId],type:dynamicType}:areaMoves[input.moveId];
  const historyKind=input.moveId==='fusion-bolt'?'fusion-bolt-used' as const:'fusion-flare-used' as const;
  const repeatedThisRound=rule.roundMoveBonus&&s.combatants.some(c=>c.modifiers?.some(m=>m.kind===historyKind&&m.appliedRound===s.turn!.round));
  const used:PokemonCombatant={...recordActivity(acting),...(rule.roundMoveBonus?{modifiers:[...(acting.modifiers??[]).filter(m=>m.kind!==historyKind),{kind:historyKind,appliedRound:s.turn!.round,expiresRound:Number.MAX_SAFE_INTEGER}]}:{}),pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&!context.chargeRelease&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
  const caster:PokemonCombatant=rule.releaseBindings?releaseBindings(used,spinBindings):rule.recharge?startRecharge(used,rule.recharge,input.moveId,s.turn!.round):used;
  let state:EncounterState={...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)};
  if(input.moveId==='whirlwind'&&input.buffChoice==='escape'){
   state=freeze(normalizeConcentration({...state,rngState:rng.snapshot(),combatants:state.combatants.map(c=>c.id===caster.id?{...caster,wildEscapeCredit:true}:c)},s));
   return freeze({state,attack:undefined,damage:undefined,save:undefined,amount:0,supportMessage:'Whirlwind contributed one automatic success toward wild battle escape (3 group successes required)',outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
  }
  let targets=areaTargets(state,used,rule,registry,input.areaPoint);
  const messages:string[]=dynamicType?[definition.name+' damage type: '+dynamicType]:[],select=input.selectMoveReaction;
  if(narrowDamagingArea(rule))targets=targets.filter(p=>{const duplicate=interceptDoubleTeam(state,caster,p,registry,rng,true);state=duplicate.state;if(duplicate.avoided)messages.push(p.name+' Double Team absorbed '+definition.name);return !duplicate.avoided;});
  const avoidEffect=(p:PokemonCombatant)=>{
   if(!select||(p.id===caster.id&&(!rule.ability||rule.perishSong)))return false;
   const reaction=beforeMoveEffect(state,pokemon(state,caster.id),p,select,definition.name,rng,'area',false,{registry,moveId:input.moveId});
   state=reaction.state;
   return reaction.avoided;
  };
  if(select&&!rule.cloud&&!rule.sleepPool&&!rule.cure&&!rule.sport&&!rule.explosion){
   targets=targets.flatMap(p=>avoidEffect(p)?[]:[pokemon(state,p.id)]);
  }
  const wideGuard=select&&!rule.statusOnly&&!rule.sleepPool&&!rule.cloud&&!rule.cure&&!rule.sport&&!rule.explosion&&(rule.dice||rule.fixed||rule.randomDamage)?areaWideGuard(state,caster,targets,select,rng):undefined;
  if(wideGuard){state=wideGuard.state;targets=targets.map(p=>pokemon(state,p.id));}
  if(rule.explosion){
   const targetLevel=target.level;
   if(targetLevel>=actor.level+10)messages.push(definition.name+' automatically failed against '+target.name+' because of the level difference');
   else{
    const roll=s.rules.rollMode==='manual'?recordManualD20(0,input.manualAttack??[]):diceOwner(used.name,definition.name+' trigger',()=>rollD20(0,rng,{},s.rules.rollMode==='digital'?'digital':'automatic'));
    messages.push(definition.name+' rolled a natural '+roll.natural);
    if(roll.natural===20){
     let affected=targets;
     if(select)affected=targets.filter(p=>!avoidEffect(p));
     for(const p of affected){
      const current=pokemon(state,p.id),fainted={...current,currentHP:0,temporaryHP:0};
      state={...state,combatants:state.combatants.map(c=>c.id===p.id?fainted:c)};
      messages.push(p.name+' fainted in the explosion');
     }
    }else messages.push('The explosion did not go off');
   }
  }else if(rule.cloud){
   const stats=areaAttackStats(actor,used,definition,species,rule.type,input.movePower);
   const expiresRound=s.turn!.round+(rule.cloud==='smog'?1:10);
   if(rule.cloud==='poison-gas'){
    const owner=stopConcentration(pokemon(state,used.id));
    state={...state,combatants:state.combatants.map(c=>c.id===owner.id?{...owner,modifiers:[...(owner.modifiers??[]),{kind:'poison-gas',expiresRound,expiresOnTurn:true}]}:c)};
   }
   const tier=actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0;
   const clouds=activePoisonClouds(state).filter(cloud=>cloud.moveId!==rule.cloud||cloud.ownerId!==actor.id);
   state={...state,poisonClouds:[...clouds,{moveId:rule.cloud,ownerId:actor.id,point:input.areaPoint,expiresRound,dice:rule.dice![tier],dc:stats.saveDC,damageBonus:stats.damageBonus}]};
   messages.push(input.areaPoint?'Cloud formed at '+input.areaPoint.x+', '+input.areaPoint.y+' ft':'Cloud formed');
  }else if(rule.sport){
   const kind=rule.sport;
   const affected=new Set(targets.map(p=>p.id));
   state={...state,combatants:state.combatants.map(c=>{
    if(c.kind!=='pokemon'||!affected.has(c.id))return c;
    messages.push(c.name+' gained '+definition.name+' protection');
    return {...c,modifiers:[...(c.modifiers??[]).filter(effect=>effect.kind!==kind),{kind,expiresRound:s.turn!.round+10}]};
   })};
  }else if(rule.sleepPool){
   const [count,sides]=rule.dice![actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);
   const expr={count,sides,modifier:0};
   const roll=input.manualDamage?.[0]
    ?recordManualRoll(expr,input.manualDamage[0])
    :diceOwner(used.name,definition.name+' HP pool',()=>rollDice(expr,rng,'digital'));
   let remaining=roll.total;
   messages.push(definition.name+' rolled '+remaining+' HP');
   for(const candidate of targets.sort((a,b)=>a.currentHP-b.currentHP||a.id.localeCompare(b.id))){
    let p=candidate;
    if(p.volatile.some(effect=>effect.kind==='asleep'))continue;
    if(p.currentHP>remaining)break;
    if(avoidEffect(p))continue;
    p=pokemon(state,p.id);
    const updated=inflictStatus(p,'asleep',used.id,state,registry);
    if(updated===p)continue;
    remaining-=p.currentHP;
    messages.push(p.name+' fell asleep');
    state={...state,combatants:state.combatants.map(c=>c.id===p.id?updated:c)};
   }
  }else if(rule.cure){
   state={...state,combatants:state.combatants.map(c=>{
    if(c.kind!=='pokemon'||!targets.some(t=>t.id===c.id))return c;
    messages.push(c.name+': cured '+[...(c.nonvolatile?[c.nonvolatile.kind]:[]),...c.volatile.map(m=>m.kind)].join(', '));
    const cleared={...c,nonvolatile:undefined,volatile:[],paralysisBlocked:false};
    return rule.resetAll?clearHazeEffects(cleared):cleared;
   })};
  }else{
   const stats=areaAttackStats(actor,used,definition,species,rule.type,input.movePower),baseAbility=rule.ability??'dex';
   const saves=targets.map(p=>{
    const ability=fieldSaveAbility(state,p,baseAbility);
    const targetSpecies=registry.getSpecies(p.pokemon.speciesId);if(!targetSpecies)throw Error('Unknown species');
    const origin=directionalArea(rule)?used.position:input.areaPoint??used.position;
    const cover=origin&&p.position?tacticalCover(state,origin,p.position):'none';
    const bonus=getAbilityModifier(effectiveScores(p)[ability])+(targetSpecies.savingThrows.includes(ability)?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p)+(ability==='dex'?coverBonus(cover):0);
    const save=rule.automatic?undefined:diceOwner(p.name,definition.name+' '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:[...concentrationAdvantage(p,'save'),...linkedSaveAdvantage(p,used),...penaltySources],disadvantage:[...statusDisadvantages(p,'save',ability),...(ability==='wis'&&concentrating(used,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(p,'save',state)},'digital'));
    const autoFail=!!p.modifiers?.some(m=>m.kind==='memento')&&(ability==='str'||ability==='dex');
    return {p,targetSpecies,save,ability,success:save!==undefined&&!autoFail&&save.total>=stats.saveDC};
   });
   let subtotal=rule.fixed??0;
   const magnitudeRoll=rule.randomDamage?diceOwner(used.name,'Magnitude d100',()=>rng.nextInt(1,100)):undefined;
   const damageExpression=magnitudeRoll===undefined?rule.dice?.[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0]:rule.randomDamage?.find(entry=>magnitudeRoll>=entry.min&&magnitudeRoll<=entry.max)?.dice;
   if(magnitudeRoll!==undefined)messages.push('Magnitude rolled '+magnitudeRoll+' on d100 ('+damageExpression+')');
   if(damageExpression&&saves.some(x=>!x.success||rule.half)){
    const [count,sides]=damageExpression.split('d').map(Number);
    const boost=evaluateAbility({hook:'before-attack',state,owner:used,moveId:input.moveId,damageType:rule.type},registry).some(e=>e.kind==='double-stab');
    const terrainStab=terrainStabMultiplier(state,used,rule.type,registry),stab=stats.stab*terrainStab+(boost||rule.doubleStabFull&&used.currentHP===used.maximumHP||concentrating(used,'calm-mind')||concentrating(used,'tail-glow')||chargeReady(used,state)?stats.stab*terrainStab:0);
    const sharedDamage=diceOwner(used.name,definition.name+' shared area damage',()=>resolveDamage({count,sides,modifier:0},stats.modifier*terrainMovePowerMultiplier(state,used,rule.type,registry,stats.modifier)+stab+statDamageBonus(used)+rageDamageBonus(used)+attackDamageBonus(state,used,registry),1,false,rng,{burned:used.nonvolatile?.kind==='burned',digital:true}));
    subtotal=Math.min(...sharedDamage.rolls.map(roll=>roll.total));
   }
   let damageDealt=0;
   const roarTargets:string[]=[];
   for(const {p,targetSpecies,save,ability,success} of saves){
    let amount=0,updated=p;
    if(!rule.statusOnly&&(!success||rule.half)){
     const damageTarget=rule.allowRaised&&!p.modifiers?.some(m=>m.kind==='grounded')?{...p,modifiers:[...(p.modifiers??[]),{kind:'grounded' as const,expiresRound:0}]}:p;
     const mult=sportEffectiveness(p,rule.type,moveEffectiveness(state,used,damageTarget,rule.type,targetSpecies,registry,useForesight));
     const extraMove=(rule.doubleMoveMargin!==undefined&&stats.saveDC-(save?.total??stats.saveDC)>=rule.doubleMoveMargin?stats.modifier:0)+(rule.doubleMoveSunlight&&environmentAt(state).weather==='sun'?stats.modifier:0);
     const burrowed=rule.burrowDouble&&p.modifiers?.some(m=>m.kind==='burrowed'||m.kind==='phase-charge'&&m.moveId==='dig'&&m.amount===0||m.kind==='move-charge'&&m.moveId==='dig'&&m.amount===1||m.kind==='raised'&&m.moveId==='dig');
     const perTargetSubtotal=Math.max(0,Math.floor((subtotal+extraMove)*(burrowed?2:1)*(repeatedThisRound?2:1)*(rule.selfDestruct&&used.currentHP*2<used.maximumHP?0.5:1)));
     amount=Math.floor(Math.floor(Math.floor(perTargetSubtotal*(success?0.5:1))*mult)*environmentMultiplier(state,used,p,rule.type,registry));
     for(const effect of rule.ignoreAbilities?[]:evaluateAbility({hook:'before-damage',state,owner:p,counterpart:used,moveId:input.moveId,damageType:rule.type,amount},registry))if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
     if(used.modifiers?.some(m=>m.kind==='parting-shot'))amount=Math.floor(amount/2);
     amount=moveDamageAfterDefense(p,amount,rule.type,mult,state);
     if(wideGuard?.protectedIds.has(p.id))amount=Math.floor(amount/2);
     if(select&&amount>0&&p.pokemon.learnedMoves.some(m=>m.moveId==='grudge')){const reaction=beforeAttackDamage(state,pokemon(state,used.id),p,select,0,'ranged',amount,rng,registry,false,undefined,input.moveId,true,rule.type);state=reaction.state;amount=reaction.amount;if(reaction.message)messages.push(reaction.message);updated=pokemon(state,p.id);}
     updated=concentrationDamage(applyDamage(updated,amount,true,state,used.id,rule.type),substituteOverflow(updated,amount),rng,registry,state);
    if(!rule.preserveSleep&&amount>0&&updated.currentHP>0&&updated.volatile.some(m=>m.kind==='asleep')&&sleepRecovery(diceOwner(updated.name,'Sleep recovery',()=>statusFace(s,rng,20))))updated=recover(updated,'asleep');
    }
    if(rule.cureBurn&&updated.nonvolatile?.kind==='burned')updated=recover(updated,'burned');
    damageDealt+=p.currentHP-updated.currentHP+p.temporaryHP-updated.temporaryHP;
    if(rule.push&&!success&&updated.currentHP>0)updated=pushAway(state,used.position,updated,rule.push);
    if((p.id===used.id||!substituteHP(p))&&rule.status&&!success&&stats.saveDC-(save?.total??stats.saveDC)>=(rule.margin??0)&&updated.currentHP>0){
     const previousStatus=updated.nonvolatile;
     let allowed=true;if(select){const reaction=beforeStatusApplication(state,used,updated,select,definition.name,input.moveId+':area-status:'+p.id);state=reaction.state;allowed=!reaction.cancelled;const shield=state.combatants.find(c=>c.id===updated.id);if(reaction.cancelled&&shield?.kind==='pokemon')updated={...updated,pokemon:{...updated.pokemon,learnedMoves:shield.pokemon.learnedMoves}};}
     if(allowed)updated=rule.status==='prone'?knockProne(updated):rule.status==='next-attack-disadvantage'?grantTargetNextRoll(updated,rule.status):inflictStatus(updated,rule.status,used.id,state,registry);
     if(rule.doublePoison&&!previousStatus&&updated.nonvolatile?.kind==='poisoned')updated={...updated,nonvolatile:{...updated.nonvolatile,poisonDamageMultiplier:2}};
    }
    if(input.moveId==='roar-of-time'&&!success&&save&&stats.saveDC-save.total>=5&&updated.currentHP>0)roarTargets.push(updated.id);
    if(input.moveId==='spacial-rend'&&!success&&save&&stats.saveDC-save.total>=5&&updated.currentHP>0&&!substituteHP(p))updated=grantTimed(updated,{kind:'ethereal',sourceId:used.id,expiresRound:s.turn!.round+1,expiresOnTurn:true});
    if(rule.switchLockOnFailure&&!success&&updated.currentHP>0)updated=grantTimed(updated,{kind:'switch-lock',sourceId:used.id,moveId:input.moveId,expiresRound:Number.MAX_SAFE_INTEGER});
    if(rule.groundOnFailure&&!success&&updated.currentHP>0)updated=throughNextTurn(updated,state,'grounded',{sourceId:used.id,moveId:input.moveId,appliedRound:s.turn!.round});
    if(rule.perishSong&&!success&&updated.currentHP>0&&!updated.modifiers?.some(m=>m.kind==='perish-song'))updated=grantTimed(updated,{kind:'perish-song',sourceId:used.id,expiresRound:s.turn!.round+3,expiresOnTurn:true});
    if(rule.ragePowder&&!success&&updated.currentHP>0)updated=grantTimed(updated,{kind:'rage-powder',sourceId:used.id,dc:stats.saveDC,expiresRound:nextOwnRound(s,updated)+10,expiresOnTurn:true});
    if(rule.rider&&!success&&save&&stats.saveDC-save.total>=(rule.margin??0)&&updated.currentHP>0)updated=applyAreaRider(updated,used,state,rule,rng,registry);
    messages.push(p.name+(save?' '+ability.toUpperCase()+' '+save.total+' vs '+stats.saveDC+(success?' success':' failed'):' automatic hit')+', '+amount+' damage');
    state={...state,combatants:state.combatants.map(c=>c.id===p.id?updated:c)};
   }
   if(input.moveId==='roar-of-time'&&roarTargets.length){state={...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.id===caster.id?{...c,roarOfTime:{turn:s.turnNumber??1,remaining:roarTargets.length,targetIds:roarTargets}}:c)};messages.push('Roar of Time granted '+roarTargets.length+' extra action(s) against affected targets');}
   if(rule.recoilShared&&subtotal>0){const recoil=Math.floor(subtotal*rule.recoilShared);const owner=pokemon(state,used.id);state={...state,combatants:state.combatants.map(c=>c.id===owner.id?concentrationDamage(applyDamage(owner,recoil,true,state),recoil,rng,registry,state):c)};messages.push(used.name+' took '+recoil+' recoil damage');}
   if(rule.drain){
    const healed=Math.min(Math.floor(damageDealt/2),used.level*5,used.maximumHP-used.currentHP);
    state={...state,combatants:state.combatants.map(c=>c.id===used.id?{...c,currentHP:used.currentHP+healed}:c)};
    messages.push(used.name+' restored '+healed+' HP');
   }
  }
  if(input.moveId==='whirlwind'){
   state={...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.id===caster.id?grantTimed(c,{kind:'whirlwind',expiresRound:s.turn!.round+1,expiresOnTurn:true}):c)};
   messages.push(caster.name+' gained +2 AC until its next turn');
  }
  if(input.moveId==='burn-up'){state={...state,combatants:state.combatants.map(c=>c.id===caster.id?{...c,burnedUp:true}:c)};messages.push(caster.name+' lost Fire typing for this encounter');}
  if(rule.selfDestruct){state={...state,combatants:state.combatants.map(c=>c.id===caster.id?{...c,currentHP:0,temporaryHP:0}:c)};messages.push(caster.name+' fainted after Self-Destruct');}
  if(rule.halfNextAttack){state={...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.id===caster.id?grantTimed(c,{kind:'leaf-storm',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}):c)};}
  if(rule.nextOffensePenalty){
   state={...state,combatants:state.combatants.map(c=>c.kind==='pokemon'&&c.id===caster.id&&c.currentHP>0?grantNextRoll(c,nextOffensePenalty):c)};
   messages.push(caster.name+' has a penalty on its next offensive move');
  }
  if(rule.difficultTerrainRadius!==undefined&&used.position&&s.rules.battlefield==='grid'){
   const terrain={...(state.battlefieldTerrain??{})};
   for(let x=used.position.x-rule.difficultTerrainRadius;x<=used.position.x+rule.difficultTerrainRadius;x+=5)for(let y:number=used.position.y-rule.difficultTerrainRadius;y<=used.position.y+rule.difficultTerrainRadius;y+=5){
    const position={x,y,elevation:0};if(!boardPosition(position)||Math.max(Math.abs(x-used.position.x),Math.abs(y-used.position.y))>rule.difficultTerrainRadius)continue;
    const key=x+','+y;if(terrain[key]!=='wall'&&terrain[key]!=='blocked')terrain[key]='difficult';
   }
   state={...state,battlefieldTerrain:terrain};
  }
  if(context.chargeRelease)state={...state,combatants:state.combatants.map(c=>c.id===actor.id&&c.kind==='pokemon'?finishChargedMove(c,input.moveId):c)};
  state=freeze(normalizeConcentration(postMoveEffectReactions(s,{...state,rngState:rng.snapshot()},actor.id,definition.name,input.selectMoveReaction,rng,registry),s));const outcome=battleOutcome(state);
  if(completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:v+1});
  return freeze({state,attack:undefined,damage:undefined,save:undefined,amount:0,supportMessage:messages.length?messages.join(' | '):'No creatures in area',outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});

}
