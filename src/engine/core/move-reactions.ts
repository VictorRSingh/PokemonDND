import {handbookTMIds} from './handbook-tms';
import {attackApproachPath} from './special-moves';
import {recover} from './moves/mechanics';
import {damageBerry,triggerCombatBerry} from './berry-effects';
import {statDeltaFor,statKeys,type StatKey} from './stat-transfer';
import {fieldSaveAbility} from './battle-fields';
import {compiledReactionMoves} from './compiled-reaction-moves';
import {concentrating,withinField,concentrationAdvantage,concentrationRollDice,odorBlocksMove,ragePowderSources,imprisonBlocksMove} from './concentration';
import {effectiveScores,saveBoost} from './advanced-modifiers';
import {getAbilityModifier} from './ability-scores';
import {getProficiencyBonus} from './progression';
import {getMoveStats} from './move-power';
import {rollD20} from './d20';
import type {GameDataRegistry} from '../data/registry';
import {kingsShieldActive} from './defensive-effects';
import {spendReaction} from './encounter';
import {diceInputPrefix,diceOwner,type RandomSource} from './random';
import {resolveAttack,resolveDamage} from './resolution';
import {moveEffectiveness} from './immunity-effects';
import {statusRestrictions,statusDisadvantages} from './status-rules';
import {inflictStatus} from './moves/mechanics';
import {applyDamage,concentrationDamage} from './moves/mechanics';
import {effectiveAC,effectiveSpeed,moveDamageAfterDefense} from './defensive-effects';
import {substituteOverflow} from './substitute';
import {parseDiceExpression,rollDice} from './dice';
import {effectivePokemonTypes} from './effective-types';
import type {EncounterState,PokemonCombatant} from './types';
import {nextOwnRound} from './moves/mechanics/timed-effects';
import {soundMoveBlocked} from './sound-moves';
import {phaseState} from './phase-state';
import {resolveDirectMove} from './moves/resolve-direct';
import {tacticalCover} from './targeting';
import type {DamageType} from '../data/types';
import {environmentMultiplier} from './environment';
import {evaluateAbility} from './ability-effects';

type ReactionMoveId=keyof typeof compiledReactionMoves;
type ReactionRule=(typeof compiledReactionMoves)[ReactionMoveId];
type RepeatDefenseMove=NonNullable<PokemonCombatant['attemptedDefensiveReactions']>[number];
const repeatDefenseNames={protect:'Protect',detect:'Detect',endure:'Endure','baneful-bunker':'Baneful Bunker','spiky-shield':'Spiky Shield','kings-shield':"King's Shield",'wide-guard':'Wide Guard'} as const;
export function isRepeatDefenseMove(id:string):id is RepeatDefenseMove{
 return Object.prototype.hasOwnProperty.call(repeatDefenseNames,id);
}
type RetaliatoryShield='baneful-bunker'|'spiky-shield';
type AttackKind='melee'|'ranged';
export type MoveReactionChoice={key:string;actorId:string;moveId?:string};
export type MoveReactionOffer={key:string;actorId:string;moveIds:readonly string[];optionalBonus?:boolean;incomingDamage?:number;incomingMove?:string};
export type SelectMoveReaction=(offer:MoveReactionOffer)=>string|undefined;

export class PendingMoveReaction extends Error {
 readonly faces=diceInputPrefix();
 constructor(readonly offer:MoveReactionOffer){
  super('Move reaction choice required');
 }
}

export const reactionMoveIds=Object.keys(compiledReactionMoves) as ReactionMoveId[];

function meleeReactionReach(state:EncounterState,reactor:PokemonCombatant,other:PokemonCombatant,registry:GameDataRegistry){
 const size=registry.getSpecies(reactor.pokemon.speciesId)?.size;
 return withinField(state,reactor,other,size==='huge'||size==='gargantuan'?10:5);
}

function applyReactionAttackDamage(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,amount:number,type:DamageType,multiplier:number,rng:RandomSource,registry:GameDataRegistry,moveId:string){
 let adjusted=Math.floor(amount*environmentMultiplier(state,attacker,target,type,registry));
 for(const effect of evaluateAbility({hook:'before-damage',state,owner:target,counterpart:attacker,moveId,damageType:type,amount:adjusted},registry)){
  if(effect.kind==='damage-multiplier')adjusted=Math.floor(adjusted*effect.multiplier);
 }
 adjusted=moveDamageAfterDefense(target,adjusted,type,multiplier,state);
 return {
  adjusted,
  target:concentrationDamage(applyDamage(target,adjusted,true,state,attacker.id,type),substituteOverflow(target,adjusted),rng,registry,state),
 };
}

export function openingGuardWindow(state:Pick<EncounterState,'turn'|'turnNumber'>){
 return state.turn?.round===1&&(state.turnNumber??(state.turn.slotIndex===0?1:2))===1;
}
/** V2 normally withholds reactions until the first own turn. Quick Guard alone is available on the opening turn. */
export function earlyQuickGuard(state:Pick<EncounterState,'turn'|'turnNumber'|'initiative'|'reactionAvailable'>&{rules:{reactions:boolean}},actor:PokemonCombatant){
 return 'modelVersion' in state&&state.modelVersion===2&&state.rules.reactions&&openingGuardWindow(state)&&
 !state.reactionAvailable[actor.id]&&!actor.openingGuardUsed&&!state.initiative[state.turn!.slotIndex]?.combatantIds.includes(actor.id);
}

