import {compiledReactionMoves} from './compiled-reaction-moves';
import {concentrating,withinField} from './concentration';
import {kingsShieldActive} from './defensive-effects';
import {spendReaction} from './encounter';
import {diceInputPrefix,diceOwner,type RandomSource} from './random';
import {resolveAttack} from './resolution';
import {statusRestrictions} from './status-rules';
import type {EncounterState,PokemonCombatant} from './types';

type ReactionMoveId=keyof typeof compiledReactionMoves;
type ReactionRule=(typeof compiledReactionMoves)[ReactionMoveId];
type RepeatDefenseMove=NonNullable<PokemonCombatant['attemptedDefensiveReactions']>[number];
const repeatDefenseNames={protect:'Protect',detect:'Detect',endure:'Endure','baneful-bunker':'Baneful Bunker','spiky-shield':'Spiky Shield','kings-shield':"King's Shield"} as const;
export function isRepeatDefenseMove(id:string):id is RepeatDefenseMove{
 return Object.prototype.hasOwnProperty.call(repeatDefenseNames,id);
}
type RetaliatoryShield='baneful-bunker'|'spiky-shield';
type AttackKind='melee'|'ranged';
export type MoveReactionChoice={key:string;actorId:string;moveId?:string};
export type MoveReactionOffer={key:string;actorId:string;moveIds:readonly ReactionMoveId[];incomingDamage?:number;incomingMove?:string};
export type SelectMoveReaction=(offer:MoveReactionOffer)=>string|undefined;

export class PendingMoveReaction extends Error {
 readonly faces=diceInputPrefix();
 constructor(readonly offer:MoveReactionOffer){
  super('Move reaction choice required');
 }
}

export const reactionMoveIds=Object.keys(compiledReactionMoves) as ReactionMoveId[];

export function openingGuardWindow(state:Pick<EncounterState,'turn'|'turnNumber'>){
 return state.turn?.round===1&&(state.turnNumber??(state.turn.slotIndex===0?1:2))===1;
}
/** V2 normally withholds reactions until the first own turn. Quick Guard alone is available on the opening turn. */
export function earlyQuickGuard(state:Pick<EncounterState,'turn'|'turnNumber'|'initiative'|'reactionAvailable'>&{rules:{reactions:boolean}},actor:PokemonCombatant){
 return 'modelVersion' in state&&state.modelVersion===2&&state.rules.reactions&&openingGuardWindow(state)&&
 !state.reactionAvailable[actor.id]&&!actor.openingGuardUsed&&!state.initiative[state.turn!.slotIndex]?.combatantIds.includes(actor.id);
}

export function beforeAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,rolled:boolean,damaging:boolean,rng:RandomSource){
 const opening=openingGuardWindow(state);
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-roll'&&(rule.effect==='opening-guard'?damaging&&opening&&strike===0:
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
 const retaliation=resolveRetaliatoryShield(next,target,'baneful-bunker',result.effects.includes('baneful-bunker'),rng);
 if(retaliation.message)messages.push(retaliation.message);
 return {...retaliation,guarded,message:messages.length?messages.join(' | '):undefined,
  effects:result.effects.filter(id=>id!=='baneful-bunker'&&id!=='kings-shield'&&id!=='quick-guard')};
}

