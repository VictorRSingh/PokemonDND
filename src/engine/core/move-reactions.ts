import {compiledReactionMoves} from './compiled-reaction-moves';
import {concentrating,withinField} from './concentration';
import {spendReaction} from './encounter';
import {diceInputPrefix,diceOwner,type RandomSource} from './random';
import {statusRestrictions} from './status-rules';
import type {EncounterState,PokemonCombatant} from './types';

type ReactionMoveId=keyof typeof compiledReactionMoves;
type ReactionRule=(typeof compiledReactionMoves)[ReactionMoveId];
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

export function beforeAttackRoll(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number){
 return resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-roll'&&(rule.target==='self'||strike===0));
}

export function beforeAttackDamage(state:EncounterState,attacker:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,strike:number,attack:AttackKind,amount:number){
 return resolveMoveReactions(state,attacker,target,select,strike,
  rule=>rule.stage==='before-attack-damage'&&rule.attack===attack,{incomingDamage:amount});
}

export function beforeMoveEffect(state:EncounterState,source:PokemonCombatant,target:PokemonCombatant,
 select:SelectMoveReaction,moveName:string,rng:RandomSource,scope='target'):{state:EncounterState;avoided:boolean}{
 const result=resolveMoveReactions(state,source,target,select,0,rule=>rule.stage==='before-move-effect',{incomingMove:moveName},scope);
 const chosen=result.effects[0];
 if(chosen!=='protect'&&chosen!=='detect')return {state:result.state,avoided:false};
 const prior=target.attemptedDefensiveReactions??[];
 const roll=prior.includes(chosen)?diceOwner(target.name,chosen==='protect'?'Protect check':'Detect check',()=>rng.nextInt(1,20)):undefined;
 const avoided=roll===undefined||roll>compiledReactionMoves[chosen].repeatThreshold;
 const message=target.name+(avoided?' avoided ':' failed to avoid ')+moveName+' with '+(chosen==='protect'?'Protect':'Detect')+(roll===undefined?'':' (d20 '+roll+')');
 return {avoided,state:{...result.state,
  combatants:result.state.combatants.map(p=>p.id===target.id&&p.kind==='pokemon'?{...p,attemptedDefensiveReactions:prior.includes(chosen)?prior:[...prior,chosen]}:p),
  concentrationEvents:[...(result.state.concentrationEvents??[]),message]}};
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
    ||!next.reactionAvailable[actorId]||!statusRestrictions(reactor).reactions||concentrating(reactor,'uproar'))continue;
  const moveIds=reactionMoveIds.filter(id=>{
   const rule=compiledReactionMoves[id];
   if(!eligible(rule))return false;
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
  const updated={...reactor,pokemon:{...reactor.pokemon,learnedMoves:reactor.pokemon.learnedMoves.map(move=>
   next.rules.trackPP&&move.moveId===moveId&&move.pp.kind==='limited'
    ?{...move,pp:{kind:'limited' as const,remaining:move.pp.remaining-1}}:move
  )}};
  const spent=spendReaction(next,next.version,actorId);
  next={...spent,version:state.version,combatants:spent.combatants.map(actor=>actor.id===actorId?updated:actor)};
  effects.push(chosen);
 }
 return {state:next,effects};
}