export function beforeAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,rolled:boolean,damaging:boolean,melee:boolean,rng:RandomSource,registry:GameDataRegistry){
 const opening=openingGuardWindow(state);
 const attackHands=rolled?resolveMoveReactions(state,target,attacker,select,strike,(rule,reactor)=>rule.effect==='hold-hands'&&meleeReactionReach(state,reactor,attacker,registry),{incomingMove:'Hold Hands attack bonus'},'hold-hands-attack'):{state,effects:[]};
 const defenseHands=rolled?resolveMoveReactions(attackHands.state,attacker,target,select,strike,(rule,reactor)=>rule.effect==='hold-hands'&&meleeReactionReach(state,reactor,target,registry),{incomingMove:'Hold Hands AC bonus'},'hold-hands-defense'):{state:attackHands.state,effects:[]};
 const result=resolveMoveReactions(defenseHands.state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-roll'&&rule.effect!=='hold-hands'&&(rule.effect==='preemptive-attack'?melee&&meleeReactionReach(state,target,attacker,registry):rule.effect==='status-reaction'?melee:rule.effect==='opening-guard'?damaging&&opening&&strike===0:
   rule.effect==='persistent-shield'?damaging&&!kingsShieldActive(target):rule.effect==='poison-shield'?damaging:rolled&&(rule.target==='self'||strike===0)));
 let next=result.state;
 const messages:string[]=[];
 if(result.effects.includes('kings-shield')){
  const attempt=repeatDefense(next,target,'kings-shield',rng);
  next=attempt.state;
  if(attempt.success)next={...next,combatants:next.combatants.map(p=>p.id===target.id?{...p,modifiers:[...(p.modifiers??[]),{kind:'kings-shield',expiresRound:state.turn!.round,expiresOnTurn:true}]}:p)};
  messages.push(target.name+(attempt.success?' used ':' failed to use ')+repeatDefenseNames['kings-shield']+attempt.detail);
 }
 const guarded=result.effects.includes('quick-guard');
 if(guarded)messages.push('Quick Guard protects '+target.name+' from this attack');
 if(result.effects.includes('sucker-punch')){
  const reactor=next.combatants.find((p):p is PokemonCombatant=>p.id===target.id&&p.kind==='pokemon');
  const victim=next.combatants.find((p):p is PokemonCombatant=>p.id===attacker.id&&p.kind==='pokemon');
  const definition=registry.getMove('sucker-punch'),species=reactor&&registry.getSpecies(reactor.pokemon.speciesId),defender=victim&&registry.getSpecies(victim.pokemon.speciesId);
  if(!reactor||!victim||!definition||!species||!defender)throw Error('Invalid Sucker Punch combatants');
  const rule=compiledReactionMoves['sucker-punch'];
  const cover=reactor.position&&victim.position?tacticalCover(next,reactor.position,victim.position):'none';
  if(cover!=='full'){
   const reactionState=next.rules.rollMode==='manual'?{...next,rules:{...next.rules,rollMode:'digital' as const}}:next;
   const strikeResult=resolveDirectMove({s:reactionState,next:reactionState,v:next.version,registry,input:{actorId:reactor.id,targetId:victim.id,moveId:'sucker-punch',reaction:true},actor:reactor,acting:reactor,target:victim,definition,species,defender,rng,penaltySources:[],useForesight:false,completeOnOutcome:false,reactionAlreadyPaid:true,handler:{range:5,dice:rule.dice,type:rule.type},struggle:false,continuation:false,bonusContinuation:false,cover,attackPosition:reactor.position,quickPath:[],meleeReach:['huge','gargantuan'].includes(species.size)?10:5});
   next={...strikeResult.state,rules:next.rules};messages.push(reactor.name+' used Sucker Punch for '+strikeResult.amount+' damage'+(strikeResult.attack?.hit?'':' (miss)'));
  }
 }
 const spore=result.effects.find(id=>id==='spore'||id==='stun-spore');
 if(spore){
  const rule=compiledReactionMoves[spore];
  if(rule.effect!=='status-reaction')throw Error('Invalid spore reaction rule');
  const source=registry.getSpecies(target.pokemon.speciesId),definition=registry.getMove(spore),attackerSpecies=registry.getSpecies(attacker.pokemon.speciesId);
  if(!source||!definition||!attackerSpecies)throw Error('Unknown spore reaction species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,source.types,'grass');
  const ability=fieldSaveAbility(result.state,attacker,rule.ability);
  const bonus=getAbilityModifier(effectiveScores(attacker)[ability])+(attackerSpecies.savingThrows.includes(ability)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,source.name+' '+ability.toUpperCase()+' save vs DC '+stats.saveDC,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save',ability),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  if(save.total<stats.saveDC){
   next={...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id&&p.kind==='pokemon'?inflictStatus(p,rule.status,target.id,state,registry):p)};
  }
  messages.push(source.name+' used '+definition.name+'; '+attacker.name+' '+ability.toUpperCase()+' save '+save.total+' vs DC '+stats.saveDC+(save.total<stats.saveDC?' failed':' succeeded'));
 }
 const retaliation=resolveRetaliatoryShield(next,target,'baneful-bunker',result.effects.includes('baneful-bunker'),rng);
 if(retaliation.message)messages.push(retaliation.message);
 if(attackHands.effects.length)messages.push('Hold Hands: +1 attack');
 if(defenseHands.effects.length)messages.push('Hold Hands: +1 AC');
 return {...retaliation,guarded,attackBonus:attackHands.effects.length?1:0,acBonus:defenseHands.effects.length?1:0,message:messages.length?messages.join(' | '):undefined,
  effects:result.effects.filter(id=>id!=='baneful-bunker'&&id!=='kings-shield'&&id!=='quick-guard'&&id!=='sucker-punch')};
}

