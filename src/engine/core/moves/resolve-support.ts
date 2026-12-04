import {postMoveEffectReactions} from '../move-reactions';
import {fieldSaveAbility} from '../battle-fields';
import {activateHappyHour} from '../battle-money';
import { completeEncounter } from '../encounter';
import type { SupportEffectResult } from './definitions/custom-support-types';
import {triggerZones} from '../persistent-zones';
import { customSupportDefinition } from './definitions/custom-support';
import { linkedSaveAdvantage, concentrationAdvantage, concentrationRollDice, withinField, protectedBy, concentrating, stopConcentration, normalizeConcentration, type ConcentrationMove } from "../concentration";
import { effectiveScores, saveBoost, recordActivity, clearAcupressure } from "../advanced-modifiers";
import { defensiveMoves, effectiveAC, effectiveSpeed } from "../defensive-effects";
import { rollDice, recordManualRoll } from "../dice";
import { environmentAt, grassyTerrainAt, groundedForElectricTerrain, setEnvironment } from "../environment";
import { activeZones, createZone, clearZonesInRadius, zoneContains } from '../persistent-zones';
import { areaMoves } from '../area-moves';
import {effectivePokemonTypes} from '../effective-types';
import { getAbilityModifier } from "../ability-scores";
import type { AbilityKey } from "../../data/types";
import type { PokemonCombatant } from "../types";
import { diceOwner, diceLabel } from "../random";
import { rollD20, recordManualD20 } from "../d20";
import { getMoveStats } from "../move-power";
import { getProficiencyBonus } from "../progression";
import { statusDisadvantages } from "../status-rules";
import { freeze, battleOutcome, statusFace, applyVolatile, recover } from "./mechanics";
import type { MoveContext } from './context';
import type { SupportRule } from '../support-moves';
import { beginChargedMove } from './mechanics/charged-move';
import {isPhaseMove} from '../phase-state';
import { throughNextTurn } from './mechanics/timed-effects';