export function afterAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,attack:ReturnType<typeof resolveAttack>,moveName:string,damagingMelee:boolean,rng:RandomSource){
 const rule=compiledReactionMoves.withdraw;
 const raisedAC=attack.ac+(target.level>=rule.tierLevel?rule.tierBonus:rule.bonus);
 const wouldMiss=attack.roll.rolls.length>0&&attack.roll.natural!==20&&attack.roll.total<raisedAC;
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='after-attack-roll'&&(rule.effect==='normal-hit'?attack.critical:rule.effect==='grass-shield'?damagingMelee:wouldMiss),
  {incomingMove:moveName},'attack-result');
 const chosen=result.effects[0];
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
 select:SelectMoveReaction,strike:number,attack:AttackKind,amount:number,rng:RandomSource,ignoreDamageReduction=false):{state:EncounterState;amount:number;message?:string}{
 const lethalThreshold=target.currentHP+target.temporaryHP;
 const result=resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-damage'&&(rule.effect==='endure'?amount>=lethalThreshold:rule.attack===attack),
  {incomingDamage:amount});
 const chosen=result.effects[0];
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
 select:SelectMoveReaction,moveName:string,rng:RandomSource,scope='target',forceAvoidanceFailure=false):{state:EncounterState;avoided:boolean}{
 const result=resolveMoveReactions(state,source,target,select,0,rule=>rule.stage==='before-move-effect',{incomingMove:moveName},scope);
 const chosen=result.effects[0];
 if(chosen!=='protect'&&chosen!=='detect')return {state:result.state,avoided:false};
 const attempt=repeatDefense(result.state,target,chosen,rng,forceAvoidanceFailure);
 const message=target.name+(attempt.success?' avoided ':' failed to avoid ')+moveName+' with '+repeatDefenseNames[chosen]+attempt.detail;
 return {avoided:attempt.success,state:{...attempt.state,concentrationEvents:[...(attempt.state.concentrationEvents??[]),message]}};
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

function resolveMoveReactions(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,eligible:(rule:ReactionRule)=>boolean,
 details:Pick<MoveReactionOffer,'incomingDamage'|'incomingMove'>={},scope?:string){
 let next=state;
 const effects:string[]=[];
 if(!state.rules.reactions)return {state:next,effects};
 const ordered=state.initiative.flatMap(slot=>slot.combatantIds);
 for(const actorId of ordered){
  const reactor=next.combatants.find(p=>p.id===actorId);
  if(reactor?.kind!=='pokemon'||reactor.id===attacker.id&&!details.incomingMove||reactor.deployment!=='active'||reactor.currentHP<=0
    ||(!next.reactionAvailable[actorId]&&!earlyQuickGuard(next,reactor))||!statusRestrictions(reactor).reactions||concentrating(reactor,'uproar'))continue;
  const moveIds=reactionMoveIds.filter(id=>{
   const rule=compiledReactionMoves[id];
   if(!eligible(rule)||!next.reactionAvailable[actorId]&&id!=='quick-guard'||id==='quick-guard'&&(reactor.openingGuardUsed||effects.includes('quick-guard')))return false;
   if(rule.target==='self'?reactor.id!==target.id:reactor.sideId!==target.sideId||!withinField(next,reactor,target,rule.range))return false;
   const learned=reactor.pokemon.learnedMoves.find(m=>m.moveId===id);
   return learned&&(!next.rules.trackPP||learned.pp.kind!=='limited'||learned.pp.remaining>0);
  });
  if(!moveIds.length)continue;
  const stage=details.incomingMove?['effect',details.incomingMove,scope]:details.incomingDamage===undefined?[]:['damage'];
  const key=JSON.stringify([attacker.id,target.id,actorId,strike,...stage]);
  const moveId=select({key,actorId,moveIds,...details});
  if(!moveId)continue;
  const chosen=moveIds.find(id=>id===moveId);
  if(!chosen)throw Error('Invalid move reaction choice');
  const updated={...reactor,...(chosen==='quick-guard'?{openingGuardUsed:true}:{}),pokemon:{...reactor.pokemon,learnedMoves:reactor.pokemon.learnedMoves.map(move=>
   next.rules.trackPP&&move.moveId===moveId&&move.pp.kind==='limited'
    ?{...move,pp:{kind:'limited' as const,remaining:move.pp.remaining-1}}:move
  )}};
  const spent=next.reactionAvailable[actorId]?spendReaction(next,next.version,actorId):next;
  next={...spent,version:state.version,combatants:spent.combatants.map(actor=>actor.id===actorId?updated:actor)};
  effects.push(chosen);
 }
 return {state:next,effects};
}