export function afterAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,attack:ReturnType<typeof resolveAttack>,moveName:string,melee:boolean,damaging:boolean,rng:RandomSource,moveId:string,registry:GameDataRegistry,guaranteedHit=false){
 const rule=compiledReactionMoves.withdraw;
 const raisedAC=attack.ac+(target.level>=rule.tierLevel?rule.tierBonus:rule.bonus);
 const wouldMiss=!guaranteedHit&&attack.roll.rolls.length>0&&attack.roll.natural!==20&&attack.roll.total<raisedAC;
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='after-attack-roll'&&(rule.effect==='captivate'?attack.hit&&((target.pokemon.gender==='male'&&attacker.pokemon.gender==='female')||(target.pokemon.gender==='female'&&attacker.pokemon.gender==='male')):rule.effect==='detonate-shell-trap'?attack.hit&&!!target.modifiers?.some(m=>m.kind==='shell-trap'):rule.effect==='electrify'?attack.hit&&damaging&&melee:rule.effect==='normal-hit'?attack.critical:rule.effect==='counterattack'?attack.hit&&melee&&meleeReactionReach(state,target,attacker,registry):rule.effect==='grass-shield'?damaging&&melee:rule.effect==='drain-pp'?state.rules.trackPP&&attacker.pokemon.learnedMoves.some(m=>m.moveId===moveId&&m.pp.kind==='limited'&&m.pp.remaining>0)&&withinField(state,target,attacker,rule.range):rule.effect==='restrict-next-move'?withinField(state,target,attacker,rule.range):wouldMiss&&!odorBlocksMove(state,target,'withdraw')),
  {incomingMove:moveName},'attack-result');
 const chosen=result.effects[0];
 if(chosen==='captivate'){
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Invalid Captivate combatants');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'normal').saveDC;
  const ability=fieldSaveAbility(result.state,attacker,'cha');
  const bonus=getAbilityModifier(effectiveScores(attacker)[ability])+(victim.savingThrows.includes(ability)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,'Captivate '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save',ability),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  return {state:result.state,attack:save.total<dc?{...attack,hit:false,critical:false}:attack,shield:undefined,message:save.total<dc?'Captivate prevented the hit':'Captivate save succeeded'};
 }
 if(chosen==='shell-trap'){
  let next=result.state;
  const owner=next.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.id===target.id)!;
  const species=registry.getSpecies(owner.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!species||!definition)throw Error('Invalid Shell Trap species or move');
  const stats=getMoveStats(owner.level,effectiveScores(owner),definition.movePower,effectivePokemonTypes(owner,species.types),'fire');
  const dice=compiledReactionMoves['shell-trap'].dice[owner.level>=17?3:owner.level>=10?2:owner.level>=5?1:0];
  const subtotal=Math.max(0,diceOwner(owner.name,'Shell Trap damage',()=>rollDice({...parseDiceExpression(dice),modifier:stats.damageBonus},rng,'digital')).total);
  const messages:string[]=[];
  next={...next,combatants:next.combatants.map(c=>c.id===owner.id?{...owner,modifiers:owner.modifiers?.filter(m=>m.kind!=='shell-trap')}:c)};
  for(const p of next.combatants){
   if(p.kind!=='pokemon'||p.deployment!=='active'||p.currentHP<=0||phaseState(p)||!withinField(next,owner,p,5))continue;
   const defender=registry.getSpecies(p.pokemon.speciesId);if(!defender)throw Error('Invalid Shell Trap target');
   const ability=fieldSaveAbility(next,p,'dex');
   const bonus=getAbilityModifier(effectiveScores(p)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(p.level)*(concentrating(p,'meditate')?2:1):0)+saveBoost(p);
   const save=diceOwner(p.name,'Shell Trap '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(p,'save'),disadvantage:['Shell Trap',...statusDisadvantages(p,'save',ability)],bonusDice:concentrationRollDice(p,'save',next)},'digital'));
   const mult=moveEffectiveness(next,owner,p,'fire',defender,registry),amount=moveDamageAfterDefense(p,Math.floor(subtotal*(save.total>=stats.saveDC?0.5:1)*mult),'fire',mult,next);
   const hurt=concentrationDamage(applyDamage(p,amount,true,next,owner.id,'fire'),substituteOverflow(p,amount),rng,registry,next);
   next={...next,combatants:next.combatants.map(c=>c.id===p.id?hurt:c)};
   messages.push(p.name+' took '+amount+' Fire damage');
  }
  return {state:next,attack,shield:undefined,message:'Shell Trap detonated: '+messages.join(', ')};
 }
 if(chosen==='electrify'){
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Invalid Electrify combatants');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'electric').saveDC;
  const ability=fieldSaveAbility(result.state,attacker,'con');
  const bonus=getAbilityModifier(effectiveScores(attacker)[ability])+(victim.savingThrows.includes(ability)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,'Electrify '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save',ability),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  return {state:result.state,attack,shield:undefined,...(save.total<dc?{damageType:'electric' as const}:{}),message:save.total<dc?'Electrify changed the attack to Electric': 'Electrify save succeeded'};
 }
 if(chosen==='spite'||chosen==='torment'){
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Unknown reaction species or move');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,source.types,chosen==='spite'?'ghost':'dark').saveDC;
  const fieldAbility=fieldSaveAbility(result.state,attacker,'wis');
  const bonus=getAbilityModifier(effectiveScores(attacker)[fieldAbility])+(victim.savingThrows.includes(fieldAbility)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const label=definition.name;
  const save=diceOwner(attacker.name,label+''+' '+fieldAbility.toUpperCase()+' save vs DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:[...statusDisadvantages(attacker,'save',fieldAbility),...(fieldAbility==='wis'&&concentrating(target,'nasty-plot')?['Nasty Plot']:[])],bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  let updated=attacker, detail=' resisted';
  if(save.total<dc){
   if(chosen==='spite'){
    const sides=compiledReactionMoves.spite.sides[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
    const drain=diceOwner(target.name,'Spite PP drain d'+sides,()=>rng.nextInt(1,sides));
    const learned=attacker.pokemon.learnedMoves.find(m=>m.moveId===moveId);
    const actual=learned?.pp.kind==='limited'?Math.min(drain,learned.pp.remaining):0;
    updated={...attacker,pokemon:{...attacker.pokemon,learnedMoves:attacker.pokemon.learnedMoves.map(m=>m.moveId===moveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:Math.max(0,m.pp.remaining-drain)}}:m)}};
    detail=' lost '+actual+' additional PP';
   }else{
    const turn=state.turn!;
    const index=state.initiative.findIndex(slot=>slot.combatantIds.includes(attacker.id));
    const expiresRound=turn.round+(index>turn.slotIndex?0:1);
    updated={...attacker,modifiers:[...(attacker.modifiers??[]).filter(m=>m.kind!=='torment'||m.moveId!==moveId),{kind:'torment',moveId,expiresRound,expiresOnTurn:true,expiresAtEnd:true}]};
    detail=' cannot use '+moveName+' on its next turn';
   }
  }
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?updated:p)},attack,shield:undefined,message:label+': '+attacker.name+' WIS '+save.total+' vs DC '+dc+detail};
 }
 if(chosen==='counter'||chosen==='struggle-bug'){
  const counterRule=compiledReactionMoves[chosen];
  if(counterRule.effect!=='counterattack')throw Error('Invalid counterattack reaction rule');
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Unknown counterattack species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),counterRule.type);
  const roll=diceOwner(target.name,definition.name+' reaction attack',()=>rollD20(stats.attackBonus,rng,{disadvantage:statusDisadvantages(target,'attack'),bonusDice:concentrationRollDice(target,'attack',result.state)},'digital'));
  const retaliation=resolveAttack(roll,effectiveAC(attacker,state));
  if(!retaliation.hit)return {state:result.state,attack,message:definition.name+' reaction attack missed'};
  const dice=counterRule.dice[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
  const multiplier=moveEffectiveness(result.state,target,attacker,counterRule.type,victim,registry);
  const damage=diceOwner(target.name,definition.name+' damage',()=>resolveDamage(parseDiceExpression(dice),stats.damageBonus,multiplier,retaliation.critical,rng,{digital:true,burned:target.nonvolatile?.kind==='burned'}));
  const applied=applyReactionAttackDamage(result.state,target,attacker,damage.amount,counterRule.type,multiplier,rng,registry,chosen);
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?applied.target:p)},attack,message:definition.name+' reaction attack hit for '+applied.adjusted+' damage'};
 }
 if(chosen==='lucky-chant')return {state:result.state,attack:{...attack,critical:false},shield:undefined,message:target.name+' used Lucky Chant to prevent the critical hit'};
 if(chosen==='withdraw')return {state:result.state,attack:{...attack,ac:raisedAC,hit:false,critical:false},shield:undefined,message:target.name+' used Withdraw to turn the hit into a miss'};
 return {...resolveRetaliatoryShield(result.state,target,'spiky-shield',chosen==='spiky-shield',rng),attack};
}

function resolveRetaliatoryShield(state:EncounterState,target:PokemonCombatant,moveId:RetaliatoryShield,selected:boolean,rng:RandomSource):
 {state:EncounterState;shield?:RetaliatoryShield;message?:string}{
 if(!selected)return {state};
 const attempt=repeatDefense(state,target,moveId,rng);
 return {state:attempt.state,...(attempt.success?{shield:moveId}:{}),
  message:target.name+(attempt.success?' used ':' failed to use ')+repeatDefenseNames[moveId]+attempt.detail};
}