export function resolveSupportMove(context: MoveContext, support: SupportRule) {
 let { s, next, registry, input, actor, acting, target, definition, species, defender, rng, penaltySources, useForesight } = context;

  const used={...acting,pokemon:{...actor.pokemon,learnedMoves:actor.pokemon.learnedMoves.map(m=>s.rules.trackPP&&m.moveId===input.moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
  let recipient:PokemonCombatant=actor.id===target.id?used:target, caster:PokemonCombatant=used, message='';
  const before=recipient.currentHP;
  const custom=customSupportDefinition(input.moveId);
  let customSave: SupportEffectResult['save'];
  if(custom){
   ({next,caster,recipient,message,save:customSave}=custom.resolve({context,next,caster,recipient}));
  }else if(input.moveId==='happy-hour'){
   next=activateHappyHour(next,caster);recipient=caster;message='Happy Hour doubles this side’s victory prize money';
  }else if(support.effect==='delayed'&&input.moveId==='wish'){
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);
   caster={...used,modifiers:[...(used.modifiers??[]).filter(m=>m.kind!=='wish'),{kind:'wish',moveId:'wish',targetId:target.id,sourceLevel:actor.level,amount:stats.modifier,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true}]};
   recipient=caster;
   message='Wish will restore HP to '+target.name+' at the end of your next turn';
  }else if(support.effect==='charge'){
   caster=beginChargedMove(used,input.moveId,s.turn!.round,support.chargeAcBonus??0,input.moveId==='vital-throw'?target.id:undefined);
   if(input.moveId==='bide')caster={...caster,modifiers:caster.modifiers?.map(m=>m.kind==='move-charge'&&m.moveId==='bide'?{...m,kind:'bide' as const,expiresRound:s.turn!.round+(actor.level>=10?3:2),expiresOnTurn:false,expiresAtEnd:false,appliedRound:s.turn!.round}:m)};
   recipient=caster;
   message=input.moveId==='vital-throw'?'Vital Throw held until your next turn':isPhaseMove(input.moveId)?definition.name+' phased; reappear and attack on your next turn':definition.name+' charged; release it as an action on your next turn while concentration holds';
  }else if(support.effect==='move-lock'){
   const chosen=input.buffChoice;if(!chosen||chosen==='amnesia'||!actor.pokemon.learnedMoves.some(m=>m.moveId===chosen))throw new Error('Choose another learned move to forget');
   caster={...recordActivity(used),modifiers:[...(used.modifiers??[]).filter(m=>m.kind!=='amnesia'),{kind:'amnesia',targetId:chosen,amount:2,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};recipient=caster;message=definition.name+' grants +2 to saving throws; '+chosen+' is forgotten for 10 rounds';
  }else if(support.effect==='concentration'){
   const kind=input.moveId as ConcentrationMove;
   if(['disable','feather-dance','imprison','taunt'].includes(kind)){
    const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);
    const ability=fieldSaveAbility(s,target,'wis'),bonus=getAbilityModifier(effectiveScores(target)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(target.level)*(concentrating(target,'meditate')?2:1):0)+saveBoost(target);
    const sources={advantage:[...concentrationAdvantage(target,'save'),...linkedSaveAdvantage(target,actor),...penaltySources],disadvantage:[...statusDisadvantages(target,'save',ability),...(ability==='wis'&&concentrating(actor,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(target,'save',s)};
    const save=s.rules.rollMode==='manual'?recordManualD20(bonus,input.manualAttack??[],sources):diceOwner(target.name,ability.toUpperCase()+' saving throw',()=>rollD20(bonus,rng,sources,'digital'));
    const success=save.total>=stats.saveDC;let disabled:string|undefined;
    caster=stopConcentration(recordActivity(caster));
    if(!success&&!(kind==='feather-dance'&&protectedBy(target,'mist'))){
     if(kind==='disable'){const moves=[...target.pokemon.learnedMoves].sort((a,b)=>(registry.getMove(a.moveId)?.name??a.moveId).localeCompare(registry.getMove(b.moveId)?.name??b.moveId));if(moves.length>0){const sides=moves.length>4?6:4;let face:number,attempt=0;do{if(++attempt>1000)throw Error('Disable reroll limit');face=diceOwner(actor.name,'Disable move selection',()=>diceLabel('Disable d'+sides,()=>rng.nextInt(1,sides)));}while(face>Math.min(moves.length,5));disabled=moves[face-1].moveId;}}
     if(kind!=='disable'||disabled)caster={...caster,modifiers:[...(caster.modifiers??[]),{kind,targetId:target.id,expiresRound:s.turn!.round+10,expiresOnTurn:true,...(disabled?{moveId:disabled}:{})}]};
    }
    const state=freeze(normalizeConcentration({...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===caster.id?caster:c)},s));
    return freeze({state,save:{roll:save,dc:stats.saveDC,success,ability},attack:undefined,damage:undefined,amount:0,supportMessage:target.name+' '+ability.toUpperCase()+' '+save.total+' vs DC '+stats.saveDC+(success?' resisted':disabled?' - disabled '+disabled:kind==='disable'?' - no learned moves':kind==='feather-dance'&&protectedBy(target,'mist')?' - Mist prevented penalty':' - '+definition.name+' applied'),outcome:battleOutcome(state),moveId:input.moveId,actorId:actor.id,targetId:target.id});
   }
   caster=stopConcentration(caster);
   const effect=kind==='uproar'||kind==='acid-armor'?getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,kind==='acid-armor'?'poison':'normal',input.movePower):undefined;
   const rounds=kind==='charge'?1:kind==='uproar'||kind==='geomancy'?3:10;
   caster={...caster,modifiers:[...(caster.modifiers??[]),{kind,expiresRound:s.turn!.round+rounds,expiresOnTurn:true,...(kind==='charge'?{expiresAtEnd:true,amount:0}:{}),...(kind==='growth'?{targetId:recipient.id}:{}),...(kind==='uproar'&&useForesight?{ignoreTypeImmunity:true}:{}),...(effect?{dc:effect.saveDC,...(kind==='uproar'?{amount:effect.damageBonus}:{})}:{})}]};
   if(actor.id===target.id)recipient=caster;
   message=definition.name+' concentration started ('+rounds+' rounds)'+(kind==='growth'?' on '+recipient.name:'');
  }else if(support.effect==='weather'){
   const weather=input.moveId==='rain-dance'?'rain':'sun';next={...setEnvironment(next,next.version,'weather',weather,5),version:next.version};message=definition.name+' changed weather for five rounds';
  }else if(support.effect==='zone'){
   const kind=support.zoneKind,damageType=support.zoneDamageType,point=input.areaPoint??actor.position??{x:0,y:0,elevation:0};
   if(!kind||!damageType||support.radius===undefined||support.rounds===undefined)throw Error('Incomplete zone definition');
   const expiresRound=s.turn!.round+support.rounds;
   const zoneStats=support.zoneMoveBonus?getMoveStats(actor.level,effectiveScores(actor),definition.movePower,effectivePokemonTypes(actor,species.types),damageType,input.movePower):undefined;
   const diamondRoll=kind==='diamond-storm'?diceOwner(actor.name,'Diamond Storm AC bonus',()=>rng.nextInt(1,4)):undefined;
   const acBonus=diamondRoll!==undefined&&diamondRoll>=3?support.zoneAcBonus:0;
   caster=stopConcentration(caster);
   caster={...caster,modifiers:[...(caster.modifiers??[]),{kind,expiresRound,expiresOnTurn:true,...(kind==='diamond-storm'?{amount:acBonus??0,...(!acBonus?{suppressAC:true}:{})}:{})}]};
   if(actor.id===target.id)recipient=caster;
   next={...next,combatants:next.combatants.map(c=>c.id===caster.id?caster:c)};
   const id=`${caster.id}:${kind}:${s.turnNumber??1}`;
   const tier=actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0;
   next=createZone(next,{id,kind,ownerId:caster.id,point,radius:support.radius,expiresRound,createdTurn:s.turnNumber??1,concentration:true,triggered:[],damage:{type:damageType,...(support.zoneDiceByLevel?{dice:support.zoneDiceByLevel[tier]}:{flat:Math.ceil(actor.level/2)}),...(zoneStats?{bonus:zoneStats.damageBonus,dc:zoneStats.saveDC}:{}),...(support.zoneSave?{save:support.zoneSave,halfOnSave:support.zoneHalfOnSave}:{}),excludedTypes:support.zoneExcludedTypes},...(acBonus?{acBonus}:{})});
   message=definition.name+' formed at '+point.x+', '+point.y+' ft for '+support.rounds+' rounds'+(diamondRoll===undefined?'':diamondRoll>=3?' (AC +2)':'');
  }else if(support.effect==='terrain-zone'){
   const kind=support.zoneKind,point=actor.position??{x:0,y:0,elevation:0};
   if(!kind||support.radius===undefined||support.rounds===undefined)throw Error('Incomplete terrain zone definition');
   if(!s.rules.terrain)throw Error('Terrain disabled by campaign rules');
   const zone={id:`${actor.id}:${kind}:${s.turnNumber??1}`,kind,ownerId:actor.id,point,radius:support.radius,expiresRound:s.turn!.round+support.rounds,createdTurn:s.turnNumber??1,concentration:false,triggered:[]} as const;
   next=createZone(next,zone);
   if(kind==='electric-terrain')next={...next,combatants:next.combatants.map(c=>c.kind==='pokemon'&&groundedForElectricTerrain(next,c,registry)&&zoneContains(next,zone,c.position)?recover(c,'asleep'):c)};
   message=definition.name+' covered a '+support.radius+' ft area for '+support.rounds+' rounds';
  }else if(support.effect==='clear-zones'){
   const center=actor.position??{x:0,y:0,elevation:0},radius=support.radius??0;
   const owners=new Set((next.zones??[]).filter(z=>s.rules.battlefield!=='grid'||z.point.elevation===center.elevation&&Math.max(Math.abs(z.point.x-center.x),Math.abs(z.point.y-center.y))<=z.radius+radius).filter(z=>z.concentration).map(z=>z.ownerId));
   next=clearZonesInRadius(next,center,radius);
   const clouds=(next.poisonClouds??[]).filter(cloud=>{
    if(s.rules.battlefield!=='grid')return false;
    if(!cloud.point||cloud.point.elevation!==center.elevation)return true;
    return Math.max(Math.abs(cloud.point.x-center.x),Math.abs(cloud.point.y-center.y))>radius+areaMoves[cloud.moveId].radius;
   });
   const clearedCloudOwners=new Set((next.poisonClouds??[]).filter(cloud=>!clouds.includes(cloud)).map(cloud=>cloud.ownerId));
   next={...next,poisonClouds:clouds,combatants:next.combatants.map(c=>owners.has(c.id)||clearedCloudOwners.has(c.id)||c.modifiers?.some(m=>m.kind==='poison-gas')?stopConcentration(c):c)};
   if(owners.has(caster.id)||caster.modifiers?.some(m=>m.kind==='poison-gas'))caster=stopConcentration(caster);
   if(actor.id===target.id)recipient=caster;
   message=definition.name+' cleared active area effects';
  }else if(support.effect==='timed-buff'){
   const kind=input.moveId as 'kinesis'|'aurora-veil';recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:s.turn!.round+(kind==='kinesis'?10:3),expiresOnTurn:true}]};message=definition.name+' active';
  }else if(support.effect==='field'){
   const kind=input.moveId as 'safeguard'|'mist';
   const protect=(p:PokemonCombatant):PokemonCombatant=>({...p,modifiers:[...(p.modifiers??[]).filter(m=>m.kind!==kind),{kind,sourceId:actor.id,expiresRound:s.turn!.round+(kind==='safeguard'?3:10)}]});
   if(kind==='mist'){recipient=protect(recipient);message=recipient.name+' protected from new negative stat modifiers for 1 minute';}
   else{
    const affected=s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&c.sideId===actor.sideId&&withinField(s,actor,c,50));
    const ids=new Set(affected.map(c=>c.id));recipient=protect(recipient);
    next={...next,combatants:next.combatants.map(c=>c.kind==='pokemon'&&ids.has(c.id)?protect(c):c)};
    message='Safeguard protects '+affected.map(c=>c.name).join(', ')+' from new negative conditions for 3 rounds';
   }
  }else if(support.effect==='switch-lock'){
   const affected=s.combatants.filter((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.deployment==='active'&&c.currentHP>0&&withinField(s,actor,c,40));
   const ids=new Set(affected.map(c=>c.id));
   next={...next,combatants:next.combatants.map(c=>c.kind==='pokemon'&&ids.has(c.id)?throughNextTurn(c,s,'switch-lock',{sourceId:actor.id,moveId:input.moveId,appliedRound:s.turn!.round}):c)};
   recipient=next.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.id===actor.id)!;
   message='Fairy Lock prevents '+affected.map(c=>c.name).join(', ')+' from switching until their next turn';
  }else if(support.effect==='position-swap'){
   if(actor.id===target.id||!actor.position||!recipient.position)message='Ally Switch found no distinct positioned ally';
   else{
    const actorPosition=actor.position,targetPosition=recipient.position;
    caster={...used,position:targetPosition};recipient={...recipient,position:actorPosition};
    message=actor.name+' and '+recipient.name+' switched battlefield positions';
   }
  }else if(support.heal){
   const stats=getMoveStats(actor.level,effectiveScores(actor),definition.movePower,species.types,'typeless',input.movePower);
   const [baseCount,sides]=support.heal[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0].split('d').map(Number);const count=baseCount*(input.moveId==='swallow'?recipient.modifiers?.filter(m=>m.kind==='stockpile').length??0:1);
   const sandstorm=input.moveId==='shore-up'&&(environmentAt(s).weather==='sandstorm'||activeZones(s).some(zone=>zone.kind==='sandstorm'&&zoneContains(s,zone,actor.position)));
   const doubleMove=support.grassy&&grassyTerrainAt(s,actor)||sandstorm;
   const expr={count,sides,modifier:stats.modifier*(doubleMove?2:1)};
   const heal=s.rules.rollMode==='manual'?recordManualRoll(expr,input.manualDamage?.[0]??[]):diceOwner(actor.name,'Healing roll',()=>diceLabel('Healing '+count+'d'+sides+' ('+expr.modifier+')',()=>rollDice(expr,rng,s.rules.rollMode==='digital'?'digital':'automatic')));
   recipient={...recipient,currentHP:Math.min(recipient.maximumHP,recipient.currentHP+Math.max(0,heal.total))};if(input.moveId==='roost')recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!=='roost'),{kind:'roost',expiresRound:s.turn!.round+1,expiresOnTurn:true}]};if(input.moveId==='swallow')recipient={...recipient,modifiers:recipient.modifiers?.filter(m=>m.kind!=='stockpile')};if(input.moveId==='rest')recipient=applyVolatile(recipient,'asleep',actor.id,s.turn!.round,s,registry);
   message=recipient.name+' restored '+(recipient.currentHP-before)+' HP (rolled '+heal.rolls.join(' + ')+'; MOVE '+expr.modifier+'; total '+heal.total+')';
  }else if(support.effect==='defense'){
   const rule=defensiveMoves[input.moveId],kind=input.moveId as 'harden'|'defense-curl'|'iron-defense'|'autotomize'|'rock-polish';
   const effects=recipient.modifiers??[];let amount=0;
   if(rule.dice){const sides=rule.dice[actor.level>=17?3:actor.level>=10?2:actor.level>=5?1:0],expr={count:1,sides,modifier:getAbilityModifier(effectiveScores(used).con)};const roll=s.rules.rollMode==='manual'?recordManualRoll(expr,input.manualDamage?.[0]??[]):diceOwner(actor.name,'Harden reduction',()=>diceLabel('Harden 1d'+sides,()=>rollDice(expr,rng,s.rules.rollMode==='digital'?'digital':'automatic')));amount=Math.max(0,roll.total);}
   const existing=effects.filter(m=>m.kind===kind);const kept=rule.stacks===1?effects.filter(m=>m.kind!==kind):effects;
   recipient={...recipient,modifiers:rule.stacks>1&&existing.length>=rule.stacks?effects:[...kept,{kind,expiresRound:s.turn!.round+rule.rounds,expiresOnTurn:true,...(rule.dice?{amount}:{})}]};
   message=kind==='harden'?'Reduce incoming damage by '+amount+' until next turn':kind==='iron-defense'?'AC +6; all damage resistance (native resistance becomes immunity) until next turn':kind==='defense-curl'?'AC +4 and normal resistance until next turn':'Speed +'+(effectiveSpeed(recipient)-(recipient.speed.walking??0))+' ft from active effects; AC '+effectiveAC(recipient);

  }else if(support.effect==='advanced'){
   const kind=input.moveId as 'acupressure'|'power-trick'|'work-up';
   if(kind==='acupressure'){
    const face=diceOwner(actor.name,'Acupressure boost',()=>statusFace(s,rng,6,input.manualDamage?.[0]?.[0]));recipient=clearAcupressure(recipient);
    const grantedTemp=face===3&&recipient.temporaryHP<10;
    recipient={...recipient,temporaryHP:grantedTemp?10:recipient.temporaryHP,modifiers:[...(recipient.modifiers??[]),{kind,amount:face,expiresRound:s.turn!.round+10,expiresOnTurn:true,...(grantedTemp?{grantedTemp:true}:{})}]};
    message='Acupressure rolled '+face+': '+['','+1 attack rolls','+2 damage rolls','10 temporary HP','+1 saving throws','+1 critical range','+1 AC'][face];
   }else if(kind==='power-trick'){
    const ability=input.buffChoice as AbilityKey;recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!==kind),{kind,ability,expiresRound:s.turn!.round+1,expiresOnTurn:true,expiresAtEnd:true}]};
    message='Swapped base AC and '+ability.toUpperCase()+' score until end of next turn (AC '+effectiveAC(recipient)+')';
   }else{
    recipient={...recipient,modifiers:[...(recipient.modifiers??[]).filter(m=>m.kind!==kind),{kind,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};message='Work Up: +2 attack rolls while frenzy is maintained';
   }
  }else if(support.effect==='stat-buff'){
   const kind=input.moveId==='bulk-up'?(input.buffChoice==='attack'?'bulk-up-attack':'bulk-up-ac'):input.moveId as 'hone-claws'|'shell-smash';
   const effects=recipient.modifiers??[],count=effects.filter(m=>m.kind===kind).length,cap=input.moveId==='bulk-up'?5:kind==='hone-claws'?3:1;
   recipient={...recipient,modifiers:kind==='shell-smash'?[...effects.filter(m=>m.kind!==kind),{kind,expiresRound:s.turn!.round+10,expiresOnTurn:true}]:count>=cap?effects:[...effects,{kind,expiresRound:s.turn!.round+10,expiresOnTurn:true}]};
   message=kind==='shell-smash'?'Attack and damage +1; AC -1 for 1 minute':kind==='hone-claws'?'Attack and damage +'+Math.min(cap,count+1)+' from Hone Claws':(kind==='bulk-up-attack'?'Attack':'AC')+' +'+Math.min(cap,count+1)+' from Bulk Up';
  }else if(support.effect==='howl'||support.effect==='focus-energy'){
   const kind=support.effect,effects=recipient.modifiers??[],stacks=effects.filter(x=>x.kind===kind).length;
   recipient={...recipient,modifiers:stacks>=5?effects:[...effects,{kind,expiresRound:s.turn!.round+10}]};
   message=recipient.name+(kind==='howl'?' attack bonus +':' critical range bonus +')+Math.min(5,stacks+1)+' (1 minute per stack)';
  }else if(support.effect==='refresh'||support.effect==='purify'){
   const all=support.effect==='purify',removed=[...recipient.volatile.filter(()=>all).map(x=>x.kind),...(recipient.nonvolatile&&(all||['poisoned','paralyzed','burned'].includes(recipient.nonvolatile.kind))?[recipient.nonvolatile.kind]:[])];
   const {nonvolatile,...rest}=recipient;
   recipient={...rest,...(nonvolatile&&!removed.includes(nonvolatile.kind)?{nonvolatile}:{}),volatile:recipient.volatile.filter(x=>!removed.includes(x.kind))};
   if(all&&removed.length)caster={...caster,currentHP:Math.min(caster.maximumHP,caster.currentHP+2*caster.level)};
   message=removed.length?recipient.name+' cured '+removed.join(', ')+(all?'; '+caster.name+' restored '+(caster.currentHP-used.currentHP)+' HP':''):'No applicable condition to cure';
  }
  let state=freeze(normalizeConcentration(postMoveEffectReactions(s,{...next,rngState:rng.snapshot(),combatants:next.combatants.map(c=>c.id===recipient.id?recipient:c.id===caster.id?caster:c)},actor.id,definition.name,input.selectMoveReaction,rng,registry),s));
  if((input.moveId==='teleport'||input.moveId==='splash')&&caster.position&&actor.position&&(caster.position.x!==actor.position.x||caster.position.y!==actor.position.y||caster.position.elevation!==actor.position.elevation))state=freeze(triggerZones(state,caster.id,registry,true));
  const outcome=battleOutcome(state);
  if((support.effect==='instant-faint'||input.moveId==='natures-madness'||input.moveId==='belly-drum')&&context.completeOnOutcome&&outcome.finished)state=freeze({...completeEncounter(state,state.version),version:context.v+1});
  return freeze({state,save:customSave,attack:undefined,damage:undefined,amount:0,supportMessage:message,outcome,moveId:input.moveId,actorId:actor.id,targetId:target.id});

}