export function beforeAttackDamage(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,attack:AttackKind,amount:number,rng:RandomSource,registry:GameDataRegistry,ignoreDamageReduction=false,rerollDamage?:()=>number,incomingMoveId?:string,faintOnly=false,incomingType?:DamageType):{state:EncounterState;amount:number;message?:string}{
 const lethalThreshold=target.currentHP+target.temporaryHP;
 const canGrudge=state.rules.trackPP&&attacker.id!==target.id&&!!incomingMoveId&&
  attacker.pokemon.learnedMoves.some(m=>m.moveId===incomingMoveId&&m.pp.kind==='limited'&&m.pp.remaining>0)&&
  substituteOverflow(target,damageBerry(target,amount,incomingType,state).amount)>=lethalThreshold;
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-damage'&&(!faintOnly||rule.effect==='deplete-attacking-move-pp')&&(rule.effect==='endure'?amount>=lethalThreshold:rule.effect==='damage-retaliation'?amount>0&&attack==='melee'&&meleeReactionReach(state,target,attacker,registry):rule.effect==='damage-reroll'?amount>0&&!!rerollDamage:rule.effect==='deplete-attacking-move-pp'?canGrudge:rule.attack===attack),
  {incomingDamage:amount});
 const chosen=result.effects[0];
 if(chosen==='attract'){
  const rule=compiledReactionMoves[chosen],source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(rule.effect!=='damage-reroll'||!source||!victim||!definition||!rerollDamage)throw Error('Invalid Attract damage reaction');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'normal').saveDC;
  const ability=fieldSaveAbility(result.state,attacker,'cha');
  const bonus=getAbilityModifier(effectiveScores(attacker)[ability])+(victim.savingThrows.includes(ability)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,ability.toUpperCase()+' saving throw vs Attract DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save',ability),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  const summary='Attract: '+attacker.name+' '+ability.toUpperCase()+' '+save.total+' vs DC '+dc;
  if(save.total<dc){const reroll=rerollDamage(),lower=Math.min(amount,reroll);return {state:result.state,amount:lower,message:summary+' failed; damage '+amount+' rerolled to '+reroll+', using '+lower};}
  return {state:result.state,amount,message:summary+' succeeded'};
 }
 if(chosen==='grudge'){
  const rule=compiledReactionMoves[chosen],source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(rule.effect!=='deplete-attacking-move-pp'||!source||!victim||!definition||!incomingMoveId)throw Error('Invalid Grudge reaction');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),'ghost').saveDC;
  const fieldAbility=fieldSaveAbility(result.state,attacker,'wis');
  const bonus=getAbilityModifier(effectiveScores(attacker)[fieldAbility])+(victim.savingThrows.includes(fieldAbility)?getProficiencyBonus(attacker.level)*(concentrating(attacker,'meditate')?2:1):0)+saveBoost(attacker);
  const save=diceOwner(attacker.name,fieldAbility.toUpperCase()+' saving throw vs Grudge DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(attacker,'save'),disadvantage:statusDisadvantages(attacker,'save',fieldAbility),bonusDice:concentrationRollDice(attacker,'save',result.state)},'digital'));
  const updated=save.total<dc?{...attacker,pokemon:{...attacker.pokemon,learnedMoves:attacker.pokemon.learnedMoves.map(m=>m.moveId===incomingMoveId&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:0}}:m)}}:attacker;
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?updated:p)},amount,message:'Grudge: '+attacker.name+' WIS '+save.total+' vs DC '+dc+(save.total<dc?' failed; '+registry.getMove(incomingMoveId)?.name+' PP depleted':' succeeded')};
 }
 if(chosen==='metal-burst'||chosen==='revenge'){
  const rule=compiledReactionMoves[chosen];
  if(rule.effect!=='damage-retaliation')throw Error('Invalid damage retaliation rule');
  const source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Unknown retaliation species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),rule.type);
  const roll=diceOwner(target.name,definition.name+' reaction attack',()=>rollD20(stats.attackBonus,rng,{disadvantage:[definition.name]},'digital'));
  const retaliation=resolveAttack(roll,effectiveAC(attacker,state));
  if(!retaliation.hit)return {state:result.state,amount,message:definition.name+' reaction attack missed'};
  const multiplier=moveEffectiveness(result.state,target,attacker,rule.type,victim,registry);
  const returned=Math.floor(Math.min(amount*multiplier,rule.maximumLevelMultiplier*target.level));
  const applied=applyReactionAttackDamage(result.state,target,attacker,returned,rule.type,multiplier,rng,registry,chosen);
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?applied.target:p)},amount,message:definition.name+' returned '+applied.adjusted+' '+(rule.type==='steel'?'Steel':'Fighting')+' damage'};
 }
 if(chosen==='mirror-coat'){
  const rule=compiledReactionMoves[chosen],source=registry.getSpecies(target.pokemon.speciesId),victim=registry.getSpecies(attacker.pokemon.speciesId),definition=registry.getMove(chosen);
  if(!source||!victim||!definition)throw Error('Unknown Mirror Coat species or move');
  const stats=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,source.types),rule.type);
  const dice=rule.dice[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
  const reduction=diceOwner(target.name,'Mirror Coat damage reduction',()=>rollDice({...parseDiceExpression(dice),modifier:stats.modifier},rng,'digital')).total;
  const reduced=Math.max(0,amount-Math.max(0,reduction));
  if(amount-reduction>=0)return {state:result.state,amount:reduced,message:'Mirror Coat reduced damage to '+reduced};
  const roll=diceOwner(target.name,'Mirror Coat retaliation',()=>rollD20(stats.attackBonus,rng,{},'digital'));
  const counter=resolveAttack(roll,effectiveAC(attacker,state));
  if(!counter.hit)return {state:result.state,amount:0,message:'Mirror Coat deflected attack; retaliation missed'};
  const multiplier=moveEffectiveness(result.state,target,attacker,rule.type,victim,registry);
  const damage=diceOwner(target.name,'Mirror Coat psychic damage',()=>resolveDamage(parseDiceExpression(dice),stats.damageBonus,multiplier,counter.critical,rng,{digital:true,burned:target.nonvolatile?.kind==='burned'}));
  const applied=applyReactionAttackDamage(result.state,target,attacker,damage.amount,rule.type,multiplier,rng,registry,chosen);
  return {state:{...result.state,combatants:result.state.combatants.map(p=>p.id===attacker.id?applied.target:p)},amount:0,message:'Mirror Coat deflected attack and returned '+applied.adjusted+' Psychic damage'};
 }
 if(chosen==='endure'){
  const attempt=repeatDefense(result.state,target,chosen,rng);
  return {state:attempt.state,amount:attempt.success?lethalThreshold-1:amount,
   message:target.name+(attempt.success?' endured with 1 HP':' failed to endure')+attempt.detail};
 }
 if(chosen==='reflect'||chosen==='light-screen'){
  if(ignoreDamageReduction)return {state:result.state,amount,message:target.name+' '+(chosen==='reflect'?'Reflect':'Light Screen')+' was bypassed'};
  const reduced=Math.floor(amount/2);
  return {state:result.state,amount:reduced,message:target.name+' '+(chosen==='reflect'?'Reflect':'Light Screen')+': '+amount+' damage reduced to '+reduced};
 }
 return {state:result.state,amount};
}

export function beforeMoveEffect(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,moveName:string,rng:RandomSource,scope='target',forceAvoidanceFailure=false,encoreContext?:{registry:GameDataRegistry;moveId:string}):{state:EncounterState;avoided:boolean;encored?:PokemonCombatant}{
 const result=resolveMoveReactions(state,source,target,select,0,rule=>rule.stage==='before-move-effect'&&(!['Phantom Force','Shadow Force','Hyperspace Hole'].includes(moveName)||rule.effect!=='avoid')&&(rule.effect!=='encore-lock'||!!encoreContext&&source.id!==target.id)&&(rule.effect!=='copy-before-attack'||!['Fake Out','Sucker Punch'].includes(moveName)),{incomingMove:moveName},scope);
 const chosen=result.effects[0];
 if(chosen==='encore'&&encoreContext){
  const {registry,moveId}=encoreContext,definition=registry.getMove('encore'),ownerSpecies=registry.getSpecies(target.pokemon.speciesId),sourceSpecies=registry.getSpecies(source.pokemon.speciesId);
  if(!definition||!ownerSpecies||!sourceSpecies)throw Error('Unknown Encore species or move');
  const dc=getMoveStats(target.level,effectiveScores(target),definition.movePower,effectivePokemonTypes(target,ownerSpecies.types),'normal').saveDC;
  const fieldAbility=fieldSaveAbility(result.state,source,'wis');
  const bonus=getAbilityModifier(effectiveScores(source)[fieldAbility])+(sourceSpecies.savingThrows.includes(fieldAbility)?getProficiencyBonus(source.level)*(concentrating(source,'meditate')?2:1):0)+saveBoost(source);
  const roll=diceOwner(source.name,fieldAbility.toUpperCase()+' saving throw vs Encore DC '+dc,()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(source,'save'),disadvantage:statusDisadvantages(source,'save',fieldAbility),bonusDice:concentrationRollDice(source,'save',result.state)},'digital'));
  const start=nextOwnRound(state,source),turns=compiledReactionMoves.encore.turns[target.level>=17?3:target.level>=10?2:target.level>=5?1:0];
  const encored:PokemonCombatant|undefined=roll.total<dc?{...source,modifiers:[...(source.modifiers??[]).filter(m=>m.kind!=='encore'),{kind:'encore',moveId,sourceId:target.id,appliedRound:start,expiresRound:start+turns-1,expiresOnTurn:true,expiresAtEnd:true}]}:undefined;
  const message='Encore: '+source.name+' WIS '+roll.total+' vs DC '+dc+(encored?' failed; restricted to '+moveName+' for '+turns+' subsequent turn(s)':' succeeded');
  return {avoided:false,encored,state:{...result.state,combatants:result.state.combatants.map(p=>encored&&p.id===source.id?encored:p),concentrationEvents:[...(result.state.concentrationEvents??[]),message]}};
 }
 if(chosen!=='protect'&&chosen!=='detect')return {state:result.state,avoided:false};
 const attempt=repeatDefense(result.state,target,chosen,rng,forceAvoidanceFailure);
 const message=target.name+(attempt.success?' avoided ':' failed to avoid ')+moveName+' with '+repeatDefenseNames[chosen]+attempt.detail;
 return {avoided:attempt.success,state:{...attempt.state,concentrationEvents:[...(attempt.state.concentrationEvents??[]),message]}};
}

/** Offers Crafty Shield after a move proposes a condition and before it is applied. */
export function beforeStatusApplication(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,moveName:string,scope:string){
 const result=resolveMoveReactions(state,source,target,select,0,
  rule=>rule.stage==='before-status-application'&&rule.effect==='cancel-status',
  {incomingMove:moveName},'status:'+scope);
 return {state:result.state,cancelled:result.effects.includes('crafty-shield')};
}

function repeatDefense(state:EncounterState,target:PokemonCombatant,chosen:RepeatDefenseMove,rng:RandomSource,forceFailure=false){
 const prior=target.attemptedDefensiveReactions??[];
 if(prior.includes(chosen)){
  if(forceFailure)return {state,success:false,detail:' (bypassed)'};
  const roll=diceOwner(target.name,repeatDefenseNames[chosen]+' check',()=>rng.nextInt(1,20));
  return {state,success:roll>compiledReactionMoves[chosen].repeatThreshold,detail:' (d20 '+roll+')'};
 }
 const combatants=state.combatants.map(p=>p.id===target.id?{...p,attemptedDefensiveReactions:[...prior,chosen]}:p);
 return {state:{...state,combatants},success:!forceFailure,detail:forceFailure?' (bypassed)':''};
}

/** Activation windows use the same transactional reaction choice and PP rules. */
function activationReactors(state:EncounterState,source:PokemonCombatant,id:'powder'|'wide-guard'|'heal-block'|'strength-sap'|'round'|'retaliate'|'snatch'|'sketch',select:SelectMoveReaction,eligible:(p:PokemonCombatant)=>boolean,apply:(s:EncounterState,p:PokemonCombatant)=>EncounterState,scope=''){
 if(!state.rules.reactions)return state;
 let next=state;
 for(const actorId of state.initiative.flatMap(slot=>slot.combatantIds)){
  if(id==='powder'&&!next.combatants.some(c=>c.id===source.id&&c.currentHP>0))break;
  const p=next.combatants.find(x=>x.id===actorId);
  if(p?.kind!=='pokemon'||p.id===source.id||p.currentHP<=0||p.deployment!=='active'||phaseState(p)||!next.reactionAvailable[p.id]||!statusRestrictions(p).reactions||concentrating(p,'uproar')||ragePowderSources(next,p).length||!eligible(p))continue;
  const learned=p.pokemon.learnedMoves.find(m=>m.moveId===id);
  if(!learned||imprisonBlocksMove(next,p,id)||next.rules.trackPP&&learned.pp.kind==='limited'&&learned.pp.remaining<=0)continue;
  const choice=select({key:JSON.stringify([id,source.id,p.id,state.turnNumber,scope]),actorId:p.id,moveIds:[id],incomingMove:id==='sketch'?scope:id==='powder'?'Fire move activation':id==='wide-guard'?'Damaging area activation':id==='heal-block'?'HP recovery':id==='round'?'Join Round':id==='retaliate'?'Ally fainted':id==='snatch'?'Positive self effect':'Stat increase'});
  if(!choice)continue;
  if(choice!==id)throw Error('Invalid activation reaction');
  const paid=spendReaction(next,next.version,p.id);
  const used={...p,pokemon:{...p.pokemon,learnedMoves:p.pokemon.learnedMoves.map(m=>next.rules.trackPP&&m.moveId===id&&m.pp.kind==='limited'?{...m,pp:{kind:'limited' as const,remaining:m.pp.remaining-1}}:m)}};
  next=apply({...paid,version:state.version,combatants:paid.combatants.map(c=>c.id===p.id?used:c)},used);
 }
 return next;
}
export function sketchActivation(state:EncounterState,source:PokemonCombatant,moveId:string,select:SelectMoveReaction,registry:GameDataRegistry){
 const definition=registry.getMove(moveId);
 // Conservative whitelist: documented general-purpose TMs are not signature-only.
 if(!definition||!handbookTMIds.some(id=>id===moveId))return state;
 return activationReactors(state,source,'sketch',select,p=>!p.mimicSlot&&!p.transformOriginal&&!p.sketchedMoveId&&!p.pokemon.learnedMoves.some(m=>m.moveId===moveId)&&(state.rules.battlefield!=='grid'||!!p.position&&!!source.position&&tacticalCover(state,p.position,source.position)!=='full'),(next,p)=>{
  const learned={moveId,pp:definition.pp.kind==='limited'?{kind:'limited' as const,remaining:definition.pp.maximum}:{kind:'unlimited' as const}};
  const changed={...p,sketchedMoveId:moveId,pokemon:{...p.pokemon,learnedMoves:p.pokemon.learnedMoves.map(m=>m.moveId==='sketch'?learned:m)}};
  return {...next,combatants:next.combatants.map(c=>c.id===p.id?changed:c),concentrationEvents:[...(next.concentrationEvents??[]),p.name+' learned '+definition.name+' permanently with Sketch']};
 },definition.name);
}
export function roundChorus(state:EncounterState,source:PokemonCombatant,select:SelectMoveReaction){
 let extraDice=0;
 const next=activationReactors(state,source,'round',select,p=>p.sideId===source.sideId&&withinField(state,p,source,40),(s,p)=>{
  extraDice++;
  return {...s,concentrationEvents:[...(s.concentrationEvents??[]),p.name+' joined Round (+1d10)']};
 });
 return {state:next,extraDice};
}
export function fireActivationPowder(state:EncounterState,source:PokemonCombatant,select:SelectMoveReaction,rng:RandomSource,registry:GameDataRegistry){
 return activationReactors(state,source,'powder',select,p=>withinField(state,p,source,30), (next,p)=>{
  const victim=next.combatants.find(c=>c.id===source.id);
  if(victim?.kind!=='pokemon'||victim.currentHP<=0)return next;
  const species=registry.getSpecies(p.pokemon.speciesId),definition=registry.getMove('powder');
  if(!species||!definition)throw Error('Invalid Powder move');
  const stats=getMoveStats(p.level,effectiveScores(p),definition.movePower,effectivePokemonTypes(p,species.types),'typeless');
  const dice=compiledReactionMoves.powder.dice[p.level>=17?3:p.level>=10?2:p.level>=5?1:0];
  const rolled=Math.max(0,diceOwner(p.name,'Powder typeless damage',()=>rollDice({...parseDiceExpression(dice),modifier:stats.modifier},rng,'digital')).total);
  let amount=rolled;
  for(const effect of evaluateAbility({hook:'before-damage',state:next,owner:victim,counterpart:p,moveId:'powder',damageType:'typeless',amount},registry)){
   if(effect.kind==='damage-multiplier')amount=Math.floor(amount*effect.multiplier);
  }
  amount=moveDamageAfterDefense(victim,amount,'typeless',1,next);
  const hurt=concentrationDamage(applyDamage(victim,amount,true,next,p.id,'typeless'),substituteOverflow(victim,amount),rng,registry,next);
  return {...next,combatants:next.combatants.map(c=>c.id===victim.id?hurt:c),concentrationEvents:[...(next.concentrationEvents??[]),p.name+' Powder dealt '+amount+' typeless damage']};
 });
}
export function areaWideGuard(state:EncounterState,source:PokemonCombatant,targets:readonly PokemonCombatant[],select:SelectMoveReaction,rng:RandomSource){
 const protectedIds=new Set<string>();
 const inRange=(p:PokemonCombatant)=>targets.filter(t=>t.sideId===p.sideId&&withinField(state,p,t,50));
 const next=activationReactors(state,source,'wide-guard',select,p=>inRange(p).length>=2&&inRange(p).some(t=>!protectedIds.has(t.id)),(s,p)=>{
  const attempt=repeatDefense(s,p,'wide-guard',rng);
  if(attempt.success)for(const t of inRange(p))protectedIds.add(t.id);
  return {...attempt.state,concentrationEvents:[...(attempt.state.concentrationEvents??[]),p.name+(attempt.success?' used Wide Guard':' failed Wide Guard')+attempt.detail]};
 });
 return {state:next,protectedIds};
}

function blockRecovery(state:EncounterState,source:PokemonCombatant,recipient:PokemonCombatant,priorHP:number,select:SelectMoveReaction,scope:string){
 let blocked=false;
 return activationReactors(state,source,'heal-block',select,p=>!blocked&&withinField(state,p,source,40),(next,p)=>{
  blocked=true;
  return {...next,combatants:next.combatants.map(c=>c.id===recipient.id?{...c,currentHP:priorHP}:c),
   concentrationEvents:[...(next.concentrationEvents??[]),p.name+' Heal Block prevented '+(recipient.currentHP-priorHP)+' HP recovery']};
 },scope);
}

export function healBlockRecovery(state:EncounterState,recipientId:string,priorHP:number,select:SelectMoveReaction,scope='recovery'){
 const recipient=state.combatants.find((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.id===recipientId);
 if(!recipient||recipient.currentHP<=priorHP||!state.rules.reactions)return state;
 return blockRecovery(state,recipient,recipient,priorHP,select,scope+':'+recipient.id);
}

export function interceptHealing(before:EncounterState,state:EncounterState,select:SelectMoveReaction,scope:string){
 let next=state;
 for(const prior of before.combatants){
  if(prior.kind!=='pokemon')continue;
  const current=next.combatants.find((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.id===prior.id);
  if(current&&current.currentHP>prior.currentHP)next=healBlockRecovery(next,current.id,prior.currentHP,select,scope);
 }
 return next;
}

/** Resolve actual proposed recovery/stat/status changes before publishing the move result.
 * The original move still spends resources; this never copies unrelated conditions.
 */
export function postMoveEffectReactions(before:EncounterState,state:EncounterState,sourceId:string,moveName:string,select:SelectMoveReaction|undefined,rng:RandomSource,registry:GameDataRegistry){
 if(!select||!state.rules.reactions){
  return {...state,combatants:state.combatants.map(p=>p.kind==='pokemon'?triggerCombatBerry(p,state,rng,registry,before):p),rngState:rng.snapshot()};
 }
 let next=state;
 const event=(s:EncounterState,message:string)=>({...s,concentrationEvents:[...(s.concentrationEvents??[]),message]});
 const sourceBefore=before.combatants.find(p=>p.id===sourceId),sourceAfter=state.combatants.find(p=>p.id===sourceId);
 if(sourceBefore?.kind==='pokemon'&&sourceAfter?.kind==='pokemon'&&sourceAfter.currentHP>0){
  const old=sourceBefore.modifiers??[],newModifiers=(sourceAfter.modifiers??[]).filter(m=>!old.some(x=>JSON.stringify(x)===JSON.stringify(m)));
  const positive=newModifiers.flatMap(m=>{const delta=statDeltaFor(sourceAfter,m);if(!delta)return [];const statDelta:Partial<Record<StatKey,number>>={};for(const k of statKeys){const n=delta[k]??0;if(k==='incomingAttack'?n<0:n>0)statDelta[k]=n;}return Object.keys(statDelta).length?[{...m,kind:'stat-transfer' as const,statDelta,sourceId:undefined,targetId:undefined}]:[];});
  const hp=Math.max(0,sourceAfter.currentHP-sourceBefore.currentHP),temp=Math.max(0,sourceAfter.temporaryHP-sourceBefore.temporaryHP);
  const cured:Array<Parameters<typeof recover>[1]>=[...(sourceBefore.nonvolatile&&!sourceAfter.nonvolatile?[sourceBefore.nonvolatile.kind]:[]),...sourceBefore.volatile.filter(m=>!sourceAfter.volatile.some(n=>n.kind===m.kind)).map(m=>m.kind)];
  if(hp||temp||cured.length||positive.length){
   let stolen=false;
   next=activationReactors(next,sourceAfter,'snatch',select,p=>!stolen&&withinField(next,p,sourceAfter,30),(s,p)=>{
    const current=s.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.id===sourceId)!;
    const species=registry.getSpecies(p.pokemon.speciesId),defender=registry.getSpecies(current.pokemon.speciesId),definition=registry.getMove('snatch');
    if(!species||!defender||!definition)throw Error('Invalid Snatch species or move');
    const dc=getMoveStats(p.level,effectiveScores(p),definition.movePower,effectivePokemonTypes(p,species.types),'dark').saveDC;
    const ability=fieldSaveAbility(s,current,'wis');
    const bonus=getAbilityModifier(effectiveScores(current)[ability])+(defender.savingThrows.includes(ability)?getProficiencyBonus(current.level)*(concentrating(current,'meditate')?2:1):0)+saveBoost(current);
    const save=diceOwner(current.name,'Snatch '+ability.toUpperCase()+' save',()=>rollD20(bonus,rng,{advantage:concentrationAdvantage(current,'save'),disadvantage:statusDisadvantages(current,'save',ability),bonusDice:concentrationRollDice(current,'save',s)},'digital'));
    if(save.total>=dc)return event(s,current.name+' resisted Snatch');
    stolen=true;
    let recipient:PokemonCombatant={...p,currentHP:Math.min(p.maximumHP,p.currentHP+hp),temporaryHP:Math.max(p.temporaryHP,temp),modifiers:[...(p.modifiers??[]),...positive]};
    for(const kind of cured)recipient=recover(recipient,kind);
    for(const kind of cured)recipient=recover(recipient,kind) as typeof recipient;
    const failed={...current,currentHP:Math.max(0,current.currentHP-hp),temporaryHP:Math.max(0,current.temporaryHP-temp),nonvolatile:sourceBefore.nonvolatile,volatile:sourceBefore.volatile,modifiers:old};
    return event({...s,combatants:s.combatants.map(c=>c.id===sourceId?failed:c.id===p.id?recipient:c)},p.name+' Snatch stole the positive self effect');
   },moveName);
  }
 }
 for(const prior of before.combatants){
  if(prior.kind!=='pokemon')continue;
  const fainted=state.combatants.find(c=>c.id===prior.id);
  const culprit=next.combatants.find(c=>c.id===sourceId);
  if(prior.currentHP<=0||fainted?.kind!=='pokemon'||fainted.currentHP!==0||culprit?.kind!=='pokemon'||culprit.currentHP<=0||culprit.id===prior.id||
   !fainted.damageHistory?.sources.some(entry=>entry.id===culprit.id&&entry.turn===(state.turnNumber??1)))continue;
  next=activationReactors(next,culprit,'retaliate',select,p=>{
   if(p.sideId!==prior.sideId||p.id===prior.id)return false;
   const species=registry.getSpecies(p.pokemon.speciesId);if(!species)return false;
   return attackApproachPath(next,p,culprit,['huge','gargantuan'].includes(species.size)?10:5,{distance:effectiveSpeed(p,'walking',next)})!==null;
  },(s,p)=>{
   const victim=s.combatants.find((c):c is PokemonCombatant=>c.kind==='pokemon'&&c.id===sourceId);
   if(!victim||victim.currentHP<=0)return s;
   const species=registry.getSpecies(p.pokemon.speciesId),defender=registry.getSpecies(victim.pokemon.speciesId),definition=registry.getMove('retaliate');
   if(!species||!defender||!definition)throw Error('Invalid Retaliate move');
   const reach=['huge','gargantuan'].includes(species.size)?10:5,path=attackApproachPath(s,p,victim,reach,{distance:effectiveSpeed(p,'walking',s)});
   if(!path)return s;
   const moved={...p,position:path[path.length-1]??p.position};
   const stats=getMoveStats(p.level,effectiveScores(p),definition.movePower,effectivePokemonTypes(p,species.types),'normal');
   const roll=diceOwner(p.name,'Retaliate attack',()=>rollD20(stats.attackBonus,rng,{advantage:statusRestrictions(victim).restrained?['Restrained']:[],disadvantage:statusDisadvantages(p,'attack'),bonusDice:concentrationRollDice(p,'attack',s)},'digital'));
   const attack=resolveAttack(roll,effectiveAC(victim,s));
   let hurt=victim,amount=0;
   if(attack.hit){
    const dice=compiledReactionMoves.retaliate.dice[p.level>=17?3:p.level>=10?2:p.level>=5?1:0],mult=moveEffectiveness(s,moved,victim,'normal',defender,registry);
    const damage=diceOwner(p.name,'Retaliate damage',()=>resolveDamage(parseDiceExpression(dice),stats.damageBonus,mult,attack.critical,rng,{digital:true,burned:p.nonvolatile?.kind==='burned'}));
    amount=moveDamageAfterDefense(victim,damage.amount,'normal',mult,s);
    hurt=concentrationDamage(applyDamage(victim,amount,true,s,p.id,'normal'),substituteOverflow(victim,amount),rng,registry,s);
   }
   return event({...s,combatants:s.combatants.map(c=>c.id===p.id?moved:c.id===victim.id?hurt:c)},p.name+' Retaliate '+(attack.hit?'hit for '+amount+' damage':'missed'));
  },prior.id);
 }
 for(const prior of before.combatants){
  if(prior.kind!=='pokemon')continue;
  const proposed=next.combatants.find(c=>c.id===prior.id);
  const source=next.combatants.find(c=>c.id===sourceId);
  if(proposed?.kind!=='pokemon'||source?.kind!=='pokemon'||source.currentHP<=0||proposed.currentHP<=0)continue;
  if(proposed.currentHP>prior.currentHP)next=blockRecovery(next,source,proposed,prior.currentHP,select,'move:'+proposed.id);
  const victim=next.combatants.find(c=>c.id===prior.id);
  if(victim?.kind!=='pokemon')continue;
  // Match pre-existing modifier instances as a multiset. Only newly added
  // independent numerical increases can be removed; preserve existing effects.
  const old=(prior.modifiers??[]).map(m=>JSON.stringify(m));
  const additions=(victim.modifiers??[]).filter(m=>{const i=old.indexOf(JSON.stringify(m));if(i<0)return true;old.splice(i,1);return false;});
  const boosts=additions.filter(m=>{const delta=statDeltaFor(victim,m);return delta&&statKeys.some(k=>k==='incomingAttack'?(delta[k]??0)<0:(delta[k]??0)>0);});
  if(boosts.length){
   let blocked=false;
   next=activationReactors(next,source,'strength-sap',select,p=>!blocked&&withinField(next,p,source,15),(s,p)=>{
    blocked=true;
    const species=registry.getSpecies(p.pokemon.speciesId),definition=registry.getMove('strength-sap');
    if(!species||!definition)throw Error('Invalid Strength Sap move');
    const stats=getMoveStats(p.level,effectiveScores(p),definition.movePower,effectivePokemonTypes(p,species.types),'grass');
    const dice=compiledReactionMoves['strength-sap'].dice[p.level>=17?3:p.level>=10?2:p.level>=5?1:0];
    const rolled=diceOwner(p.name,'Strength Sap healing',()=>rollDice({...parseDiceExpression(dice),modifier:stats.modifier},rng,'digital')).total;
    const healed=Math.min(p.maximumHP-p.currentHP,Math.max(0,rolled));
    const changed=s.combatants.map(c=>{
     const recipient=c.id===p.id?{...c,currentHP:c.currentHP+healed}:c;
     if(recipient.kind!=='pokemon'||recipient.id!==victim.id)return recipient;
     return {...recipient,modifiers:recipient.modifiers?.flatMap(m=>{
      if(!boosts.includes(m))return [m];
      const delta=statDeltaFor(victim,m)!,negative:Partial<Record<StatKey,number>>={};
      for(const k of statKeys){const n=delta[k]??0;if(k==='incomingAttack'?n>0:n<0)negative[k]=n;}
      return Object.keys(negative).length?[{kind:'stat-transfer' as const,statDelta:negative,expiresRound:m.expiresRound,expiresOnTurn:m.expiresOnTurn,expiresAtEnd:m.expiresAtEnd}]:[];
     })};
    });
    return event({...s,combatants:changed},p.name+' Strength Sap negated stat increases and restored '+healed+' HP');
   },victim.id);
  }
  const after=next.combatants.find(c=>c.id===prior.id);
  const attacker=next.combatants.find(c=>c.id===sourceId);
  if(after?.kind!=='pokemon'||attacker?.kind!=='pokemon'||after.id===attacker.id||attacker.currentHP<=0)continue;
  const conditions=[...(after.nonvolatile&&after.nonvolatile.kind!==prior.nonvolatile?.kind?[after.nonvolatile]:[]),...after.volatile.filter(m=>!prior.volatile.some(o=>o.kind===m.kind))].filter(m=>m.sourceId===sourceId);
  if(!conditions.length)continue;
  const reaction=resolveMoveReactions(next,attacker,after,select,0,rule=>rule.effect==='magic-coat',{incomingMove:moveName},'magic-coat:'+after.id,prior);
  next=reaction.state;
  if(reaction.effects.includes('magic-coat')){
   let updated=next.combatants.find((p):p is PokemonCombatant=>p.kind==='pokemon'&&p.id===attacker.id)!;
   for(const condition of conditions)updated=inflictStatus(updated,condition.kind,after.id,next,registry);
   next=event({...next,combatants:next.combatants.map(c=>c.id===updated.id?updated:c)},after.name+' Magic Coat reflected '+conditions.map(m=>m.kind).join(', '));
  }
 }
 // Automatic held items are independent of the move's own recovery and status effects.
 for(const prior of next.combatants){
  const holder=next.combatants.find(c=>c.id===prior.id);
  if(holder?.kind!=='pokemon')continue;
  const after=triggerCombatBerry(holder,next,rng,registry,before);
  if(after===holder)continue;
  next={...next,combatants:next.combatants.map(c=>c.id===after.id?after:c)};
  if(after.currentHP>holder.currentHP)next=blockRecovery(next,holder,after,holder.currentHP,select,'berry:'+holder.id);
 }
 return {...next,rngState:rng.snapshot()};
}
function resolveMoveReactions(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,eligible:(rule:ReactionRule,reactor:PokemonCombatant)=>boolean,
 details:Pick<MoveReactionOffer,'incomingDamage'|'incomingMove'>={},scope?:string,statusBefore?:PokemonCombatant){
 let next=state;
 const effects:string[]=[];
 if(!state.rules.reactions)return {state:next,effects};
 const ordered=state.initiative.flatMap(slot=>slot.combatantIds);
 for(const actorId of ordered){
  const reactor=next.combatants.find(p=>p.id===actorId);
  if(reactor?.kind!=='pokemon'||phaseState(reactor)||reactor.id===attacker.id&&!details.incomingMove||reactor.deployment!=='active'||reactor.currentHP<=0
    ||(!next.reactionAvailable[actorId]&&!earlyQuickGuard(next,reactor))||!statusRestrictions(statusBefore?.id===reactor.id?statusBefore:reactor).reactions||concentrating(reactor,'uproar')||ragePowderSources(next,reactor).length)continue;
  const moveIds=reactionMoveIds.filter(id=>{
   const rule=compiledReactionMoves[id];
   if(id==='hold-hands'&&(reactor.id===target.id||effects.includes(id))||soundMoveBlocked(reactor,id)||!eligible(rule,reactor)||!next.reactionAvailable[actorId]&&id!=='quick-guard'||id==='quick-guard'&&(reactor.openingGuardUsed||effects.includes('quick-guard')))return false;
   if(id==='crafty-shield'&&effects.includes(id))return false;
   if(rule.target==='any'?false:rule.target==='self'?reactor.id!==target.id:rule.target==='self-range'?reactor.id!==target.id||!withinField(next,reactor,attacker,rule.range):reactor.sideId!==target.sideId||id!=='hold-hands'&&!withinField(next,reactor,target,rule.range))return false;
   const learned=reactor.pokemon.learnedMoves.find(m=>m.moveId===id);
   return learned&&!imprisonBlocksMove(next,reactor,id)&&(id==='shell-trap'?!!reactor.modifiers?.some(m=>m.kind==='shell-trap'):!next.rules.trackPP||learned.pp.kind!=='limited'||learned.pp.remaining>0);
  });
  if(!moveIds.length)continue;
  const stage=details.incomingMove?['effect',details.incomingMove,scope]:details.incomingDamage===undefined?[]:['damage'];
  const key=JSON.stringify([attacker.id,target.id,actorId,strike,...stage]);
  const moveId=select({key,actorId,moveIds,...details});
  if(!moveId)continue;
  const chosen=moveIds.find(id=>id===moveId);
  if(!chosen)throw Error('Invalid move reaction choice');
  const updated={...reactor,...(chosen==='quick-guard'?{openingGuardUsed:true}:{}),pokemon:{...reactor.pokemon,learnedMoves:reactor.pokemon.learnedMoves.map(move=>
   next.rules.trackPP&&chosen!=='shell-trap'&&move.moveId===moveId&&move.pp.kind==='limited'
    ?{...move,pp:{kind:'limited' as const,remaining:move.pp.remaining-1}}:move
  )}};
  const spent=next.reactionAvailable[actorId]?spendReaction(next,next.version,actorId):next;
  next={...spent,version:state.version,combatants:spent.combatants.map(actor=>actor.id===actorId?updated:actor)};
  effects.push(chosen);
 }
 return {state:next,effects};
}
